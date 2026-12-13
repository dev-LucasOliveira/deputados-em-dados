"""Gera web/data/materias.json: a proposta (e a ementa) por trás de cada votação nominal.

Lê web/data/votacoes.json e consulta a API, sem precisar dos arquivos brutos.
Segue a mesma regra de `assuntosDe` em web/pautas.js.
Formato: {idBase: [sigla, numero, ano, idProposicao, ementa, termos] ou null}.
`termos` são as palavras de indexação da própria Câmara, usadas só na busca.
"""
import json, re, time, urllib.request
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

OUT = Path(__file__).resolve().parent.parent / "web" / "data"
API = "https://dadosabertos.camara.leg.br/api/v2"

# Mesma lista de TIPOS em web/pautas-regras.js
TIPOS = [
    ("PEC", r"(?:\bPEC|proposta de emenda (?:à|a) constituição)"),
    ("PLP", r"(?:\bPLP|projeto de lei complementar)"),
    ("PDL", r"(?:\bPDL|projeto de decreto legislativo)"),
    ("PRC", r"(?:\bPRC|projeto de resolução)"),
    ("MPV", r"(?:\bMPV|medida provisória)"),
    ("PL", r"(?:\bPL\b|projeto de lei)"),
    ("MSC", r"(?:\bMSC|mensagem)"),
]
SIGLAS = {s for s, _ in TIPOS}


def citacao(texto):
    """Primeira matéria citada num texto, como (sigla, numero, ano)."""
    achados = []
    for sigla, nome in TIPOS:
        m = re.search(nome + r"\s*(?:\([A-Z]+\)\s*)?(?:n[.ºo°]*\s*)?([\d.]+)\s*(?:/|,?\s*de\s+)(\d{4})",
                      texto or "", re.I)
        if m and m[1].replace(".", ""):
            achados.append((m.start(), sigla, int(m[1].replace(".", "")), int(m[2])))
    return min(achados)[1:] if achados else None


def get(caminho):
    req = urllib.request.Request(f"{API}/{caminho}", headers={"User-Agent": "quadro-politico/1.0",
                                                           "Accept": "application/json"})
    for tentativa in range(4):
        try:
            with urllib.request.urlopen(req, timeout=60) as r:
                return json.load(r)["dados"]
        except Exception:
            if tentativa == 3:
                raise
            time.sleep(2 ** tentativa)


def renumerada(votos, siglas):
    """A única proposta desse tipo que as votações dizem afetar."""
    ids = {p["id"]: p for v in votos for p in get(f"votacoes/{v}")["proposicoesAfetadas"] or []
           if p["siglaTipo"] in siglas}
    return next(iter(ids.values())) if len(ids) == 1 else None


def resolver(base, votos):
    descricoes = [v["descricao"] for v in votos]
    ref = next(filter(None, map(citacao, descricoes)), None)
    if not ref and base and base["siglaTipo"] in SIGLAS:
        ref = (base["siglaTipo"], base["numero"], base["ano"])
    ref = ref or citacao(base and base.get("ementa"))
    if not ref:
        return None
    sigla, numero, ano = ref
    siglas = ["PDL", "PDC"] if sigla == "PDL" else [sigla]
    mesma_familia = base and base["siglaTipo"] in siglas
    prop = base if mesma_familia and (base["numero"], base["ano"]) == (numero, ano) else None
    for s in siglas:
        if prop:
            break
        prop = next(iter(get(f"proposicoes?siglaTipo={s}&numero={numero}&ano={ano}")), None)
    # Proposta renumerada (PL 490/2007 virou PL 2903/2023): a busca volta vazia, o ID continua valendo.
    if not prop:
        prop = base if mesma_familia else renumerada([v["id"] for v in votos], siglas)
    return [sigla, numero, ano, prop and prop["id"], ((prop or {}).get("ementa") or "")[:500]]


def termos(prop_id, antiga):
    """Termos de indexação. Reaproveita os já salvos; vazio é consultado de novo."""
    salvos = antiga[5] if antiga and len(antiga) > 5 and antiga[3] == prop_id else ""
    if salvos or not prop_id:
        return salvos
    try:
        return " ".join((get(f"proposicoes/{prop_id}").get("keywords") or "").split())
    except Exception as e:  # sem os termos a proposta continua na busca pela ementa
        print("sem termos", prop_id, e)
        return ""


def gerar():
    votos = {}
    for v in json.loads((OUT / "votacoes.json").read_text(encoding="utf-8")):
        votos.setdefault(v["id"].split("-")[0], []).append(v)
    destino = OUT / "materias.json"
    anterior = json.loads(destino.read_text(encoding="utf-8")) if destino.exists() else {}

    ids = sorted(votos)
    bases = {}
    for i in range(0, len(ids), 100):
        for p in get(f"proposicoes?id={','.join(ids[i:i + 100])}&itens=100"):
            bases[str(p["id"])] = p

    def um(idb):
        try:
            m = resolver(bases.get(idb), votos[idb])
            return idb, m and [*m, termos(m[3], anterior.get(idb))]
        except Exception as e:  # a API falhou: mantém o que já estava salvo
            print("falhou", idb, e)
            return idb, anterior.get(idb, False)

    with ThreadPoolExecutor(4) as ex:
        materias = {k: v for k, v in ex.map(um, ids) if v is not False}
    destino.write_text(json.dumps(materias, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    achadas = [m for m in materias.values() if m]
    print(f"materias: {len(votos)} votadas; {len(achadas)} identificadas; "
          f"{sum(1 for m in achadas if not m[4])} sem ementa")


if __name__ == "__main__":
    gerar()
