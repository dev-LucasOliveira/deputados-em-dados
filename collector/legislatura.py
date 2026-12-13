"""Qual legislatura o site mostra, calculada pela data (nada a editar a cada 4 anos).

A nova começa em 1º de fevereiro, mas o site só troca em 1º de maio: antes disso
quase não há votações nem projetos, e as telas ficariam vazias.
"""
from datetime import date

HOJE = date.today()


def _inicio(n):
    return 2023 + 4 * (n - 57)


def _atual(hoje):
    n = 57 + (hoje.year - 2023) // 4
    return n if hoje >= date(_inicio(n), 5, 1) else n - 1


LEG = max(57, _atual(HOJE))
ANO_INICIO = _inicio(LEG)
INICIO = f"{ANO_INICIO}-02-01"
FIM = f"{ANO_INICIO + 4}-01-31"
# Anos com arquivos a baixar; janeiro do 5º ano ainda pertence à legislatura.
YEARS = list(range(ANO_INICIO, min(HOJE.year, ANO_INICIO + 4) + 1))
