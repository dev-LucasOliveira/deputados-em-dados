"""Votações antigas do Plenário, do serviço antigo da Câmara (SitCamaraWS).

Os dados abertos quase não têm votos antes de 2003; o serviço antigo, também da
Câmara, tem voto por deputado desde 1991. Roda no fim do `fetch.py` para os
mandatos até `ULTIMO` e grava `votos-antigos.json` na pasta bruta do mandato.
Até 2002 a Câmara quase nunca escreveu ali se a votação passou: fica sem resultado.
"""
import json
import re
import time
import unicodedata
import urllib.request
import xml.etree.ElementTree as ET
from concurrent.futures import ThreadPoolExecutor

from legislatura import FIM, INICIO, LEG, RAW, YEARS

ULTIMO = 53  # último mandato em que os dados abertos sozinhos não bastam
BASE = "https://www.camara.leg.br/SitCamaraWS/Proposicoes.asmx/"
ARQUIVO = RAW / "votos-antigos.json"


def pedir(caminho, tentativas=6):
    for t in range(tentativas):
        try:
            req = urllib.request.Request(BASE + caminho, headers={"User-Agent": "coletor/1.0"})
            with urllib.request.urlopen(req, timeout=90) as r:
                return ET.fromstring(r.read())
        except Exception as e:
            if t == tentativas - 1:
                raise RuntimeError(f"serviço antigo da Câmara: {caminho}: {e}") from e
            time.sleep(3 * (t + 1))


def limpo(s):
    return re.sub(r"\s+", " ", s or "").strip()


def legivel(objeto):
    """"DVS ARTIGO 71 EMENDA 7" → "Destaque: artigo 71 emenda 7"."""
    t = limpo(objeto)
    if t != t.upper():
        return t
    t = t.lower()
    for de, para in ((r"\bdeurgencia\b", "de urgência"), (r"\burgencia\b", "urgência"), (r"\bpreferencia\b", "preferência"),
                     (r"\bcomissao\b", "comissão"), (r"\bconstituicao\b", "constituição"), (r"\bsessao\b", "sessão"),
                     (r"\bexpressao\b", "expressão"), (r"\bprorrogacao\b", "prorrogação"), (r"\bparagrafo\b", "parágrafo"),
                     (r"\bvotacao\b", "votação"), (r"\bn ?[.º°]+ ?(?=\d)", "nº "), (r"[ :]+\.(?=\s|$)", ""), (r"^dvs\b[ :,-]*", "destaque: "), (r"\breq\b\.?", "requerimento de"), (r"\bpec\b", "PEC"),
                     (r"\bpl\b", "PL"), (r"\bplp\b", "PLP"), (r"\bmpv?\b", "MP"), (r"\bccjr?\b", "CCJ"),
                     (r"\bsenado( federal)?\b", lambda m: m[0].title()), (r"\bcâmara\b", "Câmara"),
                     (r"\brequerimento de de\b", "requerimento de")):
        t = re.sub(de, para, t)
    return t[:1].upper() + t[1:]


def resultado(resumo):
    """1 aprovada, 0 rejeitada, None quando a Câmara não registrou."""
    if re.search(r"\b(adiad|prejudicad)[oa]\b|falta de qu[óo]rum", resumo, re.I):
        return None
    m = re.search(r"\b(aprovad|rejeitad|mantid|suprimid)[oa]s?\b", resumo, re.I)
    if not m:
        return None
    return {"aprovad": 1, "rejeitad": 0, "mantid": 1, "suprimid": 0}[m[1].lower()]


def votacoes_de(id_prop, nome):
    saida = []
    for v in pedir(f"ObterVotacaoProposicaoPorID?idProposicao={id_prop}").iter("Votacao"):
        d, m, a = (int(x) for x in v.get("Data").split("/"))
        data = f"{a}-{m:02d}-{d:02d}"
        votos = [{"id": int(x.get("ideCadastro") or 0), "nome": limpo(x.get("Nome")), "partido": limpo(x.get("Partido")),
                  "uf": limpo(x.get("UF")), "voto": limpo(x.get("Voto"))} for x in v.iter("Deputado")]
        if not (INICIO <= data <= FIM) or not votos:
            continue
        resumo = limpo(v.get("Resumo"))
        objeto = legivel(v.get("ObjVotacao"))
        saida.append({
            "data": data, "hora": limpo(v.get("Hora")), "idProposicao": int(id_prop), "nome": limpo(nome),
            "objeto": objeto, "descricao": resumo or objeto, "aprovacao": resultado(resumo), "votos": votos,
            "orientacoes": {limpo(b.get("Sigla")): limpo(b.get("orientacao")) for b in v.iter("bancada")},
        })
    return saida


def baixar():
    if LEG > ULTIMO or ARQUIVO.exists():
        return
    props = {}
    for ano in YEARS:
        for p in pedir(f"ListarProposicoesVotadasEmPlenario?ano={ano}&tipo="):
            props[p.findtext("codProposicao").strip()] = p.findtext("nomeProposicao")
    with ThreadPoolExecutor(4) as ex:
        blocos = list(ex.map(lambda p: votacoes_de(*p), sorted(props.items())))
    unicas, usados = {}, {}
    for v in sorted((v for b in blocos for v in b), key=lambda v: (v["data"], v["hora"].zfill(5), v["idProposicao"])):
        # A mesma votação às vezes vem repetida, até em outra proposta; duas no mesmo minuto têm votos diferentes.
        unicas.setdefault((v["data"], v["hora"], tuple((x["id"], x["nome"], x["voto"]) for x in v["votos"])), v)
    for v in unicas.values():
        chave = f'{v["idProposicao"]}-a{v["data"].replace("-", "")}{v["hora"].replace(":", "").zfill(4)}'
        usados[chave] = usados.get(chave, 0) + 1
        v["id"] = chave if usados[chave] == 1 else f"{chave}-{usados[chave]}"
    if not unicas:
        raise RuntimeError(f"serviço antigo da Câmara não devolveu votações do mandato {LEG}")
    ARQUIVO.parent.mkdir(parents=True, exist_ok=True)
    ARQUIVO.write_text(json.dumps(list(unicas.values()), ensure_ascii=False), encoding="utf-8")
    print("votações do serviço antigo:", len(unicas), "de", len(props), "propostas")


def _nome(s):
    s = unicodedata.normalize("NFD", s or "")
    return re.sub(r"[^a-z]", "", "".join(c for c in s if not unicodedata.combining(c)).lower())


def donos(votacoes, deps):
    """{(id, nome, uf) do voto: id na lista}. Quem votou e não está na lista entra em `deps`.

    O serviço antigo às vezes traz o voto com o número de outra pessoa de mesmo nome, ou sem número.
    """
    por_nome = {}
    for did, d in deps.items():
        por_nome.setdefault((_nome(d["nome"]), d["siglaUf"]), did)
    saida, sem_numero = {}, set()
    for v in votacoes:
        for x in v["votos"]:
            quem = (x["id"], x["nome"], x["uf"])
            if quem in saida:
                continue
            did = x["id"] if x["id"] in deps else por_nome.get((_nome(x["nome"]), x["uf"]))
            if did is None and x["id"]:
                did = x["id"]
                deps[did] = {"id": did, "nome": x["nome"], "siglaPartido": x["partido"], "siglaUf": x["uf"], "email": None,
                             "urlFoto": f"https://www.camara.leg.br/internet/deputado/bandep/{did}.jpg", "idLegislatura": LEG}
                por_nome[(_nome(x["nome"]), x["uf"])] = did
                print("votou e não estava na lista da Câmara:", did, x["nome"], x["uf"])
            elif did is None:
                sem_numero.add((x["nome"], x["uf"]))
            saida[quem] = did
    if sem_numero:
        print("votou sem número da Câmara, fica de fora:", sorted(sem_numero))
    return saida


def novas(votacoes, conhecidas):
    """As votações que os dados abertos não têm. `conhecidas`: {id: (data, {deputado: voto})}.

    A mesma votação tem números diferentes nos dois lugares: compara o dia e o voto de cada um.
    """
    livres, saida = dict(conhecidas), []
    for v in votacoes:
        melhor, nota = None, 0
        for vid, (data, votos) in livres.items():
            if data[:10] != v["data"]:
                continue
            iguais = sum(1 for d, c in v["por_id"].items() if votos.get(d) == c)
            n = iguais / max(1, len(v["por_id"].keys() | votos.keys()))
            if n > nota:
                melhor, nota = vid, n
        if nota >= 0.95:
            del livres[melhor]
        else:
            saida.append(v)
    return saida


CODIGOS = {"sim": "S", "não": "N", "abstenção": "A", "obstrução": "O", "art. 17": "P", "artigo 17": "P"}


def novas_do_mandato(deps, vot, votos):
    """Votações do serviço antigo que faltam nos dados abertos, com `por_id` {deputado: código}. Completa `deps`."""
    if not ARQUIVO.exists():
        return []
    todas = json.loads(ARQUIVO.read_text(encoding="utf-8"))
    dono = donos(todas, deps)
    estranhos = {x["voto"] for v in todas for x in v["votos"] if x["voto"].lower() not in CODIGOS}
    if estranhos:
        print("tipos de voto não reconhecidos:", estranhos)
    for v in todas:
        v["por_id"], v["partidos"] = {}, {}
        for x in v["votos"]:
            did, cod = dono[(x["id"], x["nome"], x["uf"])], CODIGOS.get(x["voto"].lower())
            if did and cod:
                v["por_id"][did], v["partidos"][did] = cod, x["partido"].upper()
        # O placar é o da votação inteira, também com quem ficou de fora por falta de número.
        cods = [CODIGOS.get(x["voto"].lower()) for x in v["votos"]]
        v["placar"] = [cods.count("S"), cods.count("N")]
    conhecidas = {vid: (v["data"], {}) for vid, v in vot.items()}
    for did, meus in votos.items():
        for vid, cod in meus.items():
            conhecidas[vid][1][did] = cod
    saida = novas([v for v in todas if v["por_id"]], {k: x for k, x in conhecidas.items() if x[1]})
    print("votações só no serviço antigo:", len(saida), "de", len(todas))
    return saida


if __name__ == "__main__":
    baixar()
