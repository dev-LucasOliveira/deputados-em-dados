"""Períodos em exercício e licenças, a partir de /deputados/{id}/historico.

Licença não é falta: participação, presença, projetos por ano, cota por mês e
medianas contam só o tempo em exercício.
"""
from datetime import date, timedelta

# Registros que não mudam quem está no cargo (dados cadastrais e convocação antes da posse).
NEUTRAS = {None, "CONVOCADO"}
# Saídas mostradas no perfil. As demais (fim de suplência, renúncia...) só encerram o período.
AFASTAMENTOS = {"Licença", "SUSPENSO"}
MOTIVOS = {
    "Ministro de Estado": "para ocupar cargo de ministro de Estado",
    "Secretário de Estado": "para ocupar cargo de secretário de Estado",
    "Secretário de Prefeitura de Capital": "para ocupar cargo de secretário em prefeitura de capital",
    "Licença para Tratamento de Saúde": "para tratamento de saúde",
    "Afastamento Conjunto Consecutivo": "em licenças consecutivas (a Câmara não detalha o motivo)",
    "Suspensão": "por suspensão do mandato",
    "Suspensão por Decisão Judicial Liminar": "por decisão judicial",
}


def motivo(descricao):
    ultimo = (descricao or "").split(" - ")[-1].strip()
    return MOTIVOS.get(ultimo, ultimo)


def periodos(historico, leg):
    """(exercicios, licencas): [[inicio, fim|None], ...] e [{inicio, fim, motivo}], em datas ISO."""
    exercicios, licencas = [], []
    aberto = licenca = None
    for r in sorted((r for r in historico if r["idLegislatura"] == leg), key=lambda r: r["dataHora"]):
        situacao, dia = r.get("situacao"), r["dataHora"][:10]
        if situacao in NEUTRAS:
            continue
        if situacao == "Exercício":
            if licenca:
                licenca["fim"], licenca = dia, None
            if aberto is None:
                aberto = dia
            continue
        if aberto is not None:
            exercicios.append([aberto, dia])
            aberto = None
        if situacao in AFASTAMENTOS:
            if not licenca:  # registros repetidos são a mesma licença
                licenca = {"inicio": dia, "fim": None, "motivo": motivo(r.get("descricaoStatus"))}
                licencas.append(licenca)
        elif licenca:
            licenca["fim"], licenca = dia, None
    if aberto is not None:
        exercicios.append([aberto, None])
    return exercicios, licencas


SAIDAS = (("Renúncia", "renuncia"), ("Falecimento", "morte"), ("Perda de Mandato", "perda"), ("Recontagem", "recontagem"),
          ("retotalização", "recontagem"), ("Afastamento de Suplente", "suplencia"))


def condicao(historico, leg):
    """{entrou, saida}: "suplente" ou "efetivado" (suplente que ficou com a vaga), e [motivo, dia] de quem está fora."""
    fora = entrou = None
    no_cargo = False
    for r in sorted((r for r in historico if r["idLegislatura"] == leg), key=lambda r: r["dataHora"]):
        situacao, descricao = r.get("situacao"), r.get("descricaoStatus") or ""
        if situacao in NEUTRAS:
            continue
        if situacao == "Exercício":
            no_cargo, fora = True, None
            entrou = {"Suplente": "suplente", "EFETIVADO": "efetivado"}.get(r.get("condicaoEleitoral"))
        elif no_cargo or (situacao == "VACANCIA" and fora and entrou != "suplente"):  # quem se licenciou e depois renunciou
            motivo_saida = "afastamento" if situacao in AFASTAMENTOS else next((m for t, m in SAIDAS if t in descricao), None)
            fora, no_cargo = [motivo_saida, r["dataHora"][:10]], False
    return {k: v for k, v in (("entrou", entrou), ("saida", fora)) if v}


def mudou_no_recesso(situacao, fim, ultima):
    """{no_cargo} de quem entrou, voltou ou saiu depois da última votação; vazio para os demais.

    O site sabe quem está no cargo por `m.fim`, que para na última votação e não vê essas mudanças.
    """
    no_cargo = "saida" not in situacao
    return {"no_cargo": no_cargo} if no_cargo != (fim == ultima) else {}


class Janela:
    """Os dias que contam para um deputado.

    No dia em que sai ou volta não dá para saber a hora em relação às votações:
    só conta se houver registro dele, para nunca virar falta.
    """

    def __init__(self, exercicios, inicio_leg, ultima, atividade):
        uniao = []
        for ini, fim in exercicios:
            ini, fim = max(ini, inicio_leg), min(fim or ultima, ultima)
            if ini > fim:
                continue
            if uniao and ini <= uniao[-1][1]:
                uniao[-1][1] = max(uniao[-1][1], fim)
            else:
                uniao.append([ini, fim])
        self.periodos = uniao
        self.atividade = atividade
        self.trocas = {d for par in exercicios for d in par if d and d > inicio_leg}
        self.inicio = uniao[0][0] if uniao else None
        self.fim = uniao[-1][1] if uniao else None
        self.dias = sum((date.fromisoformat(f) - date.fromisoformat(i)).days + 1 for i, f in uniao)

    def __contains__(self, dia):
        dia = dia[:10]
        if dia in self.trocas and dia not in self.atividade:
            return False
        return any(i <= dia <= f for i, f in self.periodos)

    def meses(self):
        """{"AAAA-MM"} com algum dia em exercício."""
        out = set()
        for i, f in self.periodos:
            d, fim = date.fromisoformat(i), date.fromisoformat(f)
            while d <= fim:
                out.add(d.isoformat()[:7])
                d = (d.replace(day=1) + timedelta(days=32)).replace(day=1)
        return out


def faixas_fora(janela, datas, votadas):
    """[[primeira, última], ...]: posições das votações em que não estava no cargo.

    `datas` segue a ordem de votacoes.json; voto registrado nunca fica de fora.
    """
    faixas = []
    for i, dia in enumerate(datas):
        if i in votadas or dia[:10] in janela:
            continue
        if faixas and faixas[-1][1] == i - 1:
            faixas[-1][1] = i
        else:
            faixas.append([i, i])
    return faixas
