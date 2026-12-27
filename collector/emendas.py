"""Gera web/data/emendas.json e web/data/senado/emendas.json: para onde foi o dinheiro das emendas
individuais de cada deputado e de cada senador.

Rodar depois do build.py. Os senadores são os do último senadores.json gravado. Fonte: Portal da Transparência (arquivo de emendas por favorecido).
"""
import csv, io, json, sys, zipfile
from collections import Counter, defaultdict
from concurrent.futures import ThreadPoolExecutor

from fetch import RAW, get
from legislatura import ANO_INICIO, HOJE
from tse import OUT, norm, pessoa, valor

URL = "https://portaldatransparencia.gov.br/download-de-dados/emendas-parlamentares/UNICO"
# O orçamento do primeiro ano é emendado pela legislatura anterior.
ANOS = [str(a) for a in range(ANO_INICIO + 1, ANO_INICIO + 5)]
# Repasses de saúde de 2024 aparecem em nome do próprio banco, sem o destino final.
BANCO_DO_BRASIL = "00000000000191"
# Nome oficial da função do orçamento → em português comum. As que faltam aqui saem como no arquivo.
# "Encargos especiais" é onde o governo lança a emenda Pix, que não define a área.
PIX = "Encargos especiais"
AREAS = {
    "Desporto e lazer": "Esporte e lazer", "Urbanismo": "Obras e serviços nas cidades",
    "Direitos da cidadania": "Direitos e cidadania", "Gestão ambiental": "Meio ambiente",
    "Segurança pública": "Segurança", "Defesa nacional": "Defesa", "Comércio e serviços": "Turismo e comércio",
    "Ciência e Tecnologia": "Ciência e tecnologia", "Organização agrária": "Reforma agrária",
    "Essencial à justiça": "Justiça",
}
# Quem o Portal grafa de um jeito que não bate nem com o nome parlamentar nem com o civil.
APELIDOS = {220659: "DAYANY BITTENCOURT", 220660: "YURY DO PAREDAO", 227991: "DR. FLAVIO"}


def funcoes():
    """{código da emenda: área}. O arquivo por favorecido não diz a área; o geral, no mesmo zip, diz."""
    with zipfile.ZipFile(RAW / "emendas.zip").open("EmendasParlamentares.csv") as f:
        return {r["Código da Emenda"]: r["Nome Função"].strip() for r in csv.DictReader(io.TextIOWrapper(f, "latin-1"), delimiter=";")}


def ler():
    """{autor: somas} das emendas individuais, e o mês mais recente com pagamento."""
    area = funcoes()
    autores = defaultdict(lambda: {"total": 0, "herdado": 0, "especial": 0, "sem_destino": 0, "cidades": Counter(), "areas": Counter(), "anos": set(), "codigos": set()})
    ate = ""
    with zipfile.ZipFile(RAW / "emendas.zip").open("EmendasParlamentares_PorFavorecido.csv") as f:
        for r in csv.DictReader(io.TextIOWrapper(f, "latin-1"), delimiter=";"):
            ano, tipo = r["Código da Emenda"][:4], r["Tipo de Emenda"]
            if ano not in ANOS or not tipo.startswith("Emenda Individual"):
                continue
            # "FULANO (EX-PARLAMENTAR BELTRANO, ...)": quem assumiu a emenda é Fulano.
            nome, _, obs = r["Nome do Autor da Emenda"].partition(" (")
            a = autores[norm(nome)]
            v = valor(r["Valor Recebido"])
            a["total"] += v
            if obs.startswith("EX-PARLAMENTAR"):
                a["herdado"] += v
            a["areas"][area.get(r["Código da Emenda"], "")] += v
            a["anos"].add(int(ano))
            a["codigos"].add(r["Código do Autor da Emenda"])
            if "Especiais" in tipo:
                a["especial"] += v
            if r["Código do Favorecido"] == BANCO_DO_BRASIL or not r["Município Favorecido"].strip():
                a["sem_destino"] += v
            else:
                a["cidades"][r["Município Favorecido"], r["UF Favorecido"]] += v
            ate = max(ate, r["Ano/Mês"])
    return autores, ate


def cruzar(autores, deps):
    """{id: [autores]}. O Portal usa o nome parlamentar numas emendas e o civil nas herdadas."""
    with ThreadPoolExecutor(8) as ex:
        civis = {dep_id: civil for dep_id, (_, civil, _) in ex.map(pessoa, [d["id"] for d in deps])}
    # Nome parlamentar e apelido têm preferência: cada autor vai para um deputado só.
    candidatos = [(d["id"], norm(d["nome"])) for d in deps]
    candidatos += [(d["id"], APELIDOS[d["id"]]) for d in deps if d["id"] in APELIDOS]
    candidatos += list(civis.items())
    nomes, usados = defaultdict(list), set()
    for dep_id, nome in candidatos:
        if nome in autores and nome not in usados:
            nomes[dep_id].append(nome)
            usados.add(nome)
    # Nas herdadas o nome civil também vem abreviado ("MARCIVANIA FLEXA"). Só vale se apontar para um deputado.
    for nome, a in autores.items():
        if nome in usados or not a["herdado"]:
            continue
        donos = [dep_id for dep_id, civil in civis.items() if abrevia(nome, civil)]
        if len(donos) == 1:
            nomes[donos[0]].append(nome)
        else:
            print(f"conferir (emenda herdada sem dono): {nome}")
    return nomes


def abrevia(curto, civil):
    """Mesmo primeiro nome e todas as outras palavras dentro do nome civil."""
    c, n = curto.split(), civil.split()
    return len(c) > 1 and c[:1] == n[:1] and set(c) <= set(n)


def somar(partes):
    soma = {k: sum(p[k] for p in partes) for k in ("total", "herdado", "especial", "sem_destino")}
    for k in ("cidades", "areas"):
        soma[k] = sum((p[k] for p in partes), Counter())
    return soma


def areas(a):
    """[[área, % do total]], da maior para a menor, só as de 1% ou mais e sem a emenda Pix (já vai em "especial")."""
    return [[AREAS.get(n, n), pct] for n, v in a["areas"].most_common()
            if n not in ("", PIX) and (pct := round(100 * v / a["total"])) >= 1][:5]


def main():
    print(get(("emendas.zip", URL)), flush=True)
    if not (RAW / "emendas.zip").exists():
        sys.exit("sem emendas.zip: emendas.json não foi alterado")
    autores, ate = ler()
    deps = json.loads((OUT / "deputados.json").read_text())
    nomes = cruzar(autores, deps)
    if autores and len(nomes) < len(deps) / 2:
        sys.exit(f"só {len(nomes)} deputados cruzados: o formato do arquivo mudou?")

    gravar(OUT / "emendas.json", "deputados", nomes, autores, ate, len(deps))

    arquivo = OUT / "senado" / "senadores.json"
    if not arquivo.exists():
        return
    senadores = json.loads(arquivo.read_text())
    # Autor que já é de um deputado fica com ele: nunca o mesmo dinheiro para duas pessoas.
    tomados = {n for usados in nomes.values() for n in usados}
    dos_senadores = {s["id"]: [n] for s in senadores if (n := norm(s["nome"])) in autores and n not in tomados}
    if autores and len(dos_senadores) < len(senadores) / 2:
        sys.exit(f"só {len(dos_senadores)} senadores cruzados: o formato do arquivo mudou?")
    gravar(OUT / "senado" / "emendas.json", "senadores", dos_senadores, autores, ate, len(senadores))


def gravar(arquivo, cargo, nomes, autores, ate, total):
    saida = {}
    for pessoa_id, usados in nomes.items():
        a = somar([autores[n] for n in usados])
        if a["total"] <= 0:
            continue
        saida[str(pessoa_id)] = {
            "total": round(a["total"]),
            "herdado": round(a["herdado"]),
            "especial": round(a["especial"]),
            "sem_destino": round(a["sem_destino"]),
            "n_cidades": len(a["cidades"]),
            "cidades": [[c, uf, round(v)] for (c, uf), v in a["cidades"].most_common(5)],
            "areas": areas(a),
        }
    anos = sorted({ano for usados in nomes.values() for n in usados for ano in autores[n]["anos"]})
    arquivo.write_text(json.dumps(
        {"anos": anos, "ate": f"{ate[4:]}/{ate[:4]}", "gerado_em": HOJE.isoformat(), cargo: saida},
        ensure_ascii=False, separators=(",", ":")))
    print(f"{arquivo.relative_to(OUT)}: {len(saida)} de {total} {cargo}, {anos}, até {ate}")


if __name__ == "__main__":
    main()
