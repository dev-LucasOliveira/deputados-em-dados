"""Processa os dados brutos e gera os JSON consumidos pelo site (data/web)."""
import csv, io, json, zipfile, statistics, gc
from collections import defaultdict, Counter
from datetime import date
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
RAW = ROOT / "data" / "raw"
OUT = ROOT / "web" / "data"
YEARS = [2023, 2024, 2025, 2026]
INICIO_LEG = "2023-02-01"

# --- classificação de proposições -------------------------------------------------
LEGISLATIVA = {"PL", "PLP", "PEC", "PDL", "PDC", "PRC", "PLN", "PLV"}
FISCALIZACAO = {"RIC", "PFC", "REL"}
TIPO_GRUPO = {**{t: "legislativa" for t in LEGISLATIVA}, **{t: "fiscalizacao" for t in FISCALIZACAO},
              "INC": "indicacao", "REQ": "requerimento", "PRL": "parecer"}
PESO = {"PL", "PLP", "PEC"}  # "projetos de peso" para a métrica principal
ALIAS_BANCADA = {"PODEMOS": "PODE", "REPUBLICAN": "REPUBLICANOS", "SOLIDARIED": "SOLIDARIEDADE"}
VOTO_COD = {"Sim": "S", "Não": "N", "Abstenção": "A", "Obstrução": "O", "Artigo 17": "P"}


def load(name):
    with open(RAW / name, encoding="utf-8") as f:
        return json.load(f)["dados"]


def dep_id(uri):
    return int(uri.rstrip("/").split("/")[-1]) if uri and "/deputados/" in uri else None


def to_date(s):
    return date.fromisoformat(s[:10])


def median(xs):
    xs = [x for x in xs if x is not None]
    return round(statistics.median(xs), 2) if xs else None


def main():
    OUT.mkdir(parents=True, exist_ok=True)
    (OUT / "deputados").mkdir(exist_ok=True)

    deps = {d["id"]: d for d in load("deputados.json")}
    print("deputados:", len(deps))

    # --- votações do plenário ------------------------------------------------------
    vot = {}  # idVotacao -> dict
    for y in YEARS:
        for v in load(f"votacoes-{y}.json"):
            if v.get("siglaOrgao") != "PLEN":
                continue
            apr = v.get("ultimaApresentacaoProposicao") or {}
            vot[v["id"]] = {
                "id": v["id"], "data": v["data"], "descricao": (v.get("descricao") or "")[:400],
                "aprovacao": v.get("aprovacao"), "idProposicao": apr.get("idProposicao") or None,
                "objeto": (apr.get("descricao") or "")[:300],
            }
    print("votações PLEN:", len(vot))

    orient_gov, orient_party = {}, defaultdict(dict)
    for y in YEARS:
        for o in load(f"votacoesOrientacoes-{y}.json"):
            if o["idVotacao"] not in vot or o["orientacao"] not in ("Sim", "Não"):
                continue
            b = o["siglaBancada"].upper()
            if b == "GOVERNO":
                orient_gov[o["idVotacao"]] = o["orientacao"]
            else:
                orient_party[o["idVotacao"]][ALIAS_BANCADA.get(b, b)] = o["orientacao"]

    # --- votos ---------------------------------------------------------------------
    votos = defaultdict(dict)  # dep -> {idVotacao: cod}
    for y in YEARS:
        for r in load(f"votacoesVotos-{y}.json"):
            vid = r["idVotacao"]
            if vid not in vot:
                continue
            did = int(r["deputado_"]["id"])
            if did in deps and r["voto"] in VOTO_COD:
                votos[did][vid] = VOTO_COD[r["voto"]]
        gc.collect()
    vot_ids_com_voto = {vid for m in votos.values() for vid in m}
    vot = {k: v for k, v in vot.items() if k in vot_ids_com_voto}
    ordenadas = sorted(vot.values(), key=lambda v: (v["data"], v["id"]))
    vidx = {v["id"]: i for i, v in enumerate(ordenadas)}
    print("votações nominais com votos:", len(ordenadas))

    # --- eventos e presença --------------------------------------------------------
    plen = {}  # idEvento -> data
    for y in YEARS:
        for e in load(f"eventos-{y}.json"):
            if (e.get("descricaoTipo") or "").startswith("Sessão Deliberativa"):
                plen[e["id"]] = e["dataHoraInicio"][:10]
    plen_datas = sorted(plen.values())
    pres_plen = defaultdict(set)
    pres_outros = Counter()
    pres_datas = defaultdict(list)
    for y in YEARS:
        for p in load(f"eventosPresencaDeputados-{y}.json"):
            did = p["idDeputado"]
            if did not in deps:
                continue
            d = p["dataHoraInicio"][:10]
            pres_datas[did].append(d)
            if p["idEvento"] in plen:
                pres_plen[did].add(p["idEvento"])
            else:
                pres_outros[did] += 1
        gc.collect()

    # --- cota parlamentar ----------------------------------------------------------
    cota_cat = defaultdict(lambda: defaultdict(float))
    cota_mes = defaultdict(lambda: defaultdict(float))
    cota_forn = defaultdict(lambda: defaultdict(float))
    for y in YEARS:
        with zipfile.ZipFile(RAW / f"cota-{y}.csv.zip") as z:
            nm = z.namelist()[0]
            rd = csv.DictReader(io.TextIOWrapper(z.open(nm), encoding="utf-8-sig"), delimiter=";")
            for r in rd:
                try:
                    did = int(r["ideCadastro"])
                except ValueError:
                    continue
                if did not in deps or r["codLegislatura"] != "57":
                    continue
                try:
                    v = float(r["vlrLiquido"] or 0)
                except ValueError:
                    continue
                ym = f'{r["numAno"]}-{int(r["numMes"]):02d}'
                cota_cat[did][r["txtDescricao"].strip().capitalize()] += v
                cota_mes[did][ym] += v
                if r["txtFornecedor"]:
                    cota_forn[did][r["txtFornecedor"].strip()] += v

    # --- proposições ---------------------------------------------------------------
    autoria = defaultdict(dict)  # prop_id -> {dep_id: ordem}
    for y in YEARS:
        for a in load(f"proposicoesAutores-{y}.json"):
            did = dep_id(a["uriAutor"]) if a.get("tipoAutor") == "Deputado(a)" else None
            if did and did in deps:
                autoria[a["idProposicao"]][did] = a.get("ordemAssinatura") == "1"
        gc.collect()
    temas_por_prop = defaultdict(set)
    for y in YEARS:
        for t in load(f"proposicoesTemas-{y}.json"):
            pid = int(t["uriProposicao"].rstrip("/").split("/")[-1])
            if pid in autoria:
                temas_por_prop[pid].add(t["tema"])

    props = defaultdict(list)  # dep -> lista completa de proposições
    nome_prop = {}  # id -> "PL 1/2024" para títulos das votações
    for y in YEARS:
        for p in load(f"proposicoes-{y}.json"):
            nome_prop[p["id"]] = f'{p["siglaTipo"]} {p["numero"]}/{p["ano"]}'
            if p["id"] not in autoria or p["dataApresentacao"][:10] < INICIO_LEG:
                continue
            st = p.get("ultimoStatus") or {}
            sit = st.get("descricaoSituacao") or st.get("descricaoTramitacao") or ""
            rec = {
                "id": p["id"], "tipo": p["siglaTipo"], "numero": p["numero"], "ano": p["ano"],
                "ementa": (p.get("ementa") or "")[:500], "data": p["dataApresentacao"][:10],
                "situacao": sit, "lei": "Transformado em Norma Jurídica" in sit,
                "url": p.get("urlInteiroTeor") or "",
                "temas": sorted(temas_por_prop.get(p["id"], [])),
            }
            for did, principal in autoria[p["id"]].items():
                props[did].append({**rec, "principal": principal})
        gc.collect()

    # --- janela de atividade e métricas --------------------------------------------
    hoje = date.today()
    index, medidas = [], {}
    for did, d in deps.items():
        datas = pres_datas.get(did, []) + [vot[v]["data"] for v in votos.get(did, {}) if v in vot]
        if not [x for x in datas if x >= INICIO_LEG]:
            ini = fim = None
            dias = 0
        else:
            datas = [x for x in datas if x >= INICIO_LEG]
            ini, fim = min(datas), max(datas)
            dias = (to_date(fim) - to_date(ini)).days + 1
        anos = dias / 365 if dias else 0

        # participação em votações nominais do plenário
        meus_votos = votos.get(did, {})
        em_janela = [v["id"] for v in ordenadas if ini and ini <= v["data"] <= fim]
        n_votou = sum(1 for v in em_janela if v in meus_votos)
        part_votos = round(100 * n_votou / len(em_janela), 1) if em_janela else None

        # presença em sessões deliberativas do plenário
        sess_janela = [e for e, dt in plen.items() if ini and ini <= dt <= fim]
        presentes = len(pres_plen[did] & set(sess_janela))
        pres_plen_pct = round(100 * presentes / len(sess_janela), 1) if sess_janela else None

        # alinhamento
        def alinhamento(orient_fn):
            tot = ig = 0
            for vid, cod in meus_votos.items():
                o = orient_fn(vid)
                if o and cod in ("S", "N"):
                    tot += 1
                    ig += (cod == "S") == (o == "Sim")
            return (round(100 * ig / tot, 1) if tot else None), tot
        al_gov, n_gov = alinhamento(lambda vid: orient_gov.get(vid))
        partido = (d.get("siglaPartido") or "").upper()
        al_par, n_par = alinhamento(lambda vid: orient_party.get(vid, {}).get(partido))

        # proposições
        lista = props.get(did, [])
        por_grupo = Counter(TIPO_GRUPO.get(p["tipo"], "outros") for p in lista)
        peso = [p for p in lista if p["tipo"] in PESO]
        peso_princ = [p for p in peso if p["principal"]]
        leis = [p for p in lista if p["lei"] and p["tipo"] in LEGISLATIVA]
        temas = Counter(t for p in lista if p["tipo"] in LEGISLATIVA for t in p["temas"])

        # cota
        total_cota = round(sum(cota_mes[did].values()), 2)
        meses_ativos = max(1, round(dias / 30.4)) if dias else None
        cota_mensal = round(total_cota / meses_ativos, 2) if meses_ativos else None

        aviso = []
        if dias and dias < 365:
            aviso.append("Menos de 1 ano de atividade registrada (provável suplente ou exercício parcial).")
        if ini and ini > "2023-03-15":
            aviso.append(f"Primeira atividade registrada em {ini}: mandato iniciado após o começo da legislatura.")

        m = {
            "inicio": ini, "fim": fim, "dias": dias,
            "votacoes_janela": len(em_janela), "votos": n_votou, "participacao_votos": part_votos,
            "sessoes_plenario": len(sess_janela), "presencas_plenario": presentes, "presenca_plenario": pres_plen_pct,
            "presencas_comissoes_outros": pres_outros[did],
            "alinhamento_governo": al_gov, "n_alinhamento_governo": n_gov,
            "alinhamento_partido": al_par, "n_alinhamento_partido": n_par,
            "proposicoes_total": len(lista), "por_grupo": dict(por_grupo),
            "projetos_peso": len(peso), "projetos_peso_autor_principal": len(peso_princ),
            "leis": len(leis),
            "projetos_peso_por_ano": round(len(peso) / anos, 2) if anos else None,
            "cota_total": total_cota, "cota_mensal": cota_mensal,
            "avisos": aviso,
        }
        medidas[did] = m

        resumo = {k: d.get(k) for k in ("id", "nome", "siglaPartido", "siglaUf", "urlFoto", "email")}
        resumo["m"] = m
        index.append(resumo)

        # detalhe do deputado
        cats = sorted(cota_cat[did].items(), key=lambda kv: -kv[1])
        detalhe = {
            **{k: d.get(k) for k in ("id", "nome", "siglaPartido", "siglaUf", "urlFoto", "email")},
            "m": m,
            "temas": temas.most_common(8),
            "proposicoes": sorted([p for p in lista if TIPO_GRUPO.get(p["tipo"]) in ("legislativa", "fiscalizacao")],
                                  key=lambda p: p["data"], reverse=True),
            "votos": sorted([[vidx[v], c] for v, c in meus_votos.items()]),
            "cota_categorias": [[k, round(v, 2)] for k, v in cats],
            "cota_mensal_serie": sorted([[k, round(v, 2)] for k, v in cota_mes[did].items()]),
            "cota_fornecedores": [[k, round(v, 2)] for k, v in sorted(cota_forn[did].items(), key=lambda kv: -kv[1])[:8]],
            "pagina_camara": f"https://www.camara.leg.br/deputados/{did}",
        }
        with open(OUT / "deputados" / f"{did}.json", "w", encoding="utf-8") as f:
            json.dump(detalhe, f, ensure_ascii=False, separators=(",", ":"))

    # --- medianas (apenas quem tem >= 1 ano de atividade) ---------------------------
    base = [m for m in medidas.values() if m["dias"] >= 365]
    campos = ["participacao_votos", "presenca_plenario", "alinhamento_governo", "alinhamento_partido",
              "projetos_peso", "projetos_peso_por_ano", "leis", "proposicoes_total", "cota_total", "cota_mensal",
              "presencas_comissoes_outros"]
    medianas = {c: median([m[c] for m in base]) for c in campos}
    medianas["n_deputados_base"] = len(base)

    # --- votações (título legível) -------------------------------------------------
    votacoes_out = []
    for v in ordenadas:
        pid = v["idProposicao"]
        root_pid = int(v["id"].split("-")[0]) if v["id"].split("-")[0].isdigit() else None
        prop_label = None
        for cand_pid in (pid, root_pid):
            if cand_pid and nome_prop.get(cand_pid) and not nome_prop[cand_pid].endswith("/0"):
                prop_label = nome_prop[cand_pid]
                pid = cand_pid
                break
        votacoes_out.append({
            "id": v["id"], "data": v["data"], "descricao": v["descricao"], "aprovacao": v["aprovacao"],
            "prop": prop_label, "idProp": pid or root_pid, "gov": orient_gov.get(v["id"]),
        })

    # --- matriz de afinidade (pautas curadas + votos de todos os 648 deputados) ----
    PAUTAS = [
        # --- Nível 1: Rápido (5 pautas essenciais) ---
        {"idx": 67, "cod": "PEC 45/2019", "tema": "Economia", "eixo": "econ", "dir": 1,
         "titulo": "Reforma tributária do consumo",
         "resumo": "Unifica cinco tributos sobre consumo (PIS, Cofins, IPI, ICMS e ISS) em um IVA dual (CBS federal e IBS estadual/municipal). Votação em 1º turno."},
        {"idx": 38, "cod": "PLP 93/2023", "tema": "Economia", "eixo": "econ", "dir": 1,
         "titulo": "Novo arcabouço fiscal",
         "resumo": "Substitui o teto de gastos por uma regra que limita o crescimento das despesas federais a 70% do aumento da receita, com metas de resultado primário."},
        {"idx": 50, "cod": "PL 490/2007", "tema": "Direitos e Meio Ambiente", "eixo": "cost", "dir": -1,
         "titulo": "Marco temporal para terras indígenas",
         "resumo": "Restringe a demarcação de terras indígenas às áreas ocupadas ou disputadas na data da promulgação da Constituição (5 de outubro de 1988)."},
        {"idx": 503, "cod": "PL 1958/2021", "tema": "Direitos e Sociedade", "eixo": "cost", "dir": 1,
         "titulo": "Cotas de 30% em concursos públicos federais",
         "resumo": "Amplia de 20% para 30% a reserva de vagas em concursos públicos federais e estende a política para pessoas pretas, pardas, indígenas e quilombolas."},
        {"idx": 964, "cod": "PL 2162/2023", "tema": "Instituições e Justiça", "eixo": "cost", "dir": -1,
         "titulo": "Anistia a manifestações políticas pós-2022",
         "resumo": "Concede anistia aos participantes de manifestações de motivação política ocorridas a partir de 30 de outubro de 2022."},

        # --- Nível 2: Médio (+7 = 12 pautas) ---
        {"idx": 178, "cod": "PL 4173/2023", "tema": "Economia", "eixo": "econ", "dir": 1,
         "titulo": "Tributação de super-ricos (offshores e fundos exclusivos)",
         "resumo": "Passa a cobrar Imposto de Renda periódico sobre rendimentos de fundos exclusivos fechados no Brasil e empresas offshore no exterior."},
        {"idx": 240, "cod": "PLP 243/2023", "tema": "Educação e Social", "eixo": "econ", "dir": 1,
         "titulo": "Poupança de incentivo ao ensino médio (Pé-de-Meia)",
         "resumo": "Autoriza o fundo de incentivo financeiro-educacional para estudantes de baixa renda permanecerem e concluírem o ensino médio público."},
        {"idx": 379, "cod": "PL 709/2023", "tema": "Campo e Propriedade", "eixo": "cost", "dir": -1,
         "titulo": "Sanções a ocupantes e invasores de propriedades",
         "resumo": "Impede que ocupantes de propriedades rurais ou urbanas invadidas recebam auxílios, benefícios sociais do governo ou tomem posse em cargos públicos."},
        {"idx": 291, "cod": "PL 182/2024", "tema": "Meio Ambiente", "eixo": "econ", "dir": 1,
         "titulo": "Regulação do mercado brasileiro de carbono",
         "resumo": "Cria o Sistema Brasileiro de Comércio de Emissões de Gases de Efeito Estufa (SBCE), estabelecendo tetos de emissão e créditos de carbono."},
        {"idx": 729, "cod": "PL 1112/2023", "tema": "Segurança Pública", "eixo": "cost", "dir": -1,
         "titulo": "Cumprimento de 80% da pena para crimes hediondos",
         "resumo": "Exige o cumprimento mínimo de 80% da pena em regime fechado para progressão de regime de condenados por crimes hediondos."},
        {"idx": 227, "cod": "PL 3268/2021", "tema": "Direitos e Cultura", "eixo": "cost", "dir": 1,
         "titulo": "Feriado nacional do Dia da Consciência Negra",
         "resumo": "Declara o dia 20 de novembro (Dia Nacional de Zumbi e da Consciência Negra) feriado em todo o território nacional."},
        {"idx": 828, "cod": "PEC 3/2021", "tema": "Instituições e Política", "eixo": "cost", "dir": -1,
         "titulo": "Ampliação das prerrogativas e imunidade parlamentar",
         "resumo": "Altera regras constitucionais sobre prisão, medidas cautelares e responsabilização de deputados e senadores no exercício do mandato."},

        # --- Nível 3: Completo (+13 = 25 pautas) ---
        {"idx": 20, "cod": "PDL 98/2023", "tema": "Infraestrutura", "eixo": "econ", "dir": -1,
         "titulo": "Derrubada dos decretos federais do Marco do Saneamento",
         "resumo": "Susta trechos de decreto do Executivo para manter limites mais rígidos à atuação de estatais sem licitação em serviços de água e esgoto."},
        {"idx": 22, "cod": "PL 1085/2023", "tema": "Trabalho e Direitos", "eixo": "econ", "dir": 1,
         "titulo": "Igualdade salarial entre mulheres e homens",
         "resumo": "Torna obrigatória a igualdade salarial para mesma função, exige relatórios de transparência remuneratória de empresas e aumenta multas."},
        {"idx": 188, "cod": "PL 3780/2023", "tema": "Segurança Pública", "eixo": "cost", "dir": -1,
         "titulo": "Aumento de penas para furto, roubo e receptação",
         "resumo": "Altera o Código Penal para elevar penas mínimas e endurecer punições para furtos, roubos de celulares/cabos e receptação."},
        {"idx": 308, "cod": "PL 9543/2018", "tema": "Social e Infraestrutura", "eixo": "econ", "dir": 1,
         "titulo": "Criação da Tarifa Social Nacional de Água e Esgoto",
         "resumo": "Institui desconto obrigatório na conta de água e esgoto para famílias de baixa renda inscritas no CadÚnico ou BPC."},
        {"idx": 347, "cod": "PLP 233/2023", "tema": "Economia", "eixo": "econ", "dir": 1,
         "titulo": "Retorno do seguro obrigatório de veículos (SPVAT)",
         "resumo": "Recria a cobrança anual obrigatória de proprietários de veículos para indenizar vítimas de acidentes de trânsito (antigo DPVAT)."},
        {"idx": 416, "cod": "PEC 9/2023", "tema": "Instituições e Política", "eixo": "cost", "dir": -1,
         "titulo": "Anistia a multas eleitorais de partidos políticos",
         "resumo": "Perdoa sanções e multas de partidos que descumpriram cotas mínimas de recursos por sexo e raça em eleições anteriores."},
        {"idx": 564, "cod": "PL 4614/2024", "tema": "Economia", "eixo": "econ", "dir": 1,
         "titulo": "Pacote de contenção de gastos obrigatórios e BPC",
         "resumo": "Ajusta critérios de concessão do BPC, regras de reajuste do salário mínimo dentro do arcabouço fiscal e abono salarial."},
        {"idx": 724, "cod": "PDL 214/2025", "tema": "Economia", "eixo": "econ", "dir": -1,
         "titulo": "Derrubada do decreto de aumento do IOF",
         "resumo": "Susta os efeitos do decreto presidencial que elevou alíquotas do Imposto sobre Operações Financeiras (IOF)."},
        {"idx": 735, "cod": "PL 6020/2023", "tema": "Direitos e Segurança", "eixo": "cost", "dir": 1,
         "titulo": "Endurecimento contra quebra de medida protetiva",
         "resumo": "Define que a aproximação do agressor configura crime de descumprimento de medida protetiva mesmo com consentimento da vítima."},
        {"idx": 760, "cod": "PL 5122/2023", "tema": "Campo e Economia", "eixo": "econ", "dir": -1,
         "titulo": "Renegociação e descontos em dívidas de crédito rural",
         "resumo": "Autoriza anistia parcial, rebate e alongamento de dívidas de crédito rural de produtores afetados por eventos climáticos."},
        {"idx": 947, "cod": "PL 5582/2025", "tema": "Segurança Pública", "eixo": "cost", "dir": -1,
         "titulo": "Marco Legal de Combate ao Crime Organizado",
         "resumo": "Endurece penas, regras de bloqueio de bens e investigação contra organizações criminosas e milícias."},
        {"idx": 1100, "cod": "PEC 5/2023", "tema": "Religião e Impostos", "eixo": "cost", "dir": -1,
         "titulo": "Ampliação da imunidade tributária de entidades religiosas",
         "resumo": "Estende a imunidade de impostos de templos religiosos à aquisição de bens e serviços vinculados às suas atividades sociais e assistenciais."},
        {"idx": 1144, "cod": "PL 4675/2025", "tema": "Tecnologia e Economia", "eixo": "econ", "dir": 1,
         "titulo": "Regulação concorrencial de grandes plataformas digitais",
         "resumo": "Dá poderes ao Cade para designar big techs de relevância sistêmica e impor obrigações especiais contra práticas anticompetitivas."},
    ]
    for p in PAUTAS:
        v = ordenadas[p["idx"]]
        p["idVotacao"] = v["id"]
        p["data"] = v["data"]
        p["gov"] = orient_gov.get(v["id"])
        s = sum(1 for d_id in deps if votos[d_id].get(v["id"]) == "S")
        n = sum(1 for d_id in deps if votos[d_id].get(v["id"]) == "N")
        p["placar"] = [s, n]

    matriz_deps = []
    for d in sorted(index, key=lambda x: x["nome"]):
        did = d["id"]
        mv = votos.get(did, {})
        seq = "".join(mv.get(p["idVotacao"], ".") for p in PAUTAS)
        matriz_deps.append([did, seq])

    def dump(name, obj):
        with open(OUT / name, "w", encoding="utf-8") as f:
            json.dump(obj, f, ensure_ascii=False, separators=(",", ":"))

    dump("afinidade.json", {"pautas": PAUTAS, "niveis": {"rapido": 5, "medio": 12, "completo": len(PAUTAS)}, "votos": matriz_deps})
    dump("deputados.json", sorted(index, key=lambda x: x["nome"]))
    dump("medianas.json", medianas)
    dump("votacoes.json", votacoes_out)
    dump("meta.json", {"gerado_em": hoje.isoformat(), "legislatura": 57, "anos": YEARS,
                       "fontes": "dadosabertos.camara.leg.br; camara.leg.br/cotas"})
    print("ok:", len(index), "deputados;", "medianas:", medianas)


if __name__ == "__main__":
    main()
