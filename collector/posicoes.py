"""Onde está a foto de cada prefeito e vereador dentro dos pacotes de fotos do TSE.

São 64 mil fotos por eleição municipal: guardar todas deixaria o site pesado demais. Aqui só é lido o índice de
cada pacote, e o site busca no TSE, por api/foto.mjs, o pedaço com a foto de quem aparece na tela.
Grava web/data/eleitos/posicoes/{ano}/{uf}.json: {número: [posição, tamanho]}. Roda depois do fotos.py e toda semana,
porque o TSE refaz os pacotes. Pacote que falhar mantém o índice anterior; índice velho nunca troca a foto, porque
api/foto.mjs confere o número da pessoa no nome do arquivo.
"""
import io, json, re, sys, zipfile
from collections import defaultdict
from concurrent.futures import ThreadPoolExecutor

from eleitos import OUT, gravar
from fotos import PEQUENAS, URL, Remoto


def do_pacote(tarefa):
    (ano, uf), numeros = tarefa
    try:
        z = zipfile.ZipFile(io.BufferedReader(Remoto(URL.format(ano, uf)), 1 << 20))
        achadas = {}
        for i in z.infolist():
            achado = re.search(r"(\d{6,})_div\.jpe?g$", i.filename, re.I)
            if achado and int(achado[1]) in numeros and i.compress_type == zipfile.ZIP_STORED:
                achadas[str(int(achado[1]))] = [i.header_offset, i.file_size]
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


def main():
    pedidos = defaultdict(set)
    for cargo in PEQUENAS:
        for arq in OUT.glob(f"[0-9]*/{cargo}-*.json"):
            dado = json.loads(arq.read_text())
            uf, num = dado["campos"].index("uf"), dado["campos"].index("id")
            for x in dado["linhas"]:
                pedidos[int(arq.parent.name), x[uf]].add(x[num])
    with ThreadPoolExecutor(8) as ex:
        certos = list(ex.map(do_pacote, pedidos.items()))
    if not any(certos):
        sys.exit("nenhum pacote de fotos do TSE pôde ser lido")


if __name__ == "__main__":
    main()
