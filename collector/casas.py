"""Gera web/data/casas/{cargo}-{UF}-{ano}.json: projetos e leis de deputados estaduais e vereadores, onde a casa publica por autor.

Hoje: Assembleia de Minas Gerais e Câmara Municipal de São Paulo. Não existe fonte nacional, e cada casa conta do seu jeito:
os números só valem dentro da mesma casa. Contam os projetos de lei apresentados durante o mandato, com todos os autores.
{cidade, ate, comum: {projetos, leis}, pessoas: {id do eleito: {projetos, leis, homenagens, lista: [[lei, data, ementa, link]]}}}
Casa que não diz quantos projetos cada um apresentou fica com projetos null (São Paulo não informa o autor dos arquivados).

O nome da urna nem sempre é o da casa ("DONATO" e "ANTONIO DONATO"): `parear` só liga quando sobra um único par possível.
Refaz o mandato em andamento e o que acabou de sair; `casas.py --tudo` refaz todos. Falha da fonte não altera o arquivo.
"""
import json, re, statistics, sys, time, unicodedata, urllib.request
from datetime import date

from legislatura import DADOS, HOJE

SAIDA = DADOS / "casas"
ALMG = "https://dadosabertos.almg.gov.br/ws"
CMSP = "https://splegisws.saopaulo.sp.leg.br/ws/ws2.asmx"
NA_LISTA = 12
# Dar nome a rua, criar data ou evento, reconhecer entidade: quase metade das leis, e de outro tipo.
HOMENAGEM = re.compile(r"utilidade p[úu]blica|denomina|calend[áa]rio|\bdia (municipal|estadual|d[aeo]s?)\b|\bsemana (municipal|estadual|d[aeo]s?)\b"
                       r"|relevante interesse cultural|patrim[ôo]nio (cultural|imaterial|hist[óo]rico)|t[íi]tulo de|capital (estadual|mineira)", re.I)


class Falha(Exception):
    pass


def ler(url, pausa=1.0):
    pedido = urllib.request.Request(url, headers={"Accept": "application/json", "User-Agent": "Mozilla/5.0 quadro-politico/1.0"})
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


# ---------- Casas: (projetos por pessoa ou None, leis por pessoa), com {id na casa: nome} ----------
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


CASAS = [  # cargo, UF, cidade, primeira eleição, coleta
    ("estadual", "MG", None, 2014, minas),
    ("vereador", "SP", "SÃO PAULO", 2016, sao_paulo),
]


def montar(cargo, uf, cidade, eleicao, coletar):
    linhas = json.loads((DADOS / "eleitos" / str(eleicao) / f"{cargo}-{uf}.json").read_text())
    pos = {c: i for i, c in enumerate(linhas["campos"])}
    eleitos = {l[pos["id"]]: l[pos["nome"]] for l in linhas["linhas"] if not cidade or l[pos["municipio"]] == cidade}
    nomes, projetos, leis = coletar(eleicao)
    pares = parear(eleitos, nomes)
    print(f"{cargo} {uf} {eleicao}: {len(pares)} de {len(eleitos)} ligados; sem par:", [n for i, n in eleitos.items() if i not in pares])
    print("  nomes diferentes:", [(eleitos[i], nomes[k]) for i, k in pares.items() if palavras(eleitos[i]) != palavras(nomes[k])])
    if len(pares) < 0.8 * len(eleitos) or not any(leis.values()):
        raise Falha(f"{cargo} {uf} {eleicao}: só {len(pares)} de {len(eleitos)} ligados")
    pessoas = {}
    for id_, k in pares.items():
        outras = [x for x in leis[k] if not HOMENAGEM.search(x[2])]
        outras.sort(key=lambda x: (x[1] or "", x[0] or ""), reverse=True)
        pessoas[id_] = {"projetos": projetos and projetos[k], "leis": len(leis[k]), "homenagens": len(leis[k]) - len(outras), "lista": outras[:NA_LISTA]}
    comum = {c: statistics.median(p[c] for p in pessoas.values()) if projetos or c == "leis" else None for c in ("projetos", "leis")}
    SAIDA.mkdir(exist_ok=True)
    (SAIDA / f"{cargo}-{uf}-{eleicao}.json").write_text(
        json.dumps({"cidade": cidade, "ate": HOJE.isoformat(), "comum": comum, "pessoas": pessoas}, ensure_ascii=False, separators=(",", ":")))


def main():
    falhas = []
    for cargo, uf, cidade, primeira, coletar in CASAS:
        ultima = max(a for a in range(primeira, HOJE.year, 4))  # o mandato começa no ano seguinte ao da eleição
        for eleicao in range(primeira, ultima + 1, 4):
            pronto = (SAIDA / f"{cargo}-{uf}-{eleicao}.json").exists()
            if pronto and eleicao < ultima - 4 and "--tudo" not in sys.argv:
                continue
            try:
                montar(cargo, uf, cidade, eleicao, coletar)
            except (Falha, KeyError, TypeError, ValueError) as e:
                falhas.append(f"{cargo} {uf} {eleicao}: {e!r}")
    if falhas:
        sys.exit("Vale o que já estava gravado. Falhou:\n" + "\n".join(falhas))


if __name__ == "__main__":
    main()
