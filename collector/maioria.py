"""Quantas vezes cada parlamentar votou igual à maioria do próprio partido. Serve à Câmara e ao Senado.

A maioria é a dos colegas: o voto da própria pessoa fica fora, senão ela ajudaria a formar a maioria
com que é comparada (num partido de três, isso pesa muito). Vale o partido do dia do voto.
Só contam Sim e Não. Sem colegas suficientes, ou com empate entre eles, a votação não entra.
"""
from collections import Counter, defaultdict

MIN_COLEGAS = 3  # com um ou dois, "a maioria" seria uma pessoa só
MIN_VOTACOES = 20  # o mesmo mínimo das contas com o governo e com o pedido do partido
SEM_PARTIDO = {"", "S.PART.", "S/PARTIDO", "S/PART.", "S.PARTIDO", "SEM PARTIDO", "SEM REGISTRO"}


def igual_a_maioria(votos):
    """`votos`: (votação, pessoa, partido no dia, código). Devolve {pessoa: (iguais, votações que contam)}."""
    validos = [(v, p, s, c) for v, p, s, c in votos if c in ("S", "N") and (s or "").upper() not in SEM_PARTIDO]
    placar = Counter((v, s, c) for v, _, s, c in validos)
    conta = defaultdict(lambda: [0, 0])
    for v, p, s, c in validos:
        iguais, contrarios = placar[v, s, c] - 1, placar[v, s, "N" if c == "S" else "S"]
        if iguais + contrarios >= MIN_COLEGAS and iguais != contrarios:
            conta[p][0] += iguais > contrarios
            conta[p][1] += 1
    return {p: tuple(x) for p, x in conta.items()}


def medida(conta, pessoa):
    """Os dois campos gravados: a porcentagem (vazia com poucas votações) e em quantas ela se apoia."""
    iguais, n = conta.get(pessoa, (0, 0))
    return {"maioria_partido": round(100 * iguais / n, 1) if n >= MIN_VOTACOES else None, "n_maioria_partido": n}
