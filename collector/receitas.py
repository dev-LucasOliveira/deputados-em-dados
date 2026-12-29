"""Gera web/data/contas/receitas.json: de onde veio o dinheiro e quanto virou investimento, em cada estado e capital, por ano.

Fonte: Siconfi, do Tesouro Nacional: relatório do último bimestre do ano (RREO, Anexo 1), um lugar e um ano por consulta.
{"campos": [...], "lugares": {sigla do estado ou código da capital: {ano: [valores]}}}. Fora o que um órgão do
próprio governo paga a outro. Impostos e receitas já sem o que o estado repassa às cidades e ao Fundeb.
Ano com data no lugar dos valores: consultado naquele dia e o relatório não estava publicado ou não fecha.
"""
import json, sys

from concurrent.futures import ThreadPoolExecutor

from contas import DESDE, DESTINO, HOJE, PREFEITOS, consultar, falta
from eleitos import gravar

SAIDA = DESTINO / "receitas.json"
CAMPOS = ["populacao", "receita", "impostos", "transferencias", "emprestimos", "despesa", "investimento"]
RECEITAS = {"receita": "ReceitasCorrentes", "impostos": "ReceitaTributaria", "transferencias": "TransferenciasCorrentes",
            "emprestimos": "ReceitasDeOperacoesDeCredito"}
DESPESAS = {"despesa": "DespesasExcetoIntraOrcamentarias", "investimento": "Investimentos"}


def buscar(codigo, ano):
    itens = consultar("rreo", an_exercicio=ano, nr_periodo=6, co_tipo_demonstrativo="RREO", no_anexo="RREO-Anexo 01", id_ente=codigo)
    def valor(conta, coluna):
        v = [i["valor"] for i in itens if i["cod_conta"] == conta and i["coluna"].upper().startswith(coluna)]
        return round(v[0]) if v and v[0] is not None else None
    r = {k: valor(c, "ATÉ O BIMESTRE") for k, c in RECEITAS.items()} | {k: valor(c, "DESPESAS LIQUIDADAS ATÉ O BIMESTRE") for k, c in DESPESAS.items()}
    r["populacao"] = itens[0]["populacao"] if itens else None
    if not all(r[k] for k in ("populacao", "receita", "impostos", "transferencias", "despesa", "investimento")):
        return HOJE.isoformat()
    if r["impostos"] + r["transferencias"] > 1.02 * r["receita"] or r["investimento"] > 0.6 * r["despesa"] or not 0.4 < r["despesa"] / r["receita"] < 2.5:
        return HOJE.isoformat()
    return [r[k] for k in CAMPOS]


def main():
    ultimo = HOJE.year - 1 if HOJE.month >= 5 else HOJE.year - 2  # o mesmo de contas.py
    entes = consultar("entes")
    uf = {str(e["cod_ibge"])[:2]: e["uf"] for e in entes if e["esfera"] == "M"} | {"53": "DF"}
    estados = {uf[str(e["cod_ibge"])]: e["cod_ibge"] for e in entes if e["esfera"] in "ED" and len(str(e["cod_ibge"])) == 2}
    capitais = {str(e["cod_ibge"]): e["cod_ibge"] for e in entes if str(e["capital"]).strip() == "1" and len(str(e["cod_ibge"])) == 7 and e["uf"] != "DF"}
    assert len(estados) == 27 and len(capitais) == 26, (len(estados), len(capitais))
    lugares = json.loads(SAIDA.read_text(encoding="utf-8"))["lugares"] if SAIDA.exists() else {}
    tarefas = [(l, c, a) for grupo, desde in ((estados, DESDE), (capitais, PREFEITOS[0] + 1)) for l, c in grupo.items()
               for a in range(desde, ultimo + 1) if falta(lugares.get(l, {}).get(str(a)), a)]
    print(f"faltam {len(tarefas)} consultas", flush=True)
    falhas = []

    def um(t):
        try:
            return t, buscar(t[1], t[2]) if len(falhas) < 10 else None
        except Exception as e:
            falhas.append(f"{t}: {e}")
            return t, None

    with ThreadPoolExecutor(4) as ex:
        for (l, _, a), v in ex.map(um, tarefas):
            if v is not None:
                lugares.setdefault(l, {})[str(a)] = v
    if tarefas:
        gravar(SAIDA, {"campos": CAMPOS, "lugares": {l: dict(sorted(x.items())) for l, x in sorted(lugares.items())}})
    sem = [f"{l} {a}" for l, x in sorted(lugares.items()) for a, v in x.items() if isinstance(v, str)]
    print(f"receitas: {sum(len(x) for x in lugares.values()) - len(sem)} anos com dado; sem relatório ou sem fechar: {', '.join(sem) or 'nenhum'}")
    if falhas:
        sys.exit("\n".join(falhas))


if __name__ == "__main__":
    main()
