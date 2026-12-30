"""Os mais votados da última eleição e de todas as que o TSE publica por candidato (1994 em diante).

Lê o que eleitos.py já gravou e grava web/data/mais-votados/{cargo}.json: sem baixar nada, e sozinho a cada eleição nova.
"""
import json

from legislatura import DADOS

ELEITOS = DADOS / "eleitos"
DESTINO = DADOS / "mais-votados"
CARGOS = ("governador", "estadual")
QUANTOS = 10
CAMPOS = ["id", "nome", "partido", "uf", "votos", "pct", "turno", "bens", "wiki", "foto", "foto_de"]


def do_ano(cargo, ano):
    """Cada eleito como [ano, ...CAMPOS]."""
    saida = []
    for arquivo in sorted((ELEITOS / str(ano)).glob(f"{cargo}*.json")):
        if arquivo.stem.endswith("-jogos"):  # recorte repetido dos mesmos estados
            continue
        dado = json.loads(arquivo.read_text())
        onde = [dado["campos"].index(c) if c in dado["campos"] else None for c in CAMPOS]
        saida += [[ano, *(None if i is None else linha[i] for i in onde)] for linha in dado["linhas"]]
    return saida


def primeiros(linhas):
    """Os mais votados do país ("") e de cada estado."""
    votos, uf = 1 + CAMPOS.index("votos"), 1 + CAMPOS.index("uf")
    ordem = sorted((x for x in linhas if x[votos]), key=lambda x: (-x[votos], -x[0], x[2]))
    return {lugar: [x for x in ordem if lugar in ("", x[uf])][:QUANTOS] for lugar in ["", *sorted({x[uf] for x in ordem})]}


def main():
    DESTINO.mkdir(parents=True, exist_ok=True)
    meta = json.loads((ELEITOS / "meta.json").read_text())
    for cargo in CARGOS:
        anos = sorted(int(a) for a, total in meta["cargos"][cargo].items() if total)
        por_ano = {ano: do_ano(cargo, ano) for ano in anos}
        ultima = por_ano[anos[-1]]
        sem_votos = sum(not x[1 + CAMPOS.index("votos")] for x in ultima)
        if sem_votos > 0.1 * len(ultima):
            raise SystemExit(f"{cargo}: {sem_votos} eleitos de {anos[-1]} sem votos; nada foi gravado")
        dado = {"ano": anos[-1], "desde": anos[0], "eleitos": len(ultima), "campos": ["ano", *CAMPOS],
                "ultima": primeiros(ultima), "todas": primeiros([x for ano in anos for x in por_ano[ano]])}
        (DESTINO / f"{cargo}.json").write_text(json.dumps(dado, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
        print(cargo, anos[0], anos[-1], len(ultima), "eleitos,", sem_votos, "sem votos")


if __name__ == "__main__":
    main()
