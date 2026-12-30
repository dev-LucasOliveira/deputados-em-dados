"""Gera web/data/linha-do-tempo.json: o país ano a ano, com os governos de cada ano e a comparação com o mundo.

{gerado_em, anos: [1995...], governos: [{nome, inicio, fim}], medidas: {chave: {atualizado, base, series: {lugar: [um valor por ano]},
paises: {código: [um valor por ano]}}}, paises: {código: região do Banco Mundial}}.
Ano que a fonte não publica fica null. Os anos vão até o último PIB por habitante do Brasil. "base" é o ano dos preços, quando há.
Medida com comparação vem inteira do Banco Mundial, para o Brasil e os outros serem medidos do mesmo jeito.
As que só existem para o Brasil vêm do Ipea (renda), do Banco Central (juros, contas e dívida) e do Inpe (desmatamento).

Refaz tudo a cada vez, porque a fonte corrige anos antigos. A medida que falha fica como estava, e o programa termina com erro.
"""
import json, re, sys, time, urllib.request
from concurrent.futures import ThreadPoolExecutor
from datetime import date, timedelta

from eleitos import gravar
from legislatura import DADOS, HOJE
from presidentes import SAIU_ANTES, posse
from resultados import desmatamento

SAIDA = DADOS / "linha-do-tempo.json"
DESDE = 1995  # posse do primeiro presidente que o site tem; a renda e a pobreza do Ipea também começam aqui
MUNDIAL = "https://api.worldbank.org/v2/country/all/indicator/{}?format=json&per_page=20000&date={}:{}"
PAISES = "https://api.worldbank.org/v2/country?format=json&per_page=1000"
LUGARES = {"brasil": "BRA", "mundo": "WLD", "america_latina": "LCN"}
IPEA = "https://www.ipeadata.gov.br/api/odata4/ValoresSerie(SERCODIGO='{}')"
BC = "https://api.bcb.gov.br/dados/serie/bcdata.sgs.{}/dados?formato=json&dataInicial=01/01/{}&dataFinal=31/12/{}"
FORA = {"JG"}  # Ilhas do Canal: dois territórios somados, sem nome nem bandeira próprios
# chave: (indicador do Banco Mundial, casas decimais, lugares que a fonte soma)
TODOS = tuple(LUGARES)
DO_MUNDO = {
    "pib_pessoa": ("NY.GDP.PCAP.PP.KD", 0, TODOS),
    "pobreza": ("SI.POV.UMIC", 1, TODOS),
    "desigualdade": ("SI.POV.GINI", 1, ("brasil",)),
    "inflacao": ("FP.CPI.TOTL.ZG", 1, TODOS),
    "crescimento": ("NY.GDP.MKTP.KD.ZG", 1, TODOS),
    "desemprego": ("SL.UEM.TOTL.ZS", 1, TODOS),
    "homicidios": ("VC.IHR.PSRC.P5", 1, TODOS),
    "bebes": ("SP.DYN.IMRT.IN", 1, TODOS),
}


class Falhou(Exception):
    """A fonte não respondeu, ou respondeu algo em que não dá para confiar."""


def falhou(motivo):
    raise Falhou(motivo)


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
    return {x["id"]: (x["iso2Code"], x["region"]["id"]) for x in lista(PAISES)[1] if x["region"]["id"] != "NA" and x["iso2Code"] not in FORA}


def banco_mundial(chave, codigos):
    indicador, casas, lugares = DO_MUNDO[chave]
    sobre, linhas = lista(MUNDIAL.format(indicador, DESDE, HOJE.year))
    valores = {}
    for x in linhas:
        if x["value"] is not None:
            valores.setdefault(x["countryiso3code"], {})[int(x["date"])] = round(x["value"], casas or None)
    if faltam := [lugar for lugar in lugares if LUGARES[lugar] not in valores]:
        falhou(f"{indicador} veio sem {faltam}")
    m = {"atualizado": sobre["lastupdated"], "series": {lugar: valores[LUGARES[lugar]] for lugar in lugares},
         "paises": {iso2: valores[c] for c, (iso2, _) in sorted(codigos.items()) if c in valores}}
    if chave == "pib_pessoa":
        nome = linhas[0]["indicator"]["value"]
        base = re.search(r"constant (\d{4})", nome) or falhou(f"o Banco Mundial mudou a definição da medida: {nome}")
        m["base"] = int(base[1])
    return m


def so_brasil(valores, **mais):
    return {"atualizado": HOJE.isoformat(), **mais, "series": {"brasil": valores}, "paises": {}}


def renda():
    """Renda por pessoa da casa, por mês. O Ipea põe a série inteira nos preços do último ano dela."""
    valores = {int(x["VALDATA"][:4]): round(x["VALVALOR"]) for x in ler(IPEA.format("PNADS_RENDAMEDIA"))["value"]}
    return so_brasil(valores, base=max(valores))


def banco_central(serie, desde):
    """{(ano, mês): valor}. A série mensal é pedida de dez em dez anos, o limite da fonte. Período sem nenhum dado dá erro 404."""
    meses = {}
    for de in range(desde, HOJE.year + 1, 10):
        for x in ler(BC.format(serie, de, min(de + 9, HOJE.year))):
            meses[int(x["data"][6:]), int(x["data"][3:5])] = float(x["valor"])
    return meses


def em_dezembro(serie, desde, sinal=1):
    return so_brasil({ano: round(sinal * v, 1) + 0.0 for (ano, mes), v in banco_central(serie, desde).items() if mes == 12})


def juros():
    """Média dos doze meses. Ano pela metade fica de fora."""
    anos = {}
    for (ano, _), v in banco_central(4189, DESDE).items():
        anos.setdefault(ano, []).append(v)
    return so_brasil({ano: round(sum(v) / 12, 1) for ano, v in anos.items() if len(v) == 12})


SO_DO_BRASIL = {
    "renda": renda,
    "juros": juros,
    "contas": lambda: em_dezembro(5793, 2002, -1),  # a fonte dá o que faltou; aqui, positivo é sobra
    "divida": lambda: em_dezembro(13762, 2006),
    "desmatamento": lambda: so_brasil(desmatamento()["desmatamento"]["BR"]),
}


def quantos(series):
    return sum(v is not None for valores in series for v in valores.values())


def conferir(m, antes):
    """A fonte pode corrigir números, não sumir com eles."""
    for lugar, valores in antes["series"].items():
        if quantos([m["series"].get(lugar, {})]) < quantos([valores]):
            falhou(f"{lugar} veio com menos anos do que já tínhamos")
    # Um país pode deixar de publicar; muitos de uma vez é defeito da fonte.
    if quantos(m["paises"].values()) < 0.9 * quantos(antes["paises"].values()):
        falhou("veio com muito menos países do que já tínhamos")


def trocar_anos(m, ajustar):
    return {**m, **{parte: {k: ajustar(v) for k, v in m[parte].items()} for parte in ("series", "paises")}}


def main():
    antes = json.loads(SAIDA.read_text(encoding="utf-8")) if SAIDA.exists() else {"medidas": {}, "paises": {}}
    guardadas = {k: trocar_anos(m, lambda v: dict(zip(antes["anos"], v))) for k, m in antes["medidas"].items()}
    problemas, medidas = [], {}
    try:
        codigos = paises()
    except Falhou as e:
        sys.exit(f"linha-do-tempo.json não foi alterado: {e}")
    fontes = {k: (lambda k=k: banco_mundial(k, codigos)) for k in DO_MUNDO} | SO_DO_BRASIL
    with ThreadPoolExecutor(4) as fila:
        pedidos = {chave: fila.submit(buscar) for chave, buscar in fontes.items()}
    for chave, pedido in pedidos.items():
        velha = guardadas.get(chave)
        try:
            medidas[chave] = pedido.result()
            if velha:
                conferir(medidas[chave], velha)
        except Exception as e:  # uma fonte fora do ar não pode segurar as outras
            problemas.append(f"{chave}: {e}")
            medidas.pop(chave, None)
            if velha:
                medidas[chave] = velha
    if "pib_pessoa" not in medidas:
        sys.exit(f"linha-do-tempo.json não foi alterado: {problemas}")

    anos = list(range(DESDE, max(a for a, v in medidas["pib_pessoa"]["series"]["brasil"].items() if v is not None) + 1))
    medidas = {k: trocar_anos(m, lambda v: [v.get(a) for a in anos]) for k, m in medidas.items()}
    for k, m in medidas.items():
        m["paises"] = {c: v for c, v in m["paises"].items() if any(x is not None for x in v)}
        # A data em que o número foi buscado só muda quando ele muda.
        velha = antes["medidas"].get(k)
        if velha and {**velha, "atualizado": ""} == {**m, "atualizado": ""}:
            m["atualizado"] = velha["atualizado"]
    regioes = {iso2: regiao for iso2, regiao in sorted(codigos.values()) if any(iso2 in m["paises"] for m in medidas.values())}
    novo = {"anos": anos, "governos": governos(), "paises": regioes, "medidas": medidas}
    if {k: v for k, v in antes.items() if k != "gerado_em"} == novo:
        print("linha-do-tempo.json: nada novo")
    else:
        gravar(SAIDA, {"gerado_em": date.today().isoformat(), **novo})
        print(f"linha-do-tempo.json: {anos[0]} a {anos[-1]}, {len(medidas)} medidas, {len(regioes)} países")
    if problemas:
        sys.exit("ficaram como estavam: " + "; ".join(problemas))


if __name__ == "__main__":
    main()
