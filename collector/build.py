"""Processa os dados brutos e gera os JSON consumidos pelo site (data/web)."""
import csv, io, json, re, shutil, zipfile, statistics, gc
from collections import defaultdict, Counter
from datetime import date
from pathlib import Path

import maioria
import materias
import painel
import relatorias
import teto
import votos_antigos
from exercicio import Janela, condicao, faixas_fora, mudou_no_recesso, periodos
from legislatura import ANO_INICIO, DADOS, GUARDADA, LEG, OUT, RAW, INICIO as INICIO_LEG, FIM as FIM_LEG, YEARS

# --- classificação de proposições -------------------------------------------------
LEGISLATIVA = {"PL", "PLP", "PEC", "PDL", "PDC", "PRC", "PLN", "PLV"}
VIRAM_LEI = LEGISLATIVA - {"PRC", "PDL", "PDC"}
FISCALIZACAO = {"RIC", "PFC", "REL"}
TIPO_GRUPO = {**{t: "legislativa" for t in LEGISLATIVA}, **{t: "fiscalizacao" for t in FISCALIZACAO},
              "INC": "indicacao", "REQ": "requerimento", "PRL": "parecer"}
PESO = {"PL", "PLP", "PEC"}  # "projetos de peso" para a métrica principal
ALIAS_BANCADA = {"PODEMOS": "PODE", "REPUBLICAN": "REPUBLICANOS", "SOLIDARIED": "SOLIDARIEDADE", "CIDADAN": "CIDADANIA", "PR": "PL", "PATRI": "PATRIOTA"}
MIN_ALINHAMENTO_PARTIDO = 20  # com menos votações orientadas, um único voto vira "100%"
MIN_EVENTOS = 10  # abaixo disso, participação e presença em % não dizem nada
MIN_NA_LISTA = 51  # a sessão só abre com um décimo dos 513 deputados: lista menor não está completa
MIN_DIAS_POR_ANO = 90  # idem para o ritmo anual de projetos
MIN_DIAS_POR_MES = 90  # idem para a cota média mensal: em poucas semanas, os gastos de instalação viram "média"
VOTO_COD = {"Sim": "S", "Não": "N", "Abstenção": "A", "Obstrução": "O", "Artigo 17": "P"}


# CPF (pontuado ou não) que alguns fornecedores trazem junto ao nome; CNPJ (14 dígitos) não casa
CPF_RE = re.compile(r"(?<!\d)\d{3}[.\s]?\d{3}[.\s]?\d{3}[-\s]?\d{2}(?!\d)")


def mascara_cpf(texto):
    return CPF_RE.sub("***", texto)


def load(name):
    if not (RAW / name).exists():  # ano novo ainda sem arquivo (fetch.py garante o resto)
        return []
    with open(RAW / name, encoding="utf-8") as f:
        return json.load(f)["dados"]


def dep_id(uri):
    return int(uri.rstrip("/").split("/")[-1]) if uri and "/deputados/" in uri else None


def to_date(s):
    return date.fromisoformat(s[:10])


def median(xs):
    xs = [x for x in xs if x is not None]
    return round(statistics.median(xs), 2) if xs else None


# Mandatos antes deste ficam em data/{n}/, mas fora do seletor até conferirmos cada um na tela.
PRIMEIRO_NO_SITE = 49


def guardados():
    """Mandatos guardados que o site já sabe mostrar."""
    return sorted(int(p.parent.name) for p in DADOS.glob("*/meta.json")
                  if p.parent.name.isdigit() and int(p.parent.name) >= PRIMEIRO_NO_SITE)


def listar_guardados():
    """Põe no seletor do site os mandatos que têm dados em data/{n}/."""
    meta = json.loads((DADOS / "meta.json").read_text(encoding="utf-8"))
    meta["anteriores"] = guardados()
    (DADOS / "meta.json").write_text(json.dumps(meta, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")


def arquivar(out=OUT, leg=LEG):
    """Na virada, guarda em data/{n}/ a legislatura que sai, antes de ela ser sobrescrita."""
    meta = out / "meta.json"
    if not meta.exists():
        return
    antiga = json.loads(meta.read_text(encoding="utf-8"))["legislatura"]
    destino = out / str(antiga)
    if antiga == leg or destino.exists():
        return
    tmp = out / f"{antiga}.tmp"  # só vira arquivo depois de copiado por inteiro
    shutil.rmtree(tmp, ignore_errors=True)
    # Na raiz, pasta com número é outra legislatura já guardada; o contato é de quem está no cargo hoje.
    shutil.copytree(out, tmp, ignore=lambda pasta, nomes: [
        n for n in nomes if Path(pasta) == out and (n.isdigit() or n.endswith(".tmp") or n == "gabinete.json")])
    tmp.rename(destino)
    print("legislatura arquivada:", antiga)


def rubricas_invertidas(linhas):
    """Tipos de gasto da cota em que o próprio documento veio com o sinal trocado (Correios, desde 12/2026).

    Devolução não passa do que foi pago. Se, entre os fornecedores com documento negativo, a soma negativa do
    ano é maior que a positiva, aquilo é gasto, não crédito.
    """
    somas = defaultdict(lambda: [0.0, 0.0])  # (tipo, fornecedor) -> [positivos, negativos]
    for r in linhas:
        try:
            v = float(r["vlrDocumento"] or 0)
        except ValueError:
            continue
        somas[r["txtDescricao"], r["txtFornecedor"]][v < 0] += abs(v)
    tipos = defaultdict(lambda: [0.0, 0.0])
    for (tipo, _), (pos, neg) in somas.items():
        if neg:
            tipos[tipo][0] += pos
            tipos[tipo][1] += neg
    return {t for t, (pos, neg) in tipos.items() if neg > pos}


def main():
    OUT.mkdir(parents=True, exist_ok=True)
    if not GUARDADA:
        arquivar()
    (OUT / "deputados").mkdir(exist_ok=True)

    deps = {d["id"]: d for d in load("deputados.json")}
    print("deputados:", len(deps))

    # --- votações do plenário ------------------------------------------------------
    vot = {}  # idVotacao -> dict
    for y in YEARS:
        for v in load(f"votacoes-{y}.json"):
            if v.get("siglaOrgao") != "PLEN" or not INICIO_LEG <= v["data"][:10] <= FIM_LEG:
                continue
            apr = v.get("ultimaApresentacaoProposicao") or {}
            vot[v["id"]] = {
                "id": v["id"], "data": v["data"], "descricao": (v.get("descricao") or "")[:400],
                "aprovacao": v.get("aprovacao"), "idProposicao": apr.get("idProposicao") or None,
                "objeto": (apr.get("descricao") or "")[:300],
            }
    print("votações PLEN:", len(vot))

    orient_gov, orient_party = {}, defaultdict(dict)
    for y in YEARS:
        for o in load(f"votacoesOrientacoes-{y}.json"):
            if o["idVotacao"] not in vot or o["orientacao"] not in ("Sim", "Não"):
                continue
            b = o["siglaBancada"].upper()
            if b in ("GOVERNO", "GOV."):  # "GOV." em 2019
                orient_gov[o["idVotacao"]] = o["orientacao"]
            elif b.startswith("FDR "):
                # Federação ("Fdr PT-PCdoB-PV") orienta por todos; a do próprio partido tem prioridade.
                for sigla in b[4:].split("-"):
                    orient_party[o["idVotacao"]].setdefault(ALIAS_BANCADA.get(sigla, sigla), o["orientacao"])
            else:
                orient_party[o["idVotacao"]][ALIAS_BANCADA.get(b, b)] = o["orientacao"]

    # --- votos ---------------------------------------------------------------------
    votos = defaultdict(dict)  # dep -> {idVotacao: cod}
    partido_no_voto = defaultdict(dict)  # quem troca de partido segue a orientação do partido da época
    for y in YEARS:
        for r in load(f"votacoesVotos-{y}.json"):
            vid = r["idVotacao"]
            if vid not in vot:
                continue
            did = int(r["deputado_"]["id"])
            if did in deps and r["voto"] in VOTO_COD:
                votos[did][vid] = VOTO_COD[r["voto"]]
                sigla = (r["deputado_"].get("siglaPartido") or "").upper()
                partido_no_voto[did][vid] = ALIAS_BANCADA.get(sigla, sigla)
        gc.collect()
    antigas = votos_antigos.novas_do_mandato(deps, vot, votos)
    for v in antigas:  # o que só o serviço antigo da Câmara tem
        vid = v["id"]
        vot[vid] = {"id": vid, "data": v["data"], "descricao": v["descricao"][:400], "aprovacao": v["aprovacao"],
                    "idProposicao": v["idProposicao"], "objeto": v["objeto"][:300], "nome": v["nome"], "placar": v["placar"]}
        for did, cod in v["por_id"].items():
            votos[did][vid] = cod
            partido_no_voto[did][vid] = ALIAS_BANCADA.get(v["partidos"][did], v["partidos"][did])
        for bancada, o in v["orientacoes"].items():
            if o not in ("Sim", "Não"):
                continue
            b = bancada.upper()
            if b in ("GOVERNO", "GOV."):
                orient_gov[vid] = o
            else:  # bloco: "PFL/PST/PL"
                for sigla in b.replace("REPR.", "").split("/"):
                    orient_party[vid].setdefault(ALIAS_BANCADA.get(sigla.strip(), sigla.strip()), o)
    for did, d in deps.items():  # mandato antigo: a lista às vezes não diz o partido, mas o voto diz
        if not d.get("siglaPartido") and partido_no_voto[did]:
            d["siglaPartido"] = partido_no_voto[did][max(partido_no_voto[did], key=lambda v: vot[v]["data"])]
    com_a_maioria = maioria.igual_a_maioria((v, did, partido_no_voto[did].get(v), c) for did, m in votos.items() for v, c in m.items())
    vot_ids_com_voto = {vid for m in votos.values() for vid in m}
    vot = {k: v for k, v in vot.items() if k in vot_ids_com_voto}
    ordenadas = sorted(vot.values(), key=lambda v: (v["data"], v["id"]))
    vidx = {v["id"]: i for i, v in enumerate(ordenadas)}
    print("votações nominais com votos:", len(ordenadas))

    # --- eventos e presença --------------------------------------------------------
    plen = {}  # idEvento -> data
    for y in YEARS:
        for e in load(f"eventos-{y}.json"):
            if (e.get("descricaoTipo") or "").startswith("Sessão Deliberativa") and INICIO_LEG <= e["dataHoraInicio"][:10] <= FIM_LEG:
                plen[e["id"]] = e["dataHoraInicio"][:10]
    pres_plen = defaultdict(set)
    na_lista = Counter()  # idEvento -> nomes na lista de presença, de qualquer deputado
    pres_datas = defaultdict(list)
    for y in YEARS:
        for p in load(f"eventosPresencaDeputados-{y}.json"):
            did = p["idDeputado"]
            if p["idEvento"] in plen:
                na_lista[p["idEvento"]] += 1
            if did not in deps or not INICIO_LEG <= p["dataHoraInicio"][:10] <= FIM_LEG:
                continue
            d = p["dataHoraInicio"][:10]
            pres_datas[did].append(d)
            if p["idEvento"] in plen:
                pres_plen[did].add(p["idEvento"])
        gc.collect()
    # Sessão cancelada, do Congresso (vetos) ou ainda sem lista publicada: ninguém tem presença, e não é falta.
    sem_lista = [e for e in plen if na_lista[e] < MIN_NA_LISTA]
    for e in sem_lista:
        del plen[e]
    print(f"sessões do Plenário: {len(plen)} com lista de presença, {len(sem_lista)} sem lista, fora da conta")

    # --- cota parlamentar ----------------------------------------------------------
    cota_cat = defaultdict(lambda: defaultdict(float))
    cota_mes = defaultdict(lambda: defaultdict(float))
    cota_forn = defaultdict(lambda: defaultdict(float))
    for y in YEARS:
        if not (RAW / f"cota-{y}.csv.zip").exists():
            continue
        with zipfile.ZipFile(RAW / f"cota-{y}.csv.zip") as z:
            nm = z.namelist()[0]
            with z.open(nm) as arq:
                invertidas = rubricas_invertidas(csv.DictReader(io.TextIOWrapper(arq, encoding="utf-8-sig"), delimiter=";"))
            rd = csv.DictReader(io.TextIOWrapper(z.open(nm), encoding="utf-8-sig"), delimiter=";")
            for r in rd:
                try:
                    did = int(r["ideCadastro"])
                except ValueError:
                    continue
                if did not in deps:
                    continue
                # codLegislatura é o último mandato da pessoa, não o do gasto: em mandato guardado vale o mês.
                if GUARDADA:
                    if not INICIO_LEG[:7] <= f'{r["numAno"]}-{int(r["numMes"]):02d}' <= FIM_LEG[:7]:
                        continue
                elif r["codLegislatura"] != str(LEG):
                    continue
                try:
                    v = float(r["vlrLiquido"] or 0)
                except ValueError:
                    continue
                # Há gasto publicado com o líquido negativo: quase todos até 2018 e, depois, o complemento do
                # auxílio-moradia (subcota 40). Crédito de verdade (passagem devolvida) tem o documento negativo.
                if v < 0 and (float(r["vlrDocumento"] or 0) > 0 or r["txtDescricao"] in invertidas):
                    v = -v
                ym = f'{r["numAno"]}-{int(r["numMes"]):02d}'
                cota_cat[did][r["txtDescricao"].strip().capitalize()] += v
                cota_mes[did][ym] += v
                if r["txtFornecedor"] and r["numSubCota"] != "40":  # o "fornecedor" do complemento é a própria rubrica
                    cota_forn[did][mascara_cpf(r["txtFornecedor"].strip())] += v

    # --- proposições ---------------------------------------------------------------
    autoria = defaultdict(dict)  # prop_id -> {dep_id: ordem}
    for y in YEARS:
        for a in load(f"proposicoesAutores-{y}.json"):
            did = dep_id(a["uriAutor"]) if a.get("tipoAutor") == "Deputado(a)" else None
            if did and did in deps:
                autoria[a["idProposicao"]][did] = a.get("ordemAssinatura") == "1"
        gc.collect()
    temas_por_prop = defaultdict(set)
    for y in YEARS:
        for t in load(f"proposicoesTemas-{y}.json"):
            pid = int(t["uriProposicao"].rstrip("/").split("/")[-1])
            if pid in autoria:
                temas_por_prop[pid].add(t["tema"])

    props = defaultdict(list)  # dep -> lista completa de proposições
    nome_prop = {}  # id -> "PL 1/2024" para títulos das votações
    for y in YEARS:
        for p in load(f"proposicoes-{y}.json"):
            nome_prop[p["id"]] = f'{p["siglaTipo"]} {p["numero"]}/{p["ano"]}'
            if p["id"] not in autoria or not INICIO_LEG <= p["dataApresentacao"][:10] <= FIM_LEG:
                continue
            st = p.get("ultimoStatus") or {}
            sit = st.get("descricaoSituacao") or st.get("descricaoTramitacao") or ""
            rec = {
                "id": p["id"], "tipo": p["siglaTipo"], "numero": p["numero"], "ano": p["ano"],
                "ementa": (p.get("ementa") or "")[:500], "data": p["dataApresentacao"][:10],
                "situacao": sit,
                # Resolução da Câmara e decreto legislativo também viram "norma jurídica", mas não são lei.
                "lei": p["siglaTipo"] in VIRAM_LEI and "Transformado em Norma Jurídica" in sit,
                "url": p.get("urlInteiroTeor") or "",
                "temas": sorted(temas_por_prop.get(p["id"], [])),
            }
            for did, principal in autoria[p["id"]].items():
                props[did].append({**rec, "principal": principal})
        gc.collect()

    # --- janela de atividade e métricas --------------------------------------------
    hoje = date.today()
    index, medidas = [], {}
    # "Exercício completo" é 1 ano; no começo da legislatura, metade do tempo decorrido.
    dias_minimos = min(365, (hoje - to_date(INICIO_LEG)).days // 2)
    min_ano, min_mes = min(MIN_DIAS_POR_ANO, dias_minimos), min(MIN_DIAS_POR_MES, dias_minimos)
    historicos = load("historicos.json")
    # Até onde os dados vão: quem segue no cargo é contado até aqui.
    ultima = FIM_LEG if GUARDADA else max([v["data"][:10] for v in ordenadas] + [max(x) for x in pres_datas.values()] + [INICIO_LEG])
    # Até 2002 a Câmara não publica entradas e saídas: sem saber quem estava no cargo em cada dia,
    # nada de participação, de projetos por ano nem de aviso de pouco tempo no mandato.
    tem_historico = sum(1 for h in historicos.values() if any(periodos(h, LEG))) > len(historicos) / 2
    fora = 0  # votos em dia que o histórico não dá como exercício
    for did, d in deps.items():
        datas = [x for x in pres_datas.get(did, []) + [vot[v]["data"][:10] for v in votos.get(did, {}) if v in vot]
                 if x >= INICIO_LEG]
        exercicios, licencas = periodos(historicos.get(str(did), []), LEG)
        if not exercicios and not licencas and datas:  # histórico vazio: vale a atividade registrada
            exercicios = [[min(datas), max(datas)]]
        janela = Janela(exercicios, INICIO_LEG, ultima, set(datas))
        ini, fim, dias = janela.inicio, janela.fim, janela.dias
        if not tem_historico:  # os dias ficam como estimativa interna; a data de entrada e a de saída, ninguém publicou
            ini = fim = None
        anos = dias / 365

        # participação em votações nominais do plenário
        meus_votos = votos.get(did, {})
        em_janela = [v["id"] for v in ordenadas if v["data"][:10] in janela]
        n_votou = sum(1 for v in em_janela if v in meus_votos)
        fora += len(meus_votos) - n_votou
        part_votos = round(100 * n_votou / len(em_janela), 1) if tem_historico and len(em_janela) >= MIN_EVENTOS else None

        # presença em sessões deliberativas do plenário
        sess_janela = [e for e, dt in plen.items() if dt in janela]
        presentes = len(pres_plen[did] & set(sess_janela))
        pres_plen_pct = round(100 * presentes / len(sess_janela), 1) if tem_historico and len(sess_janela) >= MIN_EVENTOS else None

        # alinhamento
        def alinhamento(orient_fn):
            tot = ig = 0
            for vid, cod in meus_votos.items():
                o = orient_fn(vid)
                if o and cod in ("S", "N"):
                    tot += 1
                    ig += (cod == "S") == (o == "Sim")
            return (round(100 * ig / tot, 1) if tot else None), tot
        al_gov, n_gov = alinhamento(lambda vid: orient_gov.get(vid))
        al_par, n_par = alinhamento(lambda vid: orient_party.get(vid, {}).get(partido_no_voto[did].get(vid)))
        if n_par < MIN_ALINHAMENTO_PARTIDO:
            al_par = None
        if n_gov < MIN_ALINHAMENTO_PARTIDO:
            al_gov = None

        # proposições
        lista = props.get(did, [])
        por_grupo = Counter(TIPO_GRUPO.get(p["tipo"], "outros") for p in lista)
        peso = [p for p in lista if p["tipo"] in PESO]
        peso_princ = [p for p in peso if p["principal"]]
        leis = [p for p in lista if p["lei"]]
        leis_princ = sum(1 for p in leis if p["principal"])
        no_cargo = lambda ps: sum(1 for p in ps if any(i <= p["data"] <= f for i, f in janela.periodos))
        por_ano = lambda ps: round(no_cargo(ps) / anos, 2) if tem_historico and dias >= min_ano else None
        temas = Counter(t for p in lista if p["tipo"] in LEGISLATIVA for t in p["temas"])

        # cota
        tem_cota_todos = YEARS[0] >= 2008
        tem_cota_algum = YEARS[-1] >= 2008 and bool(cota_mes)
        total_cota = round(sum(cota_mes[did].values()), 2) if tem_cota_algum else None
        # soma do último ano do mandato em andamento, sem contar o janeiro final; sem nenhum mês no ano, fica sem valor
        ano_cota = min(YEARS[-1], ANO_INICIO + 3)
        do_ano = [v for ym, v in cota_mes[did].items() if ym.startswith(f"{ano_cota}-")] if tem_cota_algum and not GUARDADA else []
        cota_ano = round(sum(do_ano), 2) if do_ano else None
        meses = janela.meses()
        cota_em_exercicio = sum(v for ym, v in cota_mes[did].items() if ym in meses)
        cota_mensal = round(cota_em_exercicio / max(1, round(dias / 30.4)), 2) if tem_cota_todos and dias >= min_mes else None
        # quanto usou do limite do estado nos mesmos dias (compara estados diferentes)
        lim = teto.limite(d.get("siglaUf"), janela.periodos) if tem_cota_todos and dias >= min_mes else None
        cota_teto_pct = round(100 * cota_em_exercicio / lim, 1) if lim else None

        aviso = []
        if tem_historico and dias and dias < dias_minimos:
            aviso.append("Pouco tempo em exercício (licença, suplência ou mandato parcial).")
        if tem_historico and ini and ini > f"{INICIO_LEG[:4]}-03-15":
            aviso.append(f"Começou a exercer o mandato em {to_date(ini):%d/%m/%Y}, depois do início da legislatura.")

        m = {
            "inicio": ini, "fim": fim, "dias": dias,
            "votacoes_janela": len(em_janela), "votos": n_votou, "presidiu": sum(meus_votos.get(v) == "P" for v in em_janela), "participacao_votos": part_votos,
            "sessoes_plenario": len(sess_janela), "presencas_plenario": presentes, "presenca_plenario": pres_plen_pct,
            "alinhamento_governo": al_gov, "n_alinhamento_governo": n_gov,
            "alinhamento_partido": al_par, "n_alinhamento_partido": n_par,
            **maioria.medida(com_a_maioria, did),
            "proposicoes_total": len(lista), "por_grupo": dict(por_grupo),
            "projetos_peso": len(peso), "projetos_peso_autor_principal": len(peso_princ),
            "leis": len(leis), "leis_principal": leis_princ, "leis_coautor": len(leis) - leis_princ,
            "projetos_peso_por_ano": por_ano(peso), "projetos_principal_por_ano": por_ano(peso_princ),
            "licencas": licencas,
            "cota_total": total_cota, "cota_mensal": cota_mensal, "cota_teto_pct": cota_teto_pct,
            "cota_ano": cota_ano, "cota_ano_de": ano_cota if cota_ano is not None else None,
            "avisos": aviso,
        }
        medidas[did] = m

        resumo = {k: d.get(k) for k in ("id", "nome", "siglaPartido", "siglaUf", "urlFoto", "email")}
        resumo["m"] = m
        situacao = condicao(historicos.get(str(did), []), LEG)
        if tem_historico and not GUARDADA and any(periodos(historicos.get(str(did), []), LEG)):
            situacao |= mudou_no_recesso(situacao, fim, ultima)
        resumo.update(situacao)
        index.append(resumo)

        # detalhe do deputado
        cats = sorted(cota_cat[did].items(), key=lambda kv: -kv[1])
        detalhe = {
            **{k: d.get(k) for k in ("id", "nome", "siglaPartido", "siglaUf", "urlFoto", "email")},
            "m": m, **situacao,
            "temas": temas.most_common(8),
            "proposicoes": sorted([p for p in lista if TIPO_GRUPO.get(p["tipo"]) in ("legislativa", "fiscalizacao")],
                                  key=lambda p: p["data"], reverse=True),
            "votos": sorted([[vidx[v], c] for v, c in meus_votos.items()]),
            "fora": faixas_fora(janela, [v["data"] for v in ordenadas], {vidx[v] for v in meus_votos}) if tem_historico else None,
            "cota_categorias": [[k, round(v, 2)] for k, v in cats],
            "cota_mensal_serie": sorted([[k, round(v, 2)] for k, v in cota_mes[did].items()]),
            "cota_fornecedores": [[k, round(v, 2)] for k, v in sorted(cota_forn[did].items(), key=lambda kv: -kv[1])[:8]],
            "pagina_camara": f"https://www.camara.leg.br/deputados/{did}",
        }
        with open(OUT / "deputados" / f"{did}.json", "w", encoding="utf-8") as f:
            json.dump(detalhe, f, ensure_ascii=False, separators=(",", ":"))

    print("votos fora do exercício registrado:", fora)

    # --- medianas (apenas quem tem exercício de ao menos dias_minimos) ---------------------------
    base = [m for m in medidas.values() if m["dias"] >= dias_minimos]
    campos = ["participacao_votos", "presenca_plenario", "alinhamento_governo", "alinhamento_partido", "maioria_partido",
              "projetos_peso", "projetos_peso_autor_principal", "projetos_peso_por_ano", "projetos_principal_por_ano", "leis", "leis_principal", "leis_coautor", "proposicoes_total", "cota_total", "cota_mensal", "cota_teto_pct"]
    medianas = {c: median([m[c] for m in base]) for c in campos}
    medianas["n_deputados_base"] = len(base)

    # --- votações (título legível) -------------------------------------------------
    votacoes_out = []
    for v in ordenadas:
        pid = v["idProposicao"]
        root_pid = int(v["id"].split("-")[0]) if v["id"].split("-")[0].isdigit() else None
        prop_label = None
        for cand_pid in (pid, root_pid):
            if cand_pid and nome_prop.get(cand_pid) and not nome_prop[cand_pid].endswith("/0"):
                prop_label = nome_prop[cand_pid]
                pid = cand_pid
                break
        prop_label = prop_label or v.get("nome")
        votacoes_out.append({
            "id": v["id"], "data": v["data"], "descricao": v["descricao"], "aprovacao": v["aprovacao"],
            "prop": prop_label, "idProp": pid or root_pid, "gov": orient_gov.get(v["id"]),
            **({"antiga": 1, "placar": v["placar"]} if "nome" in v else {}),
        })

    # --- matriz de afinidade (pautas curadas + votos de todos os 648 deputados) ----
    PAUTAS = [
        # --- Nível 1: Rápido (5 pautas essenciais) ---
        {"idVotacao": "2196833-326", "cod": "PEC 45/2019", "tema": "Economia", "eixo": "econ",
         "titulo": "Reforma tributária do consumo",
         "resumo": "Unifica cinco impostos sobre produtos e serviços (PIS, Cofins, IPI, ICMS e ISS) em dois novos tributos do tipo IVA (CBS federal e IBS estadual/municipal).",
         "contexto": "O Brasil tinha um dos sistemas de impostos sobre consumo mais complexos do mundo, onde empresas pagavam imposto em cascata e estados disputavam fábricas dando descontos fiscais (a chamada 'guerra fiscal'). A proposta troca 5 tributos por um modelo usado na maioria dos países desenvolvidos, cobrado no destino da compra e com devolução (cashback) para famílias de baixa renda.",
         "arg_sim": "Simplifica drasticamente a vida de quem produz, acaba com o imposto em cascata, reduz a guerra fiscal entre estados e zera a cesta básica nacional.",
         "arg_nao": "Críticos temem aumento da alíquota padrão para o setor de serviços, perda de autonomia tributária de estados e municípios e concentração de poder no conselho gestor."},

        {"idVotacao": "2357053-47", "cod": "PLP 93/2023", "tema": "Economia", "eixo": "econ",
         "titulo": "Novo arcabouço fiscal",
         "resumo": "Substitui o antigo Teto de Gastos por uma regra que permite às despesas do governo crescerem até 70% do aumento da arrecadação, atrelada a metas de contas públicas.",
         "contexto": "Desde 2016 valia o Teto de Gastos, que congelava a despesa federal corrigida apenas pela inflação. O novo arcabouço cria uma faixa flexível: o gasto público pode subir acima da inflação (entre 0,6% e 2,5% ao ano), desde que a arrecadação também cresça e o governo cumpra metas para zerar o déficit das contas públicas.",
         "arg_sim": "Combina previsibilidade para controlar a dívida pública com espaço no orçamento para investimentos em saúde, educação, obras e reajuste real do salário mínimo.",
         "arg_nao": "À direita, criticou-se que a regra depende demais de aumento de impostos para fechar a conta; à esquerda (como o PSOL), criticou-se que ainda impõe travas rígidas ao gasto social."},

        {"idVotacao": "345311-270", "cod": "PL 490/2007", "tema": "Direitos e Meio Ambiente", "eixo": "cost",
         "titulo": "Marco temporal para terras indígenas",
         "resumo": "Estabelece que só podem ser demarcadas como terras indígenas as áreas que já estavam ocupadas ou disputadas judicialmente pelos povos em 5 de outubro de 1988.",
         "contexto": "A data de 5 de outubro de 1988 é o dia em que a atual Constituição brasileira foi promulgada. O projeto transforma em lei a tese do 'marco temporal' (que o STF havia julgado inconstitucional) e flexibiliza regras sobre obras estratégicas e atividades econômicas nessas áreas.",
         "arg_sim": "Traz segurança jurídica ao agronegócio e a pequenos produtores rurais com títulos antigos de terra, evitando desapropriações imprevisíveis décadas depois.",
         "arg_nao": "Ignora que muitas comunidades indígenas foram expulsas à força antes de 1988 (inclusive durante a ditadura), inviabiliza demarcações e ameaça a preservação ambiental."},

        {"idVotacao": "2439779-55", "cod": "PL 1958/2021", "tema": "Direitos e Sociedade", "eixo": "cost",
         "titulo": "Cotas de 30% em concursos públicos federais",
         "resumo": "Renova a lei de ação afirmativa no serviço público federal, amplia a reserva de vagas de 20% para 30% e inclui indígenas e quilombolas junto a pessoas pretas e pardas.",
         "contexto": "A lei original de cotas em concursos federais (de 2014) tinha validade de 10 anos e venceria em 2024. Embora negros representem cerca de 56% da população brasileira, ainda ocupam parcela muito menor das carreiras de elite e chefia do Estado.",
         "arg_sim": "Corrige desigualdades históricas de acesso às carreiras públicas mais disputadas e torna a administração federal mais representativa da população brasileira.",
         "arg_nao": "Opositores defendem que concursos públicos devem selecionar exclusivamente pela nota da prova (critério estrito de mérito individual) ou apenas por renda familiar, não por raça."},

        {"idVotacao": "2358548-89", "cod": "PL 2162/2023", "tema": "Instituições e Justiça", "eixo": "cost",
         "titulo": "Anistia e revisão de penas das manifestações pós-2022",
         "resumo": "Trata da concessão de anistia ou redução de penas aos envolvidos nos atos e acampamentos políticos ocorridos após o segundo turno das eleições de 2022, incluindo o 8 de janeiro.",
         "contexto": "Após as eleições presidenciais de 2022, bloqueios e acampamentos culminaram na invasão e depredação das sedes dos Três Poderes em Brasília em 8 de janeiro de 2023, levando a centenas de condenações criminais pelo Supremo Tribunal Federal.",
         "arg_sim": "Defensores argumentam que houve penas excessivas e julgamentos sem individualização adequada para manifestantes comuns que não lideraram nem planejaram violência.",
         "arg_nao": "Críticos afirmam que perdoar ataques às sedes dos Três Poderes incentiva novas tentativas contra a democracia e enfraquece a punição a crimes contra o Estado Democrático de Direito."},

        # --- Nível 2: Médio (+7 = 12 pautas) ---
        {"idVotacao": "2383287-43", "cod": "PL 4173/2023", "tema": "Economia", "eixo": "econ",
         "titulo": "Tributação de super-ricos (offshores e fundos exclusivos)",
         "resumo": "Cobra Imposto de Renda anual sobre rendimentos de fundos exclusivos (de altíssima renda) no Brasil e investimentos mantidos em empresas offshore no exterior.",
         "contexto": "Enquanto fundos de investimento comuns pagam Imposto de Renda duas vezes por ano (o chamado 'come-cotas'), fundos exclusivos (que exigem milhões de reais para entrada) e empresas abertas em paraísos fiscais só pagavam imposto quando o dinheiro era resgatado, adiando a cobrança por décadas.",
         "arg_sim": "Promove justiça tributária ao fechar brechas usadas apenas pelo topo da pirâmide financeira, aproximando a regra da que já vale para o investidor comum.",
         "arg_nao": "Críticos apontam que o aumento de tributação sobre grandes patrimônios pode estimular a fuga de capitais e mudança de domicílio fiscal de investidores para fora do país."},

        {"idVotacao": "2409076-34", "cod": "PLP 243/2023", "tema": "Educação e Social", "eixo": "econ",
         "titulo": "Poupança de incentivo ao ensino médio (Pé-de-Meia)",
         "resumo": "Viabiliza o fundo que paga incentivos mensais e um bônus anual em poupança para estudantes de baixa renda da rede pública que mantiverem frequência e concluírem o ensino médio.",
         "contexto": "O ensino médio concentra a maior taxa de abandono escolar no Brasil, frequentemente porque jovens de famílias pobres precisam largar a escola aos 15 ou 16 anos para trabalhar em bicos e ajudar em casa.",
         "arg_sim": "Ataca diretamente a evasão escolar por necessidade financeira, premiando frequência e conclusão com dinheiro que o jovem só saca integralmente ao se formar.",
         "arg_nao": "Críticos questionaram a criação de um fundo fora do fluxo normal do orçamento federal (contabilidade fiscal) e defenderam priorizar investimentos diretos na qualidade das escolas."},

        {"idVotacao": "2349493-82", "cod": "PL 709/2023", "tema": "Campo e Propriedade", "eixo": "cost",
         "titulo": "Sanções a ocupantes e invasores de propriedades",
         "resumo": "Proíbe que pessoas envolvidas em ocupação ou invasão de propriedades rurais e urbanas recebam benefícios sociais (como Bolsa Família), crédito público ou assumam cargos públicos.",
         "contexto": "O projeto surgiu após a CPI do MST na Câmara, buscando criar punições administrativas imediatas (corte de programas sociais e exclusão do programa de reforma agrária por até 8 anos) sem depender apenas de condenação criminal final.",
         "arg_sim": "Desestimula invasões de terras produtivas e imóveis urbanos, protegendo o direito constitucional de propriedade com consequências rápidas.",
         "arg_nao": "Críticos alertam que o texto criminaliza movimentos sociais de luta por terra e moradia e pune famílias vulneráveis cortando auxílios básicos de sobrevivência."},

        {"idVotacao": "1548579-126", "cod": "PL 182/2024", "tema": "Meio Ambiente", "eixo": "econ",
         "titulo": "Regulação do mercado brasileiro de carbono",
         "resumo": "Cria o mercado regulado de carbono no Brasil: grandes indústrias poluidoras ganham um teto de emissões e precisam comprar créditos de quem polui menos ou preserva florestas.",
         "contexto": "União Europeia, China e diversos países já cobram pelas emissões de gases do efeito estufa e começam a sobretaxar produtos importados de países sem controle climático. O agronegócio primário ficou de fora das obrigações, mas pode vender créditos.",
         "arg_sim": "Premia financeiramente quem preserva e descarboniza, atrai investimentos verdes para o Brasil e protege exportadores brasileiros de barreiras ambientais externas.",
         "arg_nao": "À direita, temeu-se aumento de custos regulatórios e burocracia para a indústria; à esquerda ambiental, criticou-se a isenção dada às emissões diretas do agronegócio."},

        {"idVotacao": "2351284-38", "cod": "PL 1112/2023", "tema": "Segurança Pública", "eixo": "cost",
         "titulo": "Cumprimento de 80% da pena em crimes hediondos",
         "resumo": "Eleva para 80% o tempo mínimo de cumprimento da pena em regime fechado antes que condenados por homicídio, estupro, latrocínio e outros crimes hediondos possam progredir de regime.",
         "contexto": "Pela legislação penal brasileira anterior (Pacote Anticrime de 2019), a progressão para o semiaberto em crimes hediondos variava de 40% a 70% da pena conforme reincidência e resultado morte. O projeto endurece para um patamar único de 80%.",
         "arg_sim": "Combate a sensação de impunidade, mantendo criminosos de alta periculosidade presos por quase toda a condenação determinada pela Justiça.",
         "arg_nao": "Especialistas em execução penal apontam que tirar a perspectiva gradual de progressão agrava a superlotação carcerária, fortalece facções nos presídios e não reduz a criminalidade."},

        {"idVotacao": "2299903-53", "cod": "PL 3268/2021", "tema": "Direitos e Cultura", "eixo": "cost",
         "titulo": "Feriado nacional do Dia da Consciência Negra",
         "resumo": "Transforma o dia 20 de novembro (data de memória de Zumbi dos Palmares e da Consciência Negra) em feriado nacional em todos os estados e municípios.",
         "contexto": "Antes desta lei, o dia 20 de novembro só era feriado em cerca de 1.200 municípios e 6 estados brasileiros que haviam aprovado leis locais, enquanto no restante do país era dia útil comum.",
         "arg_sim": "Reconhece oficialmente em todo o país a história, a cultura afro-brasileira e o combate ao racismo como marco fundador da identidade nacional.",
         "arg_nao": "Entidades empresariais e parlamentares contrários argumentaram que o Brasil já possui muitos feriados nacionais, gerando perda de produtividade e custos extras para o comércio e a indústria."},

        {"idVotacao": "2270800-135", "cod": "PEC 3/2021", "tema": "Instituições e Política", "eixo": "cost",
         "titulo": "Ampliação das prerrogativas e imunidade parlamentar",
         "resumo": "Restringe hipóteses de prisão em flagrante, busca e apreensão e afastamento cautelar de deputados e senadores pelo Judiciário sem aval da própria Casa legislativa.",
         "contexto": "A Constituição já prevê imunidade por opiniões, palavras e votos, mas decisões recentes do STF envolvendo prisões e operações policiais contra parlamentares abriram forte tensão entre o Congresso e o Supremo.",
         "arg_sim": "Protege a independência do Poder Legislativo e o mandato conferido pelo voto popular contra eventuais excessos ou pressões de juízes sobre parlamentares.",
         "arg_nao": "Críticos chamam a medida de 'blindagem corporativa', alegando que dificulta investigações de corrupção e crimes comuns cometidos por políticos."},

        # --- Nível 3: Completo (+13 = 25 pautas) ---
        {"idVotacao": "2355135-49", "cod": "PDL 98/2023", "tema": "Infraestrutura", "eixo": "econ",
         "titulo": "Derrubada dos decretos federais do Marco do Saneamento",
         "resumo": "Anula trechos de decretos do governo Lula que davam novo prazo para estatais estaduais de água e esgoto manterem contratos sem licitação.",
         "contexto": "Quase metade da população brasileira ainda não tem coleta e tratamento adequado de esgoto. O Marco do Saneamento de 2020 exigiu licitações abertas à iniciativa privada e metas de universalização até 2033, limitando contratos diretos com estatais.",
         "arg_sim": "Preserva as regras do Marco de 2020 para atrair bilhões em investimentos privados competitivos e acelerar o acesso a água tratada e esgoto.",
         "arg_nao": "Defensores dos decretos afirmavam que estatais garantem subsídio cruzado para cidades pobres e deficitárias que empresas privadas não têm interesse em atender."},

        {"idVotacao": "2351179-51", "cod": "PL 1085/2023", "tema": "Trabalho e Direitos", "eixo": "econ",
         "titulo": "Igualdade salarial entre mulheres e homens",
         "resumo": "Endurece a fiscalização para garantir salário igual na mesma função, aumenta multas para discriminação e obriga empresas com 100+ funcionários a publicar relatórios salariais.",
         "contexto": "Embora a CLT já proibisse diferença salarial por sexo, pesquisas do IBGE mostravam mulheres ganhando em média cerca de 20% menos que homens em ocupações equivalentes, muitas vezes por falta de transparência nas folhas corporativas.",
         "arg_sim": "Cria mecanismos reais de transparência e punição financeira para tirar do papel o princípio de salário igual para trabalho de igual valor.",
         "arg_nao": "Críticos alegaram excesso de burocracia trabalhista, exposição de dados sensíveis das empresas e risco de desestimular a contratação de mulheres por receio de autuações."},

        {"idVotacao": "2376169-62", "cod": "PL 3780/2023", "tema": "Segurança Pública", "eixo": "cost",
         "titulo": "Aumento de penas para furto, roubo e receptação",
         "resumo": "Eleva penas mínimas no Código Penal para furtos e roubos (especialmente de celulares, cabos de energia e cargas) e endurece contra receptadores que revendem itens roubados.",
         "contexto": "Penas mínimas abaixo de 4 anos frequentemente resultam em penas alternativas ou liberdade rápida na audiência de custódia. Ao subir a pena mínima e punir mais severamente o receptador, o projeto busca interromper a cadeia econômica do roubo urbano.",
         "arg_sim": "Dificulta que ladrões reincidentes e receptadores profissionais saiam rapidamente pela porta da frente após a prisão, atacando a epidemia de roubos de celular.",
         "arg_nao": "Críticos argumentam que apenas subir penas de crimes patrimoniais sem inteligência policial superlota cadeias com pequenos furtos sem desmantelar grandes quadrilhas."},

        {"idVotacao": "2167882-83", "cod": "PL 9543/2018", "tema": "Social e Infraestrutura", "eixo": "econ",
         "titulo": "Criação da Tarifa Social Nacional de Água e Esgoto",
         "resumo": "Garante desconto obrigatório de ao menos 50% na primeira faixa de consumo da conta de água e esgoto para famílias de baixa renda do CadÚnico ou BPC.",
         "contexto": "Ao contrário da conta de luz (que já tinha Tarifa Social nacional há anos), descontos na água dependiam da boa vontade de cada agência municipal ou estadual, deixando milhões de famílias vulneráveis de fora.",
         "arg_sim": "Assegura acesso mínimo a água potável e higiene para famílias extremamente pobres com uma regra nacional uniforme.",
         "arg_nao": "Parlamentares contrários alertaram que o custo do desconto acaba repassado como aumento na conta de água dos demais consumidores residenciais e comerciais."},

        {"idVotacao": "2400758-62", "cod": "PLP 233/2023", "tema": "Economia", "eixo": "econ",
         "titulo": "Retorno do seguro obrigatório de veículos (SPVAT)",
         "resumo": "Recriava a cobrança anual obrigatória para todos os donos de carros e motos (antigo DPVAT), operada pela Caixa, para indenizar vítimas de acidentes de trânsito.",
         "contexto": "O antigo DPVAT deixou de ser cobrado em 2020, e em 2023 o fundo acumulado para pagar indenizações por invalidez, morte e despesas médicas de acidentes de trânsito esgotou seus recursos.",
         "arg_sim": "Garante amparo mínimo a centenas de milhares de vítimas de trânsito (especialmente motociclistas e pedestres sem seguro privado) e ajuda a custear o SUS.",
         "arg_nao": "Opositores criticaram a volta de mais uma cobrança obrigatória anual sobre motoristas e lembraram escândalos históricos de fraudes na gestão do antigo DPVAT."},

        {"idVotacao": "2352476-149", "cod": "PEC 9/2023", "tema": "Instituições e Política", "eixo": "cost",
         "titulo": "Anistia a multas eleitorais de partidos políticos",
         "resumo": "Perdoa multas e sanções de partidos políticos que deixaram de cumprir as cotas mínimas de repasse de verbas para candidaturas de mulheres e pessoas negras em eleições passadas.",
         "contexto": "A Justiça Eleitoral exige que os partidos distribuam o fundo eleitoral proporcionalmente às candidaturas femininas e negras. Diversas siglas descumpriram a regra e acumulavam centenas de milhões de reais em devoluções e multas, mas a PEC troca a multa por reinvestimento futuro.",
         "arg_sim": "Evita a inviabilização financeira dos diretórios partidários e permite quitar o passivo aplicando valores nas próximas eleições com regras mais claras.",
         "arg_nao": "Críticos apontam que é a terceira autoanistia seguida aprovada pelos próprios partidos, esvaziando na prática a punição para quem descumpre cotas de mulheres e negros."},

        {"idVotacao": "2473375-59", "cod": "PL 4614/2024", "tema": "Economia", "eixo": "econ",
         "titulo": "Pacote de contenção de gastos obrigatórios e BPC",
         "resumo": "Limita o ganho real anual do salário mínimo ao teto de 2,5% do arcabouço fiscal e torna mais rigorosos o cadastro biométrico e os critérios de renda do BPC.",
         "contexto": "Enviado pelo Ministério da Fazenda no fim de 2024 diante da alta do dólar e dos juros, o pacote buscou frear o crescimento acelerado das despesas obrigatórias da União para abrir espaço fiscal.",
         "arg_sim": "Ajuda a equilibrar as contas públicas, reduz pressões sobre inflação e juros e combate fraudes cadastrais sem cortar benefícios de quem realmente tem direito.",
         "arg_nao": "À esquerda, criticou-se a trava no salário mínimo e barreiras no BPC para idosos e pessoas com deficiência; à direita, considerou-se o corte tímido e insuficiente."},

        {"idVotacao": "2515648-44", "cod": "PDL 214/2025", "tema": "Economia", "eixo": "econ",
         "titulo": "Derrubada do decreto de aumento do IOF",
         "resumo": "Cancela o decreto do Poder Executivo que havia elevado alíquotas do IOF (Imposto sobre Operações Financeiras) sobre crédito de empresas, câmbio e previdência privada.",
         "contexto": "O IOF é um imposto que o Presidente pode alterar por decreto sem esperar lei do Congresso, mas sua função original é regular o mercado financeiro, não apenas fechar buraco de arrecadação.",
         "arg_sim": "Impede aumento imediato do custo do crédito para empresas e famílias sem debate legislativo, freando o apetite arrecadatório do governo.",
         "arg_nao": "Governistas alertaram que derrubar a receita obriga o bloqueio (contingenciamento) de bilhões em verbas de ministérios, obras e programas públicos."},

        {"idVotacao": "2413257-116", "cod": "PL 6020/2023", "tema": "Direitos e Segurança", "eixo": "cost",
         "titulo": "Endurecimento contra quebra de medida protetiva",
         "resumo": "Estabelece na Lei Maria da Penha que o agressor que se aproxima da vítima comete crime de descumprimento de medida protetiva mesmo que alegue consentimento dela.",
         "contexto": "Em diversos processos judiciais, agressores escapavam de punição alegando que a própria mulher havia permitido uma conversa ou reaproximação, situação muitas vezes marcada por dependência emocional, medo ou coação.",
         "arg_sim": "Fecha uma brecha jurídica perigosa: enquanto a ordem do juiz estiver ativa, cabe somente à Justiça revogá-la, reduzindo o risco de feminicídio.",
         "arg_nao": "Críticos pontuaram que criminalizar automaticamente o contato quando houve convite comprovado da própria mulher pode gerar distorções penais e tirar a autonomia adulta da vítima."},

        {"idVotacao": "2398530-73", "cod": "PL 5122/2023", "tema": "Campo e Economia", "eixo": "econ",
         "titulo": "Renegociação e descontos em dívidas de crédito rural",
         "resumo": "Autoriza descontos (rebates), prorrogação de prazos e renegociação de dívidas de crédito rural para produtores atingidos por secas severas, enchentes e quebras de safra.",
         "contexto": "Eventos climáticos extremos afetaram safras em várias regiões do país, levando produtores rurais à inadimplência bancária. O projeto amplia condições especiais de quitação com impacto nos fundos públicos e bancos oficiais.",
         "arg_sim": "Evita a falência de agricultores e pecuaristas atingidos por desastres climáticos fora de seu controle, protegendo a produção nacional de alimentos.",
         "arg_nao": "A equipe econômica votou contra apontando alto custo bilionário para o Tesouro Nacional e risco moral de perdoar dívidas recorrentemente com dinheiro público."},

        {"idVotacao": "2579832-62", "cod": "PL 5582/2025", "tema": "Segurança Pública", "eixo": "cost",
         "titulo": "Marco Legal de Combate ao Crime Organizado",
         "resumo": "Aumenta penas para lideranças de facções e milícias, acelera o confisco de bens e empresas de fachada e endurece o regime disciplinar em presídios.",
         "contexto": "Com a expansão nacional de facções criminosas para lavagem de dinheiro em setores formais da economia e domínio territorial armado, o texto atualiza a Lei das Organizações Criminosas.",
         "arg_sim": "Asfixia o braço financeiro das facções e isola lideranças criminosas com instrumentos mais rápidos de bloqueio patrimonial e penas mais duras.",
         "arg_nao": "Parlamentares contrários apontaram dispositivos amplos demais que poderiam reduzir garantias de defesa, atingir terceiros ou sobrepor competências federais e estaduais."},

        {"idVotacao": "2351506-122", "cod": "PEC 5/2023", "tema": "Religião e Impostos", "eixo": "cost",
         "titulo": "Ampliação da imunidade tributária de entidades religiosas",
         "resumo": "Estende a imunidade de impostos das igrejas e templos de qualquer culto também para a compra de bens e contratação de serviços ligados às suas atividades e obras sociais.",
         "contexto": "A Constituição de 1988 já proíbe cobrar impostos sobre o prédio, a renda e os dízimos de templos de qualquer religião, mas as entidades ainda pagavam tributos embutidos na compra de equipamentos, veículos, contas e serviços para suas creches e ações assistenciais.",
         "arg_sim": "Fortalece o trabalho social, filantrópico e comunitário feito por instituições religiosas de todas as crenças onde o Estado muitas vezes não chega.",
         "arg_nao": "Críticos alertam para a perda de arrecadação pública e o risco de dificultar a fiscalização contra desvios comerciais e lavagem de dinheiro usando CNPJ religioso."},

        {"idVotacao": "2562481-46", "cod": "PL 4675/2025", "tema": "Tecnologia e Economia", "eixo": "econ",
         "titulo": "Regulação concorrencial de grandes plataformas digitais",
         "resumo": "Permite ao Cade classificar gigantes de tecnologia (big techs) como 'relevância sistêmica' e proibir práticas anticompetitivas como favorecer os próprios produtos nas buscas e lojas de apps.",
         "contexto": "Inspirado no Digital Markets Act (DMA) europeu, o projeto foca exclusivamente em concorrência econômica (não em moderação de conteúdo): evita que plataformas dominantes esmaguem pequenas empresas brasileiras cobrando taxas abusivas ou escondendo concorrentes.",
         "arg_sim": "Protege startups, lojistas, criadores e consumidores brasileiros contra o abuso de monopólio de poucas plataformas globais.",
         "arg_nao": "Opositores argumentam que regras preventivas rígidas podem travar a inovação tecnológica, encarecer serviços digitais gratuitos e afastar investimentos das empresas de tecnologia."},

        # --- Acrescentadas para o teste completo ---
        {"idVotacao": "2647154-30", "cod": "MPV 1393/2026", "tema": "Economia", "eixo": "econ",
         "titulo": "Nova rodada do Desenrola para renegociar dívidas",
         "resumo": "Permite que a União compre, com desconto de pelo menos 90%, dívidas atrasadas de até R$ 10 mil de pessoas físicas e microempreendedores individuais, com limite de R$ 15 bilhões. O mesmo texto trata de outros temas, como o Minha Casa, Minha Vida e o Auxílio Gás.",
         "contexto": "O programa Desenrola foi criado por lei em 2023. A medida provisória abre uma nova modalidade, que vale até junho de 2028.",
         "arg_sim": "Limpar dívidas antigas com grande desconto devolve crédito a famílias e pequenos negócios que não conseguiriam pagar sozinhos.",
         "arg_nao": "Usar recursos públicos para comprar dívidas privadas pesa nas contas e pode estimular que outros deixem de pagar em dia."},

        {"idVotacao": "2662639-49", "cod": "PL 6155/2026", "tema": "Tecnologia e Economia", "eixo": "econ",
         "titulo": "Cobrança de 5% sobre grandes empresas digitais",
         "resumo": "Cria uma contribuição de 5% sobre receitas de publicidade, intermediação e uso de dados de empresas digitais de grande porte. O texto também muda outras regras de impostos.",
         "contexto": "Só paga quem fatura ao menos 750 milhões de euros no mundo e R$ 100 milhões com usuários no Brasil. Serviços financeiros, de telecomunicações e jornalismo ficam de fora.",
         "arg_sim": "Empresas digitais gigantes ganham muito com usuários brasileiros e devem contribuir para custear a proteção de crianças e de dados.",
         "arg_nao": "A cobrança pode ser repassada a anunciantes e consumidores, encarecendo serviços digitais usados por milhões de pessoas e empresas."},

        {"idVotacao": "2394518-60", "cod": "PL 4887/2023", "tema": "Direitos e Sociedade", "eixo": "cost",
         "titulo": "Protocolo contra o racismo em escolas e universidades",
         "resumo": "Escolas e universidades, públicas e privadas, teriam que seguir um protocolo de acolhimento às vítimas e resposta a casos de racismo. Instituições privadas que descumprirem podem receber advertência ou multa.",
         "contexto": "O protocolo prevê um profissional responsável em cada instituição, comunicação do caso em até 24 horas e registro policial quando houver crime.",
         "arg_sim": "Um procedimento claro evita que casos de racismo sejam ignorados e garante proteção rápida à vítima em qualquer instituição.",
         "arg_nao": "Um protocolo único com multas cria novas obrigações e custos para instituições que já respondem às leis contra o racismo."},

        {"idVotacao": "264726-144", "cod": "PL 4149/2004", "tema": "Segurança Pública", "eixo": "cost",
         "titulo": "Penas maiores para armas de uso proibido",
         "resumo": "Aumenta de 4 a 12 anos para 6 a 12 anos a pena de posse ou porte de arma de uso proibido. Também eleva a pena do disparo e do comércio ilegal quando envolvem essas armas.",
         "contexto": "O texto passa a definir em lei o que é arma de uso proibido: as listadas em tratados assinados pelo Brasil, as disfarçadas de objetos e a munição incendiária ou química.",
         "arg_sim": "Penas mais duras para armas de alto poder destrutivo atingem o crime organizado e protegem a população e os policiais.",
         "arg_nao": "Aumentar penas não impede que armas ilegais circulem e tende a lotar prisões sem melhorar a investigação e a fiscalização."},

        {"idVotacao": "2364109-35", "cod": "PL 2720/2023", "tema": "Instituições e Justiça", "eixo": "cost",
         "titulo": "Crime de negar conta ou crédito a políticos e investigados",
         "resumo": "Torna crime, com pena de 2 a 4 anos, negar conta, crédito ou outro serviço a alguém por ser pessoa politicamente exposta, investigada ou ré em processo.",
         "contexto": "Pessoa politicamente exposta inclui ocupantes de altos cargos, além de parentes e colaboradores próximos. Bancos teriam 5 dias úteis para justificar a recusa por escrito.",
         "arg_sim": "Ninguém deve perder acesso a banco ou crédito só pelo cargo que ocupa ou por um processo sem condenação definitiva.",
         "arg_nao": "Bancos precisam poder recusar clientes de maior risco, e a ameaça de prisão pode enfraquecer o combate à corrupção."},

        {"idVotacao": "2520670-52", "cod": "PLP 128/2025", "tema": "Economia", "eixo": "econ",
         "titulo": "Corte de 10% nos benefícios fiscais federais",
         "resumo": "Reduz em 10% vários incentivos fiscais federais, com exceções como a cesta básica. Também aumenta a tributação de fintechs e dos juros sobre capital próprio e muda regras das apostas.",
         "contexto": "Benefícios fiscais são descontos ou isenções de tributos dados a setores e empresas. O texto exige metas e prazo máximo de 5 anos para os novos.",
         "arg_sim": "Cortar parte das isenções e cobrar mais de alguns setores ajuda a equilibrar as contas e a rever privilégios.",
         "arg_nao": "Reduzir incentivos e elevar tributos aumenta a carga sobre empresas, o que pode encarecer produtos e frear empregos."},

        {"idVotacao": "2324721-94", "cod": "PL 1366/2022", "tema": "Meio Ambiente", "eixo": "cost",
         "titulo": "Plantio de florestas comerciais fora da lista de atividades poluidoras",
         "resumo": "Retira a silvicultura, como o plantio de eucalipto, da lista de atividades potencialmente poluidoras. Com isso, ela deixa de pagar a taxa ambiental do Ibama ligada à lista.",
         "contexto": "Estar na lista torna o licenciamento ambiental mais exigente e obriga ao pagamento da taxa de fiscalização.",
         "arg_sim": "Plantar árvores para uso comercial não deve ser tratado como atividade poluidora, e menos custos favorecem produção e empregos.",
         "arg_nao": "Grandes plantações de uma só espécie podem afetar o solo e a água e por isso precisam de controle ambiental rigoroso."},

        {"idVotacao": "2416804-43", "cod": "PL 2/2024", "tema": "Economia", "eixo": "econ",
         "titulo": "Desconto antecipado de imposto para compra de máquinas",
         "resumo": "Permite que empresas de setores escolhidos pelo governo abatam do lucro tributável o valor de máquinas novas em dois anos, metade em cada um.",
         "contexto": "Vale para máquinas compradas até o fim de 2025. A renúncia de arrecadação foi limitada a R$ 1,7 bilhão em 2024.",
         "arg_sim": "Antecipar o abatimento estimula empresas a trocar máquinas antigas, produzir mais e gerar empregos na indústria.",
         "arg_nao": "O governo abre mão de arrecadação no curto prazo para beneficiar empresas e setores que ele mesmo escolhe."},

        {"idVotacao": "2383019-54", "cod": "PLP 177/2023", "tema": "Instituições e Política", "eixo": "cost",
         "titulo": "Aumento do número de deputados federais de 513 para 531",
         "resumo": "Eleva o total de deputados federais de 513 para 531 a partir dos eleitos em 2026.",
         "contexto": "O texto cria regras para dividir as vagas entre os estados com base no censo e substitui a lei de 1993 sobre o tema.",
         "arg_sim": "Criar mais vagas ajusta a representação ao crescimento da população sem retirar cadeiras dos estados antes do próximo censo.",
         "arg_nao": "A divisão deveria ser ajustada dentro das 513 vagas atuais, sem criar novos cargos e novas despesas públicas."},

        {"idVotacao": "2453934-59", "cod": "PL 3224/2024", "tema": "Direitos e Sociedade", "eixo": "cost",
         "titulo": "Campanha e avisos sobre uso excessivo de telas",
         "resumo": "Cria uma campanha anual em abril sobre uso consciente da tecnologia. Anúncios de jogos, aplicativos e aparelhos com tela teriam que trazer classificação etária e alertas sobre excesso.",
         "contexto": "O texto muda o Código de Defesa do Consumidor e trata dos riscos do uso excessivo à saúde mental, física e emocional.",
         "arg_sim": "Alertas e campanhas ajudam famílias a proteger crianças e jovens dos danos do uso exagerado de telas.",
         "arg_nao": "Avisos obrigatórios têm pouco efeito no hábito das pessoas e criam mais uma exigência para empresas e anunciantes."},

        {"idVotacao": "2162802-89", "cod": "PL 9133/2017", "tema": "Educação e Social", "eixo": "cost",
         "titulo": "Punição para escolas que recusam matrícula sem justificativa",
         "resumo": "Instituições de ensino que recusarem matrícula sem justificativa podem receber advertência, ficar sem receber novos alunos ou ter a autorização suspensa.",
         "contexto": "O texto muda a Lei de Diretrizes e Bases da Educação e obriga a instituição a explicar por escrito o motivo da recusa.",
         "arg_sim": "Punições graduais evitam que alunos sejam barrados sem motivo, como em casos de deficiência ou discriminação.",
         "arg_nao": "O texto amplia o poder de punir escolas e pode gerar disputas sobre o que conta como recusa justificada."},

        {"idVotacao": "2157806-137", "cod": "PL 8889/2017", "tema": "Direitos e Cultura", "eixo": "econ",
         "titulo": "Cobrança e cota de conteúdo nacional no streaming",
         "resumo": "Serviços de streaming e de compartilhamento de vídeos passariam a pagar uma contribuição ao cinema nacional, de até 4% do faturamento. Os catálogos sob demanda teriam ao menos 10% de conteúdo brasileiro.",
         "contexto": "Empresas que faturam até R$ 4,8 milhões por ano ficam isentas, e parte da contribuição pode ser abatida com investimento em produções brasileiras.",
         "arg_sim": "Plataformas que lucram no Brasil devem ajudar a financiar a produção nacional e dar espaço a obras brasileiras.",
         "arg_nao": "A cobrança e a cota podem encarecer assinaturas e interferir no que cada serviço decide oferecer ao público."},

        {"idVotacao": "2471177-56", "cod": "PL 4497/2024", "tema": "Campo e Propriedade", "eixo": "cost",
         "titulo": "Regularização de imóveis rurais na faixa de fronteira",
         "resumo": "Facilita a confirmação de registros de terras na faixa de fronteira originados de títulos dados por estados, com prazo de 15 anos para o pedido. Áreas acima de 2.500 hectares dependem do Congresso.",
         "contexto": "Vale para registros feitos até outubro de 2015. O cadastro rural (CCIR) passa a servir como prova de que a terra cumpre sua função social.",
         "arg_sim": "Dá segurança a quem ocupa e produz há anos com título estadual, reduzindo a incerteza sobre a posse da terra.",
         "arg_nao": "Afrouxa o controle sobre terras de fronteira e pode confirmar registros irregulares em áreas disputadas ou de interesse público."},

        {"idVotacao": "2395883-53", "cod": "PL 4994/2023", "tema": "Infraestrutura", "eixo": "econ",
         "titulo": "Asfaltamento e manutenção da rodovia BR-319",
         "resumo": "Declara a BR-319, entre Rondônia e Amazonas, infraestrutura crítica e obriga o poder público a recuperar e manter o asfalto, com licenciamento simplificado para parte das obras.",
         "contexto": "O texto proíbe novas ligações laterais, salvo para propriedades legais, e permite usar doações destinadas à Amazônia na estrada.",
         "arg_sim": "A estrada reduz o isolamento de moradores do Amazonas e melhora o transporte de pessoas, remédios e mercadorias.",
         "arg_nao": "A obra com licenciamento simplificado pode abrir caminho para desmatamento e grilagem em uma área preservada da floresta."},

        {"idVotacao": "2541109-38", "cod": "PLP 163/2025", "tema": "Educação e Social", "eixo": "econ",
         "titulo": "Gastos temporários de saúde e educação fora do limite fiscal",
         "resumo": "Deixa fora do limite de gastos do arcabouço fiscal certas despesas temporárias com saúde e educação e as pagas com empréstimos internacionais.",
         "contexto": "O arcabouço fiscal limita quanto o governo pode gastar. As despesas temporárias de saúde e educação também saem das metas fiscais e não contam para o mínimo constitucional.",
         "arg_sim": "Permite investir mais em saúde e educação sem disputar espaço com outras despesas dentro do limite de gastos.",
         "arg_nao": "Cada exceção enfraquece o limite de gastos e pode aumentar a dívida pública que será paga no futuro."},

        {"idVotacao": "2482078-57", "cod": "PDL 3/2025", "tema": "Direitos e Sociedade", "eixo": "cost",
         "titulo": "Derrubada de norma sobre aborto legal em crianças vítimas de estupro",
         "resumo": "Votar Sim é derrubar a resolução do Conanda sobre o atendimento a crianças e adolescentes vítimas de violência sexual, incluindo o acesso ao aborto legal.",
         "contexto": "A resolução, de 2024, dispensava autorização dos pais ou da Justiça e boletim de ocorrência para o atendimento, sem fixar limite de semanas de gestação.",
         "arg_sim": "O conselho foi além do que a lei permite, afastou os pais da decisão e tratou de um tema que cabe ao Congresso.",
         "arg_nao": "A resolução apenas garante direitos já previstos em lei, e derrubá-la cria barreiras para meninas vítimas de estupro."},

        {"idVotacao": "2386051-93", "cod": "PL 4357/2023", "tema": "Campo e Propriedade", "eixo": "cost",
         "titulo": "Proteção de terras produtivas contra a reforma agrária",
         "resumo": "Só imóveis rurais improdutivos que não cumpram a função social poderiam ser desapropriados. Terra produtiva só perderia a proteção se descumprisse todas as exigências ao mesmo tempo.",
         "contexto": "Função social envolve uso adequado da terra, meio ambiente e trabalho. Pelo texto, infrações ambientais ou trabalhistas só contam após decisão judicial definitiva.",
         "arg_sim": "Quem produz na terra precisa de segurança para investir, sem risco de desapropriação por infrações ainda em disputa.",
         "arg_nao": "Produzir não deveria bastar para proteger a terra de quem desrespeita o meio ambiente ou os direitos dos trabalhadores."},

        {"idVotacao": "2233324-86", "cod": "PL 6366/2019", "tema": "Direitos e Sociedade", "eixo": "cost",
         "titulo": "Dia Marielle Franco para defensores de direitos humanos",
         "resumo": "Cria em 14 de março o Dia Marielle Franco, dedicado a quem defende os direitos humanos. A data não é feriado.",
         "contexto": "O nome homenageia Marielle Franco, e a data passa a ser chamada também de Dia Nacional das Defensoras e Defensores de Direitos Humanos.",
         "arg_sim": "A data mantém viva a memória de Marielle e chama atenção para os riscos enfrentados por quem defende direitos.",
         "arg_nao": "Uma data nacional não deveria levar o nome de uma figura identificada com um lado da política, o que divide a sociedade."},

        {"idVotacao": "2231632-97", "cod": "PL 6256/2019", "tema": "Instituições e Política", "eixo": "cost",
         "titulo": "Linguagem simples nos órgãos públicos, sem linguagem neutra",
         "resumo": "Obriga órgãos públicos a se comunicar de forma clara com a população. O texto proíbe novas formas de flexão de gênero e número, a chamada linguagem neutra.",
         "contexto": "Vale para União, estados e municípios. Cidades com menos de 50 mil habitantes ficam dispensadas se isso aumentar despesas.",
         "arg_sim": "Textos claros e na norma padrão ajudam o cidadão a entender seus direitos e a usar os serviços públicos.",
         "arg_nao": "Uma lei não deveria ditar formas de escrever nem impedir que órgãos usem linguagem neutra para incluir pessoas."},
    ]
    def dump(name, obj):
        with open(OUT / name, "w", encoding="utf-8") as f:
            json.dump(obj, f, ensure_ascii=False, separators=(",", ":"))

    # As pautas do teste são votações da 57ª: nas seguintes, o afinidade.json salvo
    # continua valendo (o site compara só com quem segue no mandato).
    if LEG == 57:
        for p in PAUTAS:
            v = vot[p["idVotacao"]]  # pelo ID: a posição na lista muda
            p["idx"] = vidx[v["id"]]
            root_pid = int(v["id"].split("-")[0]) if v["id"].split("-")[0].isdigit() else None
            # Nestas duas a votação aponta para o parecer, não para o projeto.
            projeto = {"PL 6366/2019": 2233324, "PL 6256/2019": 2231632}.get(p["cod"])
            p["idProp"] = projeto or v["idProposicao"] or root_pid
            p["data"] = v["data"]
            p["gov"] = orient_gov.get(v["id"])
            s = sum(1 for d_id in deps if votos[d_id].get(v["id"]) == "S")
            n = sum(1 for d_id in deps if votos[d_id].get(v["id"]) == "N")
            p["placar"] = [s, n]

        matriz_deps = []
        for d in sorted(index, key=lambda x: x["nome"]):
            did = d["id"]
            mv = votos.get(did, {})
            seq = "".join(mv.get(p["idVotacao"], ".") for p in PAUTAS)
            matriz_deps.append([did, seq])
        dump("afinidade.json", {"pautas": PAUTAS, "niveis": {"rapido": 12, "medio": 25, "completo": len(PAUTAS)}, "votos": matriz_deps})

    cobertura = {
        "votos": "nao_publicado" if not votacoes_out else "parcial" if len(votacoes_out) < 50 else "completo",
        # Antes de 2003 há só pedaços da lista de presença.
        "presenca": "nao_publicado" if not plen or not tem_historico else "completo",
        "exercicio": "completo" if tem_historico else "nao_publicado",
        "orientacoes": "nao_publicado" if not orient_gov else "parcial" if YEARS[0] < 1998 else "completo",
        "votacoes_antigas": len(antigas),
        "gastos": "completo" if YEARS[0] >= 2008 else "parcial" if YEARS[-1] >= 2008 and bool(cota_mes) else "nao_publicado",
        "projetos": "completo" if any(props.values()) else "nao_publicado",
    }
    dump("deputados.json", sorted(index, key=lambda x: x["nome"]))
    dump("medianas.json", medianas)
    dump("votacoes.json", votacoes_out)
    dump("meta.json", {"gerado_em": hoje.isoformat(), "legislatura": LEG, "anos": YEARS,
                       "inicio": INICIO_LEG, "dias_minimos": dias_minimos, "min_na_lista": MIN_NA_LISTA,
                       "votacoes": len(votacoes_out),
                       "cobertura": cobertura,
                       "anteriores": [] if GUARDADA else guardados(),
                       "fontes": "dadosabertos.camara.leg.br; camara.leg.br/cotas" + ("; camara.leg.br/SitCamaraWS" if antigas else "")})
    for antigo in (OUT / "deputados").glob("*.json"):  # quem saiu na virada
        if int(antigo.stem) not in deps:
            antigo.unlink()
    materias.gerar()
    if GUARDADA:  # o painel e as relatorias são só do mandato atual
        listar_guardados()
    else:
        painel.gerar()
        relatorias.gerar()
    print("ok:", len(index), "deputados;", "medianas:", medianas)


if __name__ == "__main__":
    main()
