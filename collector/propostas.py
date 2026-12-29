"""Gera web/data/eleitos/propostas.json: quem venceu para presidente e governador registrou programa de governo no TSE?

Rodar depois do eleitos.py. Lê só o índice dos arquivos do TSE, pela internet; nenhum PDF é baixado nem guardado.
{ano: {"eleicao": código da eleição na página do TSE ou null, "com": [sq], "sem": [sq]}}
Refaz a eleição mais nova por 12 meses; as outras, só se faltarem.
"""
import io, json, re, sys, zipfile
from datetime import date

from campanha import NaInternet
from eleitos import GERAIS, OUT, gravar
from legislatura import HOJE
from tse import CDN

DESDE = 2018
# O código só aparece no endereço da página do TSE, que recusa programas. Eleição sem código aqui
# funciona do mesmo jeito: o site manda para a página inicial do TSE e diz o que procurar.
CODIGOS = {2018: "2022802018", 2022: "2040602022", 2026: "20322002026"}
SQ = re.compile(r"(?:_|[A-Z]{2})(\d{11,12})(?:_\d+)?\.pdf$")


def registrados(ano, uf):
    with zipfile.ZipFile(io.BufferedReader(NaInternet(f"{CDN}/proposta_governo/proposta_governo_{ano}_{uf}.zip"), 1 << 17)) as z:
        achados = {int(m[1]) for n in z.namelist() if (m := SQ.search(n))}
    if not achados:
        raise RuntimeError("nenhum programa reconhecido no arquivo")
    return achados


def main():
    destino = OUT / "propostas.json"
    dado = json.loads(destino.read_text(encoding="utf-8")) if destino.exists() else {}
    falhas = []
    for ano in [a for a in GERAIS if a >= DESDE]:
        if str(ano) in dado and HOJE > date(ano + 1, 12, 31):
            continue
        com, sem, erros = [], [], []
        for cargo in ("presidente", "governador"):
            lido = json.loads((OUT / str(ano) / f"{cargo}.json").read_text(encoding="utf-8"))
            onde = lido["campos"].index("uf")
            for uf in sorted({l[onde] for l in lido["linhas"]}):
                try:
                    achados = registrados(ano, uf)
                except Exception as e:
                    erros.append(f"{ano} {uf}: {e}")
                    continue
                for l in lido["linhas"]:
                    if l[onde] == uf:
                        (com if l[0] in achados else sem).append(l[0])
        falhas += erros
        if not erros and len(com) >= 0.8 * (len(com) + len(sem)):
            dado[str(ano)] = {"eleicao": CODIGOS.get(ano), "com": sorted(com), "sem": sorted(sem)}
            print(f"{ano}: {len(com)} de {len(com) + len(sem)} com programa; sem: {sem}")
        elif not erros:
            falhas.append(f"{ano}: só {len(com)} de {len(com) + len(sem)} com programa")
    gravar(destino, dado)
    if falhas:
        sys.exit("\n".join(falhas))


if __name__ == "__main__":
    main()
