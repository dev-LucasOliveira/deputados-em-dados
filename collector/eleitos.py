"""Gera web/data/eleitos/ (presidente, governadores, deputados estaduais, prefeitos e vereadores) e
web/data/senado/tse.json (eleição e bens dos senadores), com os arquivos abertos do TSE.

Rodar depois do build.py e do senado.py. São mais de 2 GB: roda no GitHub, com cada arquivo apagado
depois de lido. Sai cedo quando não há eleição nem parlamentar novo. `eleitos.py --sem-votos` pula
os arquivos grandes, só para testar.
O TSE diz quem foi eleito, não quem está no cargo hoje: a tela precisa avisar.
CPF, nome completo e nascimento só servem para achar a mesma pessoa, na memória; nunca são gravados.
"""
import csv, io, json, re, shutil, sys, time, urllib.parse, urllib.request, zipfile
from collections import Counter, defaultdict
from concurrent.futures import ProcessPoolExecutor, ThreadPoolExecutor
from datetime import date

from legislatura import DADOS, HOJE, RAW
from tse import CDN, ORIGENS, mais_votos, norm, valor

PASTA = RAW / "tse-eleitos"
OUT = DADOS / "eleitos"
CARGOS = {"PRESIDENTE": "presidente", "GOVERNADOR": "governador", "DEPUTADO ESTADUAL": "estadual",
          "DEPUTADO DISTRITAL": "estadual", "PREFEITO": "prefeito", "VEREADOR": "vereador"}
POR_ESTADO = ("estadual", "prefeito", "vereador")
EXECUTIVO = ("presidente", "governador", "prefeito")
CAMPOS = ["id", "nome", "partido", "uf", "municipio", "votos", "pct", "turno", "bens", "vice", "tambem", "wiki"]
CONTAS_DESDE = 2018  # antes, o arquivo de receitas tem outro formato
CAPITAIS = {"AC": "RIO BRANCO", "AL": "MACEIO", "AM": "MANAUS", "AP": "MACAPA", "BA": "SALVADOR", "CE": "FORTALEZA",
            "ES": "VITORIA", "GO": "GOIANIA", "MA": "SAO LUIS", "MG": "BELO HORIZONTE", "MS": "CAMPO GRANDE",
            "MT": "CUIABA", "PA": "BELEM", "PB": "JOAO PESSOA", "PE": "RECIFE", "PI": "TERESINA", "PR": "CURITIBA",
            "RJ": "RIO DE JANEIRO", "RN": "NATAL", "RO": "PORTO VELHO", "RR": "BOA VISTA", "RS": "PORTO ALEGRE",
            "SC": "FLORIANOPOLIS", "SE": "ARACAJU", "SP": "SAO PAULO", "TO": "PALMAS"}


def apurada(ano):
    return HOJE >= date(ano, 11, 5)


# De antes de 1994 o TSE não tem o resultado por candidato; de antes de 2006, não tem fotos nem bens.
BENS_DESDE = 2006
GERAIS = [a for a in range(1994, HOJE.year + 1, 4) if apurada(a)]
MUNICIPAIS = [a for a in range(1996, HOJE.year + 1, 4) if apurada(a)]


def baixar(pasta, nome):
    destino = PASTA / f"{nome}.zip"
    if destino.exists():
        return destino
    parcial = destino.with_suffix(".part")
    for tentativa in range(8):
        try:
            tem = parcial.stat().st_size if parcial.exists() else 0
            pedido = urllib.request.Request(f"{CDN}/{pasta}/{nome}.zip", headers={"Range": f"bytes={tem}-"} if tem else {})
            with urllib.request.urlopen(pedido, timeout=60) as r, open(parcial, "ab" if r.status == 206 else "wb") as f:
                inicio, lidos = time.monotonic(), 0
                while bloco := r.read(1 << 18):
                    f.write(bloco)
                    lidos += len(bloco)
                    # O TSE às vezes entrega a conta-gotas, por quase uma hora: outra conexão continua de onde parou.
                    if (passou := time.monotonic() - inicio) > 45 and lidos / passou < 400_000:
                        raise TimeoutError("download lento demais")
            zipfile.ZipFile(parcial).namelist()  # download cortado não abre
            parcial.rename(destino)
            return destino
        except Exception as e:
            erro = e
            if isinstance(e, zipfile.BadZipFile) or getattr(e, "code", 0) == 416:
                parcial.unlink(missing_ok=True)
            time.sleep(5 * (tentativa + 1))
    raise RuntimeError(f"TSE falhou em {nome}: {erro}")


def linhas(arquivo, colunas, comeco=""):
    """Só as colunas pedidas, em tupla: os arquivos de votos têm milhões de linhas. Coluna ausente vem vazia."""
    z = zipfile.ZipFile(arquivo)
    nomes = [n for n in z.namelist() if n.lower().endswith(".csv") and n.startswith(comeco)]
    nomes = [n for n in nomes if n.upper().endswith("_BRASIL.CSV")] or nomes
    for n in nomes:
        with z.open(n) as f:
            leitor = csv.reader(io.TextIOWrapper(f, "latin-1"), delimiter=";")
            topo = next(leitor)
            onde = [topo.index(c) if c in topo else None for c in colunas]
            for r in leitor:
                yield [r[i] if i is not None else "" for i in onde]


def chave(ano, uf, sq, ue=""):
    """Até 2008 o número da candidatura recomeça em cada estado e, em 2000 e 2004, em cada cidade: sozinho,
    juntaria pessoas diferentes. `ue` é o código da cidade, só nas eleições municipais."""
    if ano in (2000, 2004) and ue:
        sq = f"{int(ue)}{int(sq):06d}"
    return f"{uf}-{sq}" if ano < 2010 else sq


def numero(k):
    return int(k.split("-")[-1])


def chapas(r):
    """Por onde ligar o vice ao titular. Até 2000 o número do vice é outro, com o do próprio partido no começo
    (15 e 151; em 1994, 111 e 115): vale a coligação ou, sem ela, o partido."""
    cargo, ue, n = r["cargo"].removeprefix("VICE-"), r["SG_UE"], r["NR_CANDIDATO"]
    if r["ano"] > 2000:
        return [(cargo, ue, n, r["NR_TURNO"]), (cargo, ue, n, "1")]
    junta = r["NM_COLIGACAO"]
    return [(cargo, ue, junta)] * (junta[:1] not in ("", "#") and norm(junta) != "PARTIDO ISOLADO") + [(cargo, ue, n[:2])]


def vice_de(r, vices):
    return next((vices[k] for k in chapas(r) if vices.get(k)), None)


def ordinaria(tipo):
    """As suplementares vêm como "Eleição Extraordinária", que também contém "ordinária"."""
    return not tipo or "ORDINARIA" in norm(tipo).replace("EXTRAORDINARIA", "")


def venceu(resultado):
    r = norm(resultado)
    return r.startswith("ELEITO") or r in ("MEDIA", "QP")  # em 2010, eleito por média vem só "MÉDIA"


# ---------- Congresso: a quem ligar ----------
def ler(url):
    req = urllib.request.Request(url, headers={"Accept": "application/json", "User-Agent": "republica-transparente/1.0"})
    for tentativa in range(20):  # a Câmara às vezes passa minutos sem responder ao GitHub
        try:
            with urllib.request.urlopen(req, timeout=60) as r:
                return json.load(r)
        except Exception as e:
            erro = e
            time.sleep(min(5 * (tentativa + 1), 45))
    raise RuntimeError(f"falhou {url}: {erro}")


def mandatos():
    """[(número, pasta)], do mais recente ao mais antigo."""
    atual = json.loads((DADOS / "meta.json").read_text())["legislatura"]
    guardados = sorted((int(p.parent.name) for p in DADOS.glob("*/meta.json") if p.parent.name.isdigit()), reverse=True)
    return [(atual, DADOS)] + [(n, DADOS / str(n)) for n in guardados if n != atual]


def congresso():
    """{"deputado/ID": mandato mais recente}, e o mesmo para senador."""
    refs = {}
    for n, pasta in mandatos():
        for cargo, arq in (("deputado", "deputados.json"), ("senador", "senado/senadores.json")):
            if (pasta / arq).exists():
                for p in json.loads((pasta / arq).read_text()):
                    refs.setdefault(f"{cargo}/{p['id']}", n)
    return refs


def nascido(iso):
    return "/".join(reversed((iso or "")[:10].split("-")))


def identidades(refs):
    """{referência: (nome completo, nascimento)}."""
    saida = {}
    for d in ler("https://dadosabertos.camara.leg.br/arquivos/deputados/json/deputados.json")["dados"]:
        ref = f"deputado/{d['uri'].rstrip('/').split('/')[-1]}"
        if ref in refs and d.get("dataNascimento"):
            saida[ref] = (norm(d["nomeCivil"]), nascido(d["dataNascimento"]))

    def senador(ref):
        try:
            p = ler(f"https://legis.senado.leg.br/dadosabertos/senador/{ref.split('/')[1]}.json")["DetalheParlamentar"]["Parlamentar"]
            return ref, (norm(p["IdentificacaoParlamentar"]["NomeCompletoParlamentar"]), nascido(p["DadosBasicosParlamentar"].get("DataNascimento")))
        except Exception as e:
            print(f"sem os dados pessoais de {ref}: {type(e).__name__}", flush=True)
            return ref, None
    with ThreadPoolExecutor(6) as ex:
        saida |= {ref: v for ref, v in ex.map(senador, [r for r in refs if r.startswith("senador/")]) if v and v[1]}
    return saida


class Pessoas:
    """Junta registros da mesma pessoa por CPF ou por nome completo e nascimento."""
    def __init__(self):
        self.pai = {}

    def raiz(self, k):
        self.pai.setdefault(k, k)
        while self.pai[k] != k:
            self.pai[k] = self.pai[self.pai[k]]
            k = self.pai[k]
        return k

    def unir(self, chaves):
        um = self.raiz(chaves[0])
        for k in chaves[1:]:
            self.pai[self.raiz(k)] = um


def chaves(cpf, nome, nasc, registro):
    """Sem nascimento, só o nome juntaria homônimos: vale o próprio registro."""
    ks = [(norm(nome), nasc if re.fullmatch(r"\d\d/\d\d/19\d\d|\d\d/\d\d/20\d\d", nasc) else registro)]
    if re.fullmatch(r"\d{11}", cpf) and len(set(cpf)) > 1:
        ks.append(cpf)
    return ks


# ---------- Wikidata ----------
def wikidata():
    """{nascimento: [(código, nomes, arquivo da foto no Wikimedia Commons)]} dos políticos brasileiros com foto livre.
    Serve a quem o TSE não tem foto, sobretudo de antes de 2006. Sem resposta, a tela mostra as iniciais."""
    pergunta = """SELECT ?p ?nome ?civil ?nasc ?img WHERE { ?p wdt:P27 wd:Q155; wdt:P106 wd:Q82955; wdt:P18 ?img;
      p:P569/psv:P569 [wikibase:timeValue ?nasc; wikibase:timePrecision 11].
      OPTIONAL { ?p rdfs:label ?nome FILTER(LANG(?nome) = "pt") } OPTIONAL { ?p wdt:P1477 ?civil } }"""
    pedido = urllib.request.Request("https://query.wikidata.org/sparql?" + urllib.parse.urlencode({"query": pergunta}),
                                    headers={"Accept": "application/sparql-results+json", "User-Agent": "dados-politicos/1.0 (dados abertos)"})
    for tentativa in range(5):
        try:
            with urllib.request.urlopen(pedido, timeout=90) as r:
                achados = json.load(r)["results"]["bindings"]
            break
        except Exception as e:
            print(f"Wikidata: {type(e).__name__}: {e}", flush=True)
            time.sleep(70)  # o limite de lá é por minuto
    else:
        return {}
    pessoas = {}
    for x in achados:
        q = x["p"]["value"].split("/")[-1]
        _, nomes, img = pessoas.setdefault(q, (nascido(x["nasc"]["value"]), set(), urllib.parse.unquote(x["img"]["value"].split("/")[-1])))
        nomes |= {partes_do_nome(x[c]["value"]) for c in ("nome", "civil") if c in x}
    saida = defaultdict(list)
    for q, (nasc, nomes, img) in pessoas.items():
        saida[nasc].append((q, nomes, img))
    return saida


def partes_do_nome(nome):
    return frozenset(p for p in norm(nome).replace(".", " ").split() if p not in ("DE", "DA", "DO", "DAS", "DOS", "E"))


def na_wikipedia(r, wiki):
    """O código da pessoa: mesmo nascimento e ao menos dois nomes iguais. Na dúvida entre duas, nenhuma."""
    cheio, urna = partes_do_nome(r["NM_CANDIDATO"]), partes_do_nome(r["NM_URNA_CANDIDATO"])
    certos = [q for q, nomes, _ in wiki.get(r["DT_NASCIMENTO"], []) if any(len(n & (cheio | urna)) > 1 or n == urna for n in nomes)]
    if not certos and r["cargo"] in ("PRESIDENTE", "GOVERNADOR"):  # são poucos e conhecidos: basta o nome completo igual, porque o TSE erra nascimentos
        certos = [q for gente in wiki.values() for q, nomes, _ in gente if cheio in nomes]
    return certos[0] if len(certos) == 1 else None


# ---------- TSE ----------
COLS = ["NM_TIPO_ELEICAO", "NR_TURNO", "SG_UF", "SG_UE", "NM_UE", "DS_CARGO", "SQ_CANDIDATO", "NR_CANDIDATO", "NM_CANDIDATO",
        "NM_URNA_CANDIDATO", "SG_PARTIDO", "DT_NASCIMENTO", "NR_CPF_CANDIDATO", "DS_SIT_TOT_TURNO", "NM_COLIGACAO"]


def presidente_de_2006(arquivo):
    """Neste ano o cadastro não diz quem venceu para presidente: vale o mais votado do último turno."""
    votos = Counter()
    for turno, cargo, sq, n in linhas(arquivo, ["NR_TURNO", "DS_CARGO", "SQ_CANDIDATO", "QT_VOTOS_NOMINAIS"]):
        if cargo == "Presidente":
            votos[turno, sq] += int(n)
    return max(votos, key=lambda k: (k[0], votos[k]))


def nome_na_urna(r):
    """Nas eleições mais antigas o nome de urna falta ou vem cortado em 30 letras."""
    urna = r["NM_URNA_CANDIDATO"]
    return r["NM_CANDIDATO"] if not urna or urna.startswith("#") or r["ano"] == 1994 and len(urna) > 28 else urna


def candidatos(ano, nomes):
    """Eleitos e, nas eleições gerais, também as candidaturas de quem passou pelo Congresso."""
    eleitos, vices, outros, congressistas = [], {}, [], set()
    arquivo = baixar("consulta_cand", f"consulta_cand_{ano}")
    todos = [dict(zip(COLS, map(str.strip, r))) for r in linhas(arquivo, COLS) if ordinaria(r[0])]
    if ano == 2006:
        turno, sq = presidente_de_2006(baixar("votacao_candidato_munzona", f"votacao_candidato_munzona_{ano}"))
        for r in todos:
            if r["DS_CARGO"] == "PRESIDENTE" and r["SQ_CANDIDATO"] == sq:
                r["DS_SIT_TOT_TURNO"], r["NR_TURNO"] = "ELEITO", turno
    for r in todos:
        r["cargo"], r["ano"] = norm(r["DS_CARGO"]), ano
        r["SQ_CANDIDATO"] = chave(ano, r["SG_UF"], r["SQ_CANDIDATO"], r["SG_UE"])
        r["chaves"] = chaves(r["NR_CPF_CANDIDATO"], r["NM_CANDIDATO"], r["DT_NASCIMENTO"], f"{ano}/{r['SQ_CANDIDATO']}")
        # Até 2010 o vice da chapa vem sem resultado ("#NULO"); depois, isso é candidatura trocada.
        if r["cargo"].startswith("VICE-") and r["DS_SIT_TOT_TURNO"].startswith("#") == (ano <= 2010):
            vice = [nome_na_urna(r), r["SG_PARTIDO"]]
            for k in chapas(r)[:1] if ano > 2000 else chapas(r):
                # Até 2000 dois vices na mesma chapa são uma troca, e o arquivo não diz qual ficou.
                vices[k] = None if ano <= 2000 and vices.get(k, vice) != vice else vice
        if r["cargo"] in CARGOS and venceu(r["DS_SIT_TOT_TURNO"]):
            eleitos.append(r)
        if r["chaves"][0] in nomes:
            congressistas.add(r["chaves"][-1])
    # Em 2014 há quem venha como eleito nos dois turnos: vale só o último.
    ultimo = {}
    for r in eleitos:
        antes = ultimo.get(r["SQ_CANDIDATO"])
        if not antes or r["NR_TURNO"] > antes["NR_TURNO"]:
            ultimo[r["SQ_CANDIDATO"]] = r
    eleitos = list(ultimo.values())
    if ano in GERAIS:
        outros = [r for r in todos if r["chaves"][-1] in congressistas or r["chaves"][0] in nomes]
    return eleitos, vices, outros


def bens(ano, sqs):
    total = Counter()
    for uf, sq, v in linhas(baixar("bem_candidato", f"bem_candidato_{ano}"), ["SG_UF", "SQ_CANDIDATO", "VR_BEM_CANDIDATO"]):
        sq = chave(ano, uf, sq)
        if sq in sqs:
            total[sq] += valor(v)
    return total


def votacao(ano, sqs, com_cidades):
    """({(candidato, turno): votos}, {(cargo, lugar, turno): votos válidos}, {(candidato, turno): cidades})."""
    votos, chapas_votadas, cidades = Counter(), defaultdict(Counter), defaultdict(Counter)
    arquivo = baixar("votacao_candidato_munzona", f"votacao_candidato_munzona_{ano}")
    cols = ["SQ_CANDIDATO", "NR_TURNO", "DS_CARGO", "SG_UE", "SG_UF", "NM_MUNICIPIO", "NM_TIPO_ELEICAO", "QT_VOTOS_NOMINAIS_VALIDOS", "QT_VOTOS_NOMINAIS", "NR_CANDIDATO"]
    executivo = {}  # evita normalizar o mesmo texto milhões de vezes
    for sq, turno, cargo, ue, uf, municipio, tipo, v, nominais, urna in linhas(arquivo, cols):
        if cargo not in executivo:
            executivo[cargo] = CARGOS.get(norm(cargo)) in EXECUTIVO
        sq = chave(ano, "BR" if cargo.upper() == "PRESIDENTE" else uf, sq, ue)
        if not (executivo[cargo] or sq in sqs):
            continue
        n = int(v or nominais or 0)
        if executivo[cargo] and ordinaria(tipo):
            c = norm(cargo)
            # Em 2010 a coluna do lugar traz a cidade, mesmo para presidente e governador.
            chapas_votadas[c, "BR" if c == "PRESIDENTE" else uf if c == "GOVERNADOR" else ue, turno][urna, sq] += n
        if sq in sqs:
            votos[sq, turno] += n
            if n and sq in com_cidades:
                cidades[sq, turno][municipio] += n
    arquivo.unlink()
    # Em 2000, chapa com troca de candidato vem duas vezes, com o mesmo número e os mesmos votos: conta uma vez só.
    validos = {lugar: sum(n for _, n in {(urna, n) for (urna, _), n in c.items()}) for lugar, c in chapas_votadas.items()}
    return dict(votos), validos, dict(cidades)


def receitas(ano, sqs):
    saida = defaultdict(Counter)
    nome = f"prestacao_de_contas_eleitorais_candidatos_{ano}"
    arquivo = baixar("prestacao_contas", nome)
    for sq, origem, v in linhas(arquivo, ["SQ_CANDIDATO", "DS_ORIGEM_RECEITA", "VR_RECEITA"], "receitas_candidatos_"):
        if sq in sqs:
            saida[sq][ORIGENS.get(origem, "outros")] += valor(v)
    arquivo.unlink()
    return {sq: {k: round(v) for k, v in c.items()} for sq, c in saida.items()}


def turno_de(votos, sq):
    return max((t for s, t in votos if s == sq), default=None)


def da_chapa(r, titulares):
    """O suplente de senador não recebe votos: valem os da chapa em que concorreu."""
    if "SUPLENTE" not in r["cargo"]:
        return r["SQ_CANDIDATO"]
    return titulares.get((r["SG_UE"], r["NR_CANDIDATO"]), r["SQ_CANDIDATO"])


def tratar(ano, eleitos, outros, titulares, com_votos):
    """A parte pesada de uma eleição; roda em processo próprio."""
    dos_senadores = {da_chapa(r, titulares) for r in outros}
    sqs = {r["SQ_CANDIDATO"] for r in eleitos + outros} | dos_senadores
    b = bens(ano, sqs) if ano >= BENS_DESDE else {}
    votos, validos, cidades = votacao(ano, sqs, dos_senadores) if com_votos else ({}, {}, {})
    # Coluna que mudou de nome viria como zero para todos: melhor parar do que publicar zero.
    votados = {s for s, _ in votos}
    if ano >= BENS_DESDE and not any(b.values()) or com_votos and sum(r["SQ_CANDIDATO"] in votados for r in eleitos) < 0.9 * len(eleitos):
        raise RuntimeError(f"{ano}: bens ou votos vieram vazios do TSE")
    contas = {}
    if com_votos and outros and ano >= CONTAS_DESDE:
        try:
            contas = receitas(ano, dos_senadores | {r["SQ_CANDIDATO"] for r in outros})
        except Exception as e:  # sem as receitas, o perfil só perde a origem do dinheiro
            print(f"{ano}: sem as receitas de campanha ({e})", flush=True)
    print(f"{ano}: {len(eleitos)} eleitos, {len(votos)} votações", flush=True)
    return ano, dict(b), votos, validos, cidades, contas


def gravar(destino, dado):
    destino.parent.mkdir(parents=True, exist_ok=True)
    destino.write_text(json.dumps(dado, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")


def main():
    com_votos = "--sem-votos" not in sys.argv
    refs = congresso()
    anos = sorted(GERAIS + MUNICIPAIS)
    meta = OUT / "meta.json"
    if meta.exists() and "--tudo" not in sys.argv:
        antes = json.loads(meta.read_text())
        if antes["anos"] == anos and antes["parlamentares"] == len(refs):
            return print("eleitos: nada novo")
    PASTA.mkdir(parents=True, exist_ok=True)

    quem = identidades(refs)
    nomes = set(quem.values())
    print(f"{len(refs)} parlamentares, {len(quem)} com nome e nascimento", flush=True)
    por_ano, pessoas = {}, Pessoas()
    for ano in anos:
        eleitos, vices, outros = candidatos(ano, nomes)
        if not eleitos:
            sys.exit(f"{ano}: o TSE ainda não publicou quem foi eleito")
        for r in eleitos + outros:
            pessoas.unir(r["chaves"])
        por_ano[ano] = eleitos, vices, outros
    dono = defaultdict(list)  # pessoa -> suas passagens pelo Congresso
    for ref, identidade in quem.items():
        dono[pessoas.raiz(identidade)].append(ref)

    # Só as candidaturas de senadores vão para senado/tse.json; as dos deputados já estão em tse.json.
    senador_de = {}
    tarefas = []
    for ano, (eleitos, vices, outros) in por_ano.items():
        outros = [r for r in outros if any(x.startswith("senador/") for x in dono[pessoas.raiz(r["chaves"][0])])]
        titulares = {}
        if ano in GERAIS:
            for r in linhas(PASTA / f"consulta_cand_{ano}.zip", COLS):
                if norm(r[5]) == "SENADOR" and ordinaria(r[0]):
                    titulares[r[3], r[7]] = chave(ano, r[2], r[6])
        senador_de[ano] = outros, titulares
        tarefas.append((ano, eleitos, outros, titulares, com_votos))
    with ProcessPoolExecutor(4) as ex:
        prontos = {r[0]: r for r in ex.map(tratar, *zip(*tarefas))}

    # Onde mais cada pessoa aparece no site.
    lugares = defaultdict(list)
    for ano in sorted(por_ano, reverse=True):
        for r in por_ano[ano][0]:
            cidade = r["NM_UE"] if CARGOS[r["cargo"]] in ("prefeito", "vereador") else ""
            lugares[pessoas.raiz(r["chaves"][0])].append([ano, CARGOS[r["cargo"]], r["SG_UE"] if r["cargo"] == "PRESIDENTE" else r["SG_UF"], str(numero(r["SQ_CANDIDATO"])), cidade])
    no_congresso = lambda p: [[*x.split("/"), refs[x]] for x in sorted(dono.get(p, []))]

    if com_votos and OUT.exists():
        for velho in OUT.iterdir():
            if velho.is_dir() and velho.name not in ("fotos", "posicoes", "emprestadas", "commons"):  # são de fotos.py e posicoes.py
                shutil.rmtree(velho)
    wiki = wikidata()
    totais, jogos = defaultdict(dict), defaultdict(lambda: defaultdict(list))
    for ano, (eleitos, vices, _) in por_ano.items():
        _, b, votos, validos, _, _ = prontos[ano]
        turnos = {}
        for s, t in votos:
            turnos[s] = max(t, turnos.get(s, "1"))
        grupos = defaultdict(list)
        for r in eleitos:
            sq, cargo, turno = r["SQ_CANDIDATO"], CARGOS[r["cargo"]], r["NR_TURNO"]
            p = pessoas.raiz(r["chaves"][0])
            v = votos.get((sq, turnos.get(sq, turno)))
            total = validos.get((r["cargo"], r["SG_UE"], turno))
            linha = [numero(sq), nome_na_urna(r), r["SG_PARTIDO"], r["SG_UF"], r["NM_UE"] if cargo in ("prefeito", "vereador") else None,
                     v, round(100 * v / total, 1) if v and total else None, int(turno), round(b.get(sq, 0)) if ano >= BENS_DESDE else None,
                     vice_de(r, vices),
                     (no_congresso(p) + [x for x in lugares[p] if x[:4] != [ano, cargo, r["SG_UE"] if cargo == "presidente" else r["SG_UF"], str(numero(sq))]]) or None,
                     na_wikipedia(r, wiki)]
            grupos[cargo, r["SG_UF"] if cargo in POR_ESTADO else None].append(linha)
        for (cargo, uf), itens in grupos.items():
            itens.sort(key=lambda x: (x[4] or "", -(x[5] or 0), x[1]))
            totais[cargo][ano] = totais[cargo].get(ano, 0) + len(itens)
            gravar(OUT / str(ano) / (f"{cargo}-{uf}.json" if uf else f"{cargo}.json"), {"campos": CAMPOS, "linhas": itens})
            if uf:  # recorte pequeno para os jogos: os estados inteiros são grandes demais para baixar juntos
                capital = [x for x in itens if cargo == "estadual" or norm(x[4]) == CAPITAIS.get(uf)]
                jogos[cargo][ano] += sorted(capital, key=lambda x: -(x[5] or 0))[:1 if cargo == "prefeito" else 5]
    for cargo, por in jogos.items():
        for ano, itens in por.items():
            gravar(OUT / str(ano) / f"{cargo}-jogos.json", {"campos": CAMPOS, "linhas": itens})

    usados = {x[-1] for f in OUT.glob("[0-9]*/*.json") if (d := json.loads(f.read_text()))["campos"] == CAMPOS for x in d["linhas"]}
    gravar(OUT / "wikidata.json", {q: img for gente in wiki.values() for q, _, img in gente if q in usados})

    ligacoes = {}
    for p, meus in dono.items():
        for ref in meus:
            outros = [x for x in no_congresso(p) if "/".join(x[:2]) != ref] + lugares.get(p, [])
            if outros:
                ligacoes[ref] = outros
    gravar(OUT / "ligacoes.json", ligacoes)

    senadores = defaultdict(list)
    for ano in sorted(GERAIS, reverse=True):
        _, b, votos, _, cidades, contas = prontos[ano]
        outros, titulares = senador_de[ano]
        por_pessoa = defaultdict(list)
        for r in outros:
            por_pessoa[pessoas.raiz(r["chaves"][0])].append(r)
        for p, rs in por_pessoa.items():
            r = max(rs, key=lambda r: (not r["DS_SIT_TOT_TURNO"].startswith("#"), int(r["NR_TURNO"])))
            sq, chapa = r["SQ_CANDIDATO"], da_chapa(r, titulares)
            item = {"ano": ano, "cargo": r["DS_CARGO"].upper(), "uf": r["SG_UF"], "resultado": r["DS_SIT_TOT_TURNO"].upper()}
            if ano >= BENS_DESDE:
                item["bens"] = round(b.get(sq, 0))
            turno = turno_de(votos, chapa)
            if turno and votos[chapa, turno]:
                item["votos"] = votos[chapa, turno]
                item |= mais_votos(cidades.get((chapa, turno), {}))
            if sq in contas:
                item["receitas"] = contas[sq]
            for ref in dono[p]:
                if ref.startswith("senador/"):
                    senadores[ref.split("/")[1]].append(item)
    gravar(DADOS / "senado" / "tse.json", {"gerado_em": HOJE.isoformat(), "anos": sorted(GERAIS), "senadores": senadores})
    # Por último: é este arquivo que diz que tudo ficou pronto.
    gravar(meta, {"gerado_em": HOJE.isoformat(), "anos": anos, "parlamentares": len(refs), "cargos": totais})
    print({c: dict(t) for c, t in totais.items()}, f"{len(ligacoes)} parlamentares ligados, {len(senadores)} senadores no TSE")


if __name__ == "__main__":
    main()
