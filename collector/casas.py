"""Gera web/data/casas/{cargo}-{UF}-{ano}.json: projetos e leis de deputados estaduais e vereadores, onde a casa publica por autor.

Hoje: Assembleia de Minas Gerais, Câmara Municipal de São Paulo e as oito assembleias que usam o SAPL, um sistema comum
de processo legislativo (AC, AL, AM, PB, PI, RO, RR e TO). Não existe fonte nacional, e cada casa conta do seu jeito:
os números só valem dentro da mesma casa. Contam os projetos de lei apresentados durante o mandato, com todos os autores.
{cidade, ate, comum: {projetos, leis}, pessoas: {id do eleito: {projetos, leis, homenagens, lista: [[lei, data, ementa, link]]}}}
Casa que não diz quantos projetos cada um apresentou fica com projetos null (São Paulo não informa o autor dos arquivados).
Casa que não publica as leis, ou não diz de que projeto a lei veio, fica com leis e homenagens null (o Acre).

O nome da urna nem sempre é o da casa ("DONATO" e "ANTONIO DONATO"): `parear` só liga quando sobra um único par possível.
Refaz o mandato em andamento e o que acabou de sair; `casas.py --tudo` refaz todos e `casas.py RO PI` só esses estados.
Cada casa é lida ao mesmo tempo que as outras. Nas que usam o SAPL, o intervalo entre pedidos é o que o robots.txt
de cada uma pede: 10 ou 60 segundos, então a Paraíba sozinha leva horas (.github/workflows/casas.yml). Falha da fonte não altera o arquivo.
"""
import json, re, statistics, sys, time, unicodedata, urllib.request, urllib.robotparser
from concurrent.futures import ThreadPoolExecutor
from datetime import date
from functools import cache

from legislatura import DADOS, HOJE

SAIDA = DADOS / "casas"
ALMG = "https://dadosabertos.almg.gov.br/ws"
CMSP = "https://splegisws.saopaulo.sp.leg.br/ws/ws2.asmx"
NA_LISTA = 12
# Dar nome a rua, criar data ou evento, reconhecer entidade: quase metade das leis, e de outro tipo.
HOMENAGEM = re.compile(r"utilidade p[úu]blica|denomina|calend[áa]rio|\bdia (municipal|estadual|d[aeo]s?)\b|\bsemana (municipal|estadual|d[aeo]s?)\b"
                       r"|relevante interesse cultural|patrim[ôo]nio (cultural|imaterial|hist[óo]rico)|t[íi]tulo de|capital (estadual|mineira)"
                       r"|\b(altera|muda|d[áa]) o nome d|(declara|reconhece)\b.{0,120}\b(como|a) ([ao] )?[\"“]?(cidade|capital|terra)\b", re.I)


AGENTE = "coletor/1.0"


class Falha(Exception):
    pass


def ritmo(base):
    """Segundos entre pedidos que o robots.txt da casa pede. Sem conseguir ler as regras, ou proibido por elas, não coleta."""
    try:
        with urllib.request.urlopen(urllib.request.Request(f"{base}/robots.txt", headers={"User-Agent": AGENTE}), timeout=60) as r:
            regras = urllib.robotparser.RobotFileParser()
            regras.parse(r.read().decode("utf-8", "replace").splitlines())
    except Exception as e:
        raise Falha(f"{base}: robots.txt não abriu: {e}")
    if not regras.can_fetch(AGENTE, f"{base}/api/"):
        raise Falha(f"{base}: o robots.txt não permite a coleta")
    return float(regras.crawl_delay(AGENTE) or 1)


def ler(url, pausa=1.0):
    pedido = urllib.request.Request(url, headers={"Accept": "application/json", "User-Agent": AGENTE})
    for tentativa in range(5):
        time.sleep(pausa + 5 * tentativa)
        try:
            with urllib.request.urlopen(pedido, timeout=60) as r:
                return json.load(r)
        except Exception as e:
            erro = e
    raise Falha(f"{url}: {erro}")


# ---------- Nomes ----------
IGUAIS = {"DOUTOR": "DR", "DOUTORA": "DRA", "PROFESSOR": "PROF", "PROFESSORA": "PROF", "PROFA": "PROF", "DELEGADA": "DELEGADO"}


def palavras(nome):
    limpo = unicodedata.normalize("NFD", re.sub(r"\(.*?\)", " ", nome)).encode("ascii", "ignore").decode().upper()
    return tuple(IGUAIS.get(p, p) for p in re.findall(r"[A-Z0-9]+", limpo))


def parear(eleitos, casa):
    """{id do eleito: id na casa}. Primeiro o nome igual; depois um nome contido no outro, se for o único dos dois lados."""
    pares, livres = {}, dict(casa)
    for id_, nome in eleitos.items():
        iguais = [k for k, n in livres.items() if palavras(n) == palavras(nome)]
        if len(iguais) == 1:
            pares[id_] = iguais[0]
            del livres[iguais[0]]
    faltam = {i: set(palavras(n)) for i, n in eleitos.items() if i not in pares}
    cabe = {i: [k for k, n in livres.items() if p <= set(palavras(n)) or set(palavras(n)) <= p] for i, p in faltam.items()}
    for i, ks in cabe.items():
        if len(ks) == 1 and sum(ks[0] in outros for outros in cabe.values()) == 1:
            pares[i] = ks[0]
    return pares


# ---------- Casas: {id na casa: nome}, projetos por pessoa ou None, leis por pessoa ou None ----------
def frase(texto):
    texto = " ".join(texto.split())
    return texto if len(texto) <= 220 else texto[:217].rsplit(" ", 1)[0] + "..."


def minas(eleicao):
    legislatura = 18 + (eleicao - 2014) // 4
    nomes = {}
    for situacao in (1, 2, 3):  # em exercício, licenciados e os que saíram
        for d in ler(f"{ALMG}/legislaturas/{legislatura}/deputados/situacao/{situacao}?formato=json")["listaDeputado"]:
            nomes[d["id"]] = d["nome"]
    por_nome = {palavras(n): i for i, n in nomes.items()}
    projetos, leis, soltos = dict.fromkeys(nomes, 0), {i: [] for i in nomes}, {}
    for ano in range(eleicao + 1, min(eleicao + 4, HOJE.year) + 1):
        pagina, lidos = 1, 0
        while True:
            r = ler(f"{ALMG}/proposicoes/pesquisa/direcionada?ano={ano}&tipo=PL&formato=json&tp=100&p={pagina}")["resultado"]
            itens = r.get("listaItem") or []
            for x in itens:
                for autor in re.split(r"\n+", x.get("autor") or ""):
                    achado = re.match(r"\s*Deputad[oa] (.+?)(?:\s{2,}.*)?$", autor)
                    if not achado:
                        continue
                    quem = por_nome.get(palavras(achado[1]))
                    if quem is None:
                        soltos[achado[1]] = soltos.get(achado[1], 0) + 1
                        continue
                    projetos[quem] += 1
                    if (x.get("situacao") or "").startswith("Transformado em norma"):
                        lei = x.get("linkLegislacao") or {}
                        numero, quando = lei.get("numero"), lei.get("ano")
                        leis[quem].append([numero and f"Lei {numero}", quando, frase(x["ementa"]),
                                           numero and f"https://www.almg.gov.br/legislacao-mineira/texto/LEI/{numero}/{quando}/"])
            lidos += len(itens)
            if lidos >= r["noDocumentos"] or not itens:
                break
            pagina += 1
        if lidos != r["noDocumentos"]:
            raise Falha(f"Minas {ano}: vieram {lidos} de {r['noDocumentos']} projetos")
    print("  autores sem par na lista da casa:", soltos)
    return nomes, projetos, leis


pessoas_sp, leis_sp = [], {}
MESES = "janeiro fevereiro marco abril maio junho julho agosto setembro outubro novembro dezembro".split()


def sao_paulo(eleicao):
    if not pessoas_sp:
        pessoas_sp.extend(ler(f"{CMSP}/VereadoresCMSPJSON"))
    nomes = {p["chave"]: p["nome"] for p in pessoas_sp if any(eleicao < int(m["inicio"][:4]) <= eleicao + 4 for m in p["mandatos"])}
    leis = {}
    for i in nomes:
        if i not in leis_sp:
            leis_sp[i] = ler(f"{CMSP}/LeisAprovadasPorPromoventeJSON?Codigo={i}", 0.5)
        leis[i] = []
        for x in leis_sp[i]:
            if eleicao < x["projeto"]["ano"] <= eleicao + 4:
                d = date.fromisoformat(x["publicacao"][:10])
                leis[i].append([f"Lei {x['numero']}", d.isoformat(), frase(x["projeto"]["ementa"]),
                                f"https://legislacao.prefeitura.sp.gov.br/leis/lei-{x['numero']}-de-{d.day}-de-{MESES[d.month - 1]}-de-{d.year}"])
    return nomes, None, leis


# Tipos de projeto de lei e de lei em cada casa: (comum, complementar). Os números são de cada uma.
SAPL = {"AC": ((1, 5), (3, 2)), "AL": ((1, 5), (1, 2)), "AM": ((1, 5), (1, 5, 2)), "PB": ((1, 6), (2, 8, 1)), "PI": ((1, 5), (1, 2)),
        "RO": ((1, 5), (1, 2)), "RR": ((1, 2), (2, 3)), "TO": ((1, 26), (3, 2))}


def sapl(uf):
    base = f"https://sapl.al.{uf.lower()}.leg.br"

    pausa = cache(lambda: ritmo(base))

    @cache
    def tudo(caminho):
        """Todas as páginas de uma lista. Confere o total: página perdida viraria projeto a menos."""
        itens, pagina = {}, 1
        while True:
            r = ler(f"{base}/api/{caminho}{'&' if '?' in caminho else '?'}page_size=100&page={pagina}", pausa())
            itens.update((x["id"], x) for x in r["results"])
            if not r["pagination"]["next_page"]:
                break
            pagina += 1
        if len(itens) < 0.99 * r["pagination"]["total_entries"]:
            raise Falha(f"{uf} {caminho}: vieram {len(itens)} de {r['pagination']['total_entries']}")
        return list(itens.values())

    def coletar(eleicao):
        legislatura = [x for x in tudo("parlamentares/legislatura/") if x["data_inicio"][:4] == str(eleicao + 1)]
        if len(legislatura) != 1:
            raise Falha(f"{uf} {eleicao}: {len(legislatura)} legislaturas começam no ano seguinte")
        posse, legislatura = legislatura[0]["data_inicio"], legislatura[0]["id"]
        na_casa = {x["parlamentar"] for x in tudo(f"parlamentares/mandato/?legislatura={legislatura}") if x["legislatura"] == legislatura}
        nomes = {x["id"]: x["nome_parlamentar"] for x in tudo("parlamentares/parlamentar/") if x["id"] in na_casa}
        parlamentar = {x["id"] for x in tudo("base/tipoautor/") if x["descricao"].strip().lower() == "parlamentar"}
        autores = {x["id"]: x["object_id"] for x in tudo("base/autor/") if x["tipo"] in parlamentar and x["object_id"] in nomes}
        tipos_projeto, tipos_lei = SAPL[uf]
        projetos, leis, assinado, sem_autor, antes = dict.fromkeys(nomes, 0), {i: [] for i in nomes}, {}, 0, 0
        fim = min(eleicao + 4, HOJE.year)
        for ano in range(eleicao + 1, fim + 1):
            for tipo in tipos_projeto:
                for x in tudo(f"materia/materialegislativa/?ano={ano}&tipo={tipo}"):
                    if x["ano"] != ano or x["tipo"] != tipo:
                        raise Falha(f"{uf}: a lista de projetos veio sem o filtro pedido")
                    if x["data_apresentacao"] < posse:  # do mandato anterior, que vai até o fim de janeiro
                        antes += 1
                        continue
                    sem_autor += not x["autores"]
                    assinado[x["id"]] = {autores[a] for a in x["autores"] if a in autores}
                    for quem in assinado[x["id"]]:
                        projetos[quem] += 1
        if assinado and sem_autor > 0.1 * len(assinado):
            raise Falha(f"{uf} {eleicao}: {sem_autor} de {len(assinado)} projetos sem autor")
        vistas, do_mandato, ligadas = set(), 0, 0
        for ano in range(eleicao + 1, HOJE.year + 1):  # o projeto pode virar lei depois que o mandato acaba
            for tipo in tipos_lei:
                for x in tudo(f"norma/normajuridica/?ano={ano}&tipo={tipo}"):
                    if x["ano"] != ano or x["tipo"] != tipo:
                        raise Falha(f"{uf}: a lista de leis veio sem o filtro pedido")
                    if ano <= fim:
                        do_mandato += 1
                        ligadas += bool(x["materia"])
                    if x["materia"] not in assinado or x["materia"] in vistas:
                        continue
                    vistas.add(x["materia"])
                    for quem in assinado[x["materia"]]:
                        leis[quem].append([f"Lei {'Complementar ' if tipo == tipos_lei[-1] else ''}{x['numero']}", x["data"], frase(x["ementa"]), f"{base}/norma/{x['id']}"])
        print(f"  {uf} {eleicao}: {len(assinado)} projetos desde {posse}, {antes} de antes da posse, {sem_autor} sem autor; {do_mandato} leis, {ligadas} ligadas a um projeto")
        # Lei sem o projeto de origem some da conta de quem a propôs: com muitas assim, melhor não dar número.
        return nomes, projetos, leis if do_mandato and ligadas >= 0.9 * do_mandato else None

    return coletar


CASAS = [  # cargo, UF, cidade, primeira eleição, coleta
    ("estadual", "MG", None, 2014, minas),
    ("vereador", "SP", "SÃO PAULO", 2016, sao_paulo),
    # O Tocantins só tem projetos de 2020 em diante: antes de 2022 o mandato ficaria pela metade.
    # No Acre, no Amazonas e em Rondônia, o cadastro dos eleitos em 2014 está incompleto: menos de 80% são encontrados.
    *(("estadual", uf, None, {"TO": 2022, "AC": 2018, "AM": 2018, "RO": 2018}.get(uf, 2014), sapl(uf)) for uf in SAPL),
]


def montar(cargo, uf, cidade, eleicao, coletar):
    linhas = json.loads((DADOS / "eleitos" / str(eleicao) / f"{cargo}-{uf}.json").read_text())
    pos = {c: i for i, c in enumerate(linhas["campos"])}
    eleitos = {l[pos["id"]]: l[pos["nome"]] for l in linhas["linhas"] if not cidade or l[pos["municipio"]] == cidade}
    nomes, projetos, leis = coletar(eleicao)
    pares = parear(eleitos, nomes)
    print(f"{cargo} {uf} {eleicao}: {len(pares)} de {len(eleitos)} ligados; sem par:", [n for i, n in eleitos.items() if i not in pares])
    print("  nomes diferentes:", [(eleitos[i], nomes[k]) for i, k in pares.items() if palavras(eleitos[i]) != palavras(nomes[k])])
    if len(pares) < 0.8 * len(eleitos) or not any((leis if leis is not None else projetos).values()):
        raise Falha(f"{cargo} {uf} {eleicao}: só {len(pares)} de {len(eleitos)} ligados, ou nenhum projeto")
    pessoas = {}
    for id_, k in pares.items():
        if leis is None:
            pessoas[id_] = {"projetos": projetos[k], "leis": None, "homenagens": None, "lista": []}
            continue
        outras = [x for x in leis[k] if not HOMENAGEM.search(x[2])]
        outras.sort(key=lambda x: (x[1] or "", x[0] or ""), reverse=True)
        pessoas[id_] = {"projetos": projetos and projetos[k], "leis": len(leis[k]), "homenagens": len(leis[k]) - len(outras), "lista": outras[:NA_LISTA]}
    comum = {c: statistics.median(p[c] for p in pessoas.values()) if (projetos if c == "projetos" else leis) is not None else None for c in ("projetos", "leis")}
    SAIDA.mkdir(exist_ok=True)
    (SAIDA / f"{cargo}-{uf}-{eleicao}.json").write_text(
        json.dumps({"cidade": cidade, "ate": HOJE.isoformat(), "comum": comum, "pessoas": pessoas}, ensure_ascii=False, separators=(",", ":")))


def uma_casa(casa, tudo):
    cargo, uf, cidade, primeira, coletar = casa
    falhas = []
    ultima = max(a for a in range(primeira, HOJE.year, 4))  # o mandato começa no ano seguinte ao da eleição
    for eleicao in range(primeira, ultima + 1, 4):
        pronto = (SAIDA / f"{cargo}-{uf}-{eleicao}.json").exists()
        if pronto and eleicao < ultima - 4 and not tudo:
            continue
        try:
            montar(cargo, uf, cidade, eleicao, coletar)
        except (Falha, KeyError, TypeError, ValueError) as e:
            if not pronto and HOJE < date(eleicao + 1, 7, 1):  # nos primeiros meses a casa ainda não tem o que contar
                print(f"{cargo} {uf} {eleicao}: mandato novo, ainda sem dados ({e})")
            else:
                falhas.append(f"{cargo} {uf} {eleicao}: {e!r}")
    return falhas


def main():
    pedidas = [a for a in sys.argv[1:] if not a.startswith("--")]
    casas = [c for c in CASAS if not pedidas or c[1] in pedidas]
    with ThreadPoolExecutor(len(casas)) as juntas:
        falhas = sum(juntas.map(lambda c: uma_casa(c, "--tudo" in sys.argv), casas), [])
    if falhas:
        sys.exit("Vale o que já estava gravado. Falhou:\n" + "\n".join(falhas))


if __name__ == "__main__":
    main()
