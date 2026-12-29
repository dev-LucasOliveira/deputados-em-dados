"""Tabela para achar a cidade pelo CEP dentro do aparelho de quem visita, sem mandar o CEP a ninguém.

Fonte: locais de votação publicados pelo Tribunal Superior Eleitoral, com CEP e município. O arquivo guarda só as
faixas: do primeiro ao último CEP seguido da mesma cidade. Roda todo dia, mas só baixa de novo a cada seis meses.
"""
import csv
import datetime
import io
import json
import subprocess
import sys
import tempfile
import zipfile
from collections import Counter, defaultdict
from pathlib import Path

SAIDA = Path(__file__).resolve().parent.parent / "web/data/cep.json"
FONTE = "https://cdn.tse.jus.br/estatistica/sead/odsele/eleitorado_locais_votacao/eleitorado_local_votacao_{}.zip"
VALE_DIAS = 180
MINIMO = 5500  # menos cidades que isso é arquivo incompleto


def ceps(caminho):
    """{cep: (uf, município)} pela maioria dos locais daquele CEP."""
    locais = defaultdict(set)
    with zipfile.ZipFile(caminho) as z:
        nome = next(n for n in z.namelist() if n.lower().endswith(".csv"))
        with z.open(nome) as f:
            for x in csv.DictReader(io.TextIOWrapper(f, "latin-1"), delimiter=";"):
                cep = x["NR_CEP"].strip().zfill(8)
                if x["SG_UF"] != "ZZ" and cep.isdigit() and int(cep) >= 1000000:
                    locais[int(cep)].add((x["SG_UF"], x["NM_MUNICIPIO"].strip(), x["NR_ZONA"], x["NR_LOCAL_VOTACAO"]))
    # Cada trecho de CEP é de um estado só: o que está em minoria foi digitado errado.
    do_trecho = defaultdict(Counter)
    for cep, v in locais.items():
        do_trecho[cep // 100000].update({uf for uf, *_ in v})
    estado = {t: c.most_common(1)[0][0] for t, c in do_trecho.items()}
    donos = {}
    for cep, v in locais.items():
        certos = Counter(x[:2] for x in sorted(v) if x[0] == estado[cep // 100000])
        if certos:
            donos[cep] = certos.most_common(1)[0][0]
    return donos


def faixas(donos):
    """[[primeiro, último, cidade, quantos CEPs]], sem os CEPs que o tribunal anotou na cidade errada."""
    def juntar(pares):
        saida = []
        for cep, dono, n in pares:
            if saida and saida[-1][2] == dono:
                saida[-1][1] = cep[1]
                saida[-1][3] += n
            else:
                saida.append([cep[0], cep[1], dono, n])
        return saida

    blocos = juntar(((cep, cep), donos[cep], 1) for cep in sorted(donos))
    while True:
        quantos = Counter(b[2] for b in blocos)
        maior = defaultdict(int)
        for b in blocos:
            maior[b[2]] = max(maior[b[2]], b[3])

        def errado(i, b):
            # Bloco pequeno, longe do principal da cidade e cercado por outra: é erro de digitação.
            if quantos[b[2]] == 1 or not 0 < i < len(blocos) - 1:
                return False
            antes, depois = blocos[i - 1], blocos[i + 1]
            return b[3] < maior[b[2]] and b[3] < max(antes[3], depois[3], 2) or antes[2] == depois[2] and b[3] < antes[3] + depois[3]

        ruins = {i for i, b in enumerate(blocos) if errado(i, b)}
        com_outro = {b[2] for i, b in enumerate(blocos) if i not in ruins}
        # Nenhuma cidade some inteira: se todos os blocos dela parecem errados, os maiores ficam.
        fica = [b for i, b in enumerate(blocos) if i not in ruins or b[2] not in com_outro and b[3] == maior[b[2]]]
        novos = juntar(((b[0], b[1]), b[2], b[3]) for b in fica)
        if len(novos) == len(blocos):
            return novos
        blocos = novos


def main():
    hoje = datetime.date.today()
    if SAIDA.exists() and len(sys.argv) < 2:
        if (hoje - datetime.date.fromisoformat(json.loads(SAIDA.read_text())["gerado_em"])).days < VALE_DIAS:
            return print("cep: tabela recente, nada a baixar")
    ano = (hoje.year - 3) // 4 * 4 + 2  # a última eleição geral cujo mandato já começou; as municipais não têm o DF
    with tempfile.TemporaryDirectory() as pasta:
        arquivo = sys.argv[1] if len(sys.argv) > 1 else f"{pasta}/locais.zip"
        if len(sys.argv) < 2:
            subprocess.run(["curl", "-sSf", "--retry", "3", "-o", arquivo, FONTE.format(ano)], check=True)
        blocos = faixas(ceps(arquivo))
    cidades = sorted({b[2] for b in blocos})
    if len(cidades) < MINIMO:
        raise SystemExit(f"cep: só {len(cidades)} cidades no arquivo de {ano}")
    numero = {c: i for i, c in enumerate(cidades)}
    SAIDA.write_text(json.dumps({
        "gerado_em": hoje.isoformat(), "eleicao": ano, "cidades": cidades, "faixas": [[b[0], b[1], numero[b[2]]] for b in blocos],
    }, ensure_ascii=False, separators=(",", ":")))
    print(f"cep: {len(cidades)} cidades em {len(blocos)} faixas, eleição de {ano}")


if __name__ == "__main__":
    main()
