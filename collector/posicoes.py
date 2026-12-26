"""Onde está a foto de cada prefeito e vereador dentro dos pacotes de fotos do TSE.

São 64 mil fotos por eleição municipal: guardar todas deixaria o site pesado demais. Aqui só é lido o índice de
cada pacote, e o site busca no TSE, por api/foto.mjs, o pedaço com a foto de quem aparece na tela.
Grava web/data/eleitos/posicoes/{ano}/{uf}.json: {número: [posição, tamanho]}. Roda depois do fotos.py e toda semana,
porque o TSE refaz os pacotes. Pacote que falhar mantém o índice anterior; índice velho nunca troca a foto, porque
api/foto.mjs confere o número da pessoa no nome do arquivo.
"""
import io, json, sys, zipfile
from collections import defaultdict
from concurrent.futures import ThreadPoolExecutor

from eleitos import OUT, gravar
from fotos import FOTOS_DESDE, PEQUENAS, URL, Remoto, numero_da_foto


def do_pacote(tarefa):
    (ano, uf), numeros = tarefa
    try:
        z = zipfile.ZipFile(io.BufferedReader(Remoto(URL.format(ano, uf)), 1 << 20))
        achadas = {}
        for i in z.infolist():
            num = numero_da_foto(i.filename)
            if num in numeros and i.compress_type == zipfile.ZIP_STORED:
                achadas[str(num)] = [i.header_offset, i.file_size]
        if not achadas:
            raise RuntimeError("nenhuma foto no pacote")
    except Exception as e:
        print(f"posições {ano} {uf}: {type(e).__name__}: {e}", flush=True)
        return False
    destino = OUT / "posicoes" / str(ano) / f"{uf}.json"
    destino.parent.mkdir(parents=True, exist_ok=True)
    gravar(destino, achadas)
    print(f"posições {ano} {uf}: {len(achadas)} de {len(numeros)}", flush=True)
    return True


def emprestar():
    """De antes de 2006 o TSE não tem fotos: a de quem voltou a vencer depois é a dessa outra eleição.
    Grava emprestadas/{ano}/{uf}.json: {número: [ano, uf, número, posição, tamanho] da foto que vale}."""
    indices = {}
    def onde(ano, uf, num):
        if (ano, uf) not in indices:
            arq = OUT / "posicoes" / str(ano) / f"{uf}.json"
            indices[ano, uf] = json.loads(arq.read_text()) if arq.exists() else {}
        return indices[ano, uf].get(str(num))
    saida = defaultdict(dict)
    for arq in OUT.glob("[0-9]*/*-*.json"):
        if int(arq.parent.name) >= FOTOS_DESDE or arq.stem.endswith("-jogos"):
            continue
        dado = json.loads(arq.read_text())
        col = {c: i for i, c in enumerate(dado["campos"])}
        for x in dado["linhas"]:
            if "foto_de" in col and x[col["foto_de"]]:
                continue
            for outra in sorted((v for v in x[col["tambem"]] or [] if isinstance(v[0], int)), key=lambda v: v[0]):
                if achada := onde(outra[0], outra[2], outra[3]):
                    saida[arq.parent.name, x[col["uf"]]][x[col["id"]]] = [outra[0], outra[2], int(outra[3]), *achada]
                    break
    for (ano, uf), fotos in saida.items():
        gravar(OUT / "emprestadas" / ano / f"{uf}.json", fotos)
    print(f"emprestadas de outra eleição: {sum(map(len, saida.values()))}", flush=True)


def main():
    pedidos = defaultdict(set)
    for cargo in PEQUENAS:
        for arq in OUT.glob(f"[0-9]*/{cargo}-*.json"):
            if int(arq.parent.name) < FOTOS_DESDE:
                continue
            dado = json.loads(arq.read_text())
            uf, num = dado["campos"].index("uf"), dado["campos"].index("id")
            for x in dado["linhas"]:
                pedidos[int(arq.parent.name), x[uf]].add(x[num])
    with ThreadPoolExecutor(8) as ex:
        certos = list(ex.map(do_pacote, pedidos.items()))
    emprestar()
    if not any(certos):
        sys.exit("nenhum pacote de fotos do TSE pôde ser lido")


if __name__ == "__main__":
    main()
