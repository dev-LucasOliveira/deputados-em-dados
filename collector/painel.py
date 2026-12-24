"""Gera web/data/painel.json: o voto de cada deputado na votação mostrada no início do site.

A escolha é automática: a votação mais recente que decidiu o texto de uma proposta
(espelha o peso 8 ou mais de `classificar`, em web/pautas-regras.js), com ementa conhecida.
Lê só o que o build.py já gravou em web/data/.
"""
import json
import re
import unicodedata

from materias import OUT

TEXTO = re.compile(
    r"^(aprovad|rejeitad)[oa] (o |a )?(projeto|substitutivo|subemenda substitutiva|medida provisoria|proposta de emenda)"
    r"|em (primeiro|segundo) turno")
OUTRAS = re.compile(r"requerimento|^(mantid|suprimid)[oa]|redacao final|senado federal")


def norm(s):
    return "".join(c for c in unicodedata.normalize("NFD", s or "") if not unicodedata.combining(c)).lower()


def decide_o_texto(descricao):
    d = norm(descricao)
    return bool(TEXTO.search(d)) and not OUTRAS.search(d)


def gerar(out=OUT):
    ler = lambda nome: json.loads((out / nome).read_text(encoding="utf-8"))
    materias = ler("materias.json")
    votacoes = ler("votacoes.json")
    escolhida = next(((i, v, m) for i, v in reversed(list(enumerate(votacoes)))
                      if (m := materias.get(v["id"].split("-")[0])) and m[4] and decide_o_texto(v["descricao"])), None)
    if not escolhida:  # começo de mandato: o site fica sem o painel
        (out / "painel.json").unlink(missing_ok=True)
        return
    idx, v, m = escolhida
    votos = []
    for d in ler("deputados.json"):
        det = ler(f"deputados/{d['id']}.json")
        codigo = dict(det["votos"]).get(idx)
        if codigo or not any(a <= idx <= b for a, b in det["fora"]):
            votos.append([int(d["id"]), codigo or "-"])  # "-": estava no cargo e não votou
    dados = {"id": v["id"], "data": v["data"], "descricao": v["descricao"], "aprovacao": v["aprovacao"],
             "cod": f"{m[0]} {m[1]}/{m[2]}", "idProp": m[3], "ementa": m[4], "votos": votos}
    (out / "painel.json").write_text(json.dumps(dados, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    print("painel do início:", dados["cod"], dados["data"], len(votos), "deputados")


if __name__ == "__main__":
    gerar()
