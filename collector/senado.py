"""Gera web/data/senado/: senadores, votações abertas, projetos, relatorias e gastos.

Rodar depois do build.py (usa meta.json). `senado.py 56` refaz um mandato guardado, em
web/data/56/senado/. Fontes: legis.senado.leg.br/dadosabertos e
adm.senado.gov.br (CEAPS). Só grava no fim: se algo falhar, os arquivos anteriores valem.
CPF e CNPJ dos fornecedores nunca são gravados.
"""
import json, sys, time, unicodedata, urllib.request
from collections import Counter, defaultdict
from concurrent.futures import ThreadPoolExecutor
from datetime import date
from statistics import median

import maioria
from legislatura import DADOS as DATA, FIM, HOJE, INICIO, LEG, YEARS, ANO_INICIO, _inicio

OUT = DATA / "senado"
API = "https://legis.senado.leg.br/dadosabertos"
CEAPS = "https://adm.senado.gov.br/adm-dadosabertos/api/v1/senadores/despesas_ceaps"
ATE = min(HOJE.isoformat(), FIM)
CEAPS_DESDE = 2008  # o Senado não publica gastos de antes
GUARDADO = False  # True: mandato encerrado, em que "no cargo" quer dizer "chegou ao fim"

# Uma letra por votação. Voto secreto só diz "Votou".
CODIGOS = {"Sim": "S", "Não": "N", "Abstenção": "A", "Votou": "V", "P-NRV": "P",
           "AP": "M", "MIS": "M", "MERC": "M",  # atividade parlamentar, missão do Senado ou Mercosul
           "P-OD": "P",  # em obstrução: presente, sem votar
           "LS": "L", "LP": "L", "LAP": "L", "LG": "L",  # licenças
           "NCom": "F", "Presidente (art. 51 RISF)": "X"}
VOTOU = "SNAV"
PROJETOS = ("PL", "PLP", "PEC", "PLS")  # até 2018, projeto de senador era PLS
SEM_SIGLA = ("", "Sem registro")  # o Senado não diz o partido
RELATAVEIS = {"PL", "PLP", "PEC", "PDL", "MPV", "PLC", "PLS", "PDS", "PRS", "PLN"}
MIN_VOTOS = 20
CATEGORIAS = {
    "Locomoção": "Hospedagem, alimentação, transporte e combustível", "Passagens": "Passagens",
    "Aluguel de imóveis": "Aluguel de escritório", "Divulgação": "Divulgação do mandato",
    "Contratação": "Consultorias e serviços de apoio", "Aquisição": "Material de escritório",
    "Serviços de Segurança": "Segurança privada"}


def usar_mandato(n):
    global LEG, ANO_INICIO, INICIO, FIM, YEARS, ATE, DATA, OUT, GUARDADO
    LEG, ANO_INICIO, GUARDADO = n, _inicio(n), True
    INICIO, FIM = f"{ANO_INICIO}-02-01", f"{ANO_INICIO + 4}-01-31"
    YEARS, ATE = list(range(ANO_INICIO, ANO_INICIO + 5)), FIM
    DATA = DATA / str(n)
    OUT = DATA / "senado"


def ler(url):
    req = urllib.request.Request(url, headers={"Accept": "application/json", "User-Agent": "republica-transparente/1.0"})
    for tentativa in range(8):
        try:
            with urllib.request.urlopen(req, timeout=120) as r:
                return json.load(r)
        except Exception as e:
            if getattr(e, "code", None) == 404 and url == f"{CEAPS}/{HOJE.year}":
                return []  # em janeiro o ano novo ainda não tem gastos
            erro = e
            time.sleep(min(60, 5 * 2 ** tentativa))  # o Senado fica minutos sem responder
    sys.exit(f"Senado falhou em {url}: {erro}")


def lista(x):
    """O JSON do Senado troca a lista por um objeto quando há um só item."""
    return x if isinstance(x, list) else [] if x is None else [x]


def norm(t):
    return unicodedata.normalize("NFD", t or "").encode("ascii", "ignore").decode().lower().strip()


def limpo(t, n):
    t = " ".join((t or "").split())
    return t if len(t) <= n else t[:n].rsplit(" ", 1)[0] + "…"


def no_mandato(dia):
    return INICIO <= (dia or "")[:10] <= FIM


def dias_no_cargo(exercicios):
    """Dias em exercício dentro do mandato mostrado, sem contar duas vezes o que se sobrepõe."""
    dias = set()
    for e in exercicios:
        a = date.fromisoformat(max(e["DataInicio"], INICIO)).toordinal()
        b = date.fromisoformat(min(e.get("DataFim") or ATE, ATE)).toordinal()
        dias.update(range(a, b + 1))
    return len(dias)


SAIDAS = (("Renúncia", "renuncia"), ("Falecimento", "morte"), ("Cassação", "perda"), ("Licença", "afastamento"), ("Afastamento", "afastamento"),
          ("Retorno do titular", "suplencia"))


def exercicios(mandato):
    """Só até o fim do mandato mostrado: o que veio depois é de outro período."""
    return sorted((e for e in lista((mandato.get("Exercicios") or {}).get("Exercicio")) if e["DataInicio"] <= ATE), key=lambda e: e["DataInicio"])


def saida_de(mandato):
    """[motivo, dia] da última saída, ou None (no cargo, ou motivo que o Senado não informa)."""
    ultimo = (exercicios(mandato) or [{}])[-1]
    causa = ultimo.get("DescricaoCausaAfastamento") or ""
    motivo = next((m for inicio, m in SAIDAS if causa.startswith(inicio)), None)
    return [motivo, ultimo["DataFim"]] if motivo and (ultimo.get("DataFim") or "9") <= ATE else None


def saida_do_titular(cod, codigo_mandato, todos):
    """O titular que saiu antes deste mandato do site não vem na lista da legislatura."""
    p = todos.get(cod)
    if not p:
        p = ler(f"{API}/senador/{cod}/mandatos.json").get("MandatoParlamentar", {}).get("Parlamentar") or {}
    do_titular = [m for m in lista((p.get("Mandatos") or {}).get("Mandato")) if m["CodigoMandato"] == codigo_mandato]
    return saida_de(do_titular[0]) if do_titular else None


def chapa_de(cod, nome, mandato):
    """Titular e suplentes, na ordem em que assumem: [ordem, id, nome], com 0 para o titular."""
    def ordem(x):
        return 0 if x["DescricaoParticipacao"] == "Titular" else int(x["DescricaoParticipacao"][0])
    outros = lista(mandato.get("Titular")) + lista((mandato.get("Suplentes") or {}).get("Suplente"))
    return sorted([[ordem(mandato), cod, nome]] + [[ordem(x), int(x["CodigoParlamentar"]), x["NomeParlamentar"]] for x in outros])


def pessoas():
    """Quem ocupou o cargo no mandato mostrado (a lista oficial inclui suplentes que nunca assumiram)."""
    todos = ler(f"{API}/senador/lista/legislatura/{LEG}.json")["ListaParlamentarLegislatura"]["Parlamentares"]["Parlamentar"]
    def cobre(m):
        return str(LEG) in (m["PrimeiraLegislaturaDoMandato"]["NumeroLegislatura"], m["SegundaLegislaturaDoMandato"]["NumeroLegislatura"])
    def titular_sem_exercicios(m):
        return GUARDADO and m["DescricaoParticipacao"] == "Titular" and cobre(m) and not lista((m.get("Exercicios") or {}).get("Exercicio"))
    if GUARDADO:
        # Quem renunciou nos últimos dias, já eleito para outro cargo, não chegou ao fim.
        # Antes da 50ª legislatura, o Senado não publica os exercícios de todos os titulares.
        hoje = {int(p["IdentificacaoParlamentar"]["CodigoParlamentar"]): {} for p in todos
                if any((e.get("DataFim") or "9999") >= FIM for m in lista(p["Mandatos"]["Mandato"]) for e in exercicios(m))
                or any(titular_sem_exercicios(m) for m in lista(p["Mandatos"]["Mandato"]))}
    else:
        atual = ler(f"{API}/senador/lista/atual.json")["ListaParlamentarEmExercicio"]["Parlamentares"]["Parlamentar"]
        hoje = {int(p["IdentificacaoParlamentar"]["CodigoParlamentar"]): p["IdentificacaoParlamentar"] for p in atual}
    if len(hoje) < 70:
        sys.exit("lista do Senado incompleta: nada foi alterado")
    por_codigo = {int(p["IdentificacaoParlamentar"]["CodigoParlamentar"]): p for p in todos}
    saida = {}
    for p in todos:
        i = p["IdentificacaoParlamentar"]
        cod = int(i["CodigoParlamentar"])
        ex, mandato = [], None
        for m in lista(p["Mandatos"]["Mandato"]):
            do_mandato = [e for e in lista((m.get("Exercicios") or {}).get("Exercicio"))
                          if e["DataInicio"] <= ATE and (e.get("DataFim") or "9999") >= INICIO]
            if do_mandato:
                ex += do_mandato
                mandato = m
            elif titular_sem_exercicios(m) and not mandato:
                mandato = m
        if not mandato:
            continue
        titular = mandato["DescricaoParticipacao"] == "Titular"
        email = (hoje.get(cod) or {}).get("EmailParlamentar")
        saida[cod] = {
            "id": cod, "nome": i["NomeParlamentar"], "partido": i.get("SiglaPartidoParlamentar") or "",
            "uf": i.get("UfParlamentar") or mandato["UfParlamentar"], "mulher": i.get("SexoParlamentar") == "Feminino",
            "no_cargo": cod in hoje,
            "mandato": [mandato["PrimeiraLegislaturaDoMandato"]["DataInicio"], mandato["SegundaLegislaturaDoMandato"]["DataFim"]],
            "suplente_de": None if titular else (mandato.get("Titular") or {}).get("NomeParlamentar"),
            "chapa": chapa_de(cod, i["NomeParlamentar"], mandato),
            "suplente": not titular, "dias": dias_no_cargo(ex),
            "desde": max(e["DataInicio"] for e in ex) if cod in hoje and ex else None,
            "email": email, "pagina": f"https://www25.senado.leg.br/web/senadores/senador/-/perfil/{cod}",
        }
        saida[cod]["saida"] = None if cod in hoje else saida_de(mandato)
        na_vaga = next((x for x in saida[cod]["chapa"] if x[1] in hoje), None)
        saida[cod]["na_vaga"] = na_vaga[1] if na_vaga else None
        id_titular = saida[cod]["chapa"][0][1]
        saida[cod]["titular_saiu"] = None if id_titular in hoje else saida_do_titular(id_titular, mandato["CodigoMandato"], por_codigo)
        if tel := [t["NumeroTelefone"] for t in lista(((hoje.get(cod) or {}).get("Telefones") or {}).get("Telefone"))
                   if t.get("IndicadorFax") != "Sim"]:
            saida[cod]["telefone"] = tel[0]
    return saida


def votacoes():
    todas, governo = [], {}
    for ano in YEARS:
        if f"{ano}-01-01" > ATE:
            break
        a, b = max(f"{ano}-01-01", INICIO), min(f"{ano}-12-31", FIM)
        todas += [v for v in lista(ler(f"{API}/votacao?dataInicio={a}&dataFim={b}")) if no_mandato(v["dataSessao"])]
        o = ler(f"{API}/plenario/votacao/orientacaoBancada/{a.replace('-', '')}/{b.replace('-', '')}.json")
        for v in lista(o.get("votacoes")):
            for x in lista(v.get("orientacoesLideranca")):
                if x["partido"] == "Governo" and v.get("sequencialVotacao"):
                    governo[v["sequencialVotacao"]] = {"SIM": "S", "NÃO": "N"}.get(x["voto"])
    todas.sort(key=lambda v: (v["dataSessao"], v["codigoSessaoVotacao"]), reverse=True)
    return todas, governo


def materias(cod):
    return cod, (lista(ler(f"{API}/processo?codigoParlamentarAutor={cod}")),
                 lista(ler(f"{API}/processo/relatoria?codigoParlamentar={cod}")))


def ficha(codigo):
    return f"https://www25.senado.leg.br/web/atividade/materias/-/materia/{codigo}" if codigo else None


def base(identificacao):
    """"PL 1/2025 (Substitutivo-CD)" é a volta da Câmara, e "(fase 2)" a outra parte: é o mesmo projeto."""
    return identificacao.split(" (")[0]


def projetos_de(nome, brutos):
    """Só o que foi apresentado no mandato; a volta da Câmara serve apenas para saber se virou lei."""
    saida, viraram = {}, {}
    for p in brutos:
        sigla = p["identificacao"].split()[0]
        if sigla in PROJETOS and no_mandato(p["dataApresentacao"]):
            norma = p.get("normaGerada") or ""
            norma = norma if norma.startswith(("Lei", "Emenda Constitucional")) else None
            if norma:
                viraram[base(p["identificacao"])] = norma
            if "(" in p["identificacao"]:
                continue
            saida[p["identificacao"]] = {
                "id": p["identificacao"], "url": ficha(p.get("codigoMateria")), "data": p["dataApresentacao"][:10],
                "ementa": limpo(p.get("ementa"), 300),
                "principal": norm(nome) in norm((p.get("autoria") or "").split("(")[0]),
                "lei": norma}
    for i, p in saida.items():
        p["lei"] = p["lei"] or viraram.get(i)
    return sorted(saida.values(), key=lambda p: p["data"], reverse=True)


def conta_projetos(projetos):
    """Projeto de lei e mudança na Constituição em separado: a segunda precisa de 27 assinaturas para começar."""
    pec = lambda x: x["id"].startswith("PEC")
    pls, pecs = [x for x in projetos if not pec(x)], [x for x in projetos if pec(x)]
    leis = [x for x in projetos if x["lei"]]
    return {"projetos": len(pls), "projetos_principal": sum(x["principal"] for x in pls),
            "pecs": len(pecs), "pecs_principal": sum(x["principal"] for x in pecs),
            "leis": len(leis), "leis_principal": sum(x["principal"] for x in leis), "leis_pecs": sum(pec(x) for x in leis)}


def relatorias_de(brutos):
    """Uma linha por projeto, com a designação mais recente."""
    saida = {}
    for r in sorted(brutos, key=lambda r: r["dataDesignacao"] or ""):
        if r["identificacaoProcesso"].split()[0] in RELATAVEIS and no_mandato(r["dataDesignacao"]):
            saida[base(r["identificacaoProcesso"])] = {
                "id": base(r["identificacaoProcesso"]), "url": ficha(r.get("codigoMateria")), "data": r["dataDesignacao"][:10],
                "onde": r.get("nomeColegiado") or "", "ementa": limpo(r.get("ementaProcesso"), 300)}
    return sorted(saida.values(), key=lambda r: r["data"], reverse=True)


def gastos():
    por = defaultdict(lambda: (Counter(), Counter()))
    ate = ""
    for ano in YEARS:
        if ano < CEAPS_DESDE:
            continue
        for x in lista(ler(f"{CEAPS}/{ano}")):
            if ano == ANO_INICIO and x["mes"] < 2 or ano == ANO_INICIO + 4 and x["mes"] > 1:
                continue
            tipo = x["tipoDespesa"] or ""
            nome = next((v for k, v in CATEGORIAS.items() if tipo.startswith(k)), limpo(tipo, 80) or "Sem tipo informado")
            por[x["codSenador"]][0][nome] += x["valorReembolsado"]
            por[x["codSenador"]][1][ano] += x["valorReembolsado"]
            ate = max(ate, f"{ano}-{x['mes']:02d}")
    return por, ate


def partido_no_mandato(cod):
    """A filiação publicada que alcança o mandato, ou vazio. A sigla na autoria dos projetos não serve: Mário Covas sai como MDB em 1991.
    As filiações vêm da mais nova para a mais antiga, e muitas trazem só o ano. Sem nenhuma data, só vale a primeira."""
    p = ler(f"{API}/senador/{cod}/filiacoes.json").get("FiliacaoParlamentar", {}).get("Parlamentar") or {}
    for i, f in enumerate(lista((p.get("Filiacoes") or {}).get("Filiacao"))):
        entrou = f.get("DataFiliacao") or f.get("AnoFiliacao") and f"{f['AnoFiliacao']}-01-01"
        saiu = f.get("DataDesfiliacao") or f.get("AnoDesfiliacao") and f"{f['AnoDesfiliacao']}-12-31"
        if (entrou or saiu or i == 0) and (entrou or "") <= ATE and (saiu or "9") >= INICIO:
            partido = f.get("Partido") or {}
            return partido.get("SiglaPartido") or partido.get("NomePartido") or ""
    return ""


def maioria_dos(vots):
    return maioria.igual_a_maioria((v["codigoSessaoVotacao"], x["codigoParlamentar"], x.get("siglaPartidoParlamentar"), CODIGOS.get(x["siglaVotoParlamentar"]))
                                   for v in vots if v["votacaoSecreta"] != "S" for x in v["votos"] or [])


def pct(a, b, minimo=MIN_VOTOS):
    return round(100 * a / b, 1) if b >= minimo else None


def main():
    minimo = json.loads((DATA / "meta.json").read_text())["dias_minimos"]
    with ThreadPoolExecutor(3) as ex:
        fp, fv, fg = ex.submit(pessoas), ex.submit(votacoes), ex.submit(gastos)
        gente, (vots, governo), (cota, cota_ate) = fp.result(), fv.result(), fg.result()
    if not gente or not vots:
        sys.exit("Senado sem pessoas ou sem votações: nada foi alterado")
    with ThreadPoolExecutor(8) as ex:
        brutos = dict(ex.map(materias, gente))

    abertas = [v for v in vots if v["votacaoSecreta"] != "S"]
    conta, seq, novos = defaultdict(Counter), defaultdict(lambda: ["."] * len(abertas)), Counter()
    onde = {v["codigoSessaoVotacao"]: i for i, v in enumerate(abertas)}
    saida_vots = []
    for v in vots:
        i = onde.get(v["codigoSessaoVotacao"])
        placar = Counter()
        for x in v["votos"] or []:
            c = CODIGOS.get(x["siglaVotoParlamentar"], ".")
            if c == "." and x["siglaVotoParlamentar"] != "NA":
                novos[x["siglaVotoParlamentar"]] += 1
            placar[c] += 1
            conta[x["codigoParlamentar"]][c] += 1
            if i is not None:
                seq[x["codigoParlamentar"]][i] = c
        if i is not None:
            saida_vots.append({
                "id": v["identificacao"], "url": ficha(v.get("codigoMateria")), "data": v["dataSessao"][:10],
                "o_que": limpo(v["descricaoVotacao"], 260), "ementa": limpo(v["ementa"], 300),
                "aprovada": {"A": True, "R": False}.get(v["resultadoVotacao"]),
                "placar": [placar["S"], placar["N"], placar["A"]], "gov": governo.get(v.get("sequencialVotacao"))})
    com_a_maioria = maioria_dos(vots)
    if novos:
        print("códigos de voto sem tradução:", dict(novos))

    if GUARDADO:  # a lista do Senado traz o partido de hoje; vale o da última votação do mandato
        do_voto = {}
        for v in reversed(vots):
            for x in v["votos"] or []:
                if (x.get("siglaPartidoParlamentar") or "") not in SEM_SIGLA:
                    do_voto[x["codigoParlamentar"]] = x["siglaPartidoParlamentar"]
        for cod, p in gente.items():
            p["partido"] = do_voto.get(cod) or partido_no_mandato(cod)
        print("sem partido na fonte:", [p["nome"] for p in gente.values() if not p["partido"]])

    # Em mandatos antigos o Senado quase não anotou quem faltou: sem isso, todos teriam votado em tudo.
    tem_faltas = sum(c[k] for c in conta.values() for k in "PMF") >= 0.01 * sum(c[k] for c in conta.values() for k in VOTOU)
    tem_relatorias = sum(len(relatorias_de(b[1])) for b in brutos.values()) >= len(gente)
    fichas = {}
    for cod, p in gente.items():
        c, votos = conta[cod], "".join(seq[cod])
        projetos, relatorias = projetos_de(p["nome"], brutos[cod][0]), relatorias_de(brutos[cod][1])
        # Licença e presidência da sessão (que não vota) ficam fora da conta.
        contam = sum(n for k, n in c.items() if k in VOTOU + "PMF")
        com_gov = [(a, v["gov"]) for a, v in zip(votos, saida_vots) if v["gov"] and a in "SN"]
        por_tipo, por_ano = cota.get(cod, (Counter(), Counter()))
        p["m"] = {
            "votou_pct": pct(sum(c[k] for k in VOTOU), contam) if tem_faltas else None, "governo_pct": pct(sum(a == g for a, g in com_gov), len(com_gov)),
            **maioria.medida(com_a_maioria, cod),
            **conta_projetos(projetos),
            "relatorias": len(relatorias) if tem_relatorias else None,
            "cota_mensal": round(sum(por_ano.values()) / (p["dias"] / 30.44)) if p["dias"] >= 90 and ANO_INICIO >= CEAPS_DESDE else None}  # sem todos os anos, a média sairia menor
        fichas[cod] = {**p, "votos": votos, "votacoes": {
            "votou": sum(c[k] for k in VOTOU), "presente": c["P"], "atividade": c["M"], "licenca": c["L"], "faltou": c["F"], "presidiu": c["X"]},
            "projetos": projetos, "relatorias": relatorias,
            "gastos": [[k, round(v)] for k, v in por_tipo.most_common()], "gastos_ano": [[a, round(por_ano[a])] for a in sorted(por_ano)]}

    # A lista de 1991 a 1995 traz quem morreu ou saiu antes. Sem datas, sem projetos e com no máximo um voto
    # (há voto anotado para quem já tinha morrido), nada mostra que a pessoa exerceu o mandato.
    ausentes = [] if not GUARDADO else [cod for cod, p in gente.items() if not p["dias"] and not fichas[cod]["projetos"] and not fichas[cod]["relatorias"] and sum(conta[cod].values()) <= 1]
    if ausentes:
        print("fora da lista, sem sinal de exercício:", [gente[cod]["nome"] for cod in ausentes])
    for cod in ausentes:
        del gente[cod], fichas[cod]

    base = [p["m"] for p in gente.values() if p["dias"] >= minimo or p["no_cargo"] and not p["dias"]] or [p["m"] for p in gente.values()]
    comum = {k: round(median(x), 1) for k in base[0] if k != "n_maioria_partido" and (x := [m[k] for m in base if m[k] is not None])}
    cobertura = {
        "votos": "completo" if vots else "nao_publicado",
        "gastos": "completo" if ANO_INICIO >= CEAPS_DESDE else "parcial" if YEARS[-1] >= CEAPS_DESDE and bool(cota_ate) else "nao_publicado",
        "projetos": "completo" if any(f["projetos"] for f in fichas.values()) else "nao_publicado",
        "relatorias": "completo" if tem_relatorias else "nao_publicado",
        "ausencias": "completo" if tem_faltas else "nao_publicado",
        "exercicio": "completo" if all(p["dias"] for p in gente.values()) else "parcial",
    }
    meta = {"gerado_em": HOJE.isoformat(), "legislatura": LEG, "votacoes": len(vots), "abertas": len(abertas),
            "cota_ate": cota_ate, "cobertura": cobertura, "comum": comum}

    (OUT / "senadores").mkdir(parents=True, exist_ok=True)
    def grava(nome, dado):
        (OUT / nome).write_text(json.dumps(dado, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    for cod, f in fichas.items():
        grava(f"senadores/{cod}.json", f)
    for antigo in (OUT / "senadores").glob("*.json"):
        if int(antigo.stem) not in fichas:
            antigo.unlink()
    curtos = ("id", "nome", "partido", "uf", "mulher", "no_cargo", "suplente", "suplente_de", "saida", "na_vaga", "dias", "m")
    grava("senadores.json", [{k: p[k] for k in curtos} for p in sorted(gente.values(), key=lambda p: norm(p["nome"]))])
    grava("votacoes.json", saida_vots)
    grava("meta.json", meta)
    print(f"senado: {len(gente)} pessoas, {sum(p['no_cargo'] for p in gente.values())} no cargo,"
          f" {len(abertas)} votações abertas de {len(vots)}; o comum: {comum}")


if __name__ == "__main__":
    if len(sys.argv) > 1 and int(sys.argv[1]) != LEG:
        usar_mandato(int(sys.argv[1]))
    main()
