"""Qual legislatura o site mostra, calculada pela data (nada a editar a cada 4 anos).

A nova começa em 1º de fevereiro, mas o site só troca em 1º de maio: antes disso
quase não há votações nem projetos, e as telas ficariam vazias.

Para montar um mandato antigo: `LEGISLATURA=55 python3 collector/fetch.py` e depois
`LEGISLATURA=55 python3 collector/build.py`. Os brutos ficam em data/raw/55 e o resultado
em web/data/55, sem tocar no mandato atual.
"""
import os
from datetime import date
from pathlib import Path

HOJE = date.today()


def _inicio(n):
    return 2023 + 4 * (n - 57)


def _atual(hoje):
    n = 57 + (hoje.year - 2023) // 4
    return n if hoje >= date(_inicio(n), 5, 1) else n - 1


ATUAL = max(57, _atual(HOJE))
LEG = int(os.environ.get("LEGISLATURA") or ATUAL)
GUARDADA = LEG != ATUAL
ANO_INICIO = _inicio(LEG)
INICIO = f"{ANO_INICIO}-02-01"
FIM = f"{ANO_INICIO + 4}-01-31"
# Anos com arquivos a baixar; janeiro do 5º ano ainda pertence à legislatura.
YEARS = list(range(ANO_INICIO, min(HOJE.year, ANO_INICIO + 4) + 1))

_RAIZ = Path(__file__).resolve().parent.parent
DADOS = _RAIZ / "web" / "data"  # a pasta do mandato atual, que contém as dos guardados
_SUB = str(LEG) if GUARDADA else ""
RAW = _RAIZ / "data" / "raw" / _SUB
OUT = DADOS / _SUB
