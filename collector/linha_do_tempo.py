"""Gera web/data/linha-do-tempo.json: o país ano a ano, com os governos de cada ano e a comparação com o mundo.

{gerado_em, anos: [1995...], governos: [{nome, inicio, fim}], medidas: {chave: {atualizado, base, series: {lugar: [um valor por ano]}}}}.
Ano que a fonte não publica fica null. Fonte: Banco Mundial (PIB por habitante, pelo poder de compra, sem a inflação).

Refaz tudo a cada vez, porque a fonte corrige anos antigos. Falha da fonte não altera o arquivo.
"""
import json, re, sys, time, urllib.request
from concurrent.futures import ThreadPoolExecutor
from datetime import date, timedelta

from eleitos import gravar
from legislatura import DADOS, HOJE
from presidentes import SAIU_ANTES, posse

SAIDA = DADOS / "linha-do-tempo.json"
DESDE = 1995  # posse do primeiro presidente que o site tem; a renda e a pobreza do Ipea também começam aqui
MUNDIAL = "https://api.worldbank.org/v2/country/{}/indicator/{}?format=json&per_page=200&date={}:{}"
LUGARES = {"brasil": "BRA", "mundo": "WLD", "america_latina": "LCN"}
PIB_PESSOA = "NY.GDP.PCAP.PP.KD"


def falhou(motivo):
    sys.exit(f"linha-do-tempo.json não foi alterado: {motivo}")


def ler(url):
    pedido = urllib.request.Request(url, headers={"Accept": "application/json", "User-Agent": "republica-transparente/1.0"})
    for tentativa in range(5):
        try:
            with urllib.request.urlopen(pedido, timeout=60) as r:
                return json.load(r)
        except Exception as e:
            erro = e
            time.sleep(2 * (tentativa + 1))
    falhou(f"a fonte falhou em {url}: {erro}")


def governos(hoje=HOJE):
    """Quem governou e quando, dos eleitos do TSE. Quem sai antes do fim dá lugar ao vice; reeleição continua o mesmo governo."""
    lista = []
    for pasta in sorted((DADOS / "eleitos").glob("[12]*/presidente.json")):
        eleicao = int(pasta.parent.name)
        d = json.loads(pasta.read_text(encoding="utf-8"))
        eleito = dict(zip(d["campos"], d["linhas"][0]))
        fim = posse(eleicao + 4) - timedelta(days=1)
        saida = SAIU_ANTES.get(eleicao)
        trechos = [(eleito["nome"], posse(eleicao), saida or fim)]
        if saida:
            trechos.append((eleito["vice"][0], saida + timedelta(days=1), fim))
        # O nome de urna muda entre eleições: quem diz que é a mesma pessoa é a ligação feita em eleitos.py.
        reeleito = any(x[:2] == [eleicao - 4, "presidente"] for x in eleito["tambem"] or [])
        for i, (nome, de, ate) in enumerate(trechos):
            if de > hoje:
                continue
            if i == 0 and reeleito and lista:
                lista[-1]["fim"] = ate.isoformat()
            else:
                lista.append({"nome": nome, "inicio": de.isoformat(), "fim": ate.isoformat()})
    return lista


def banco_mundial(indicador, ate):
    def um(codigo):
        r = ler(MUNDIAL.format(codigo, indicador, DESDE, ate))
        if len(r) < 2 or not r[1]:
            falhou(f"o Banco Mundial não devolveu {indicador} de {codigo}")
        return r[0]["lastupdated"], r[1][0]["indicator"]["value"], {int(x["date"]): x["value"] for x in r[1] if x["value"] is not None}
    with ThreadPoolExecutor(3) as fila:
        lidos = dict(zip(LUGARES, fila.map(um, LUGARES.values())))
    atualizado, nome, _ = lidos["brasil"]
    base = re.search(r"constant (\d{4})", nome)
    if not base:
        falhou(f"o Banco Mundial mudou a definição da medida: {nome}")
    return {"atualizado": atualizado, "base": int(base[1])}, {lugar: valores for lugar, (_, _, valores) in lidos.items()}


def main():
    sobre, series = banco_mundial(PIB_PESSOA, HOJE.year)
    anos = list(range(DESDE, max(series["brasil"]) + 1))
    medidas = {"pib_pessoa": {**sobre, "series": {lugar: [round(v[a]) if a in v else None for a in anos] for lugar, v in series.items()}}}

    antes = json.loads(SAIDA.read_text(encoding="utf-8")) if SAIDA.exists() else {"medidas": {}}
    for chave, m in antes["medidas"].items():
        for lugar, valores in m["series"].items():
            agora = medidas.get(chave, {}).get("series", {}).get(lugar, [])
            if sum(v is not None for v in agora) < sum(v is not None for v in valores):
                falhou(f"{chave} de {lugar} veio com menos anos do que já tínhamos")
    novo = {"anos": anos, "governos": governos(), "medidas": medidas}
    if {k: v for k, v in antes.items() if k != "gerado_em"} == novo:
        return print("linha-do-tempo.json: nada novo")
    gravar(SAIDA, {"gerado_em": date.today().isoformat(), **novo})
    print(f"linha-do-tempo.json: {anos[0]} a {anos[-1]}, {len(novo['governos'])} governos")


if __name__ == "__main__":
    main()
