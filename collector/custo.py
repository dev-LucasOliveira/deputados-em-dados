"""Gera web/data/custo.json (salário, verba de gabinete e moradia de cada deputado) e
web/data/presenca.json (dias no Plenário: presença, falta justificada e não justificada).

Rodar depois do build.py. A Câmara não publica arquivo por deputado: lemos a página
pública de cada um (/deputados/{id}?ano=). As subpáginas (/deputados/{id}/...) são
vetadas a robôs no robots.txt da Câmara; não usar.

Mandato guardado: `LEGISLATURA=56 python3 collector/custo.py`. O número de pessoas da equipe
fica de fora: num ano passado, a página não conta quem saiu exatamente em 31/12 (já mostrou 9 no lugar de 25).
"""
import html, json, re, statistics, sys, time, urllib.request
from collections import Counter
from concurrent.futures import ThreadPoolExecutor, as_completed
from datetime import date, timedelta

from exercicio import Janela, periodos
from fetch import RAW, get_historico
from legislatura import FIM, GUARDADA, HOJE, INICIO, LEG
from tse import OUT

URL = "https://www.camara.leg.br/deputados/{}?ano={}"
MIN_DIAS = min(90, (HOJE - date(2023 + 4 * (LEG - 57), 2, 1)).days // 2)  # o mesmo da cota média mensal (build.py)
NOMES_MES = ["JAN", "FEV", "MAR", "ABR", "MAI", "JUN", "JUL", "AGO", "SET", "OUT", "NOV", "DEZ"]


def reais(texto):
    return float(texto.replace(".", "").replace(",", "."))


def dias_de_imovel(texto):
    """Dias de apartamento funcional dentro do mandato guardado."""
    dia = lambda d: date(int(d[6:]), int(d[3:5]), int(d[:2]))
    usos = [(dia(a), dia(b)) for a, b in re.findall(r"Fez uso de (\d\d/\d\d/\d{4}) a (\d\d/\d\d/\d{4})", texto)]
    usos += [(dia(a), date.fromisoformat(FIM)) for a in re.findall(r"Faz uso desde (\d\d/\d\d/\d{4})", texto)]
    return max([(min(b, date.fromisoformat(FIM)) - max(a, date.fromisoformat(INICIO))).days for a, b in usos] or [0])


def ler(pagina):
    """Os dados de um ano, ou None se a página não for a esperada."""
    # Ano fora do cargo não tem a seção de gastos: vale zero, não é falha.
    if "informacoes-deputado" not in pagina:
        return None
    meses = [0] * 12
    tabela = re.search(r'(?s)<table id="gastomensalverbagabinete".*?</table>', pagina)
    if tabela:
        for mes, v in re.findall(r"(?s)<td[^>]*>\s*([A-Z]{3})\s*</td>\s*<td[^>]*>\s*(-?[\d.]+,\d\d)", tabela[0]):
            meses[NOMES_MES.index(mes)] = reais(v)
    texto = html.unescape(re.sub(r"(?s)<(script|style).*?</\1>|<[^>]+>", " ", pagina))
    texto = " ".join(texto.split())
    pessoas = re.search(r"Pessoal de gabinete \? (\d+) pessoas?(?: neste ano, sendo (\d+) ativas?)?", texto)
    salario = re.search(r"Salário mensal bruto \? R\$ ([\d.]+,\d\d)", texto)
    imovel = re.search(r"Imóvel funcional \? (.*?) Auxílio-moradia", texto)
    auxilio = re.search(r"Auxílio-moradia \? (.*?) Viagens", texto)
    moradia = None
    if GUARDADA and imovel and dias_de_imovel(imovel[1]) >= 30:
        moradia = "imovel"
    elif not GUARDADA and imovel and imovel[1].startswith("Faz uso"):
        moradia = "imovel"
    elif auxilio and (auxilio[1].startswith("Recebeu") if GUARDADA else not auxilio[1].startswith("Não")):
        moradia = "auxilio"
    plenario = re.search(r"Presença em Plenário \? Presenças na Câmara (\d+) dias? Ausências justificadas (\d+) dias? "
                         r"Ausências não justificadas (\d+) dias?", texto)
    if plenario:
        dias = [int(n) for n in plenario.groups()]
    else:  # ano fora do cargo não tem presença nem gastos: zero dia
        dias = [0, 0, 0] if not tabela and "Presença em Plenário" not in texto else None
    return {
        "plenario": dias,
        "meses": meses,
        "pessoas": int(pessoas[2]) if pessoas and pessoas[2] else None,
        "salario": reais(salario[1]) if salario else None,
        "moradia": moradia,
    }


def baixar(item):
    dep, ano = item
    for tentativa in range(4):
        try:
            req = urllib.request.Request(URL.format(dep, ano), headers={"User-Agent": "republica-transparente/1.0"})
            with urllib.request.urlopen(req, timeout=60) as r:
                dados = ler(r.read().decode("utf-8", "replace"))
            if dados:
                return item, dados
        except Exception:
            pass
        time.sleep(2 * (tentativa + 1))
    return item, None


def dias_nos_meses(periodos_, meses):
    n = 0
    for i, f in periodos_:
        d, fim = date.fromisoformat(i), date.fromisoformat(f)
        while d <= fim:
            n += d.isoformat()[:7] in meses
            d += timedelta(days=1)
    return n


def media(anos, janela):
    """(média mensal, total) da verba nos meses em exercício já publicados."""
    em_exercicio = janela.meses()
    valores = {f"{ano}-{i + 1:02d}": v for ano, lista in anos.items() for i, v in enumerate(lista)}
    valores = {m: v for m, v in valores.items() if v > 0 and m in em_exercicio}
    total = sum(valores.values())
    dias = dias_nos_meses(janela.periodos, set(valores))
    return (round(total / (dias / 30.4), 2) if dias >= MIN_DIAS else None), round(total, 2)


def presenca_antiga(out, leg):
    arquivo = out / "presenca.json"
    antigo = json.loads(arquivo.read_text()) if arquivo.exists() else {}
    return antigo.get("deputados", {}) if antigo.get("legislatura") == leg else {}


def gravar_presenca(out, leg, anos, deps, paginas):
    """Os dias por ano, como a Câmara publica; o site soma, e só com todos os anos."""
    antigo = presenca_antiga(out, leg)
    saida = {}
    for d in deps:
        por_ano = dict(antigo.get(str(d["id"]), {}))
        for a in anos:
            p = paginas.get((d["id"], a))
            if p and p["plenario"]:
                por_ano[str(a)] = p["plenario"]
        saida[str(d["id"])] = por_ano

    # Se a página mudar de layout, todos parecem fora do cargo.
    if not any(sum(v.get(str(anos[-1]), [])) for v in saida.values()):
        print("presenca.json não foi alterado: ninguém com dias no último ano; a página mudou?")
        return

    # "O comum": mediana de quem tem o tempo mínimo, em dias a cada 100.
    minimo = json.loads((out / "meta.json").read_text()).get("dias_minimos", 365)
    base = []
    for d in deps:
        por_ano = saida[str(d["id"])]
        if d["m"]["dias"] >= minimo and all(str(a) in por_ano for a in anos):
            presente, justificadas, sem = map(sum, zip(*por_ano.values()))
            total = presente + justificadas + sem
            if total:
                base.append((100 * presente / total, 100 * sem / total))
    if len(base) < len(deps) / 2:
        print("presenca.json não foi alterado: quase ninguém com os dias; a página mudou?")
        return
    presente, sem = (round(statistics.median(v)) for v in zip(*base))
    (out / "presenca.json").write_text(json.dumps({
        "gerado_em": HOJE.isoformat(), "legislatura": leg, "anos": anos,
        "comum": {"presente": presente, "sem_justificativa": sem},
        "deputados": saida,
    }, ensure_ascii=False, separators=(",", ":")))
    print(f"presenca.json: {len(base)} deputados na mediana")


def main(out=OUT, leg=LEG):
    inicio = 2023 + 4 * (leg - 57)
    anos = [a for a in range(inicio, inicio + 4) if a <= HOJE.year]
    deps = json.loads((out / "deputados.json").read_text())
    arquivo = out / "custo.json"
    antigo = json.loads(arquivo.read_text())["deputados"] if arquivo.exists() else {}
    historicos = json.loads((RAW / "historicos.json").read_text())["dados"] if (RAW / "historicos.json").exists() else {}
    faltam = [d["id"] for d in deps if str(d["id"]) not in historicos]
    if faltam:
        with ThreadPoolExecutor(4) as ex:
            historicos.update({str(i): h for i, h in ex.map(get_historico, faltam) if h is not None})

    # Ano fechado há mais de três meses não muda: não baixar de novo.
    fechado = {a for a in anos if HOJE >= date(a + 1, 4, 1)}
    presencas = presenca_antiga(out, leg)
    pedidos = [(d["id"], a) for d in deps for a in anos
               if not (a in fechado and a != anos[-1] and str(a) in antigo.get(str(d["id"]), {}).get("anos", {})
                       and str(a) in presencas.get(str(d["id"]), {}))]
    paginas = {}
    with ThreadPoolExecutor(4) as ex:
        for feito in as_completed([ex.submit(baixar, p) for p in pedidos]):
            item, dados = feito.result()
            paginas[item] = dados
            if len(paginas) % 200 == 0:
                print(f"{len(paginas)}/{len(pedidos)}", flush=True)
    falhas = sum(1 for p in paginas.values() if p is None)
    print(f"páginas: {len(pedidos)}, falhas: {falhas}")
    if falhas > len(pedidos) / 10:
        sys.exit("falhas demais: custo.json não foi alterado")
    if not GUARDADA:  # a presença de mandato guardado vem do build.py
        gravar_presenca(out, leg, anos, deps, paginas)

    saida, salarios, ultimo_mes = {}, Counter(), ""
    ultima = max(d["m"]["fim"] for d in deps if d["m"]["fim"])
    for d in deps:
        dep, chave = d["id"], str(d["id"])
        antes = antigo.get(chave, {})
        por_ano = dict(antes.get("anos", {}))
        for a in anos:
            p = paginas.get((dep, a))
            if p:
                por_ano[str(a)] = p["meses"]
                ultimo_mes = max([ultimo_mes] + [f"{a}-{i + 1:02d}" for i, v in enumerate(p["meses"]) if v > 0])
        recente = paginas.get((dep, anos[-1]))
        if recente and recente["salario"]:
            salarios[recente["salario"]] += 1

        exercicios = periodos(historicos.get(chave, []), leg)[0]
        if not exercicios and d["m"]["inicio"]:  # histórico vazio, como no build.py
            exercicios = [[d["m"]["inicio"], d["m"]["fim"]]]
        janela = Janela(exercicios, f"{inicio}-02-01", ultima, set())
        mensal, total = media(por_ano, janela)
        saida[chave] = {
            "mensal": mensal, "total": total,
            "pessoas": recente["pessoas"] if recente else antes.get("pessoas"),
            "moradia": recente["moradia"] if recente else antes.get("moradia"),
            "anos": por_ano,
        }
        if GUARDADA:
            do_mandato = [p for a in anos if (p := paginas.get((dep, a)))]
            moradias = {p["moradia"] for p in do_mandato}
            saida[chave].update(
                pessoas=None,
                moradia=next((m for m in ("imovel", "auxilio") if m in moradias), antes.get("moradia")))

    medias = [v["mensal"] for v in saida.values() if v["mensal"]]
    if len(medias) < len(deps) / 2 or not salarios:
        sys.exit("quase ninguém com verba ou salário: a página mudou?")
    meta = json.loads((out / "meta.json").read_text())
    base = [saida[str(d["id"])]["mensal"] for d in deps if d["m"]["dias"] >= meta.get("dias_minimos", 365)]
    gabinete, salario = round(statistics.median([v for v in base if v]), 2), salarios.most_common(1)[0][0]
    # O início só precisa destes dois números: não vale baixar o arquivo inteiro no celular.
    (out / "custo-comum.json").write_text(json.dumps({"salario": salario, "gabinete": gabinete}))
    arquivo.write_text(json.dumps({
        "gerado_em": HOJE.isoformat(),
        "ate": f"{ultimo_mes[5:]}/{ultimo_mes[:4]}",
        "salario": salario,
        "mediana_gabinete": gabinete,
        "deputados": saida,
    }, ensure_ascii=False, separators=(",", ":")))
    print(f"custo.json: {len(medias)} de {len(deps)} deputados com média, até {ultimo_mes}")


if __name__ == "__main__":
    main()
