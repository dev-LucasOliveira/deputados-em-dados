// /api/foto?ano=2024&uf=BA&n=50002087677&p=969788644&t=33954: a foto de um prefeito ou vereador, tirada do pacote do TSE.
// Só o pedaço da foto é lido (posição e tamanho vêm de collector/posicoes.py). O navegador não consegue ler direto: o TSE
// repete o cabeçalho de permissão. O número no nome do arquivo tem de ser o da pessoa, senão não há foto.
const semFoto = (status, cache) => new Response(null, { status, headers: { "Cache-Control": cache } });

export async function GET(request) {
  const q = new URL(request.url).searchParams;
  const uf = q.get("uf") || "";
  const [ano, n, p, t] = ["ano", "n", "p", "t"].map((c) => (/^\d{1,13}$/.test(q.get(c) || "") ? Number(q.get(c)) : NaN));
  if (!/^[A-Z]{2}$/.test(uf) || !(ano >= 2006 && ano <= 2100) || !(n > 0) || !(p >= 0) || !(t > 0 && t < 3e6)) return semFoto(400, "public, s-maxage=86400");

  let dado;
  try {
    const r = await fetch(`https://cdn.tse.jus.br/estatistica/sead/eleicoes/eleicoes${ano}/fotos/foto_cand${ano}_${uf}_div.zip`,
      { headers: { Range: `bytes=${p}-${p + t + 255}` }, signal: AbortSignal.timeout(8000) }); // a folga cobre o cabeçalho dentro do zip
    if (r.status !== 206) { // 200 seria o pacote inteiro, de 1 GB
      await r.body?.cancel();
      return semFoto(r.status === 416 ? 404 : 502, "no-store");
    }
    dado = Buffer.from(await r.arrayBuffer());
  } catch {
    return semFoto(502, "no-store");
  }
  const nada = () => semFoto(404, "public, s-maxage=3600");
  if (dado.length < 30 || dado.readUInt32LE(0) !== 0x04034b50) return nada();
  const fimDoNome = 30 + dado.readUInt16LE(26);
  const numero = /(?:^|\/)F?([A-Z]{2})(\d+)_div\.(?:jpe?g|png)$/i.exec(dado.toString("latin1", 30, fimDoNome)); // até 2008 o nome diz .png, mas é JPEG
  const comeco = fimDoNome + dado.readUInt16LE(28);
  const foto = dado.subarray(comeco, comeco + t);
  if (numero?.[1] !== uf || Number(numero[2]) !== n || foto.length !== t || foto.readUInt16BE(0) !== 0xffd8) return nada();
  return new Response(foto, { headers: {
    "Content-Type": "image/jpeg", "X-Content-Type-Options": "nosniff",
    "Cache-Control": "public, max-age=604800, s-maxage=31536000",
  } });
}
