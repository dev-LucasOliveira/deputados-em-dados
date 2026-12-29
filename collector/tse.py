"""Gera web/data/tse.json: resultado, votos, bens e campanha de cada deputado no TSE.

Rodar depois do build.py (usa web/data/deputados.json). O CPF vem da API da Câmara,
serve só para o cruzamento e não é gravado em lugar nenhum.
"""
import csv, io, json, sys, unicodedata, urllib.request, zipfile
from collections import Counter, defaultdict
from concurrent.futures import ThreadPoolExecutor
from datetime import date

from fetch import get
from legislatura import ANO_INICIO, HOJE, OUT, RAW

TSE = RAW / "tse"
CDN = "https://cdn.tse.jus.br/estatistica/sead/odsele"
# Até a apuração do fim do mandato, vale a eleição que abriu a legislatura.
ANO = ANO_INICIO + 3 if HOJE >= date(ANO_INICIO + 3, 10, 31) else ANO_INICIO - 1
ANTES = ANO - 4
CIDADES = 5  # quantas mostrar por pessoa
ORIGENS = {"Recursos de partido político": "partido", "Recursos de pessoas físicas": "pessoas",
           "Recursos de Financiamento Coletivo": "pessoas", "Recursos próprios": "proprio"}


def baixar(pasta, nome):
    print(get((f"tse/{nome}.zip", f"{CDN}/{pasta}/{nome}.zip")), flush=True)
    destino = TSE / f"{nome}.zip"
    if not destino.exists():
        sys.exit(f"sem {nome}.zip: tse.json não foi alterado")
    return destino


def linhas(arquivo_zip, csv_nome):
    with zipfile.ZipFile(arquivo_zip).open(csv_nome) as f:
        yield from csv.DictReader(io.TextIOWrapper(f, "latin-1"), delimiter=";")


def norm(s):
    s = unicodedata.normalize("NFD", s or "").encode("ascii", "ignore").decode()
    return " ".join(s.upper().split())


def valor(s):
    return float((s or "0").replace(".", "").replace(",", "."))


def pessoa(dep_id):
    url = f"https://dadosabertos.camara.leg.br/api/v2/deputados/{dep_id}"
    req = urllib.request.Request(url, headers={"Accept": "application/json", "User-Agent": "republica-transparente/1.0"})
    for tentativa in range(4):
        try:
            with urllib.request.urlopen(req, timeout=30) as r:
                d = json.load(r)["dados"]
            nasc = "/".join(reversed((d.get("dataNascimento") or "").split("-")))
            return dep_id, (d.get("cpf"), norm(d.get("nomeCivil")), nasc)
        except Exception as e:
            erro = e
    sys.exit(f"API da Câmara falhou para {dep_id}: {erro}")


def candidaturas(ano, pessoas):
    """{id do deputado: linha do registro de candidatura}, preferindo a que tem resultado."""
    nome = f"consulta_cand_{ano}"
    por_cpf, por_nome = defaultdict(list), defaultdict(list)
    for r in linhas(baixar("consulta_cand", nome), f"{nome}_BRASIL.csv"):
        por_cpf[r["NR_CPF_CANDIDATO"]].append(r)
        por_nome[norm(r["NM_CANDIDATO"]), r["DT_NASCIMENTO"]].append(r)
    saida = {}
    for dep_id, (cpf, civil, nasc) in pessoas.items():
        achadas = (cpf and por_cpf.get(cpf)) or por_nome.get((civil, nasc))
        if achadas:
            saida[dep_id] = max(achadas, key=lambda r: (not r["DS_SIT_TOT_TURNO"].startswith("#"), int(r["NR_TURNO"])))
    return saida


def bens(ano, cands):
    nome = f"bem_candidato_{ano}"
    total = Counter()
    for r in linhas(baixar("bem_candidato", nome), f"{nome}_BRASIL.csv"):
        total[r["SQ_CANDIDATO"]] += valor(r["VR_BEM_CANDIDATO"])
    return {i: round(total[r["SQ_CANDIDATO"]]) for i, r in cands.items()}


def mais_votos(cidades):
    """As cidades com mais votos; o DF é uma só e não diz nada."""
    if len(cidades) < 2:
        return {}
    return {"n_cidades": len(cidades), "cidades": [list(c) for c in cidades.most_common(CIDADES)]}


def pendente(dados):
    return any((d.get("resultado") or "").startswith("#") for d in dados["deputados"].values())


def renovar(ano):
    """Apaga o cache do que muda depois da eleição, para baixar de novo."""
    for nome in (f"votacao_candidato_munzona_{ano}", f"prestacao_de_contas_eleitorais_candidatos_{ano}"):
        (TSE / f"{nome}.zip").unlink(missing_ok=True)


def segue_pendente(atual):
    """Confere só o registro de candidatura (poucos MB) antes de baixar os arquivos grandes."""
    ids = [int(i) for i, d in atual["deputados"].items() if (d.get("resultado") or "").startswith("#")]
    with ThreadPoolExecutor(8) as ex:
        pessoas = dict(ex.map(pessoa, ids))
    (TSE / f"consulta_cand_{ANO}.zip").unlink(missing_ok=True)
    cands = candidaturas(ANO, pessoas)
    return all(i in cands and cands[i]["DS_SIT_TOT_TURNO"].startswith("#") for i in ids)


def main():
    ids = [d["id"] for d in json.loads((OUT / "deputados.json").read_text())]
    destino = OUT / "tse.json"
    if destino.exists():
        atual = json.loads(destino.read_text())
        # Sem "cidades" é arquivo de antes desse campo: refaz uma vez.
        if atual["ano"] == ANO and "cidades" in atual and all(str(i) in atual["deputados"] for i in ids):
            if not pendente(atual):
                return print("tse.json já está completo")
            TSE.mkdir(parents=True, exist_ok=True)
            if segue_pendente(atual):
                return print("resultados pendentes sem novidade no TSE")
            renovar(ANO)

    TSE.mkdir(parents=True, exist_ok=True)
    with ThreadPoolExecutor(8) as ex:
        pessoas = dict(ex.map(pessoa, ids))

    agora, antes = candidaturas(ANO, pessoas), candidaturas(ANTES, pessoas)
    bens_agora, bens_antes = bens(ANO, agora), bens(ANTES, antes)
    sqs = {r["SQ_CANDIDATO"] for r in agora.values()}

    nome = f"votacao_candidato_munzona_{ANO}"
    votos = defaultdict(Counter)  # por turno
    por_cidade = defaultdict(Counter)  # por (candidato, turno)
    for r in linhas(baixar("votacao_candidato_munzona", nome), f"{nome}_BRASIL.csv"):
        if r["SQ_CANDIDATO"] in sqs:
            sq, turno, n = r["SQ_CANDIDATO"], int(r["NR_TURNO"]), int(r["QT_VOTOS_NOMINAIS_VALIDOS"] or 0)
            votos[sq][turno] += n
            if n:
                por_cidade[sq, turno][r["NM_MUNICIPIO"]] += n

    receitas = defaultdict(Counter)
    zip_contas = baixar("prestacao_contas", f"prestacao_de_contas_eleitorais_candidatos_{ANO}")
    for r in linhas(zip_contas, f"receitas_candidatos_{ANO}_BRASIL.csv"):
        if r["SQ_CANDIDATO"] in sqs:
            receitas[r["SQ_CANDIDATO"]][ORIGENS.get(r["DS_ORIGEM_RECEITA"], "outros")] += valor(r["VR_RECEITA"])

    saida = {}
    for dep_id in ids:
        d = {}
        if dep_id in antes:
            d["bens_antes"] = bens_antes[dep_id]
        if r := agora.get(dep_id):
            sq = r["SQ_CANDIDATO"]
            d |= {"cargo": r["DS_CARGO"], "resultado": r["DS_SIT_TOT_TURNO"], "bens": bens_agora[dep_id]}
            if votos[sq]:
                turno = max(votos[sq])
                d["votos"] = votos[sq][turno]
                d |= mais_votos(por_cidade[sq, turno])
            if receitas[sq]:
                d["receitas"] = {k: round(v) for k, v in receitas[sq].items()}
        saida[str(dep_id)] = d

    destino.write_text(json.dumps({"ano": ANO, "anterior": ANTES, "gerado_em": HOJE.isoformat(), "cidades": CIDADES, "deputados": saida},
                                  ensure_ascii=False, separators=(",", ":")))
    print(f"tse.json: {len(ids)} deputados, {len(agora)} candidatos em {ANO}, {len(antes)} em {ANTES}")


if __name__ == "__main__":
    main()
