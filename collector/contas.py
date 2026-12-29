"""Gera web/data/contas/: quanto cada governo de estado e cada prefeitura gastou por ano, por área.

Fonte: Siconfi, do Tesouro Nacional, que só responde um lugar e um ano por consulta e pede no máximo uma
consulta por segundo. São mais de 5 mil cidades: cada rodada busca o que falta, da mais nova para a mais
antiga e das maiores cidades para as menores, até acabar o tempo dado (`contas.py 45`, em minutos).
estados.json e {UF}.json: {"campos": [...], "nomes": {nome no TSE: código}, "lugares": {código: {ano: [valores]}}}.
Ano com data no lugar dos valores: consultado naquele dia e as contas não estavam publicadas ou não fecham.
"conferidos": {código: {ano: [total, data, bate]}} guarda os anos com valor fora do comum. `bate` falso é ano que o
site não usa: o outro relatório oficial do mesmo ano não confirma o valor.
"""
import difflib, json, re, statistics, sys, threading, time, urllib.error, urllib.parse, urllib.request
from collections import defaultdict
from concurrent.futures import ThreadPoolExecutor
from datetime import date

from eleitos import CAPITAIS, MUNICIPAIS, OUT, gravar
from legislatura import HOJE
from presidentes import BC, IPCA, ler as ler_bc
from tse import norm

DESTINO = OUT.parent / "contas"
API = "https://apidatalake.tesouro.gov.br/ords/siconfi/tt/"
DESDE = 2015  # primeiro ano dos mandatos de governador que o site mostra com contas
AREAS = {"10": "saude", "12": "educacao", "06": "seguranca", "08": "assistencia", "26": "transporte",
         "15": "urbanismo", "17": "saneamento", "09": "previdencia"}
CAMPOS = ["populacao", "total", *AREAS.values()]
SO_ESTADO = ["folha", "divida"]  # % da receita: salários do Executivo e dívida, no fim do ano
PREFEITOS = [a for a in MUNICIPAIS if a >= 2016]
OUTRA_GRAFIA = {  # e as cidades que mudaram de nome depois da eleição
    ("RN", "ASSU"): "ACU", ("RN", "AREZ"): "ARES", ("RN", "PRESIDENTEJUSCELINO"): "SERRACAIADA", ("TO", "FORTALEZADOTABOCAO"): "TABOCAO",
    ("TO", "SAOVALERIODANATIVIDADE"): "SAOVALERIO", ("TO", "SAOVALERIODOTOCANTINS"): "SAOVALERIO", ("PB", "SANTAREM"): "JOCACLAUDINO",
    ("PB", "SAODOMINGOSDEPOMBAL"): "SAODOMINGOS", ("PB", "CAMPODESANTANA"): "TACIMA", ("BA", "GOVERNADORLOMANTOJUNIOR"): "BARROPRETO",
    ("PE", "ITAMARACA"): "ILHADEITAMARACA"}
GRANDE = 200_000  # moradores
REPETIR = 90  # dias até perguntar de novo por contas recentes que não estavam publicadas, ou que não eram confiáveis
SALTO = 2.5  # de um ano para o outro, por morador e já sem a inflação: nem cidade de petróleo muda tanto
MINIMO = 1000  # R$ por morador no ano: nenhuma prefeitura funciona com menos

trava, proxima = threading.Lock(), [0.0]


def consultar(caminho, **filtros):
    url = API + caminho + "?" + urllib.parse.urlencode(filtros, quote_via=urllib.parse.quote)
    for tentativa in range(5):
        with trava:  # uma consulta por segundo, somando todas as linhas de trabalho
            vez = max(time.monotonic(), proxima[0])
            proxima[0] = vez + 1.05
        time.sleep(max(0, vez - time.monotonic()))
        try:
            with urllib.request.urlopen(url, timeout=60) as r:
                dado = json.load(r)
            if dado.get("hasMore"):
                raise RuntimeError(f"resposta em partes: {url}")
            return dado["items"]
        except (OSError, ValueError):
            if tentativa == 4:
                raise
            time.sleep(5 * (tentativa + 1))


def despesas(codigo, ano):
    """[população, total, áreas...] do que foi gasto no ano, ou None sem contas que fechem."""
    itens = [i for i in consultar("dca", an_exercicio=ano, no_anexo="DCA-Anexo I-E", id_ente=codigo)
             if i["coluna"] == "Despesas Liquidadas"]
    # Fora o que um órgão do próprio governo paga a outro, que contaria duas vezes.
    total = next((i["valor"] for i in itens if i["cod_conta"] == "TotalDespesas" and "Exceto" in i["conta"]), None)
    funcoes = {i["conta"][:2]: i["valor"] for i in itens if re.match(r"\d\d - ", i["conta"])}
    if not total or not itens[0]["populacao"] or abs(sum(funcoes.values()) - total) > 0.02 * total:
        return None
    return [itens[0]["populacao"], round(total), *(round(funcoes[f]) if f in funcoes else None for f in AREAS)]


def limites(codigo, ano):
    """Salários do Executivo e dívida, em % da receita do ano (relatório do último quadrimestre)."""
    def anexo(n):
        return consultar("rgf", an_exercicio=ano, in_periodicidade="Q", nr_periodo=3, co_tipo_demonstrativo="RGF",
                         no_anexo=f"RGF-Anexo {n}", co_esfera="E", co_poder="E", id_ente=codigo)
    folha = [i["valor"] for i in anexo("01") if i["cod_conta"] == "DespesaComPessoalTotal" and i["coluna"].startswith("% sobre a RCL")]
    divida = [i["valor"] for i in anexo("02") if i["cod_conta"] == "PercentualDaDCLSobreARCL" and "3º Quadrimestre" in i["coluna"]]
    # Percentual digitado errado aparece como 0 ou milhares.
    return [v[0] if v and v[0] is not None and minimo < v[0] < maximo else None for v, minimo, maximo in ((folha, 5, 100), (divida, -100, 500))]


def estranhos(anos, inflacao):
    """Anos em que o gasto por morador é baixo demais ou salta e destoa dos outros anos do mesmo lugar."""
    gasto = {a: v[1] * inflacao[a] / v[0] for a, v in sorted(anos.items()) if isinstance(v, list) and a in inflacao}
    longe = lambda x, y: max(x, y) > SALTO * min(x, y)
    fora = {a for a, x in gasto.items() if x < MINIMO}
    valores = [x for a, x in gasto.items() if a not in fora]
    if any(longe(x, y) for x, y in zip(valores, valores[1:])):
        # Com dois anos não dá para saber qual deles está errado.
        fora |= {a for a, x in gasto.items() if len(valores) < 3 or longe(x, statistics.median(valores))}
    return sorted(fora)


def confirma(codigo, ano, total):
    """O relatório bimestral do fim do ano, também do Tesouro, traz o mesmo gasto? Sem ele, não há como confirmar."""
    itens = consultar("rreo", an_exercicio=ano, nr_periodo=6, co_tipo_demonstrativo="RREO", no_anexo="RREO-Anexo 02", id_ente=codigo)
    outros = [i["valor"] for i in itens if i["coluna"].upper().startswith("DESPESAS LIQUIDADAS ATÉ") and i["conta"].upper().startswith("TOTAL (")]
    return any(v and abs(v - total) <= 0.15 * total for v in outros)


def conferir(d, inflacao, codigo_de):
    """Atualiza d["conferidos"], para tudo que já está guardado; diz se mudou."""
    antes, novos = d.get("conferidos", {}), {}
    for lugar, anos in d["lugares"].items():
        for ano in estranhos(anos, inflacao):
            total, velho = anos[ano][1], antes.get(lugar, {}).get(ano)
            if not velho or velho[0] != total or venceu(velho[1]):
                try:
                    velho = [total, HOJE.isoformat(), confirma(codigo_de(lugar), ano, total)]
                except Exception as e:  # sem resposta agora: fica de fora e a próxima rodada pergunta de novo
                    print(f"não conferido: {lugar} {ano}: {e}")
                    velho = [total, "2000-01-01", False]
            novos.setdefault(lugar, {})[ano] = velho
    d["conferidos"] = novos
    return novos != antes


def buscar(tarefa):
    arquivo, codigo, ano = tarefa
    linha = despesas(codigo, ano)
    if linha and arquivo == "estados":
        linha += limites(codigo, ano)
    return linha or HOJE.isoformat()


def nomes_no_tse(entes):
    """{UF: {nome no TSE: código do IBGE}}: os dois órgãos escrevem algumas cidades de jeito diferente."""
    letras = lambda t: re.sub(r"[^A-Z]", "", norm(t).upper())
    por_uf = defaultdict(dict)
    for e in entes:
        if e["esfera"] == "M":
            por_uf[e["uf"]][letras(e["ente"])] = str(e["cod_ibge"])
    saida, sem = defaultdict(dict), []
    for ano in PREFEITOS:
        for f in (OUT / str(ano)).glob("prefeito-??.json"):
            dado = json.loads(f.read_text())
            uf, onde = f.stem[-2:], dado["campos"].index("municipio")
            nomes = {l[onde] for l in dado["linhas"]}
            certos = {letras(n) for n in nomes} & por_uf[uf].keys()
            for nome in nomes:
                k = OUTRA_GRAFIA.get((uf, letras(nome)), letras(nome))
                if k not in por_uf[uf]:
                    perto = difflib.get_close_matches(k, por_uf[uf].keys() - certos, 1, 0.8)
                    if not perto:
                        sem.append(f"{nome} ({uf})")
                        continue
                    k = perto[0]
                saida[uf][nome] = por_uf[uf][k]
    if sem:
        print("cidades sem par no Tesouro:", ", ".join(sorted(set(sem))))
    return saida


def inflacao(ultimo):
    """{ano: quanto multiplicar para chegar ao preço médio do último ano}, pelo IPCA."""
    indice, por_ano = 1.0, defaultdict(list)
    for x in ler_bc(BC.format(IPCA) + f"&dataInicial=01/01/{DESDE}&dataFinal=31/12/{ultimo}"):
        indice *= 1 + float(x["valor"]) / 100
        por_ano[int(x["data"][-4:])].append(indice)
    medio = {a: sum(v) / len(v) for a, v in por_ano.items() if len(v) == 12}
    return {str(a): round(medio[ultimo] / m, 4) for a, m in medio.items()}


def venceu(dia):
    return (HOJE - date.fromisoformat(dia)).days >= REPETIR


def falta(v, ano, conferido=None):
    if v is None or conferido and not conferido[2] and venceu(conferido[1]):  # o governo pode ter corrigido
        return True
    return isinstance(v, str) and ano >= HOJE.year - 3 and venceu(v)


def main():
    fim = time.monotonic() + 60 * float(sys.argv[1] if len(sys.argv) > 1 else 45)
    ultimo = HOJE.year - 1 if HOJE.month >= 5 else HOJE.year - 2  # os estados entregam até o fim de maio
    entes = consultar("entes")
    nomes = nomes_no_tse(entes)
    dados = {}
    for arquivo in ["estados", *sorted(nomes)]:
        f = DESTINO / f"{arquivo}.json"
        dados[arquivo] = json.loads(f.read_text()) if f.exists() else {"lugares": {}}
        dados[arquivo]["campos"] = CAMPOS + (SO_ESTADO if arquivo == "estados" else [])
        if arquivo != "estados":
            dados[arquivo]["nomes"] = dict(sorted(nomes[arquivo].items()))
    estados = [str(e["cod_ibge"]) for e in entes if e["esfera"] in "ED" and len(str(e["cod_ibge"])) == 2]
    valem = {c for n in nomes.values() for c in n.values()}
    cidades = [e for e in entes if str(e["cod_ibge"]) in valem]
    capital = lambda e: str(e["capital"]).strip() == "1"
    # Ordem: estados e capitais; cidades grandes, os 3 últimos mandatos; as outras, um mandato por vez, das maiores às menores.
    posse = max(a for a in PREFEITOS if a < HOJE.year) + 1
    fila = [(0, -ano, 0, ("estados", c, ano)) for c in estados for ano in range(DESDE, ultimo + 1)]
    for e in cidades:
        for ano in range(PREFEITOS[0] + 1, ultimo + 1):
            mandato = max(0, (posse - ano + 3) // 4)  # 0 = o atual, 1 = o anterior...
            grande = e["populacao"] >= GRANDE and mandato <= 2
            grupo = 0 if capital(e) else 1 if grande else 2 + mandato
            fila.append((grupo, -ano if grupo < 2 else 0, -e["populacao"], (e["uf"], str(e["cod_ibge"]), ano)))
    # Na lista do Tesouro todo estado vem com a sigla "BR": a sigla certa é a das cidades dele, que começam pelo mesmo código.
    chave_estado = {str(e["cod_ibge"])[:2]: e["uf"] for e in entes if e["esfera"] == "M"} | {"53": "DF"}
    assert len({chave_estado[c] for c in estados}) == 27, estados
    onde = lambda t: dados[t[0]]["lugares"].setdefault(chave_estado.get(t[1], t[1]), {})
    conferido = lambda t: dados[t[0]].get("conferidos", {}).get(chave_estado.get(t[1], t[1]), {}).get(str(t[2]))
    tarefas = [t for *_, t in sorted(fila) if falta(onde(t).get(str(t[2])), t[2], conferido(t))]
    print(f"faltam {len(tarefas)} consultas", flush=True)

    mudou, falhas, feitas = set(), [], 0

    def um(t):
        if time.monotonic() > fim or len(falhas) > 30:
            return t, None
        try:
            return t, buscar(t)
        except Exception as e:
            falhas.append(f"{t}: {e}")
            return t, None

    def guardar():
        for arquivo in sorted(mudou):
            d = dados[arquivo]
            d["lugares"] = {c: dict(sorted(a.items())) for c, a in sorted(d["lugares"].items()) if a}
            gravar(DESTINO / f"{arquivo}.json", d)
        mudou.clear()

    with ThreadPoolExecutor(4) as ex:
        for t, v in ex.map(um, tarefas):
            if v is None:
                continue
            onde(t)[str(t[2])] = v
            mudou.add(t[0])
            feitas += 1
            if feitas % 300 == 0:
                guardar()
                print(feitas, "feitas", flush=True)
    correcao = inflacao(ultimo)
    codigo_do_estado = {uf: c for c, uf in chave_estado.items()}
    for arquivo, d in dados.items():
        if conferir(d, correcao, lambda lugar: codigo_do_estado.get(lugar, lugar)):
            mudou.add(arquivo)
    guardar()
    faltam = len(tarefas) - feitas
    gravar(DESTINO / "meta.json", {"ultimo": ultimo, "inflacao": correcao, "faltam": faltam})
    print(f"{feitas} consultas guardadas, faltam {faltam}")
    if falhas:
        sys.exit("\n".join(falhas[:20]))


if __name__ == "__main__":
    main()
