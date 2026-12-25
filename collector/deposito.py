"""Guarda no Cloudflare R2 as fotos de prefeitos e vereadores que não cabem no repositório.

São cerca de 300 mil. Roda só no GitHub (.github/workflows/deposito.yml), depois da coleta: lê as posições gravadas por
posicoes.py, busca no TSE as que ainda não estão guardadas e envia já reduzidas. Pode parar no meio: a rodada seguinte
continua. O site lê por api/foto.mjs; foto que ainda não chegou continua vindo do TSE na hora.
Precisa de boto3, Pillow e das variáveis R2_ID e R2_CHAVE, de uma chave que só alcança este espaço.
"""
import io, json, os, re, struct, sys, time, urllib.request
from concurrent.futures import ThreadPoolExecutor

from PIL import Image

from eleitos import OUT
from fotos import URL, numero_da_foto

ESPACO = "quadro-politico-fotos"
CONTA = "https://7086a6c40f799dd02256e7f4ae873a90.r2.cloudflarestorage.com"
LIMITE = 5_000_000_000  # bytes. O plano grátis dá 10 GB para a conta inteira, dividida com outros projetos
POR_RODADA = 400_000    # envios. O plano grátis dá 1 milhão por mês


def do_zip(dado, uf, num, tamanho):
    """A foto dentro do pedaço do pacote; o número no nome do arquivo tem de ser o da pessoa."""
    if dado[:4] != b"PK\x03\x04":
        raise ValueError("posição velha")
    n, extra = struct.unpack("<HH", dado[26:30])
    nome = dado[30:30 + n].decode("latin-1").split("/")[-1]
    if numero_da_foto(nome) != num or not re.match(rf"F?{uf}\d", nome, re.I):
        raise ValueError("foto de outra pessoa")
    foto = dado[30 + n + extra:30 + n + extra + tamanho]
    if len(foto) != tamanho:
        raise ValueError("foto cortada")
    return foto


def ler(ano, uf, num, posicao, tamanho):
    pedido = urllib.request.Request(URL.format(ano, uf), headers={"Range": f"bytes={posicao}-{posicao + tamanho + 255}"})
    for tentativa in range(4):
        try:
            with urllib.request.urlopen(pedido, timeout=40) as r:
                if r.status != 206:
                    raise ValueError("o TSE não aceitou o pedido de um pedaço")
                return do_zip(r.read(), uf, num, tamanho)
        except OSError:
            if tentativa == 3:
                raise
            time.sleep(2 ** tentativa)


def reduzir(dado):
    foto = Image.open(io.BytesIO(dado)).convert("RGB")
    foto.thumbnail((240, 336))
    saida = io.BytesIO()
    foto.save(saida, "WEBP", quality=82)
    return saida.getvalue()


def faltantes(guardadas):
    for arq in sorted(OUT.glob("posicoes/*/*.json"), reverse=True):  # eleição mais nova primeiro
        ano, uf = int(arq.parent.name), arq.stem
        for num, (posicao, tamanho) in json.loads(arq.read_text()).items():
            nome = f"{ano}/{uf}/{num}.webp"
            if nome not in guardadas:
                yield nome, (ano, uf, int(num), posicao, tamanho)


def main():
    if not (os.environ.get("R2_ID") and os.environ.get("R2_CHAVE")):
        print("::notice::sem a chave do depósito: as fotos continuam vindo do TSE na hora")
        return
    import boto3
    from botocore.config import Config
    r2 = boto3.client("s3", endpoint_url=CONTA, region_name="auto", aws_access_key_id=os.environ["R2_ID"],
                      aws_secret_access_key=os.environ["R2_CHAVE"], config=Config(max_pool_connections=32, retries={"max_attempts": 5}))
    guardadas, espaco = set(), 0
    for pagina in r2.get_paginator("list_objects_v2").paginate(Bucket=ESPACO):
        for o in pagina.get("Contents", []):
            guardadas.add(o["Key"])
            espaco += o["Size"]
    fila = list(faltantes(guardadas))[:POR_RODADA]
    print(f"guardadas: {len(guardadas)} ({espaco / 1e6:.0f} MB); faltam {len(fila)}", flush=True)

    def guardar(tarefa):
        nome, onde = tarefa
        try:
            foto = reduzir(ler(*onde))
            r2.put_object(Bucket=ESPACO, Key=nome, Body=foto, ContentType="image/webp", CacheControl="public, max-age=31536000")
            return len(foto), None
        except Exception as e:
            return 0, f"{nome}: {type(e).__name__}: {str(e)[:120]}"

    certas, erros = 0, []
    with ThreadPoolExecutor(32) as ex:
        for i in range(0, len(fila), 2000):  # em blocos, para a trava de espaço valer durante a rodada
            if espaco > LIMITE:
                sys.exit(f"o depósito passou de {LIMITE / 1e9:.0f} GB: parei para não sair do plano grátis")
            for tamanho, erro in ex.map(guardar, fila[i:i + 2000]):
                espaco += tamanho
                certas += not erro
                erros += [erro] if erro else []
            print(f"{i + 2000 if i + 2000 < len(fila) else len(fila)} de {len(fila)}, {len(erros)} com erro, {espaco / 1e6:.0f} MB", flush=True)
            if not certas:
                break
    print(*erros[:20], sep="\n")
    if fila and len(erros) > len(fila) * 0.05:
        sys.exit(f"{len(erros)} fotos falharam")


if __name__ == "__main__":
    main()
