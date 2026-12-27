"""Gera web/data/totais.json: o tamanho da base inteira, somando todos os cargos e períodos.

Lê só o que já está em web/data (não baixa nada). Roda depois de qualquer coleta, e assim a faixa
do início e a página "Sobre os dados" acompanham sozinhas o que entrar de novo.
Cada pessoa conta uma vez, mesmo que tenha vencido várias eleições ou mudado de cargo.
"""
import json
from datetime import date

from build import guardados
from legislatura import DADOS, HOJE


def ler(caminho):
    return json.loads(caminho.read_text(encoding="utf-8"))


class Grupos:
    """União de identificadores que são da mesma pessoa."""

    def __init__(self):
        self.pai = {}

    def raiz(self, x):
        self.pai.setdefault(x, x)
        while self.pai[x] != x:
            self.pai[x] = self.pai[self.pai[x]]
            x = self.pai[x]
        return x

    def unir(self, a, b):
        self.pai[self.raiz(a)] = self.raiz(b)


def ja_assumiu(ano):
    """Quem venceu a eleição só passa pelo cargo no ano seguinte."""
    return date(ano + 1, 2, 1) <= HOJE


def passagem(cargo, ano, uf, id_):
    """O estado entra na chave: até 2008 o número da candidatura recomeça em cada um."""
    return cargo, ano, "" if cargo == "presidente" else uf, str(id_)


def referencia(item):
    """Item de `tambem`: [ano, cargo, uf, id, cidade] numa eleição, ou [cargo, id, ...] no Congresso."""
    return passagem(item[1], item[0], item[2], item[3]) if isinstance(item[0], int) else (item[0], str(item[1]))


def main():
    grupos, no_cargo, votacoes = Grupos(), set(), {"deputado": 0, "senador": 0}
    pastas = [DADOS] + [DADOS / str(n) for n in guardados()]
    for pasta in pastas:
        for cargo, sub in (("deputado", pasta), ("senador", pasta / "senado")):
            lista = sub / ("deputados.json" if cargo == "deputado" else "senadores.json")
            if lista.exists():
                no_cargo |= {(cargo, str(p["id"])) for p in ler(lista)}
                votacoes[cargo] += ler(sub / "meta.json")["votacoes"]  # no Senado, inclui as secretas

    eleicoes = set()
    for pasta in sorted((DADOS / "eleitos").glob("[0-9]*")):
        ano = int(pasta.name)
        for arquivo in pasta.glob("*.json"):
            if arquivo.stem.endswith("-jogos"):  # recorte dos mesmos nomes
                continue
            cargo, dado = arquivo.stem.split("-")[0], ler(arquivo)
            i_id, i_uf, i_tambem = (dado["campos"].index(c) for c in ("id", "uf", "tambem"))
            for linha in dado["linhas"]:
                eu = passagem(cargo, ano, linha[i_uf], linha[i_id])
                for outro in linha[i_tambem] or []:
                    grupos.unir(eu, referencia(outro))
                eleicoes.add(ano)
                if ja_assumiu(ano):
                    no_cargo.add(eu)
    ligacoes = DADOS / "eleitos" / "ligacoes.json"
    for ref, outros in (ler(ligacoes) if ligacoes.exists() else {}).items():
        for outro in outros:
            grupos.unir(tuple(ref.split("/")), referencia(outro))

    meta = [ler(p / "meta.json") for p in pastas]
    total = {
        "gerado_em": HOJE.isoformat(),
        "pessoas": len({grupos.raiz(x) for x in no_cargo}),
        "votacoes": votacoes,
        "votacoes_desde": min(m["legislatura"] for m in meta) * 4 + 1795,  # 57ª: 2023
        "eleicoes": len(eleicoes),
        "eleicoes_desde": min(eleicoes, default=None),
    }
    (DADOS / "totais.json").write_text(json.dumps(total, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    print(total, f"{len(no_cargo)} passagens")


if __name__ == "__main__":
    main()
