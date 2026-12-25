"""Fotos oficiais de candidatura (TSE) de presidentes, governadores, deputados estaduais, prefeitos e vereadores.

Aqui ficam guardadas as de todos, menos prefeitos de eleições passadas e vereadores, só das capitais: são 58 mil
vereadores por eleição, e o site ficaria pesado demais. As outras o site busca na hora (posicoes.py e api/foto.mjs).

Roda depois do eleitos.py. Os pacotes de fotos têm até 2 GB por estado: aqui só são baixados os pedaços
com as fotos de quem venceu. Grava web/data/eleitos/fotos/{ano}/{número}.webp (até 2008, {uf}-{número}) e a coluna `foto` nas listas.
Precisa do Pillow, para reduzir o arquivo. Sem lista nova, sai sem baixar nada. Foto que faltar não para nada: a tela mostra as iniciais.
"""
import io, json, re, sys, urllib.request, zipfile
from collections import defaultdict
from concurrent.futures import ThreadPoolExecutor

from PIL import Image

from eleitos import CAPITAIS, OUT, chave, gravar
from tse import norm

URL = "https://cdn.tse.jus.br/estatistica/sead/eleicoes/eleicoes{0}/fotos/foto_cand{0}_{1}_div.zip"
CARGOS = ("presidente", "governador", "estadual", "prefeito", "vereador")
PEQUENAS = ("prefeito", "vereador")  # nas listas a foto deles é pequena: arquivo menor


def numero_da_foto(nome):
    """Muda com o ano: FBA10109_div.png (2006), BA50000000002_div.jpg (2012), FBA50002087677_div.jpg (2024)."""
    achado = re.search(r"^F?[A-Z]{2}(\d+)_div\.(?:jpe?g|png)$", nome.split("/")[-1], re.I)
    return int(achado[1]) if achado else None


class Remoto(io.RawIOBase):
    """Arquivo na internet lido aos pedaços, para abrir um zip sem baixar tudo."""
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

    def seek(self, p, de=0):
        self.pos = p + (0, self.pos, self.tamanho)[de]
        return self.pos

    def readinto(self, b):
        n = min(len(b), self.tamanho - self.pos)
        if n <= 0:
            return 0
        pedido = urllib.request.Request(self.url, headers={"Range": f"bytes={self.pos}-{self.pos + n - 1}"})
        for tentativa in range(4):
            try:
                with urllib.request.urlopen(pedido, timeout=60) as r:
                    if r.status != 206:
                        raise RuntimeError("o TSE não aceitou o pedido de um pedaço")
                    dado = r.read()
                break
            except OSError:
                if tentativa == 3:
                    raise
        b[:len(dado)] = dado
        self.pos += len(dado)
        return len(dado)


def do_estado(tarefa):
    (ano, uf), numeros = tarefa  # {número: tamanho máximo}
    feitas = set()
    try:
        z = zipfile.ZipFile(io.BufferedReader(Remoto(URL.format(ano, uf)), 1 << 16))
        for nome in z.namelist():
            num = numero_da_foto(nome)
            if num not in numeros:
                continue
            try:
                foto = Image.open(io.BytesIO(z.read(nome))).convert("RGB")
                foto.thumbnail(numeros[num])
                destino = OUT / "fotos" / str(ano) / f"{chave(ano, uf, num)}.webp"
                destino.parent.mkdir(parents=True, exist_ok=True)
                foto.save(destino, "WEBP", quality=82)
                feitas.add(str(chave(ano, uf, num)))
            except Exception as e:
                print(f"foto {nome}: {type(e).__name__}", flush=True)
    except Exception as e:
        print(f"fotos {ano} {uf}: {type(e).__name__}: {e}", flush=True)
    print(f"fotos {ano} {uf}: {len(feitas)} de {len(numeros)}", flush=True)
    return ano, feitas


def do_senado():
    """Senadores de todos os mandatos: o Senado manda cada foto com até 300 KB, e a tela demorava a abrir."""
    pasta = OUT.parent / "senado" / "fotos"
    pasta.mkdir(parents=True, exist_ok=True)
    ids = {s["id"] for f in OUT.parent.glob("**/senado/senadores.json") for s in json.loads(f.read_text())}

    def baixar(i):
        if (pasta / f"{i}.webp").exists():
            return
        try:
            with urllib.request.urlopen(f"https://legis.senado.leg.br/senadores/fotos-oficiais/{i}", timeout=60) as r:
                foto = Image.open(io.BytesIO(r.read())).convert("RGB")
            foto.thumbnail((480, 640))
            foto.save(pasta / f"{i}.webp", "WEBP", quality=82)
        except Exception as e:
            print(f"foto do senador {i}: {type(e).__name__}", flush=True)

    with ThreadPoolExecutor(4) as ex:
        list(ex.map(baixar, ids))


def main():
    do_senado()
    so = set(sys.argv[1:])  # `fotos.py governador presidente` limita os cargos
    listas, pedidos = [], defaultdict(dict)
    com_foto = defaultdict(set)
    for f in OUT.glob("fotos/*/*.webp"):
        com_foto[int(f.parent.name)].add(f.stem)
    arquivos = sorted(OUT.glob("*/*.json"))
    ultima = max((int(a.parent.name) for a in arquivos if a.stem.startswith("prefeito")), default=0)
    for arq in arquivos:
        ano, cargo = int(arq.parent.name), arq.stem.split("-")[0]
        if cargo not in CARGOS or so and cargo not in so:
            continue
        dado = json.loads(arq.read_text())
        if "foto" in dado["campos"]:
            continue
        col = {c: i for i, c in enumerate(dado["campos"])}
        listas.append((arq, ano, dado, col))
        for x in dado["linhas"]:
            uf = x[col["uf"]]
            if str(chave(ano, uf, x[col["id"]])) not in com_foto[ano] and (cargo not in PEQUENAS or cargo == "prefeito" and ano == ultima or norm(x[col["municipio"]]) == CAPITAIS.get(uf)):
                pedidos[ano, uf][x[col["id"]]] = (240, 336) if cargo in PEQUENAS else (322, 450)
    with ThreadPoolExecutor(12) as ex:
        for ano, feitas in ex.map(do_estado, pedidos.items()):
            com_foto[ano] |= feitas
    for arq, ano, dado, col in listas:
        dado["campos"].append("foto")
        dado["linhas"] = [x + [1 if str(chave(ano, x[col["uf"]], x[col["id"]])) in com_foto[ano] else 0] for x in dado["linhas"]]
        gravar(arq, dado)


if __name__ == "__main__":
    main()
