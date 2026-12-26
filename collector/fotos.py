"""Fotos de candidatura (TSE) de presidentes, governadores, deputados estaduais, prefeitos e vereadores.

Aqui ficam guardadas as de todos, menos prefeitos de eleições passadas e vereadores, só das capitais: são 58 mil
vereadores por eleição, e o site ficaria pesado demais. As outras o site busca na hora (posicoes.py e api/foto.mjs).

Roda depois do eleitos.py. Os pacotes de fotos têm até 2 GB por estado: aqui só são baixados os pedaços
com as fotos de quem venceu. Grava web/data/eleitos/fotos/{ano}/{número}.webp (até 2008, {uf}-{número}) e a coluna `foto` nas listas.
Quem não tem foto no TSE (ele só publica de 2006 em diante) ganha uma de outra fonte, sempre dita na tela: a coluna
`foto_de` aponta a foto oficial da mesma pessoa em outra eleição, na Câmara ou no Senado; sem nenhuma, vale a do
Wikimedia Commons (coluna `wiki`), guardada em commons/ com autor e licença em commons.json.
Precisa do Pillow, para reduzir o arquivo. Sem lista nova, sai sem baixar nada. Foto que faltar não para nada: a tela mostra as iniciais.
"""
import html, io, json, re, sys, time, urllib.parse, urllib.request, zipfile
from collections import defaultdict
from concurrent.futures import ThreadPoolExecutor

from PIL import Image

from eleitos import CAPITAIS, OUT, chave, gravar
from tse import norm

URL = "https://cdn.tse.jus.br/estatistica/sead/eleicoes/eleicoes{0}/fotos/foto_cand{0}_{1}_div.zip"
CARGOS = ("presidente", "governador", "estadual", "prefeito", "vereador")
FOTOS_DESDE = 2006  # antes, o TSE não publica fotos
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


def de_outra_fonte(ano, ligadas, com_foto, senado):
    """A foto oficial da mesma pessoa em outro lugar: [ano, uf, número] no TSE, ou ["camara" ou "senado", número]."""
    no_tse = [x for x in ligadas or [] if isinstance(x[0], int) and str(chave(x[0], x[2], x[3])) in com_foto[x[0]]]
    if no_tse:
        perto = min(no_tse, key=lambda x: abs(x[0] - ano))
        return [perto[0], perto[2], perto[3]]
    for x in ligadas or []:
        if x[0] == "senador" and str(x[1]) in senado:
            return ["senado", x[1]]
    return next((["camara", x[1]] for x in ligadas or [] if x[0] == "deputado"), None)


MINUTOS_COMMONS = 25  # o Commons é lento: cada coleta traz uma parte e guarda, em vez de estourar o tempo e perder tudo


def do_commons(arquivos):
    """Baixa as fotos {código: arquivo} e guarda {código: [autor, licença, página]}: a licença pede o crédito."""
    pasta, creditos = OUT / "commons", OUT / "commons.json"
    feitos = json.loads(creditos.read_text()) if creditos.exists() else {}
    faltam = [(q, a) for q, a in arquivos.items() if q not in feitos or not (pasta / f"{q}.webp").exists()]
    pasta.mkdir(parents=True, exist_ok=True)

    def abrir(url):
        for tentativa in range(5):
            try:
                with urllib.request.urlopen(urllib.request.Request(url, headers={"User-Agent": "dados-politicos/1.0 (dados abertos)"}), timeout=60) as r:
                    return r.read()
            except Exception as e:
                if tentativa == 4 or getattr(e, "code", 0) == 404:
                    raise
                time.sleep(15 * (tentativa + 1))

    texto = lambda meta, c: re.sub(r"\s+", " ", html.unescape(re.sub(r"<[^>]+>", " ", str(meta.get(c, {}).get("value", ""))))).strip()
    fim = time.monotonic() + MINUTOS_COMMONS * 60
    for i in range(0, len(faltam), 40):
        if time.monotonic() > fim:
            break
        lote = faltam[i:i + 40]
        try:
            r = json.loads(abrir("https://commons.wikimedia.org/w/api.php?" + urllib.parse.urlencode({
                "action": "query", "format": "json", "formatversion": 2, "prop": "imageinfo", "iiprop": "url|extmetadata", "iiurlwidth": 500,
                "iiextmetadatafilter": "Artist|LicenseShortName", "titles": "|".join(f"File:{a}" for _, a in lote)})))["query"]
        except Exception as e:
            print(f"Commons: {type(e).__name__}: {e}", flush=True)
            continue
        de = {x["to"]: x["from"] for x in r.get("normalized", [])}
        infos = {de.get(p["title"], p["title"]): p["imageinfo"][0] for p in r["pages"] if p.get("imageinfo")}
        for q, a in lote:
            if time.monotonic() > fim:
                print("Commons: tempo esgotado, a próxima coleta continua", flush=True)
                break
            info = infos.get(f"File:{a}")
            licenca = info and texto(info["extmetadata"], "LicenseShortName")
            if not licenca:  # sem licença declarada, não usamos
                continue
            try:
                foto = Image.open(io.BytesIO(abrir(info["thumburl"]))).convert("RGB")
                foto.thumbnail((400, 560))
                foto.save(pasta / f"{q}.webp", "WEBP", quality=82)
                feitos[q] = [texto(info["extmetadata"], "Artist")[:120] or "autor não informado", licenca, info["descriptionurl"]]
            except Exception as e:
                print(f"foto do Commons {q}: {type(e).__name__}", flush=True)
            time.sleep(0.2)
    gravar(creditos, feitos)
    print(f"Commons: {len(feitos)} fotos, de {len(arquivos)} pedidas", flush=True)
    return set(feitos)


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
            if ano >= FOTOS_DESDE and str(chave(ano, uf, x[col["id"]])) not in com_foto[ano] and (cargo not in PEQUENAS or cargo == "prefeito" and ano == ultima or norm(x[col["municipio"]]) == CAPITAIS.get(uf)):
                pedidos[ano, uf][x[col["id"]]] = (240, 336) if cargo in PEQUENAS else (322, 450)
    with ThreadPoolExecutor(12) as ex:
        for ano, feitas in ex.map(do_estado, pedidos.items()):
            com_foto[ano] |= feitas
    senado = {f.stem for f in (OUT.parent / "senado" / "fotos").glob("*.webp")}
    sem_oficial = {}  # código: 0 para presidente e governador, que vêm primeiro
    for arq, ano, dado, col in listas:
        dado["campos"] += ["foto", "foto_de"]
        for x in dado["linhas"]:
            tem = str(chave(ano, x[col["uf"]], x[col["id"]])) in com_foto[ano]
            outra = None if tem else de_outra_fonte(ano, x[col["tambem"]], com_foto, senado)
            x += [int(tem), outra]
            if not tem and not outra and x[col["wiki"]]:
                sem_oficial[x[col["wiki"]]] = min(sem_oficial.get(x[col["wiki"]], 1), int(arq.stem.split("-")[0] not in ("presidente", "governador")))
    arquivos = json.loads((OUT / "wikidata.json").read_text()) if listas else {}
    livres = do_commons({q: arquivos[q] for q in sorted(sem_oficial, key=lambda q: (sem_oficial[q], q)) if q in arquivos}) if sem_oficial else set()
    for arq, ano, dado, col in listas:
        for x in dado["linhas"]:  # só fica o código de quem usa a foto de lá
            if x[col["wiki"]] not in livres or x[-2] or x[-1]:
                x[col["wiki"]] = None
        gravar(arq, dado)


if __name__ == "__main__":
    main()
