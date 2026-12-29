"""Mudanças de partido no mandato atual, com a data que a Câmara e o Senado registraram.

Grava web/data/trocas.json: {gerado_em, desde, casas: {deputado: [...], senador: [...]}}, da mais nova para a mais antiga.
Cada linha: {id, nome, uf, data, de, para}. Só fato e data: não há motivo nem conta aqui.
"""
import json
import sys
from concurrent.futures import ThreadPoolExecutor
from datetime import date

import senado
from build import INICIO_LEG, LEG
from fetch import RAW

DATA = senado.DATA
SEM_PARTIDO = {"S.PART.", "S/PARTIDO", "S/Partido", "SEM PARTIDO", ""}


def sigla(s):
    s = (s or "").strip()
    return "Sem partido" if s.upper() in {x.upper() for x in SEM_PARTIDO} else s


def da_camara(historico, leg, desde):
    """[(dia, de, para)]. O registro "no início da legislatura" traz data que não é a dele: só diz de onde a pessoa partiu."""
    regs = sorted((r for r in historico if r["idLegislatura"] == leg), key=lambda r: r["dataHora"])
    inicio = [r for r in regs if (r["descricaoStatus"] or "").startswith("Nome no início")]
    antes = None
    saida = []
    for r in (r for r in regs if r not in inicio):
        partido, dia = sigla(r["siglaPartido"]), r["dataHora"][:10]
        if (r["descricaoStatus"] or "").startswith("Alteração de partido"):
            de = antes or (inicio and sigla(inicio[0]["siglaPartido"]))
            if de and de != partido and dia >= desde:
                saida.append((dia, de, partido))
        antes = partido
    return saida


def do_senado(filiacoes, desde):
    """[(dia, de, para)] das filiações com dia publicado. Vêm da mais nova para a mais antiga."""
    ordem = sorted((f for f in filiacoes if f.get("DataFiliacao")), key=lambda f: f["DataFiliacao"])
    nome = lambda f: sigla((f.get("Partido") or {}).get("SiglaPartido"))
    return [(b["DataFiliacao"][:10], nome(a), nome(b)) for a, b in zip(ordem, ordem[1:])
            if b["DataFiliacao"] >= desde and nome(a) != nome(b)]


def linhas(pessoas, trocas):
    saida = [{"id": p["id"], "nome": p["nome"], "uf": p.get("siglaUf") or p["uf"], "data": dia, "de": de, "para": para}
             for p in pessoas for dia, de, para in trocas(p["id"])]
    return sorted(saida, key=lambda x: (x["data"], senado.norm(x["nome"])), reverse=True)


def main():
    historicos = json.loads((RAW / "historicos.json").read_text())["dados"]
    deputados = json.loads((DATA / "deputados.json").read_text())
    senadores = json.loads((DATA / "senado" / "senadores.json").read_text())
    with ThreadPoolExecutor(4) as ex:
        def le(p):
            r = senado.ler(f"{senado.API}/senador/{p['id']}/filiacoes.json").get("FiliacaoParlamentar", {}).get("Parlamentar") or {}
            return p["id"], senado.lista((r.get("Filiacoes") or {}).get("Filiacao"))
        filiacoes = dict(ex.map(le, senadores))
    casas = {"deputado": linhas(deputados, lambda i: da_camara(historicos.get(str(i)) or [], LEG, INICIO_LEG)),
             "senador": linhas(senadores, lambda i: do_senado(filiacoes[i], INICIO_LEG))}
    if not casas["deputado"] or not any(filiacoes.values()):
        sys.exit("fonte sem nenhum registro de partido: nada foi alterado")
    (DATA / "trocas.json").write_text(json.dumps({"gerado_em": date.today().isoformat(), "legislatura": LEG, "desde": INICIO_LEG, "casas": casas},
                                                 ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    print({k: (len(v), len({x["id"] for x in v})) for k, v in casas.items()})


if __name__ == "__main__":
    main()
