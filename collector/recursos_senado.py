"""Gera web/data/senado/recursos.json: equipe, moradia e gastos fora da cota de cada senador do mandato em andamento.

Rodar depois do senado.py (usa senadores.json e a ficha de cada um). Fonte: adm.senado.gov.br, um pedido por pessoa e por ano, um por segundo.
{legislatura, gerado_em, ano, comum: {equipe, fora}, pessoas: {id: {ano: {gabinete, escritorios, moradia, fora: [[tipo, valor]]}}}}
Ano sem resposta para a pessoa (404) ou sem equipe nenhuma fica de fora: é falta de dado, não zero.
A equipe conta comissionados, efetivos e cedidos; a fonte deixa de fora estagiários e terceirizados.
Só o ano corrente e o anterior são pedidos de novo. Só grava no fim: se algo falhar, vale o arquivo anterior.
"""
import json, sys, time, urllib.error, urllib.request
from statistics import median

from legislatura import ANO_INICIO, DADOS, HOJE, LEG

SENADO = DADOS / "senado"
SAIDA = SENADO / "recursos.json"
API = "https://adm.senado.gov.br/adm-dadosabertos/api/v1/senadores/{}/recursos-utilizados?ano={}"
TIPOS = {
    "Viagens Oficiais - Diárias": "Diárias de viagens oficiais", "Viagens Oficiais - Ressarcimento de Passagens": "Reembolso de passagens de viagens oficiais",
    "Consumo de Material - Outros materiais": "Material de escritório", "Correios": "Correios",
    "Cotas para Impulsionamento em Mídias Sociais": "Anúncios em redes sociais", "Aquisição de passagens aéreas (ATC 2/2023)": "Passagens aéreas"}
MORADIA = {(False, False): "nenhum", (True, False): "auxilio", (False, True): "imovel", (True, True): "ambos"}


def pedir(cod, ano):
    """O que o Senado publica da pessoa no ano, ou None se ela não aparece nele."""
    pedido = urllib.request.Request(API.format(cod, ano), headers={"Accept": "application/json", "User-Agent": "republica-transparente/1.0"})
    for tentativa in range(5):
        time.sleep(1 + 10 * tentativa)
        try:
            with urllib.request.urlopen(pedido, timeout=60) as r:
                return json.load(r)["data"][0]
        except urllib.error.HTTPError as e:
            if e.code == 404:
                return None
            erro = e
        except Exception as e:
            erro = e
    sys.exit(f"Senado falhou em {cod}, {ano}: {erro}. Nada foi alterado")


def resumir(d):
    equipe = {x["local"]: x["quantidade"] for x in d["pessoal"]}
    if not sum(equipe.values()):
        return None
    if novos := set(equipe) - {"Gabinete", "Escritório(s) de Apoio"}:
        sys.exit(f"lugar de trabalho novo na fonte: {novos}. Nada foi alterado")
    usou = {x["beneficio"]: x["utilizacao"].startswith("Utilizou") for x in d["beneficios"]}
    fora = [[TIPOS.get(x["recurso"], x["recurso"]), round(x["valor"])] for x in d["gastosNaoInclusos"]["despesas"] if round(x["valor"])]
    # Lugar sem ninguém vira falta de dado: em alguns anos a página do Senado mostra pessoas em escritório que a API não traz.
    return {"gabinete": equipe.get("Gabinete") or None, "escritorios": equipe.get("Escritório(s) de Apoio") or None,
            "moradia": MORADIA[usou["Auxílio-Moradia"], usou["Imóvel Funcional"]] if len(usou) == 2 else None,
            "fora": sorted(fora, key=lambda x: -x[1])}


def main():
    gente = json.loads((SENADO / "senadores.json").read_text(encoding="utf-8"))
    if json.loads((SENADO / "meta.json").read_text(encoding="utf-8"))["legislatura"] != LEG:
        sys.exit("os senadores gravados são de outro mandato: nada foi alterado")
    antes = json.loads(SAIDA.read_text(encoding="utf-8")) if SAIDA.exists() else {}
    antes = antes.get("pessoas", {}) if antes.get("legislatura") == LEG else {}
    anos = [a for a in range(ANO_INICIO, ANO_INICIO + 4) if a <= HOJE.year]
    pessoas = {}
    for p in gente:
        cod, guardado = str(p["id"]), antes.get(str(p["id"]))
        dela = {}
        for ano in anos:
            if guardado is not None and ano < HOJE.year - 1:
                r = guardado.get(str(ano))
            else:
                d = pedir(cod, ano)
                # Quem deixa o cargo some da fonte: vale o que já estava gravado.
                r = resumir(d) if d else (guardado or {}).get(str(ano))
            if r:
                dela[str(ano)] = r
        pessoas[cod] = dela

    # Em janeiro e fevereiro quase nada foi gasto: o gasto mostrado é o do ano anterior, se for do mandato.
    ano = str(anos[-1] if HOJE.month >= 3 or len(anos) == 1 else anos[-2])
    no_cargo = [str(p["id"]) for p in gente if p["no_cargo"]]
    com_equipe = [pessoas[i][str(anos[-1])] for i in no_cargo if str(anos[-1]) in pessoas[i]]
    if len(com_equipe) < 0.9 * len(no_cargo):
        sys.exit(f"só {len(com_equipe)} de {len(no_cargo)} senadores têm equipe: nada foi alterado")
    # O gasto só se compara entre quem está no cargo desde o começo do ano.
    desde = {i: json.loads((SENADO / f"senadores/{i}.json").read_text(encoding="utf-8"))["desde"] or "" for i in no_cargo}
    inteiros = [i for i in no_cargo if desde[i] <= f"{ano}-02-01" and ano in pessoas[i]]
    comum = {"equipe": round(median((x["gabinete"] or 0) + (x["escritorios"] or 0) for x in com_equipe)),
             "fora": round(median(sum(v for _, v in pessoas[i][ano]["fora"]) for i in inteiros))}
    SAIDA.write_text(json.dumps({"legislatura": LEG, "gerado_em": HOJE.isoformat(), "ano": int(ano), "comum": comum, "inteiros": [int(i) for i in inteiros],
                                 "pessoas": pessoas}, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    print(f"recursos: {len(com_equipe)} de {len(no_cargo)} no cargo com equipe; {sum(bool(p) for p in pessoas.values())} de {len(pessoas)} pessoas com algum ano; o comum: {comum}")


if __name__ == "__main__":
    main()
