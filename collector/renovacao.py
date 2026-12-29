"""Quem chega, quem fica e quem sai do Congresso na próxima posse. Grava web/data/renovacao.json.

Compara quem está no cargo hoje com quem o TSE deu como eleito na última eleição geral. Só refaz entre o resultado
(5 de novembro) e a posse (1º de fevereiro): depois dela, "quem está no cargo" já é a turma nova.
A pessoa é reconhecida pelo CPF ou pelo nome completo e nascimento, que ficam só na memória.
As fotos de quem chega (renovacao/fotos) precisam do pillow; sem ele, ficam as que já existem.
"""
import json, re, sys
from collections import Counter, defaultdict
from concurrent.futures import ThreadPoolExecutor
from datetime import date

from eleitos import chaves, congresso, gravar, identidades, linhas, nome_na_urna, ordinaria, venceu
from legislatura import DADOS, HOJE, LEG
from tse import baixar, norm, pessoa

DESTINO = DADOS / "renovacao.json"
FOTOS = DADOS / "renovacao"
ANO = HOJE.year if HOJE >= date(HOJE.year, 11, 5) else HOJE.year - 1
COLS = ["NM_TIPO_ELEICAO", "NR_TURNO", "SG_UF", "SQ_CANDIDATO", "NM_CANDIDATO", "NM_URNA_CANDIDATO", "NR_CPF_CANDIDATO", "DT_NASCIMENTO",
        "SG_PARTIDO", "DS_CARGO", "DS_SIT_TOT_TURNO", "DS_OCUPACAO", "DS_GENERO", "DS_SITUACAO_CANDIDATURA"]
CASAS = {"deputado": "DEPUTADO FEDERAL", "senador": "SENADOR"}
CARGOS = {"PRESIDENTE": "presidente", "VICE-PRESIDENTE": "vice-presidente", "GOVERNADOR": "governador", "VICE-GOVERNADOR": "vice-governador",
          "SENADOR": "senador",
          "DEPUTADO FEDERAL": "deputado federal", "DEPUTADO ESTADUAL": "deputado estadual", "DEPUTADO DISTRITAL": "deputado distrital"}


def cargo_de(ds):
    if "SUPLENTE" in norm(ds):
        return f"{norm(ds)[0]}º suplente de senador"
    return CARGOS.get(norm(ds), ds.lower())


def ocupacao(r):
    """"MÉDICA/MÉDICO" vira "médico" ou "médica", conforme o gênero informado ao TSE. "Outros" não diz nada."""
    texto = re.sub(r"\s*\(.*", "", r["DS_OCUPACAO"]).strip()
    if not texto or texto.startswith(("#", "OUTROS")) or norm(texto) == "NAO INFORMADO":
        return None
    m = re.match(r"^(\S+)/(\S+)(.*)$", texto)
    if m and "/" not in m[3]:
        texto = (m[1] if r["DS_GENERO"].startswith("FEM") else m[2]) + m[3]
    return None if "/" in texto else texto.lower()


def candidatos(arquivo):
    """A última linha de cada candidatura (a do 2º turno, se houve)."""
    saida = {}
    for t in linhas(arquivo, COLS):
        r = dict(zip(COLS, t)) | {"ano": ANO}
        if not ordinaria(r["NM_TIPO_ELEICAO"]):
            continue
        antes = saida.get(r["SQ_CANDIDATO"])
        if not antes or r["NR_TURNO"] >= antes["NR_TURNO"]:
            saida[r["SQ_CANDIDATO"]] = r
    return list(saida.values())


def estaduais():
    """(nome de urna, UF) de quem venceu para deputado estadual na eleição anterior."""
    saida = set()
    for arq in (DADOS / f"eleitos/{ANO - 4}").glob("estadual-*.json"):
        d = json.loads(arq.read_text())
        nome, uf = d["campos"].index("nome"), d["campos"].index("uf")
        saida |= {(norm(x[nome]), x[uf]) for x in d["linhas"]}
    return saida


def trabalho(r, antes, nas_assembleias):
    """O TSE escreve só "deputado", sem dizer de qual casa. Só fica quando dá para saber que é o estadual."""
    texto = ocupacao(r)
    if not texto or not re.match("deputad|senador", texto):
        return texto
    if antes or (norm(nome_na_urna(r)), r["SG_UF"]) not in nas_assembleias:
        return None
    return f"{texto} {'distrital' if r['SG_UF'] == 'DF' else 'estadual'}"


def retrato():
    """(data, quem estava no cargo). Em janeiro vale o retrato de dezembro: quem vira governador ou secretário já deixou a vaga."""
    if HOJE.month == 1 and DESTINO.exists():
        d = json.loads(DESTINO.read_text())
        if d["eleicao"] == ANO:
            return d["retrato"], [p | {"ref": f"{casa}/{p['id']}"} for casa, c in d["casas"].items() for k in ("ficam", "seguem", "saem") for p in c[k]]
    return json.loads((DADOS / "meta.json").read_text())["gerado_em"][:10], no_cargo_hoje()


def no_cargo_hoje():
    deps = json.loads((DADOS / "deputados.json").read_text())
    fim = max(d["m"]["fim"] or "" for d in deps)
    atuais = [{"ref": f"deputado/{d['id']}", "id": d["id"], "nome": d["nome"], "partido": d["siglaPartido"], "uf": d["siglaUf"]} for d in deps if d.get("no_cargo", d["m"]["fim"] == fim)]
    for s in json.loads((DADOS / "senado/senadores.json").read_text()):
        if s["no_cargo"]:
            ficha = json.loads((DADOS / f"senado/senadores/{s['id']}.json").read_text())
            ordem = next((x[0] for x in ficha["chapa"] if x[1] == s["id"]), 9)
            proximo = min((x for x in ficha["chapa"] if x[0] > ordem), key=lambda x: x[0], default=None)
            atuais.append({"ref": f"senador/{s['id']}", "id": s["id"], "nome": s["nome"], "partido": s["partido"], "uf": s["uf"], "ate": ficha["mandato"][1], "suplente": proximo and proximo[2]})
    return atuais


def ficha(a):
    return {k: a[k] for k in ("id", "nome", "partido", "uf", "ate", "suplente") if k in a}


def destino(minhas):
    """[cargo, venceu] da candidatura; None sem candidatura. Registro negado ou desistência não têm resultado: [cargo, None]."""
    if not minhas:
        return None
    valem = [r for r in minhas if not r["DS_SIT_TOT_TURNO"].startswith("#")]
    if not valem:
        return [cargo_de(minhas[0]["DS_CARGO"]), None]
    r = max(valem, key=lambda r: venceu(r["DS_SIT_TOT_TURNO"]))
    return [cargo_de(r["DS_CARGO"]), venceu(r["DS_SIT_TOT_TURNO"])]


def fotos(chegam):
    try:
        import fotos as f
    except ImportError:
        return print("sem pillow: fotos não foram buscadas")
    f.OUT = FOTOS
    grupos = defaultdict(dict)
    for p in chegam:
        if not (FOTOS / f"fotos/{ANO}/{p['sq']}.webp").exists():
            grupos[ANO, p["uf"]][int(p["sq"])] = (240, 320)
    with ThreadPoolExecutor(4) as ex:
        list(ex.map(f.do_estado, grupos.items()))
    # Quem perdeu a vaga numa recontagem, e as da eleição anterior, saem da pasta.
    valem = {f"{ANO}/{p['sq']}.webp" for p in chegam}
    for velha in (FOTOS / "fotos").glob("*/*.webp"):
        if f"{velha.parent.name}/{velha.name}" not in valem:
            velha.unlink()


def main():
    posse = date(ANO + 1, 2, 1)
    if (ANO - 1994) % 4 or HOJE >= posse:
        return print("renovação: fora do período entre a eleição e a posse")
    todos = candidatos(baixar("consulta_cand", f"consulta_cand_{ANO}"))
    eleitos = {c: [r for r in todos if norm(r["DS_CARGO"]) == ds and venceu(r["DS_SIT_TOT_TURNO"])] for c, ds in CASAS.items()}
    if len(eleitos["deputado"]) != 513 or len(eleitos["senador"]) not in (27, 54):
        sys.exit(f"o TSE deu {len(eleitos['deputado'])} deputados e {len(eleitos['senador'])} senadores eleitos: nada foi alterado")

    refs, (dia, atuais), nas_assembleias = congresso(), retrato(), estaduais()
    quem = identidades(refs)
    donos = defaultdict(set)  # chave -> passagens pelo Congresso
    for ref, (nome, nasc) in quem.items():
        donos[nome, nasc].add(ref)
    deps = [a["ref"] for a in atuais if a["ref"].startswith("deputado/")]
    with ThreadPoolExecutor(6) as ex:
        for i, (cpf, nome, nasc) in ex.map(lambda ref: pessoa(ref.split("/")[1]), deps):
            for k in chaves(cpf or "", nome, nasc, None):
                donos[k].add(f"deputado/{i}")
    sem = [a["ref"] for a in atuais if a["ref"] not in quem and a["ref"] not in deps]
    if sem:
        sys.exit(f"sem nome e nascimento de {sem}: nada foi alterado")

    def passagens(r):
        achadas = set()
        for k in chaves(r["NR_CPF_CANDIDATO"], r["NM_CANDIDATO"], r["DT_NASCIMENTO"], None):
            achadas |= donos.get(k, set())
        return achadas

    de_hoje = {a["ref"]: a for a in atuais}
    candidaturas, casas = defaultdict(list), {}
    for r in todos:
        r["refs"] = passagens(r)
        for ref in r["refs"] & de_hoje.keys():
            candidaturas[ref].append(r)
    for casa, venceram in eleitos.items():
        ficam, chegam = set(), []
        for r in venceram:
            if meu := next((x for x in r["refs"] if x in de_hoje and x.startswith(f"{casa}/")), None):
                ficam.add(meu)
                continue
            # O perfil da casa em que está hoje; senão, o mais novo, de preferência na mesma casa.
            antes = max(r["refs"], key=lambda x: (x in de_hoje, x.startswith(casa), refs.get(x, 0)), default=None)
            chegam.append({"sq": r["SQ_CANDIDATO"], "nome": nome_na_urna(r), "partido": r["SG_PARTIDO"], "uf": r["SG_UF"], "profissao": trabalho(r, antes in de_hoje, nas_assembleias),
                           "perfil": antes and [*antes.split("/"), refs[antes], antes in de_hoje]})
        saem, seguem = [], []
        for a in atuais:
            if not a["ref"].startswith(casa) or a["ref"] in ficam:
                continue
            foi = destino(candidaturas[a["ref"]])
            continua = casa == "senador" and a["ate"] > posse.isoformat()  # o Senado renova uma parte por vez
            if continua and not (foi and foi[1] and "suplente" not in foi[0]):
                seguem.append(ficha(a))
            else:
                saem.append(ficha(a) | {"foi": foi} | ({"vaga": True} if continua else {}))
        ficam = [ficha(a) for a in atuais if a["ref"] in ficam]
        casas[casa] = {"eleitos": len(venceram)} | {
            k: sorted(v, key=lambda p: norm(p["nome"])) for k, v in (("chegam", chegam), ("ficam", ficam), ("seguem", seguem), ("saem", saem))}
        print(casa, {k: len(v) if isinstance(v, list) else v for k, v in casas[casa].items()}, Counter(str(p["foi"]) for p in saem).most_common())
    fotos([p for c in casas.values() for p in c["chegam"]])
    for c in casas.values():
        for p in c["chegam"]:
            p["foto"] = (FOTOS / f"fotos/{ANO}/{p['sq']}.webp").exists()
    gravar(DESTINO, {"gerado_em": HOJE.isoformat(), "retrato": dia, "eleicao": ANO, "posse": posse.isoformat(), "leg": LEG, "casas": casas})


if __name__ == "__main__":
    main()
