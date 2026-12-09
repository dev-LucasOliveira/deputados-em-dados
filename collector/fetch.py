"""Baixa os arquivos brutos de dados abertos da Câmara (cache em data/raw)."""
import sys, json, urllib.request, zipfile
from pathlib import Path
from concurrent.futures import ThreadPoolExecutor

RAW = Path(__file__).resolve().parent.parent / "data" / "raw"
B = "https://dadosabertos.camara.leg.br/arquivos"
YEARS = [2023, 2024, 2025, 2026]  # legislatura 57 (2023-2027)

def files():
    out = []
    for y in YEARS:
        for d, n in [("proposicoes", "proposicoes"), ("proposicoesAutores", "proposicoesAutores"),
                     ("proposicoesTemas", "proposicoesTemas"), ("votacoes", "votacoes"),
                     ("votacoesVotos", "votacoesVotos"), ("votacoesOrientacoes", "votacoesOrientacoes"),
                     ("eventos", "eventos"), ("eventosPresencaDeputados", "eventosPresencaDeputados")]:
            out.append((f"{n}-{y}.json", f"{B}/{d}/json/{n}-{y}.json"))
        out.append((f"cota-{y}.csv.zip", f"https://www.camara.leg.br/cotas/Ano-{y}.csv.zip"))
    return out

def get(item):
    name, url = item
    dest = RAW / name
    if dest.exists() and dest.stat().st_size > 0:
        return f"ok(cache) {name}"
    tmp = dest.with_suffix(dest.suffix + ".part")
    last = None
    for attempt in range(4):
        try:
            req = urllib.request.Request(url, headers={"User-Agent": "quadro-politico/1.0"})
            with urllib.request.urlopen(req, timeout=120) as r, open(tmp, "wb") as f:
                expected = int(r.headers.get("Content-Length") or 0)
                while chunk := r.read(1 << 20):
                    f.write(chunk)
            if expected and tmp.stat().st_size != expected:
                raise IOError(f"incompleto {tmp.stat().st_size}/{expected}")
            tmp.rename(dest)
            return f"baixado {name}"
        except Exception as e:
            last = e
    tmp.unlink(missing_ok=True)
    return f"ERRO {name}: {last}"

def fetch_deputados():
    """Lista paginada dos deputados da legislatura 57, sobrescrevendo pelo status mais recente."""
    dest = RAW / "deputados.json"
    if dest.exists():
        return "ok(cache) deputados.json"
    seen = {}
    # 1) Histórico completo da legislatura 57 (sobrescreve registros repetidos pelo mais recente)
    page = 1
    while True:
        url = f"https://dadosabertos.camara.leg.br/api/v2/deputados?idLegislatura=57&itens=100&pagina={page}&ordem=ASC&ordenarPor=id&formato=json"
        req = urllib.request.Request(url, headers={"User-Agent": "quadro-politico/1.0"})
        with urllib.request.urlopen(req, timeout=60) as r:
            dados = json.load(r)["dados"]
        if not dados:
            break
        for d in dados:
            seen[d["id"]] = d
        if len(dados) < 100:
            break
        page += 1
    # 2) Listagem oficial em exercício atual (garante partido e foto vigentes hoje)
    page = 1
    while True:
        url = f"https://dadosabertos.camara.leg.br/api/v2/deputados?itens=100&pagina={page}&ordem=ASC&ordenarPor=id&formato=json"
        req = urllib.request.Request(url, headers={"User-Agent": "quadro-politico/1.0"})
        with urllib.request.urlopen(req, timeout=60) as r:
            dados = json.load(r)["dados"]
        if not dados:
            break
        for d in dados:
            seen[d["id"]] = d
        if len(dados) < 100:
            break
        page += 1
    dest.write_text(json.dumps({"dados": list(seen.values())}, ensure_ascii=False))
    return f"baixado deputados.json ({len(seen)})"

if __name__ == "__main__":
    RAW.mkdir(parents=True, exist_ok=True)
    print(fetch_deputados())
    with ThreadPoolExecutor(4) as ex:
        for msg in ex.map(get, files()):
            print(msg, flush=True)
