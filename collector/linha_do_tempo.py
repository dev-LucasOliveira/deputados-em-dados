"""Gera web/data/linha-do-tempo.json: o país ano a ano, com os governos de cada ano e a comparação com o mundo.

{gerado_em, anos: [1995...], governos: [{nome, inicio, fim}], medidas: {chave: {atualizado, base, series: {lugar: [um valor por ano]},
paises: {código: [um valor por ano]}}}, paises: {código: região do Banco Mundial}}.
Ano que a fonte não publica fica null. Fonte: Banco Mundial (PIB por habitante, pelo poder de compra, sem a inflação).

Refaz tudo a cada vez, porque a fonte corrige anos antigos. Falha da fonte não altera o arquivo.
"""
import json, re, sys, time, urllib.request
from datetime import date, timedelta

from eleitos import gravar
from legislatura import DADOS, HOJE
from presidentes import SAIU_ANTES, posse

SAIDA = DADOS / "linha-do-tempo.json"
DESDE = 1995  # posse do primeiro presidente que o site tem; a renda e a pobreza do Ipea também começam aqui
MUNDIAL = "https://api.worldbank.org/v2/country/all/indicator/{}?format=json&per_page=20000&date={}:{}"
PAISES = "https://api.worldbank.org/v2/country?format=json&per_page=1000"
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


def lista(url):
    r = ler(url)
    if len(r) < 2 or not r[1] or r[0]["pages"] != 1:
        falhou(f"o Banco Mundial não devolveu a lista inteira de {url}")
    return r


def paises():
    """{código de duas letras: região}, sem os agregados (mundo, continentes, faixas de renda)."""
    return {x["id"]: (x["iso2Code"], x["region"]["id"]) for x in lista(PAISES)[1] if x["region"]["id"] != "NA"}


def banco_mundial(indicador, ate, codigos):
    sobre, linhas = lista(MUNDIAL.format(indicador, DESDE, ate))
    nome = linhas[0]["indicator"]["value"]
    base = re.search(r"constant (\d{4})", nome)
    if not base:
        falhou(f"o Banco Mundial mudou a definição da medida: {nome}")
    valores = {}
    for x in linhas:
        if x["value"] is not None:
            valores.setdefault(x["countryiso3code"], {})[int(x["date"])] = x["value"]
    if faltam := [c for c in LUGARES.values() if c not in valores]:
        falhou(f"{indicador} veio sem {faltam}")
    anos = list(range(DESDE, max(valores["BRA"]) + 1))
    por_ano = lambda v: [round(v[a]) if a in v else None for a in anos]
    return anos, {"atualizado": sobre["lastupdated"], "base": int(base[1]),
                  "series": {lugar: por_ano(valores[c]) for lugar, c in LUGARES.items()},
                  "paises": {iso2: por_ano(valores[c]) for c, (iso2, _) in sorted(codigos.items()) if c in valores}}


def com_dado(series):
    return sum(v is not None for valores in series for v in valores)


def main():
    codigos = paises()
    anos, pib = banco_mundial(PIB_PESSOA, HOJE.year, codigos)
    medidas = {"pib_pessoa": pib}

    antes = json.loads(SAIDA.read_text(encoding="utf-8")) if SAIDA.exists() else {"medidas": {}}
    for chave, m in antes["medidas"].items():
        agora = medidas.get(chave, {"series": {}, "paises": {}})
        for lugar, valores in m["series"].items():
            if com_dado([agora["series"].get(lugar, [])]) < com_dado([valores]):
                falhou(f"{chave} de {lugar} veio com menos anos do que já tínhamos")
        # Um país pode deixar de publicar; muitos de uma vez é defeito da fonte.
        if com_dado(agora["paises"].values()) < 0.9 * com_dado(m.get("paises", {}).values()):
            falhou(f"{chave} veio com muito menos países do que já tínhamos")
    regioes = {iso2: regiao for iso2, regiao in sorted(codigos.values()) if any(iso2 in m["paises"] for m in medidas.values())}
    novo = {"anos": anos, "governos": governos(), "paises": regioes, "medidas": medidas}
    if {k: v for k, v in antes.items() if k != "gerado_em"} == novo:
        return print("linha-do-tempo.json: nada novo")
    gravar(SAIDA, {"gerado_em": date.today().isoformat(), **novo})
    print(f"linha-do-tempo.json: {anos[0]} a {anos[-1]}, {len(novo['governos'])} governos, {len(regioes)} países")


if __name__ == "__main__":
    main()
