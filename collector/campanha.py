"""Gera web/data/campanha/{ano}/{cargo ou cargo-UF}.json: de onde veio o dinheiro da campanha de quem venceu
para governador, deputado estadual, prefeito e vereador, e para presidente.

Rodar depois do eleitos.py. O arquivo do TSE passa de 1 GB, mas dentro dele só interessam as receitas de cada
estado: são lidas direto da internet, um pedaço por vez, sem guardar nada. Refaz a eleição mais nova por
12 meses, porque as contas são corrigidas; as outras, só se faltar arquivo. `campanha.py 2022 AC` faz só um estado.
Formato: {"origens": [...], "contas": {sq: [valor por origem, em reais]}}. Nome e CPF de doador nunca são lidos.
"""
import csv, io, json, sys, time, urllib.request, zipfile
from collections import Counter, defaultdict
from concurrent.futures import ThreadPoolExecutor
from datetime import date

from eleitos import CONTAS_DESDE, GERAIS, MUNICIPAIS, OUT, gravar
from legislatura import HOJE
from tse import CDN, ORIGENS, valor

DESTINO = OUT.parent / "campanha"
BLOCO = 1 << 21
CARGOS = {"geral": ("presidente", "governador", "estadual"), "municipal": ("prefeito", "vereador")}


class NaInternet(io.RawIOBase):
    """Arquivo remoto lido por faixas: o zipfile vai direto ao pedaço que interessa."""
    def __init__(self, url):
        self.url, self.pos = url, 0
        with urllib.request.urlopen(urllib.request.Request(url, method="HEAD"), timeout=60) as r:
            self.tamanho = int(r.headers["Content-Length"])

    def readable(self):
        return True

    def seekable(self):
        return True

    def tell(self):
        return self.pos

    def seek(self, onde, de=0):
        self.pos = onde + (0, self.pos, self.tamanho)[de]
        return self.pos

    def readinto(self, b):
        fim = min(self.tamanho, self.pos + len(b))
        if self.pos >= fim:
            return 0
        for tentativa in range(6):
            try:
                pedido = urllib.request.Request(self.url, headers={"Range": f"bytes={self.pos}-{fim - 1}"})
                with urllib.request.urlopen(pedido, timeout=60) as r:
                    if r.status != 206:
                        raise RuntimeError("o TSE não aceitou ler só um pedaço")
                    dado = r.read()
                if len(dado) != fim - self.pos:
                    raise OSError("pedaço cortado")
                break
            except Exception:
                if tentativa == 5:
                    raise
                time.sleep(3 * (tentativa + 1))
        b[:len(dado)] = dado
        self.pos = fim
        return len(dado)


def url_de(ano):
    return f"{CDN}/prestacao_contas/prestacao_de_contas_eleitorais_candidatos_{ano}.zip"


def vencedores(ano, uf):
    """{sq: arquivo de saída} de quem venceu no estado (ou "BR", para presidente)."""
    donos = {}
    for cargo in CARGOS["geral" if ano in GERAIS else "municipal"]:
        nome = cargo if cargo in ("presidente", "governador") else f"{cargo}-{uf}"
        arquivo = OUT / str(ano) / f"{nome}.json"
        if (cargo == "presidente") != (uf == "BR") or not arquivo.exists():
            continue
        dado = json.loads(arquivo.read_text())
        onde = dado["campos"].index("uf")
        donos |= {str(l[0]): nome for l in dado["linhas"] if uf == "BR" or l[onde] == uf}
    return donos


def do_estado(ano, uf):
    donos = vencedores(ano, uf)
    if not donos:
        return {}
    with zipfile.ZipFile(io.BufferedReader(NaInternet(url_de(ano)), BLOCO)) as z:
        contas = defaultdict(Counter)
        with z.open(f"receitas_candidatos_{ano}_{uf}.csv") as f:
            leitor = csv.reader(io.TextIOWrapper(f, "latin-1"), delimiter=";")
            topo = next(leitor)
            sq, origem, v = (topo.index(c) for c in ("SQ_CANDIDATO", "DS_ORIGEM_RECEITA", "VR_RECEITA"))
            for r in leitor:
                if r[sq] in donos:
                    contas[r[sq]][ORIGENS.get(r[origem], "outros")] += valor(r[v])
    por_arquivo = defaultdict(dict)
    for s, c in contas.items():
        por_arquivo[donos[s]][s] = c
    # Uma coluna trocada pelo TSE deixaria quase todos sem conta: melhor parar.
    if len(contas) < 0.8 * len(donos):
        raise RuntimeError(f"{ano} {uf}: só {len(contas)} de {len(donos)} com contas")
    print(f"{ano} {uf}: {len(contas)} de {len(donos)}", flush=True)
    return por_arquivo


def pronto(ano):
    recente = HOJE <= date(ano + 1, 12, 31)
    feitas = DESTINO / str(ano) / "feito.json"
    return feitas.exists() and not recente


def main():
    pedido = sys.argv[1:]
    if len(pedido) == 2:
        for nome, c in do_estado(int(pedido[0]), pedido[1]).items():
            print(nome, len(c), dict(list(c.items())[:2]))
        return
    origens = sorted(set(ORIGENS.values()) | {"outros"})
    falhas = []
    for ano in [a for a in sorted(GERAIS + MUNICIPAIS, reverse=True) if a >= CONTAS_DESDE]:
        if pronto(ano) or pedido and str(ano) not in pedido:
            continue
        cargo = CARGOS["geral" if ano in GERAIS else "municipal"][-1]
        ufs = sorted(f.stem.split("-")[1] for f in (OUT / str(ano)).glob(f"{cargo}-??.json")) + (["BR"] if ano in GERAIS else [])
        juntas, erros = defaultdict(dict), []

        def um(uf):
            try:
                return do_estado(ano, uf)
            except Exception as e:
                erros.append(f"{ano} {uf}: {e}")
                return {}
        with ThreadPoolExecutor(4) as ex:
            for r in ex.map(um, ufs):
                for nome, c in r.items():
                    juntas[nome] |= c
        falhas += erros
        for nome, c in juntas.items():
            if erros and "-" not in nome:  # governador junta os estados: incompleto, vale o anterior
                continue
            gravar(DESTINO / str(ano) / f"{nome}.json", {"origens": origens, "contas": {s: [round(v[o]) for o in origens] for s, v in sorted(c.items())}})
        if not erros and juntas:
            gravar(DESTINO / str(ano) / "feito.json", {"gerado_em": HOJE.isoformat(), "com_contas": sum(map(len, juntas.values()))})
    if falhas:
        sys.exit("\n".join(falhas))


if __name__ == "__main__":
    main()
