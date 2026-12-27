"""Gera web/data/resultados/: o que mudou em cada estado e em cada cidade, ano a ano.

estados.json e {UF}.json: {"campos": [...], "anos": [...], "lugares": {código do IBGE ou UF: [uma lista por campo]}}.
meta.json: {"anos", "campos", "brasil", "uniao"}: o país inteiro, para comparação e para os presidentes, e o gasto
federal por área, em milhões de reais a preços do último ano.
Fontes: Ministério da Saúde (TabNet: nascidos, mortes de bebês, homicídios e população), Inep (Ideb),
IBGE (água, esgoto e desemprego, só por estado), Ministério do Trabalho, pelo Ipea (empregos com carteira, só por cidade), Inpe (desmatamento na Amazônia, só por estado) e Tesouro (gasto federal).
Fonte que falha não apaga nada: o que já estava gravado continua. O código das cidades vem de web/data/contas/.
"""
import html, io, json, re, sys, time, urllib.error, urllib.parse, urllib.request, zipfile
import xml.etree.ElementTree as ET
from concurrent.futures import ThreadPoolExecutor

from contas import DESDE as CONTAS_DESDE, consultar, inflacao
from eleitos import OUT, gravar
from legislatura import HOJE

DESTINO, CONTAS = OUT.parent / "resultados", OUT.parent / "contas"
ANOS = list(range(2002, HOJE.year + 1))
# Quatro anos antes do primeiro mandato que o site mostra: prefeitos de 2012, governadores de 2010 e presidentes.
DESDE = {"meta": 2002, "estados": 2007}
DESDE_CIDADES = 2009
DA_CIDADE = ["populacao", "nascidos", "bebes", "homicidios", "ideb", "empregos"]
DO_ESTADO = ["populacao", "nascidos", "bebes", "homicidios", "ideb_medio", "ideb_finais", "agua", "esgoto", "desemprego", "desmatamento"]
UFS = {"11": "RO", "12": "AC", "13": "AM", "14": "RR", "15": "PA", "16": "AP", "17": "TO", "21": "MA", "22": "PI", "23": "CE", "24": "RN",
       "25": "PB", "26": "PE", "27": "AL", "28": "SE", "29": "BA", "31": "MG", "32": "ES", "33": "RJ", "35": "SP", "41": "PR", "42": "SC",
       "43": "RS", "50": "MS", "51": "MT", "52": "GO", "53": "DF"}


def abrir(url, corpo=None, prazo=90):
    for tentativa in range(4):
        try:
            with urllib.request.urlopen(urllib.request.Request(url, corpo, {"User-Agent": "coletor/1.0"}), timeout=prazo) as r:
                return r.read()
        except OSError as e:
            if tentativa == 3 or getattr(e, "code", None) == 404:
                raise
            time.sleep(5 * (tentativa + 1))


# ---------- Ministério da Saúde ----------
TABNET = "http://tabnet.datasus.gov.br/cgi/"
SAUDE = {  # campo: (definição, coluna, medida, filtros)
    "nascidos": ("sinasc/cnv/nvbr.def", "Ano_do_nascimento", "Nascim_p/resid.mãe", {}),
    "bebes": ("sim/cnv/inf10br.def", "Ano_do_Óbito", "Óbitos_p/Residênc", {}),
    "homicidios": ("sim/cnv/ext10br.def", "Ano_do_Óbito", "Óbitos_p/Residênc", {"SGrande_Grupo_CID10": "4"}),  # X85-Y09, agressões
    "populacao": ("ibge/cnv/popsvs2024br.def", "Ano", "População_residente", {}),
}


def saude(campo):
    """{código da cidade com 6 dígitos ou UF: {ano: total}} e "BR". Morte ou nascimento conta onde a pessoa morava."""
    definicao, coluna, medida, filtros = SAUDE[campo]
    form = abrir(TABNET + "deftohtm.exe?" + definicao).decode("latin-1")
    arquivos = {2000 + int(aa): nome for nome, aa in re.findall(r'value="(\w+?(\d\d)\.dbf)"', form, re.I)}
    # O ano que ainda é prévia muda muito: só os finais.
    final = re.search(r"Dados finais dispon[^<]*?até (\d{4})", html.unescape(form))
    selecoes = re.findall(r'<select[^>]*name="?(S[^" >]+)', form, re.I)
    if not arquivos or not selecoes or set(filtros) - set(selecoes):
        raise ValueError(f"{campo}: o formulário do TabNet mudou")
    if filtros and "X85-Y09" not in form:
        raise ValueError("homicidios: o grupo de agressões mudou")
    anos = [a for a in ANOS if a in arquivos]
    pares = [("Linha", "Município"), ("Coluna", coluna), ("Incremento", medida), *(("Arquivos", arquivos[a]) for a in anos),
             *((s, filtros.get(s, "TODAS_AS_CATEGORIAS__")) for s in selecoes), ("formato", "prn"), ("mostre", "Mostra")]
    texto = abrir(TABNET + "tabcgi.exe?" + definicao, urllib.parse.urlencode(pares, encoding="latin-1").encode()).decode("latin-1")
    texto = html.unescape(texto)  # "Munic&iacute;pio" tem um ponto e vírgula, que é também o que separa as colunas
    final = final or re.search(r"Dados finais dispon[^<]*?até (\d{4})", texto)
    if not final and campo != "populacao":
        raise ValueError(f"{campo}: o TabNet não diz mais qual é o último ano com dados finais")
    ultimo = int(final[1]) if final else ANOS[-1]
    linhas = [[c.strip().strip('"') for c in l.split(";")] for l in texto[texto.index("<PRE>") + 5:].splitlines() if l.startswith('"')]
    cabecalho = {int(c): i for i, c in enumerate(linhas[0]) if c.isdigit() and int(c) <= ultimo}
    saida = {"BR": dict.fromkeys(cabecalho, 0)}
    for l in linhas[1:]:
        nome = l[0].strip()
        if nome == "Total" or len(l) != len(linhas[0]):
            continue
        uf = UFS.get(nome[:2]) or nome[-2:]  # "MUNICIPIO IGNORADO - RO" conta para o estado
        valores = {a: int(l[i]) if l[i].isdigit() else 0 for a, i in cabecalho.items()}
        donos = ["BR", *([uf] if uf in UFS.values() else []), *([nome[:6]] if nome[:6].isdigit() else [])]
        for dono in donos:
            soma = saida.setdefault(dono, dict.fromkeys(cabecalho, 0))
            for a, v in valores.items():
                soma[a] += v
    total = linhas[-1] if linhas[-1][0] == "Total" else next(l for l in linhas if l[0] == "Total")
    for a, i in cabecalho.items():
        if saida["BR"][a] != int(total[i]):
            raise ValueError(f"{campo} {a}: a soma das cidades não bate com o total do país")
    return saida


# ---------- Inep ----------
IDEB = "https://download.inep.gov.br/ideb/resultados/divulgacao_{}_{}.zip"
S = "{http://schemas.openxmlformats.org/spreadsheetml/2006/main}"


def abas(conteudo):
    """Uma lista de linhas ({letra da coluna: texto}) por aba da planilha que vem dentro do zip do Inep."""
    z = zipfile.ZipFile(io.BytesIO(conteudo))
    x = zipfile.ZipFile(io.BytesIO(z.read(next(n for n in z.namelist() if n.endswith(".xlsx")))))
    textos = ["".join(t.text or "" for t in si.iter(S + "t")) for si in ET.fromstring(x.read("xl/sharedStrings.xml"))]
    for n in range(1, 1 + sum(a.startswith("xl/worksheets/sheet") for a in x.namelist())):
        linhas = []
        for _, linha in ET.iterparse(x.open(f"xl/worksheets/sheet{n}.xml")):
            if linha.tag != S + "row":
                continue
            c = {}
            for q in linha:
                v = q.find(S + "v")
                if v is not None:
                    c[re.sub(r"\d", "", q.get("r"))] = textos[int(v.text)] if q.get("t") == "s" else v.text
            linhas.append(c)
            linha.clear()
        yield linhas


def numero(coluna):
    n = 0
    for letra in coluna:
        n = n * 26 + ord(letra) - 64
    return n


def notas(linhas):
    """[(linha, {ano: nota})]. As notas ficam em colunas seguidas desde 2005; às vezes um título vem trocado."""
    titulo = next(l for l in linhas if any(v.startswith("VL_OBSERVADO_") for v in l.values()))
    onde = {v[13:]: numero(c) for c, v in titulo.items() if v.startswith("VL_OBSERVADO_")}
    ultimo, base = int(max(onde)), onde["2005"]
    if onde[str(ultimo)] != base + (ultimo - 2005) // 2:
        raise ValueError("Ideb: as colunas da planilha mudaram")
    for l in linhas[linhas.index(titulo) + 1:]:
        por_coluna = {numero(c): v for c, v in l.items()}
        achadas = {}
        for ano in range(2005, ultimo + 1, 2):
            v = por_coluna.get(base + (ano - 2005) // 2, "")
            if re.fullmatch(r"\d+(\.\d+)?", v):
                achadas[ano] = round(float(v), 1)
        yield l, achadas


def ideb():
    """Ideb da rede municipal (1º ao 5º ano) por cidade e da rede estadual (médio e 6º ao 9º ano) por estado."""
    for ano in range(HOJE.year - (HOJE.year + 1) % 2, 2023, -2):
        try:
            estados = abrir(IDEB.format("regioes_ufs_ideb", ano))
            break
        except urllib.error.HTTPError as e:
            if e.code != 404:
                raise
    else:
        raise ValueError("Ideb: nenhum arquivo no endereço conhecido")
    saida = {"ideb": {}, "ideb_medio": {}, "ideb_finais": {}}
    ordem = list(UFS.values())
    for arquivo, chaves in ((abrir(IDEB.format("brasil_ideb", ano)), ["BR"]), (estados, ordem)):
        por_aba = [[(l, n) for l, n in notas(linhas) if len(l) > 5] for linhas in abas(arquivo)]
        # Norte, Rondônia, Acre...: os estados vêm sempre na ordem dos códigos do IBGE, com nomes abreviados.
        regioes = {"Norte", "Nordeste", "Sudeste", "Sul", "Centro-Oeste"}
        for campo, linhas in (("ideb_finais", por_aba[1]), ("ideb_medio", por_aba[2])):
            da_rede = [n for l, n in linhas if l.get("B", "").startswith("Estadual") and l.get("A") not in regioes]
            if len(da_rede) != len(chaves):
                raise ValueError(f"Ideb: {len(da_rede)} linhas para {len(chaves)} lugares")
            saida[campo].update(zip(chaves, da_rede))
        if chaves == ["BR"]:
            saida["ideb"]["BR"] = next(n for l, n in por_aba[0] if l.get("B") == "Municipal")
    if atual("ideb", ano):
        del saida["ideb"]  # o arquivo das cidades tem 25 MB: só baixa quando sai edição nova
        return saida
    linhas = next(abas(abrir(IDEB.format("anos_iniciais_municipios", ano), prazo=300)))
    for l, n in notas(linhas):
        if l.get("D") == "Municipal" and n:
            saida["ideb"][l["B"][:6]] = n
    return saida


# ---------- IBGE e Inpe ----------
IBGE = "https://servicodados.ibge.gov.br/api/v3/agregados/{}/periodos/all/variaveis/{}?localidades=N1[all]%7CN3[all]"


def ibge(tabela, variavel, classes=""):
    """{UF ou BR: {período: soma das categorias pedidas}}"""
    saida = {}
    for r in json.loads(abrir(IBGE.format(tabela, variavel) + classes))[0]["resultados"]:
        for s in r["series"]:
            lugar = UFS.get(s["localidade"]["id"], "BR")
            for quando, v in s["serie"].items():
                if re.fullmatch(r"[\d.]+", v):
                    atual_ = saida.setdefault(lugar, {})
                    atual_[quando] = round(atual_.get(quando, 0) + float(v), 1)
    return saida


def agua():
    return {"agua": anual(ibge(6731, 10117, "&classificacao=1[6795]%7C825[46285]"))}


def esgoto():
    novo = ibge(7192, 10133, "&classificacao=1[6795]%7C11558[47930,47931]")
    velho = ibge(6735, 10133, "&classificacao=1[6795]%7C11558[46290]")  # 2016 a 2018, a mesma conta numa categoria só
    return {"esgoto": anual({l: velho.get(l, {}) | novo[l] for l in novo})}


def anual(series):
    return {l: {int(a): v for a, v in s.items()} for l, s in series.items()}


def desemprego():
    """Média dos quatro trimestres; ano incompleto fica de fora."""
    saida = {}
    for lugar, serie in ibge(4099, 4099).items():
        for ano in ANOS:
            v = [serie[f"{ano}0{t}"] for t in range(1, 5) if f"{ano}0{t}" in serie]
            if len(v) == 4:
                saida.setdefault(lugar, {})[ano] = round(sum(v) / 4, 1)
    return {"desemprego": saida}


PRODES = "https://terrabrasilis.dpi.inpe.br/app/prodes/dashboard/deforestation/files/rates{}.json"
AMAZONIA = {18277: "RO", 18278: "AC", 18279: "AM", 18280: "RR", 18281: "PA", 18282: "AP", 18283: "TO", 18285: "MT", 18288: "MA"}


def desmatamento():
    """km² derrubados na Amazônia Legal. O ano do Inpe vai de agosto do ano anterior a julho."""
    for ano in range(HOJE.year, HOJE.year - 3, -1):
        try:
            periodos = json.loads(abrir(PRODES.format(ano)))["periods"]
            break
        except urllib.error.HTTPError as e:
            if e.code != 404:
                raise
    else:
        raise ValueError("Inpe: nenhum arquivo no endereço conhecido")
    saida = {}
    for p in periodos:
        areas = {AMAZONIA[f["loiname"]]: round(sum(a["area"] for a in f["areas"])) for f in p["features"]}
        if len(areas) < len(AMAZONIA):
            continue  # ainda faltam estados: o total do ano sairia menor
        for lugar, v in {**areas, "BR": sum(areas.values())}.items():
            saida.setdefault(lugar, {})[p["endDate"]["year"]] = v
    return {"desmatamento": saida}


# ---------- Ministério do Trabalho ----------
CAGED = "https://www.ipeadata.gov.br/api/odata4/ValoresSerie(SERCODIGO='{}')"
EMPREGOS_DESDE = 2021  # a série começa em 2020, ano em que a soma das cidades fica longe do total do país


def empregos():
    """Admissões menos demissões com carteira em cada ano completo, por cidade (6 dígitos) e BR."""
    if atual("empregos", HOJE.year - 1):
        return {}  # são 130 MB: só baixa enquanto falta o último ano completo, e aí refaz todos
    saida, meses = {}, {}
    for serie, sinal in (("ADMISNC", 1), ("DESLIGNC", -1)):
        for x in json.loads(abrir(CAGED.format(serie), prazo=300))["value"]:
            ano, nivel = int(x["VALDATA"][:4]), x["NIVNOME"]
            if ano < EMPREGOS_DESDE or nivel not in ("Brasil", "Municípios") or x["VALVALOR"] is None:
                continue
            if nivel == "Brasil":
                meses.setdefault(ano, set()).add((serie, x["VALDATA"][5:7]))
            lugar = saida.setdefault("BR" if nivel == "Brasil" else x["TERCODIGO"][:6], {})
            lugar[ano] = lugar.get(ano, 0) + sinal * int(x["VALVALOR"])
    completos = sorted(a for a, m in meses.items() if len(m) == 24)
    for ano in completos:
        cidades = sum(s.get(ano, 0) for l, s in saida.items() if l != "BR")
        if abs(cidades - saida["BR"][ano]) > 0.05 * abs(saida["BR"][ano]) + 20000:
            raise ValueError(f"empregos {ano}: a soma das cidades não bate com o total do país")
    # Cidade sem registro no ano não contratou nem demitiu ninguém.
    return {"empregos": {l: {a: s.get(a, 0) for a in completos} for l, s in saida.items()}} if completos else {}


# ---------- Tesouro ----------
AREAS_FEDERAIS = {"09": "previdencia", "10": "saude", "12": "educacao", "08": "assistencia", "11": "trabalho", "05": "defesa",
                  "26": "transporte", "06": "seguranca", "19": "ciencia", "18": "ambiente"}


def uniao():
    """Quanto a União gastou por área em cada ano. Sem total: ele inclui a troca da dívida, que não é gasto com serviço."""
    por_ano = {}
    for ano in range(CONTAS_DESDE, HOJE.year):
        itens = consultar("dca", an_exercicio=ano, no_anexo="DCA-Anexo I-E", id_ente=1)
        v = {i["conta"][:2]: i["valor"] for i in itens if i["coluna"] == "Despesas Liquidadas" and re.match(r"\d\d - ", i["conta"])}
        if set(AREAS_FEDERAIS) <= set(v):
            por_ano[ano] = v
        elif ano < HOJE.year - 1:
            raise ValueError(f"uniao: faltam as contas de {ano}")
    precos = inflacao(max(por_ano))
    return {"uniao": {"ultimo": max(por_ano), "areas": {a: {ano: round(v[f] * precos[str(ano)] / 1e6) for ano, v in por_ano.items()}
                                                        for f, a in AREAS_FEDERAIS.items()}}}


# ---------- Juntar ----------
def ler(arquivo):
    f = DESTINO / f"{arquivo}.json"
    return json.loads(f.read_text()) if f.exists() else {}


def guardado(arquivo, campo):
    """{lugar: {ano: valor}} do que já estava gravado."""
    d = ler(arquivo)
    if campo not in d.get("campos", []):
        return {}
    i = d["campos"].index(campo)
    lugares = d.get("lugares") or {"BR": d["brasil"]}
    return {l: {a: v for a, v in zip(d["anos"], series[i]) if v is not None} for l, series in lugares.items()}


def atual(campo, ano):
    return any(ano in s for s in guardado("SP", campo).values())


def main():
    fontes = {c: (lambda c=c: {c: saude(c)}) for c in SAUDE} | {f.__name__: f for f in (ideb, agua, esgoto, desemprego, desmatamento, empregos, uniao)}
    novos, falhas = {}, []

    def um(nome):
        try:
            return fontes[nome](), None
        except Exception as e:
            return {}, f"{nome}: {type(e).__name__} {e}"

    with ThreadPoolExecutor(5) as ex:
        for dado, erro in ex.map(um, fontes):
            novos |= dado
            if erro:
                falhas.append(erro)

    # Cidade que não aparece na lista do ministério não teve nenhum caso: é zero, e não falta de dado.
    if novos.get("populacao"):
        for campo in ("bebes", "homicidios"):
            for lugar in novos["populacao"] if novos.get(campo) else []:
                novos[campo].setdefault(lugar, dict.fromkeys(novos[campo]["BR"], 0))

    def montar(arquivo, campos, chaves):
        """`chaves`: {como o lugar é gravado: como ele vem da fonte}"""
        por_campo = []
        for campo in campos:
            velho = guardado(arquivo, campo)
            por_campo.append({l: novos.get(campo, {}).get(fonte) or velho.get(l, {}) for l, fonte in chaves.items()})
        anos = [a for a in ANOS if a >= DESDE.get(arquivo, DESDE_CIDADES)]
        return {"campos": campos, "anos": anos, "lugares": {l: [[c[l].get(a) for a in anos] for c in por_campo] for l in chaves}}

    pais = montar("meta", list(dict.fromkeys(DO_ESTADO + DA_CIDADE)), {"BR": "BR"})
    pais["brasil"] = pais.pop("lugares")["BR"]
    gravar(DESTINO / "meta.json", {**pais, "uniao": novos.get("uniao") or ler("meta").get("uniao")})
    gravar(DESTINO / "estados.json", montar("estados", DO_ESTADO, {uf: uf for uf in UFS.values()}))
    cidades = 0
    for f in sorted(CONTAS.glob("??.json")):
        chaves = {c: c[:6] for c in sorted(set(json.loads(f.read_text())["nomes"].values()))}
        dado = montar(f.stem, DA_CIDADE, chaves)
        cidades += sum(any(v is not None for v in l[0]) for l in dado["lugares"].values())
        gravar(DESTINO / f.name, dado)
    print(f"resultados/: {cidades} cidades, 27 estados, até {ANOS[-1]}")
    if falhas:
        sys.exit("\n".join(falhas))


if __name__ == "__main__":
    main()
