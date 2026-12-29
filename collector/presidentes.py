"""Gera web/data/presidentes.json: o que cada presidente eleito fez no cargo e a economia do período.

{ano da eleição: {inicio, fim, ate, dias, mps, projetos, vetos, economia}}. Grupo sem fonte comparável fica null.
Fontes: Senado (medidas provisórias e vetos), Câmara (projetos do Poder Executivo) e Banco Central (IBGE e BC).
Cada ato vai para quem estava no cargo na data dele, nunca pelo ano do número: o PL 1/2023 é de 30/12/2022, e o
PL 11279/2019 entrou na Câmara em 03/01/2019 com mensagem assinada em 2018, pelo presidente anterior.

Refaz os dois últimos mandatos; `presidentes.py --tudo` refaz desde 1995. Falha da fonte não altera o arquivo.
"""
import json, sys, time, urllib.parse, urllib.request
from concurrent.futures import ThreadPoolExecutor
from datetime import date, timedelta

from legislatura import DADOS, HOJE

SENADO = "https://legis.senado.leg.br/dadosabertos"
CONGRESSO = "https://www.congressonacional.leg.br/dados/plenario/resultado/veto/materia"
CAMARA = "https://dadosabertos.camara.leg.br/api/v2/proposicoes"
BC = "https://api.bcb.gov.br/dados/serie/bcdata.sgs.{}/dados?formato=json"
SAIDA = DADOS / "presidentes.json"

# Dilma foi afastada em 12/05/2016. O que veio depois é do governo Temer, que não venceu eleição para presidente.
SAIU_ANTES = {2014: date(2016, 5, 11)}
MPS_DESDE = 2002    # eleição: até setembro de 2001 a MP era reeditada todo mês, e o número não se compara
VETOS_DESDE = 2002  # antes de 2001 o Senado quase não tem os vetos
DERRUBADOS_DESDE = 2014  # até 2013 o Congresso deixava centenas de vetos sem votar
VIROU_LEI = 1140
IPCA, PIB, DESEMPREGO, DIVIDA = 433, 7326, 24369, 13762


def posse(eleicao):  # a partir de 2027 a posse é em 5 de janeiro (Emenda Constitucional 111)
    return date(eleicao + 1, 1, 5 if eleicao >= 2026 else 1)


def periodo(eleicao):
    return posse(eleicao), SAIU_ANTES.get(eleicao) or posse(eleicao + 4) - timedelta(days=1)


def ler(url):
    pedido = urllib.request.Request(url, headers={"Accept": "application/json", "User-Agent": "Mozilla/5.0 republica-transparente/1.0"})
    for tentativa in range(5):
        try:
            with urllib.request.urlopen(pedido, timeout=60) as r:
                return json.load(r)
        except Exception as e:
            erro = e
            time.sleep(2 * (tentativa + 1))
    sys.exit(f"presidentes.json não foi alterado, a fonte falhou em {url}: {erro}")


def dia(texto):
    return date.fromisoformat(texto[:10])


# ---------- Atos: [(data, resultado)] ----------
def medidas_provisorias(ano):
    def resultado(x):
        sigla = x.get("siglaTipoDeliberacao") or ""
        if sigla.startswith("APROVAD"):
            return "aprovadas"
        if sigla in ("PERDA_EFICACIA", "SEM_EFICACIA") or "SEM EFIC" in (x.get("situacaoAtual") or ""):
            return "perderam"
        return "outras" if sigla else "analise"
    return [(dia(x["dataApresentacao"]), resultado(x)) for x in ler(f"{SENADO}/processo?sigla=MPV&ano={ano}")]


def derrubado(x):
    """True se o Congresso derrubou o veto, inteiro ou em parte; None enquanto não decide."""
    sigla = x.get("siglaTipoDeliberacao") or ""
    if sigla:
        return sigla.startswith("REJEITAD") or sigla == "MANTIDO_PARCIALMENTE"
    if "DELIBERADO" not in (x.get("situacaoAtual") or ""):
        return None
    # Votado há pouco: a lista ainda não diz o resultado, só a consulta de cada trecho.
    veto = ler(f"{CONGRESSO}/{x['codigoMateria']}")["ResultadoVetoMateriaCN"]["Veto"]
    trechos = (veto.get("Dispositivos") or {}).get("Dispositivo", [])
    situacoes = [t.get("Situacao") for t in (trechos if isinstance(trechos, list) else [trechos])]
    return "Rejeitado" in situacoes if any(s in ("Rejeitado", "Mantido") for s in situacoes) else None


def vetos(ano):
    """[(data, é total, derrubado)]. Data da assinatura quando existe: a mensagem chega ao Congresso dias depois."""
    lista = ler(f"{SENADO}/dados/ListaVetosAnoCN{ano}.json")["ListaVetosAnoCN"].get("Vetos", {}).get("Veto", [])
    datas, totais = {}, set()
    for v in lista if isinstance(lista, list) else [lista]:
        numero = f"VET {int(v['Materia']['Numero'])}/{ano}"
        if v["Total"] == "Sim":
            totais.add(numero)  # aqui a lei só nasce se o veto cair, bem depois: a data dela não serve
        elif assinada := (v["MateriaVetada"].get("NormaGerada") or {}).get("DataAssinatura"):
            datas[numero] = assinada
    return [(dia(datas.get(x["identificacao"]) or x["dataApresentacao"]), x["identificacao"] in totais, derrubado(x))
            for x in ler(f"{SENADO}/processo?sigla=VET&ano={ano}")]


def assinatura(id_, entrada):
    """No primeiro mês de um mandato, a mensagem com número do ano anterior é de quem saiu."""
    if entrada.month == 1 and entrada.year % 4 == 3:
        if any(r["siglaTipo"] == "MSC" and 0 < entrada.year - int(r["ano"]) < 2 for r in ler(f"{CAMARA}/{id_}/relacionadas")["dados"]):
            return date(entrada.year - 1, 12, 31)
    return entrada


def projetos(ano):
    achados = []
    for sigla in ("PL", "PLP", "PEC"):
        pagina = 1
        while True:
            filtro = urllib.parse.urlencode({"siglaTipo": sigla, "ano": ano, "autor": "Poder Executivo", "itens": 100, "pagina": pagina})
            lote = ler(f"{CAMARA}?{filtro}")["dados"]
            achados += [(x["id"], assinatura(x["id"], dia(x["dataApresentacao"]))) for x in lote]
            if len(lote) < 100:
                break
            pagina += 1
    return achados


def virou_lei(id_):
    return ler(f"{CAMARA}/{id_}")["dados"]["statusProposicao"].get("codSituacao") == VIROU_LEI


# ---------- Economia ----------
def serie(codigo):
    return {(int(x["data"][6:]), int(x["data"][3:5])): float(x["valor"]) for x in ler(BC.format(codigo))}


def composto(taxas, por_ano):
    fator = 1
    for t in taxas:
        fator *= 1 + t / 100
    return round(100 * (fator ** (por_ano / len(taxas)) - 1), 1)


def economia(inicio, fim, series):
    # Mês da posse até o último mês inteiro no cargo.
    ultimo = (fim + timedelta(days=1)).replace(day=1) - timedelta(days=1)
    ultimo = (ultimo.year, ultimo.month)
    saida = {}
    meses = sorted(m for m in series[IPCA] if (inicio.year, 1) <= m <= ultimo)
    if meses:
        saida["inflacao"] = {"ano": composto([series[IPCA][m] for m in meses], 12), "ate": "%d-%02d" % meses[-1]}
    anos = [a for a, _ in sorted(series[PIB]) if inicio.year <= a <= ultimo[0] and (a, 12) <= ultimo]
    if anos:
        saida["pib"] = {"ano": composto([series[PIB][(a, 1)] for a in anos], 1), "anos": [anos[0], anos[-1]]}
    # Começo: o mês antes da posse, que é o que a pessoa recebeu.
    antes = (inicio.year - 1, 12)
    for nome, codigo in (("desemprego", DESEMPREGO), ("divida", DIVIDA)):
        depois = [m for m in sorted(series[codigo]) if antes < m <= ultimo]
        if antes in series[codigo] and depois:
            saida[nome] = [[round(series[codigo][m], 1), "%d-%02d" % m] for m in (antes, depois[-1])]
    return saida or None


def main():
    eleicoes = [a for a in range(1994, HOJE.year + 1, 4) if posse(a) <= HOJE]
    antigo = json.loads(SAIDA.read_text())["mandatos"] if SAIDA.exists() and "--tudo" not in sys.argv else {}
    refazer = [a for a in eleicoes if a in eleicoes[-2:] or str(a) not in antigo]
    anos = sorted({n for a in refazer for n in range(a + 1, min(a + 6, HOJE.year + 1))})

    with ThreadPoolExecutor(6) as ex:
        series = dict(zip((IPCA, PIB, DESEMPREGO, DIVIDA), ex.map(serie, (IPCA, PIB, DESEMPREGO, DIVIDA))))
        mps = sum(ex.map(medidas_provisorias, [a for a in anos if a > MPS_DESDE]), [])
        vets = sum(ex.map(vetos, [a for a in anos if a > VETOS_DESDE]), [])
        projs = dict(sum(ex.map(projetos, anos), []))
        faixas = {a: periodo(a) for a in refazer}
        projs = {i: d for i, d in projs.items() if any(x <= d <= y for x, y in faixas.values())}
        leis = {i for i, foi in zip(projs, ex.map(virou_lei, projs)) if foi}

    for a, (inicio, fim) in faixas.items():
        dentro = lambda d: inicio <= d <= fim
        m = [r for d, r in mps if dentro(d)]
        v = [(total, r) for d, total, r in vets if dentro(d)]
        p = [i for i, d in projs.items() if dentro(d)]
        if not p or (a >= MPS_DESDE and not m) or (a >= VETOS_DESDE and not v):
            if (HOJE - inicio).days > 60:
                sys.exit(f"presidentes.json não foi alterado: faltam atos da eleição de {a} ({len(m)} MPs, {len(p)} projetos, {len(v)} vetos)")
        ate = min(fim, HOJE)
        antigo[str(a)] = {
            "inicio": inicio.isoformat(), "fim": fim.isoformat(), "ate": ate.isoformat(), "dias": (ate - inicio).days + 1,
            "mps": {"editadas": len(m), **{k: m.count(k) for k in ("aprovadas", "perderam", "outras", "analise")}} if a >= MPS_DESDE else None,
            "projetos": {"enviados": len(p), "leis": sum(i in leis for i in p)},
            "vetos": {"feitos": len(v), "totais": sum(t for t, _ in v), **({"decididos": sum(r is not None for _, r in v), "derrubados": sum(r is True for _, r in v)} if a >= DERRUBADOS_DESDE else {})} if a >= VETOS_DESDE else None,
            "economia": economia(inicio, ate, series),
        }
    SAIDA.write_text(json.dumps({"gerado_em": HOJE.isoformat(), "mandatos": dict(sorted(antigo.items()))}, ensure_ascii=False, separators=(",", ":")))
    print(f"presidentes.json: {len(antigo)} mandatos, refeitos {', '.join(map(str, refazer))}")


if __name__ == "__main__":
    main()
