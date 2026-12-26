"""Fotos de candidatura (TSE) de presidentes, governadores, deputados estaduais, prefeitos e vereadores.

Aqui ficam guardadas as de todos, menos prefeitos de eleições passadas e vereadores, só das capitais: são 58 mil
vereadores por eleição, e o site ficaria pesado demais. As outras o site busca na hora (posicoes.py e api/foto.mjs).

Roda depois do eleitos.py. Os pacotes de fotos têm até 2 GB por estado: aqui só são baixados os pedaços
com as fotos de quem venceu. Grava web/data/eleitos/fotos/{ano}/{número}.webp (até 2008, {uf}-{número}) e a coluna `foto` nas listas.
Quem não tem foto no TSE (ele só publica de 2006 em diante) ganha uma de outra fonte, sempre dita na tela: a coluna
`foto_de` aponta a foto oficial da mesma pessoa em outra eleição, na Câmara ou no Senado; sem nenhuma, vale a do
Wikimedia Commons (coluna `wiki`), guardada em commons/ com autor e licença em commons.json.
Até 2016, e em parte de 2018, o TSE publicou as fotos em preto e branco: `foto` vale 2 e, se houver uma colorida da mesma
pessoa, ela é apontada do mesmo jeito. Para senadores, a troca fica em senado/fotos.json, com a origem.
Precisa do Pillow, para reduzir o arquivo. Sem lista nova, sai sem baixar nada. Foto que faltar não para nada: a tela mostra as iniciais.
"""
import html, io, json, re, shutil, sys, time, urllib.parse, urllib.request, zipfile
from collections import defaultdict
from concurrent.futures import ThreadPoolExecutor
from functools import cache

from PIL import Image

from eleitos import CAPITAIS, OUT, chave, gravar, na_wikipedia, nascido, wikidata
from tse import norm

URL = "https://cdn.tse.jus.br/estatistica/sead/eleicoes/eleicoes{0}/fotos/foto_cand{0}_{1}_div.zip"
CARGOS = ("presidente", "governador", "estadual", "prefeito", "vereador")
FOTOS_DESDE = 2006  # antes, o TSE não publica fotos
PEQUENAS = ("prefeito", "vereador")  # nas listas a foto deles é pequena: arquivo menor
ANOS_PERTO = 8  # uma foto colorida de mais longe que isso não substitui a daquela eleição

# Retratos oficiais no Wikimedia Commons, para a foto do presidente ser da época dele. Os outros vêm da Wikidata.
_FHC, _LULA = "Fernando Henrique Cardoso (1999).jpg", "Lula - foto oficial - 05 jan 2007 (3x4).jpg"
_DILMA = "Dilma Rousseff - foto oficial 2011-01-09 (cropped).jpg"
RETRATOS = {"presidente-1994": _FHC, "presidente-1998": _FHC, "Q230578": _FHC, "presidente-2002": _LULA, "presidente-2006": _LULA,
            "presidente-2010": _DILMA, "presidente-2014": _DILMA, "presidente-2018": "Jair Bolsonaro 2019 Portrait (3x4 cropped).jpg"}


def tem_cor(arquivo):
    """Falso em foto preto e branco: a diferença média entre o canal mais forte e o mais fraco é quase zero."""
    with Image.open(arquivo) as foto:
        _, cor, luz = foto.convert("RGB").resize((40, 56)).convert("HSV").split()
    pontos = list(zip(cor.getdata(), luz.getdata()))
    return sum(c * v / 255 for c, v in pontos) / len(pontos) >= 4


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


def abrir(url):
    with urllib.request.urlopen(url, timeout=60) as r:
        return r.read()


def salvar(dado, destino, tamanho):
    foto = Image.open(io.BytesIO(dado)).convert("RGB")
    foto.thumbnail(tamanho)
    foto.save(destino, "WEBP", quality=82)


FOTO_DA_CAMARA = "https://www.camara.leg.br/internet/deputado/bandep/{}.jpg"


@cache
def camara_em_cor(i):
    try:
        return tem_cor(io.BytesIO(abrir(FOTO_DA_CAMARA.format(i))))
    except Exception:
        return False


def do_senado(em_cor):
    """Senadores de todos os mandatos: o Senado manda cada foto com até 300 KB, e a tela demorava a abrir.
    Quem ele não tem, ou só tem em preto e branco, ganha a de outra fonte, no mesmo arquivo. A origem vai para
    senado/fotos.json: {id: ["tse", ano], ["camara"], ["commons", código], ["pb"] (só há a em preto e branco) ou null (sem foto)}."""
    pasta, registro = OUT.parent / "senado" / "fotos", OUT.parent / "senado" / "fotos.json"
    pasta.mkdir(parents=True, exist_ok=True)
    origem = json.loads(registro.read_text()) if registro.exists() else {}
    ids = sorted({str(s["id"]) for f in OUT.parent.glob("**/senado/senadores.json") for s in json.loads(f.read_text())})

    def baixar(i):
        """Verdadeiro quando a foto em uso é a do Senado."""
        if (pasta / f"{i}.webp").exists() and i not in origem:
            return True
        try:
            salvar(abrir(f"https://legis.senado.leg.br/senadores/fotos-oficiais/{i}"), pasta / f"{i}.webp", (480, 640))
            return True
        except Exception as e:
            print(f"foto do senador {i}: {type(e).__name__}", flush=True)
            return origem.get(i) == ["pb"] and (pasta / f"{i}.webp").exists()

    with ThreadPoolExecutor(4) as ex:
        do_proprio = dict(zip(ids, ex.map(baixar, ids)))
    faltam = {i: "pb" if ok else None for i, ok in do_proprio.items() if not ok or not tem_cor(pasta / f"{i}.webp")}
    ligacoes = json.loads((OUT / "ligacoes.json").read_text())
    novas, sem = {}, []
    for i in faltam:
        no_tse = [x for x in ligacoes.get(f"senador/{i}", []) if isinstance(x[0], int) and str(chave(x[0], x[2], x[3])) in em_cor[x[0]]]
        na_camara = next((x[1] for x in ligacoes.get(f"senador/{i}", []) if x[0] == "deputado" and camara_em_cor(x[1])), None)
        if no_tse:
            ano, _, uf, num = min(no_tse, key=lambda x: x[0])[:4]  # a mais antiga: quase todos os que faltam são dos anos 1990
            shutil.copyfile(OUT / "fotos" / str(ano) / f"{chave(ano, uf, num)}.webp", pasta / f"{i}.webp")
            novas[i] = ["tse", ano]
            continue
        try:
            if na_camara:
                salvar(abrir(FOTO_DA_CAMARA.format(na_camara)), pasta / f"{i}.webp", (480, 640))
                novas[i] = ["camara"]
                continue
        except Exception as e:
            print(f"foto do senador {i} na Câmara: {type(e).__name__}", flush=True)
        sem.append(i)

    wiki, codigos = wikidata() if sem else {}, {}
    arquivos = {q: img for gente in wiki.values() for q, _, img in gente} | RETRATOS
    for i in sem:
        try:
            p = json.loads(abrir(urllib.request.Request(f"https://legis.senado.leg.br/dadosabertos/senador/{i}.json", headers={"Accept": "application/json"})))["DetalheParlamentar"]["Parlamentar"]
            quem = p["IdentificacaoParlamentar"]
            codigos[i] = na_wikipedia({"NM_CANDIDATO": quem["NomeCompletoParlamentar"], "NM_URNA_CANDIDATO": quem["NomeParlamentar"], "cargo": "SENADOR",
                                       "DT_NASCIMENTO": nascido(p["DadosBasicosParlamentar"].get("DataNascimento"))}, wiki)
        except Exception as e:
            print(f"sem os dados pessoais do senador {i}: {type(e).__name__}", flush=True)
    livres = do_commons({q: arquivos[q] for q in codigos.values() if q})
    for i in sem:
        q = codigos.get(i)
        do_commons_em_cor = q in livres and (faltam[i] is None or tem_cor(OUT / "commons" / f"{q}.webp"))
        if do_commons_em_cor:
            shutil.copyfile(OUT / "commons" / f"{q}.webp", pasta / f"{i}.webp")
            novas[i] = ["commons", q]
        elif not wiki and origem.get(i, ["pb"])[0] == "commons" and (pasta / f"{i}.webp").exists():
            novas[i] = origem[i]  # a Wikidata não respondeu: fica a que já tínhamos
        else:
            novas[i] = ["pb"] if faltam[i] else None
    gravar(registro, novas)
    print(f"senadores: {len(ids)}, {len(faltam)} sem foto colorida no Senado, {sum(v is None for v in novas.values())} seguem sem foto", flush=True)


def de_outra_fonte(ano, ligadas, com_foto, senado, em_cor=False):
    """A foto oficial da mesma pessoa em outro lugar: [ano, uf, número] no TSE, ou ["camara" ou "senado", número].
    `em_cor`: só serve colorida, e do TSE só de até ANOS_PERTO anos de distância."""
    no_tse = [x for x in ligadas or [] if isinstance(x[0], int) and str(chave(x[0], x[2], x[3])) in com_foto[x[0]]
              and (not em_cor or abs(x[0] - ano) <= ANOS_PERTO)]
    if no_tse:
        perto = min(no_tse, key=lambda x: abs(x[0] - ano))
        return [perto[0], perto[2], perto[3]]
    for x in ligadas or []:
        if x[0] == "senador" and str(x[1]) in senado:
            return ["senado", x[1]]
    return next((["camara", x[1]] for x in ligadas or [] if x[0] == "deputado" and (not em_cor or camara_em_cor(x[1]))), None)


MINUTOS_COMMONS = 25  # o Commons é lento: cada coleta traz uma parte e guarda, em vez de estourar o tempo e perder tudo


def do_commons(arquivos):
    """Baixa as fotos {código: arquivo} e guarda {código: [autor, licença, página]}: a licença pede o crédito."""
    pasta, creditos = OUT / "commons", OUT / "commons.json"
    feitos = json.loads(creditos.read_text()) if creditos.exists() else {}
    limpo = lambda nome: urllib.parse.unquote(nome).split("File:")[-1].replace("_", " ")
    # Também baixa de novo quem passou a usar outro arquivo.
    faltam = [(q, a) for q, a in arquivos.items() if q not in feitos or not (pasta / f"{q}.webp").exists() or limpo(feitos[q][2]) != limpo(a)]
    pasta.mkdir(parents=True, exist_ok=True)

    def insistir(url):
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
            r = json.loads(insistir("https://commons.wikimedia.org/w/api.php?" + urllib.parse.urlencode({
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
                foto = Image.open(io.BytesIO(insistir(info["thumburl"]))).convert("RGB")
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
    with ThreadPoolExecutor() as ex:
        em_cor = {ano: {n for n, cor in zip(nomes, ex.map(lambda n: tem_cor(OUT / "fotos" / str(ano) / f"{n}.webp"), nomes)) if cor}
                  for ano, nomes in com_foto.items()}
    em_cor = defaultdict(set, em_cor)
    do_senado(em_cor)
    trocadas = json.loads((OUT.parent / "senado" / "fotos.json").read_text())
    senado = {f.stem for f in (OUT.parent / "senado" / "fotos").glob("*.webp")} - {i for i, o in trocadas.items() if o != ["pb"]}
    senado_em_cor = senado - set(trocadas)
    pedidas = {}  # código: 0 para presidente e governador, que vêm primeiro
    for arq, ano, dado, col in listas:
        cargo = arq.stem.split("-")[0]
        dado["campos"] += ["foto", "foto_de"]
        for x in dado["linhas"]:
            num = str(chave(ano, x[col["uf"]], x[col["id"]]))
            tem = 1 if num in em_cor[ano] else 2 if num in com_foto[ano] else 0
            retrato = tem != 1 and f"{cargo}-{ano}" in RETRATOS
            outra = None if tem == 1 or retrato else de_outra_fonte(ano, x[col["tambem"]], em_cor if tem else com_foto, senado_em_cor if tem else senado, em_cor=bool(tem))
            if retrato:
                x[col["wiki"]] = f"{cargo}-{ano}"
            elif tem == 1 or outra or tem and cargo != "governador":  # foto de outra época só troca a em preto e branco de quem é mais procurado
                x[col["wiki"]] = None
            x += [tem, outra]
            if x[col["wiki"]]:
                pedidas[x[col["wiki"]]] = min(pedidas.get(x[col["wiki"]], 1), int(cargo not in ("presidente", "governador")))
    arquivos = json.loads((OUT / "wikidata.json").read_text()) | RETRATOS if listas else {}
    livres = do_commons({q: arquivos[q] for q in sorted(pedidas, key=lambda q: (pedidas[q], q)) if q in arquivos}) if pedidas else set()
    for arq, ano, dado, col in listas:
        for x in dado["linhas"]:  # só fica o código de quem usa a foto de lá
            q = x[col["wiki"]]
            if q and (q not in livres or x[-2] and not tem_cor(OUT / "commons" / f"{q}.webp")):
                x[col["wiki"]] = None
        gravar(arq, dado)


if __name__ == "__main__":
    main()
