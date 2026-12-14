"""Limite mensal da cota parlamentar (CEAP) por estado.

Fontes: anexo do Ato da Mesa 43/2009 (redação do Ato 270/2023, desde 02/2023) e Ato da
Mesa 244, de 20/02/2026, que reajustou pelo IPCA; os valores de 2026 são os do mapa em
camara.leg.br/transparencia/gastos-parlamentares. Quando sair novo reajuste, acrescentar
uma linha em VIGENCIAS.

É o limite básico do estado: ficam de fora o adicional de quem é líder ou presidente de
comissão e as passagens reembolsadas além da cota (art. 2º, § 3º).
"""
from calendar import monthrange
from datetime import date, timedelta


def _tabela(texto):
    return {uf: float(v) for uf, v in (par.split("=") for par in texto.split())}


# O Ato 244 saiu no fim de fevereiro de 2026: o valor novo conta a partir de março.
VIGENCIAS = [
    ("2023-02-01", _tabela("""
        AC=50426.26 AL=46737.90 AM=49363.92 AP=49168.58 BA=44804.65 CE=48245.57 DF=36582.46
        ES=43217.71 GO=41300.86 MA=47945.49 MG=41886.51 MS=46336.64 MT=45221.83 PA=48021.25
        PB=47826.36 PE=47470.60 PI=46765.57 PR=44665.66 RJ=41553.77 RN=48525.79 RO=49466.29
        RR=51406.33 RS=46669.70 SC=45671.58 SE=45933.06 SP=42837.33 TO=45297.41""")),
    ("2026-03-01", _tabela("""
        AC=57359.87 AL=53164.36 AM=56151.46 AP=55929.26 BA=50965.29 CE=54879.34 DF=41612.55
        ES=49160.15 GO=46979.73 MA=54537.99 MG=47645.91 MS=52707.93 MT=51439.83 PA=54624.17
        PB=54402.48 PE=53997.81 PI=53195.84 PR=50807.19 RJ=47267.41 RN=55198.09 RO=56267.90
        RR=58474.70 RS=53086.78 SC=51951.42 SE=52248.86 SP=48727.46 TO=51525.80""")),
]


def limite(uf, periodos):
    """Limite somado dos dias em exercício, proporcional no mês (art. 11).

    None se não houver tabela para algum dia (legislaturas anteriores à 57ª) ou para o estado.
    """
    total = 0.0
    for inicio, fim in periodos:
        dia, fim = date.fromisoformat(inicio), date.fromisoformat(fim)
        while dia <= fim:
            tabela = next((t for desde, t in reversed(VIGENCIAS) if dia.isoformat() >= desde), None)
            if not tabela or uf not in tabela:
                return None
            total += tabela[uf] / monthrange(dia.year, dia.month)[1]
            dia += timedelta(days=1)
    return total or None
