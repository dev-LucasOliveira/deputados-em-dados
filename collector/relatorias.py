"""Gera web/data/relatorias.json: projetos de que cada deputado é o relator mais recente.

A Câmara publica só o último relator de cada proposta, e os arquivos trazem as numeradas nos
anos da legislatura: relatorias anteriores e de projetos antigos ficam de fora (a tela avisa).
"""
import json
from collections import defaultdict
from statistics import median

from legislatura import LEG, OUT, RAW, YEARS

TIPOS = {"PL", "PLP", "PEC", "PDL", "MPV"}
MOSTRAR = 3


def gerar():
    por_dep = defaultdict(list)
    for ano in YEARS:
        arquivo = RAW / f"proposicoes-{ano}.json"
        if not arquivo.exists():  # começo de ano, ainda não publicado
            continue
        for p in json.loads(arquivo.read_text(encoding="utf-8"))["dados"]:
            st = p.get("ultimoStatus") or {}
            if p["siglaTipo"] in TIPOS and st.get("uriRelator"):
                lei = "Transformado em Norma Jurídica" in (st.get("descricaoSituacao") or "")
                por_dep[int(st["uriRelator"].rsplit("/", 1)[-1])].append((lei, st.get("data") or "", p))

    ids = [d["id"] for d in json.loads((OUT / "deputados.json").read_text(encoding="utf-8"))]
    saida = {}
    for i in ids:
        lista = sorted(por_dep.get(i, []), key=lambda x: x[:2], reverse=True)
        if lista:
            saida[str(i)] = {
                "total": len(lista), "leis": sum(1 for lei, _, _ in lista if lei),
                "itens": [[p["siglaTipo"], p["numero"], p["ano"], p["id"], " ".join((p["ementa"] or "").split())[:180], int(lei)]
                          for lei, _, p in lista[:MOSTRAR]]}
    (OUT / "relatorias.json").write_text(json.dumps(
        {"legislatura": LEG, "comum": round(median(len(por_dep.get(i, [])) for i in ids)) if ids else 0,
         "deputados": saida}, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    print(f"relatorias.json: {len(saida)} de {len(ids)} deputados")


if __name__ == "__main__":
    gerar()
