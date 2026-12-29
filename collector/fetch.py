"""Baixa os arquivos brutos de dados abertos da Câmara (cache em data/raw)."""
import sys, json, time, urllib.request, zipfile
from concurrent.futures import ThreadPoolExecutor

import votos_antigos
from legislatura import LEG, RAW, YEARS, HOJE

B = "https://dadosabertos.camara.leg.br/arquivos"

# Primeiro ano que a Câmara publica de cada arquivo. Antes disso não há o que baixar; daí em diante,
# arquivo que falta é falha e derruba a coleta.
PRIMEIRO_ANO = {"cota": 2008, "votacoesVotos": 2001, "votacoesOrientacoes": 2003}


def files():
    out = []
    for y in YEARS:
        for d, n in [("proposicoes", "proposicoes"), ("proposicoesAutores", "proposicoesAutores"),
                     ("proposicoesTemas", "proposicoesTemas"), ("votacoes", "votacoes"),
                     ("votacoesVotos", "votacoesVotos"), ("votacoesOrientacoes", "votacoesOrientacoes"),
                     ("eventos", "eventos"), ("eventosPresencaDeputados", "eventosPresencaDeputados")]:
            if y >= PRIMEIRO_ANO.get(n, 0):
                out.append((f"{n}-{y}.json", f"{B}/{d}/json/{n}-{y}.json"))
        if y >= PRIMEIRO_ANO["cota"]:
            out.append((f"cota-{y}.csv.zip", f"https://www.camara.leg.br/cotas/Ano-{y}.csv.zip"))
    return out

def get(item):
    name, url = item
    dest = RAW / name
    if dest.exists() and dest.stat().st_size > 0:
        return f"ok(cache) {name}"
    tmp = dest.with_suffix(dest.suffix + ".part")
    tmp.unlink(missing_ok=True)
    last = None
    for attempt in range(8):
        try:
            # A Câmara às vezes corta arquivo grande no meio: continua de onde parou.
            ja = tmp.stat().st_size if tmp.exists() else 0
            headers = {"User-Agent": "republica-transparente/1.0"} | ({"Range": f"bytes={ja}-"} if ja else {})
            with urllib.request.urlopen(urllib.request.Request(url, headers=headers), timeout=60) as r:
                if r.status != 206:
                    ja = 0
                expected = ja + int(r.headers.get("Content-Length") or 0)
                with open(tmp, "ab" if ja else "wb") as f:
                    while chunk := r.read(1 << 20):
                        f.write(chunk)
            if expected > ja and tmp.stat().st_size != expected:
                raise IOError(f"incompleto {tmp.stat().st_size}/{expected}")
            tmp.rename(dest)
            return f"baixado {name}"
        except Exception as e:
            last = e
            # Na virada do ano a Câmara ainda não publicou os arquivos novos.
            if getattr(e, "code", None) == 404 and f"-{HOJE.year}." in name:
                tmp.unlink(missing_ok=True)
                return f"ainda não publicado {name}"
            if getattr(e, "code", None) == 416:  # o arquivo mudou no servidor: recomeça
                tmp.unlink(missing_ok=True)
            time.sleep(attempt)
    tmp.unlink(missing_ok=True)
    return f"ERRO {name}: {last}"

def ler_api(req):
    """A API da Câmara às vezes não responde: insiste por alguns minutos antes de desistir."""
    for tentativa in range(16):
        try:
            with urllib.request.urlopen(req, timeout=30) as r:
                return json.load(r)["dados"]
        except Exception as e:
            if tentativa == 15:
                raise
            print(f"API sem resposta ({e}), tentando de novo", flush=True)
            time.sleep(min(60, 5 * (tentativa + 1)))


def fetch_deputados():
    """Lista paginada dos deputados da legislatura, sobrescrevendo pelo status mais recente."""
    dest = RAW / "deputados.json"
    if dest.exists():
        return "ok(cache) deputados.json"
    seen = {}
    # 1) Histórico completo da legislatura (sobrescreve registros repetidos pelo mais recente)
    page = 1
    while True:
        url = f"https://dadosabertos.camara.leg.br/api/v2/deputados?idLegislatura={LEG}&itens=100&pagina={page}&ordem=ASC&ordenarPor=id&formato=json"
        req = urllib.request.Request(url, headers={"User-Agent": "republica-transparente/1.0"})
        dados = ler_api(req)
        if not dados:
            break
        for d in dados:
            # Até 2007 a lista traz gente de outro mandato, com o número do mandato errado.
            if LEG > votos_antigos.ULTIMO or d["idLegislatura"] == LEG:
                seen[d["id"]] = d
        if len(dados) < 100:
            break
        page += 1
    # 2) Listagem oficial em exercício atual (garante partido e foto vigentes hoje)
    page = 1
    while True:
        url = f"https://dadosabertos.camara.leg.br/api/v2/deputados?itens=100&pagina={page}&ordem=ASC&ordenarPor=id&formato=json"
        req = urllib.request.Request(url, headers={"User-Agent": "republica-transparente/1.0"})
        dados = ler_api(req)
        if not dados:
            break
        for d in dados:
            # Entre fevereiro e maio da virada, quem está em exercício já é da legislatura seguinte.
            if d["idLegislatura"] == LEG:
                seen[d["id"]] = d
        if len(dados) < 100:
            break
        page += 1
    for did, d in list(seen.items()):  # mandato antigo: a lista às vezes vem sem o nome, que está na ficha
        if d["nome"]:
            continue
        req = urllib.request.Request(f"https://dadosabertos.camara.leg.br/api/v2/deputados/{did}",
                                     headers={"User-Agent": "republica-transparente/1.0", "Accept": "application/json"})
        ficha = ler_api(req)
        d["nome"] = (ficha.get("ultimoStatus") or {}).get("nome") or ficha.get("nomeCivil")
        if not d["nome"]:
            print(f"sem nome na Câmara, fica de fora: {did}", flush=True)
            del seen[did]
    dest.write_text(json.dumps({"dados": list(seen.values())}, ensure_ascii=False))
    return f"baixado deputados.json ({len(seen)})"

def get_historico(did):
    url = f"https://dadosabertos.camara.leg.br/api/v2/deputados/{did}/historico"
    last = None
    for attempt in range(8):
        try:
            req = urllib.request.Request(url, headers={"User-Agent": "republica-transparente/1.0", "Accept": "application/json"})
            with urllib.request.urlopen(req, timeout=60) as r:
                return did, json.load(r)["dados"]
        except Exception as e:
            last = e
            time.sleep(2 * (attempt + 1))
    print(f"ERRO historico {did}: {last}", flush=True)
    return did, None

def fetch_historicos():
    """Entradas e saídas de exercício (licenças, suplências) de cada deputado."""
    dest = RAW / "historicos.json"
    if dest.exists():
        return "ok(cache) historicos.json"
    ids = [d["id"] for d in json.loads((RAW / "deputados.json").read_text())["dados"]]
    with ThreadPoolExecutor(4) as ex:
        hist = dict(ex.map(get_historico, ids))
    falhas = sum(1 for h in hist.values() if h is None)
    if falhas:  # sem histórico, licença voltaria a contar como falta
        sys.exit(f"{falhas} histórico(s) falharam")
    dest.write_text(json.dumps({"dados": hist}, ensure_ascii=False))
    return f"baixado historicos.json ({len(hist)})"

if __name__ == "__main__":
    RAW.mkdir(parents=True, exist_ok=True)
    print(fetch_deputados())
    print(fetch_historicos())
    with ThreadPoolExecutor(4) as ex:
        erros = 0
        for msg in ex.map(get, files()):
            erros += msg.startswith("ERRO")
            print(msg, flush=True)
    votos_antigos.baixar()
    if erros:  # não publicar dados pela metade
        sys.exit(f"{erros} arquivo(s) falharam")
