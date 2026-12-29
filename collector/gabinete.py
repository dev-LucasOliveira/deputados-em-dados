"""Gera web/data/gabinete.json: telefone, e-mail, sala e redes de quem está no cargo hoje.

Rodar depois do build.py. Quem não está em exercício fica fora: o contato já é de outra pessoa.
"""
import json, sys, time, urllib.request
from concurrent.futures import ThreadPoolExecutor
from urllib.parse import urlsplit

from legislatura import DADOS as OUT, HOJE

API = "https://dadosabertos.camara.leg.br/api/v2/deputados"
REDES = {"instagram.com": "Instagram", "facebook.com": "Facebook", "twitter.com": "X", "x.com": "X",
         "youtube.com": "YouTube", "tiktok.com": "TikTok", "linkedin.com": "LinkedIn", "threads.net": "Threads"}


def ler(url):
    req = urllib.request.Request(url, headers={"Accept": "application/json", "User-Agent": "republica-transparente/1.0"})
    for tentativa in range(5):
        try:
            with urllib.request.urlopen(req, timeout=30) as r:
                return json.load(r)["dados"]
        except Exception as e:
            erro = e
            time.sleep(2 * (tentativa + 1))
    sys.exit(f"API da Câmara falhou em {url}: {erro}")  # o arquivo anterior continua valendo


def redes(links):
    """[[nome da rede, link]], uma por rede; link sem perfil ou de site desconhecido fica de fora."""
    saida = {}
    for link in links or []:
        link = link.strip()
        partes = urlsplit(link if "://" in link else f"https://{link}")
        host = (partes.hostname or "").removeprefix("www.").removeprefix("m.").removeprefix("pt-br.")
        if partes.scheme in ("http", "https") and host in REDES and partes.path.strip("/"):
            saida.setdefault(REDES[host], partes._replace(scheme="https").geturl())
    return [[nome, link] for nome, link in saida.items()]


def contato(dep_id):
    status = ler(f"{API}/{dep_id}")
    g = status["ultimoStatus"].get("gabinete") or {}
    # Fora do exercício a Câmara ainda pode devolver o status antigo.
    if status["ultimoStatus"].get("situacao") != "Exercício":
        return dep_id, None
    d = {"telefone": g.get("telefone"), "email": g.get("email"), "predio": g.get("predio"),
         "sala": g.get("sala"), "redes": redes(status.get("redeSocial"))}
    return dep_id, {k: v for k, v in d.items() if v}


def main():
    ids, pagina = [], 1
    while lote := ler(f"{API}?itens=100&pagina={pagina}&ordem=ASC&ordenarPor=id"):
        ids += [d["id"] for d in lote]
        pagina += 1
    with ThreadPoolExecutor(6) as ex:
        contatos = {str(i): c for i, c in ex.map(contato, ids) if c}
    if len(contatos) < 400:
        sys.exit(f"só {len(contatos)} contatos: gabinete.json não foi alterado")
    (OUT / "gabinete.json").write_text(json.dumps(
        {"gerado_em": HOJE.isoformat(), "deputados": contatos}, ensure_ascii=False, separators=(",", ":")))
    print(f"gabinete.json: {len(contatos)} deputados, {sum('telefone' in c for c in contatos.values())} com telefone,"
          f" {sum('redes' in c for c in contatos.values())} com redes")


if __name__ == "__main__":
    main()
