"""Grava web/data/estado.json: quando cada fonte respondeu pela última vez e quais falharam agora.

O GitHub passa o resultado de cada passo em RESULTADOS, uma linha por fonte: "Senado=success".
O site avisa quem visita quando há falha (web/estado.js); o último passo da rotina fica vermelho,
e o GitHub manda o e-mail.
"""
import json, os

from legislatura import DADOS, HOJE

destino = DADOS / "estado.json"
antes = json.loads(destino.read_text(encoding="utf-8")) if destino.exists() else {}
fontes = antes.get("fontes", {})
falhas = []
for linha in os.environ["RESULTADOS"].strip().splitlines():
    nome, resultado = linha.strip().rsplit("=", 1)
    if resultado == "success":
        fontes[nome] = HOJE.isoformat()
    else:
        fontes.setdefault(nome, None)
        falhas.append(nome)
destino.write_text(json.dumps({"gerado_em": HOJE.isoformat(), "fontes": fontes, "falhas": falhas}, ensure_ascii=False, indent=1), encoding="utf-8")
print("falharam:", ", ".join(falhas) or "nenhuma")
