"""Gera web/data/emendas.json: para onde foi o dinheiro das emendas individuais de cada deputado.

Rodar depois do build.py. Fonte: Portal da Transparência (arquivo de emendas por favorecido).
"""
import csv, io, json, sys, zipfile
from collections import Counter, defaultdict
from concurrent.futures import ThreadPoolExecutor

from fetch import RAW, get
from legislatura import ANO_INICIO, HOJE
from tse import OUT, norm, pessoa, valor

URL = "https://portaldatransparencia.gov.br/download-de-dados/emendas-parlamentares/UNICO"
# O orçamento do primeiro ano é emendado pela legislatura anterior.
ANOS = [str(a) for a in range(ANO_INICIO + 1, ANO_INICIO + 5)]
# Repasses de saúde de 2024 aparecem em nome do próprio banco, sem o destino final.
BANCO_DO_BRASIL = "00000000000191"
# Quem o Portal grafa de um jeito que não bate nem com o nome parlamentar nem com o civil.
APELIDOS = {220659: "DAYANY BITTENCOURT", 220660: "YURY DO PAREDAO", 227991: "DR. FLAVIO"}


def ler():
    """{autor: somas} das emendas individuais, e o mês mais recente com pagamento."""
    autores = defaultdict(lambda: {"total": 0, "especial": 0, "sem_destino": 0, "cidades": Counter(), "anos": set(), "codigos": set()})
    ate = ""
    with zipfile.ZipFile(RAW / "emendas.zip").open("EmendasParlamentares_PorFavorecido.csv") as f:
        for r in csv.DictReader(io.TextIOWrapper(f, "latin-1"), delimiter=";"):
            ano, tipo = r["Código da Emenda"][:4], r["Tipo de Emenda"]
            if ano not in ANOS or not tipo.startswith("Emenda Individual"):
                continue
            # "FULANO (EX-PARLAMENTAR BELTRANO, ...)": quem assumiu a emenda é Fulano.
            a = autores[norm(r["Nome do Autor da Emenda"].split(" (")[0])]
            v = valor(r["Valor Recebido"])
            a["total"] += v
            a["anos"].add(int(ano))
            a["codigos"].add(r["Código do Autor da Emenda"])
            if "Especiais" in tipo:
                a["especial"] += v
            if r["Código do Favorecido"] == BANCO_DO_BRASIL or not r["Município Favorecido"].strip():
                a["sem_destino"] += v
            else:
                a["cidades"][r["Município Favorecido"], r["UF Favorecido"]] += v
            ate = max(ate, r["Ano/Mês"])
    return autores, ate


def main():
    print(get(("emendas.zip", URL)), flush=True)
    if not (RAW / "emendas.zip").exists():
        sys.exit("sem emendas.zip: emendas.json não foi alterado")
    autores, ate = ler()
    deps = json.loads((OUT / "deputados.json").read_text())
    achados = {d["id"]: norm(d["nome"]) for d in deps if norm(d["nome"]) in autores}
    achados |= {i: n for i, n in APELIDOS.items() if n in autores and any(d["id"] == i for d in deps)}
    # Quem não bate pelo nome parlamentar pode constar pelo nome civil.
    with ThreadPoolExecutor(8) as ex:
        for dep_id, (_, civil, _) in ex.map(pessoa, [d["id"] for d in deps if d["id"] not in achados]):
            if civil in autores and civil not in achados.values():
                achados[dep_id] = civil
    if autores and len(achados) < len(deps) / 2:
        sys.exit(f"só {len(achados)} deputados cruzados: o formato do arquivo mudou?")

    saida = {}
    for dep_id, nome in achados.items():
        a = autores[nome]
        if a["total"] <= 0:
            continue
        saida[str(dep_id)] = {
            "total": round(a["total"]),
            "especial": round(a["especial"]),
            "sem_destino": round(a["sem_destino"]),
            "n_cidades": len(a["cidades"]),
            "cidades": [[c, uf, round(v)] for (c, uf), v in a["cidades"].most_common(5)],
        }

    anos = sorted({ano for n in achados.values() for ano in autores[n]["anos"]})
    (OUT / "emendas.json").write_text(json.dumps(
        {"anos": anos, "ate": f"{ate[4:]}/{ate[:4]}", "gerado_em": HOJE.isoformat(), "deputados": saida},
        ensure_ascii=False, separators=(",", ":")))
    print(f"emendas.json: {len(saida)} de {len(deps)} deputados, {anos}, até {ate}")
    for dep_id, nome in achados.items():
        if len(autores[nome]["codigos"]) > 1:
            print(f"conferir (mais de um código de autor): {nome} {autores[nome]['codigos']}")


if __name__ == "__main__":
    main()
