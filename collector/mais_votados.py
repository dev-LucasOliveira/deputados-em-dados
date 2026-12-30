"""Os mais votados da última eleição e de todas as que o TSE publica por candidato (1994 em diante).

Grava web/data/mais-votados/{cargo}.json. Governadores e deputados estaduais vêm do que eleitos.py já gravou.
Deputados federais e senadores vêm dos arquivos de votos do TSE, lidos pela internet sem gravar em disco: cada
eleição é contada uma vez (mais-votados/congresso/{ano}.json) e só a nova é lida depois. Rodar depois do eleitos.py.
CPF, nome completo e nascimento só servem para achar o perfil, na memória; nunca são gravados.
"""
import io, json
from collections import Counter, defaultdict
from concurrent.futures import ProcessPoolExecutor

from campanha import NaInternet
from eleitos import COLS, GERAIS, Pessoas, chave, chaves, congresso, gravar, identidades, linhas, mandatos, nome_na_urna, numero, ordinaria, venceu
from legislatura import DADOS
from tse import CDN, norm

ELEITOS = DADOS / "eleitos"
DESTINO = DADOS / "mais-votados"
CARGOS = ("governador", "estadual")
QUANTOS = 10
CAMPOS = ["id", "nome", "partido", "uf", "votos", "pct", "turno", "bens", "wiki", "foto", "foto_de"]
CASAS = {"DEPUTADO FEDERAL": "deputado", "SENADOR": "senador"}
CONGRESSO = DESTINO / "congresso"
CAMPOS_CONGRESSO = ["id", "nome", "partido", "uf", "votos", "perfil"]


def do_ano(cargo, ano):
    """Cada eleito como [ano, ...CAMPOS]."""
    saida = []
    for arquivo in sorted((ELEITOS / str(ano)).glob(f"{cargo}*.json")):
        if arquivo.stem.endswith("-jogos"):  # recorte repetido dos mesmos estados
            continue
        dado = json.loads(arquivo.read_text())
        onde = [dado["campos"].index(c) if c in dado["campos"] else None for c in CAMPOS]
        saida += [[ano, *(None if i is None else linha[i] for i in onde)] for linha in dado["linhas"]]
    return saida


def do_tse(pasta, ano):
    """O arquivo no site do TSE, lido aos pedaços: só a parte do país inteiro passa pela rede."""
    return io.BufferedReader(NaInternet(f"{CDN}/{pasta}/{pasta}_{ano}.zip"), 8 << 20)


def eleitos_ao_congresso(ano):
    """[(casa, candidatura, registro)] de quem venceu para deputado federal e senador."""
    ultimo = {}
    for t in linhas(do_tse("consulta_cand", ano), COLS):
        r = dict(zip(COLS, map(str.strip, t))) | {"ano": ano}
        casa = CASAS.get(norm(r["DS_CARGO"]))
        if casa and ordinaria(r["NM_TIPO_ELEICAO"]) and venceu(r["DS_SIT_TOT_TURNO"]):
            ultimo[casa, chave(ano, r["SG_UF"], r["SQ_CANDIDATO"])] = r
    total = Counter(casa for casa, _ in ultimo)
    if not 505 <= total["deputado"] <= 520 or not (24 if (ano - 1994) % 8 else 50) <= total["senador"] <= 56:
        raise RuntimeError(f"{ano}: o TSE deu {dict(total)} eleitos")
    return [(casa, sq, r) for (casa, sq), r in ultimo.items()]


def contar(ano, sqs):
    votos = Counter()
    colunas = ["SQ_CANDIDATO", "SG_UF", "DS_CARGO", "NM_TIPO_ELEICAO", "QT_VOTOS_NOMINAIS_VALIDOS", "QT_VOTOS_NOMINAIS"]
    casa = {}  # evita normalizar o mesmo texto milhões de vezes
    for sq, uf, cargo, tipo, validos, nominais in linhas(do_tse("votacao_candidato_munzona", ano), colunas):
        if (cargo, tipo) not in casa:
            casa[cargo, tipo] = norm(cargo) in CASAS and ordinaria(tipo)
        if casa[cargo, tipo] and (sq := chave(ano, uf, sq)) in sqs:
            votos[sq] += int(validos or nominais or 0)
    print(f"{ano}: {len(votos)} de {len(sqs)} com votos", flush=True)
    if len(votos) < 0.98 * len(sqs):
        raise RuntimeError(f"{ano}: faltam votos de {len(sqs) - len(votos)} eleitos")
    return dict(votos)


def do_congresso():
    """{casa: {ano: linhas}}. Refaz quando há eleição nova ou parlamentar novo, que pode ter ganhado perfil."""
    refs = congresso()
    feito = CONGRESSO / "meta.json"
    agora = {"anos": GERAIS, "parlamentares": len(refs)}
    if not feito.exists() or json.loads(feito.read_text()) != agora:
        por_ano = {ano: eleitos_ao_congresso(ano) for ano in GERAIS}
        guardados = {}
        for ano in GERAIS:
            if (arquivo := CONGRESSO / f"{ano}.json").exists():
                guardados[ano] = {(x[1], x[4]): x[5] for x in json.loads(arquivo.read_text())["linhas"]}
        faltam = [a for a in GERAIS if any((numero(sq), r["SG_UF"]) not in guardados.get(a, {}) for _, sq, r in por_ano[a])]
        with ProcessPoolExecutor(3) as ex:
            contados = dict(zip(faltam, ex.map(contar, faltam, [{sq for _, sq, _ in por_ano[a]} for a in faltam])))

        # A mesma pessoa pode mudar de nome ou ter um nascimento errado: o CPF, quando existe, junta os registros.
        pessoas, dono = Pessoas(), defaultdict(list)
        de = lambda ano, sq, r: chaves(r["NR_CPF_CANDIDATO"], r["NM_CANDIDATO"], r["DT_NASCIMENTO"], f"{ano}/{sq}")
        for ano, lista in por_ano.items():
            for _, sq, r in lista:
                pessoas.unir(de(ano, sq, r))
        for ref, identidade in identidades(refs).items():
            dono[pessoas.raiz(identidade)].append(ref)
        passou = defaultdict(set)  # em que mandatos cada perfil existe
        pelo_nome = defaultdict(set)
        for n, pasta in mandatos():
            for casa, arquivo in (("deputado", "deputados.json"), ("senador", "senado/senadores.json")):
                if (pasta / arquivo).exists():
                    for p in json.loads((pasta / arquivo).read_text()):
                        passou[f"{casa}/{p['id']}"].add(n)
                        pelo_nome[casa, n, p.get("siglaUf") or p.get("uf"), norm(p["nome"])].add(f"{casa}/{p['id']}")
        # O TSE erra nomes e nascimentos: vale também o mesmo nome de urna, no mesmo estado, casa e mandato que a pessoa
        # venceu. Na última eleição, cujo mandato ainda não começou, vale quem renovacao.py reconheceu.
        renovacao = json.loads((DADOS / "renovacao.json").read_text())
        chegam = {x["sq"]: "/".join(x["perfil"][:2]) for c in renovacao["casas"].values() for x in c["chegam"] if x["perfil"]} if renovacao["eleicao"] == GERAIS[-1] else {}
        for ano, lista in por_ano.items():
            for casa, sq, r in lista:
                p = pessoas.raiz(de(ano, sq, r)[0])
                achados = pelo_nome.get((casa, (ano - 1794) // 4, r["SG_UF"], norm(nome_na_urna(r))), set()) | ({chegam[sq]} if ano == GERAIS[-1] and sq in chegam else set())
                if len(achados) == 1 and not achados & set(dono.get(p, [])) and not any(x.startswith(casa) for x in dono.get(p, [])):
                    dono[p] += achados
        for ano, lista in por_ano.items():
            mandato, saida = (ano - 1794) // 4, []
            for casa, sq, r in lista:
                # O perfil do mandato que a pessoa venceu; sem ele, o mais recente, de preferência na mesma casa.
                meus = dono.get(pessoas.raiz(de(ano, sq, r)[0]), [])
                ref = max(meus, key=lambda x: (x.startswith(casa), mandato in passou[x], refs[x]), default=None)
                perfil = ref and [*ref.split("/"), mandato if mandato in passou[ref] else refs[ref]]
                votos = contados[ano].get(sq) if ano in contados else guardados[ano][numero(sq), r["SG_UF"]]
                saida.append([casa, numero(sq), nome_na_urna(r), r["SG_PARTIDO"], r["SG_UF"], votos, perfil])
            gravar(CONGRESSO / f"{ano}.json", {"campos": ["casa", *CAMPOS_CONGRESSO], "linhas": saida})
            print(ano, len(saida), "eleitos,", sum(not x[-1] for x in saida), "sem perfil", flush=True)
        gravar(feito, agora)
    casas = {c: {} for c in CASAS.values()}
    for ano in GERAIS:
        todas = json.loads((CONGRESSO / f"{ano}.json").read_text())["linhas"]
        for casa in casas:
            casas[casa][ano] = [[ano, *x[1:]] for x in todas if x[0] == casa]
    return casas


def primeiros(linhas, campos=CAMPOS):
    """Os mais votados do país ("") e de cada estado."""
    votos, uf = 1 + campos.index("votos"), 1 + campos.index("uf")
    ordem = sorted((x for x in linhas if x[votos]), key=lambda x: (-x[votos], -x[0], x[2]))
    return {lugar: [x for x in ordem if lugar in ("", x[uf])][:QUANTOS] for lugar in ["", *sorted({x[uf] for x in ordem})]}


def gravar_cargo(cargo, por_ano, campos):
    anos = sorted(por_ano)
    ultima = por_ano[anos[-1]]
    sem_votos = sum(not x[1 + campos.index("votos")] for x in ultima)
    if sem_votos > 0.1 * len(ultima):
        raise SystemExit(f"{cargo}: {sem_votos} eleitos de {anos[-1]} sem votos; nada foi gravado")
    gravar(DESTINO / f"{cargo}.json", {"ano": anos[-1], "desde": anos[0], "eleitos": len(ultima), "campos": ["ano", *campos],
                                       "ultima": primeiros(ultima, campos), "todas": primeiros([x for ano in anos for x in por_ano[ano]], campos)})
    print(cargo, anos[0], anos[-1], len(ultima), "eleitos,", sem_votos, "sem votos")


def main():
    meta = json.loads((ELEITOS / "meta.json").read_text())
    for cargo in CARGOS:
        gravar_cargo(cargo, {int(a): do_ano(cargo, int(a)) for a, total in meta["cargos"][cargo].items() if total}, CAMPOS)
    for casa, por_ano in do_congresso().items():
        gravar_cargo(casa, por_ano, CAMPOS_CONGRESSO)


if __name__ == "__main__":
    main()
