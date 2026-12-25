// /api/foto?ano=2024&uf=BA&n=50002087677&p=969788644&t=33954: a foto de um prefeito ou vereador.
// Vem do nosso depósito (collector/deposito.py); se ainda não estiver lá, ou se ele falhar, é tirada do pacote do TSE.
// No TSE, só o pedaço da foto é lido (posição e tamanho vêm de collector/posicoes.py). O navegador não consegue ler direto: o TSE
// repete o cabeçalho de permissão. O número no nome do arquivo tem de ser o da pessoa, senão não há foto.
const DEPOSITO = "https://pub-dd0a82bea613461487e72aa8e520460e.r2.dev";
const GUARDAR = "public, max-age=604800, s-maxage=31536000";
const semFoto = (status, cache) => new Response(null, { status, headers: { "Cache-Control": cache } });

async function doDeposito(ano, uf, n) {
  try {
    const r = await fetch(`${DEPOSITO}/${ano}/${uf}/${n}.webp`, { signal: AbortSignal.timeout(3000) });
    if (r.ok && r.headers.get("content-type") === "image/webp") return await r.arrayBuffer();
    await r.body?.cancel();
  } catch { /* segue para o TSE */ }
  return null;
}

/** O pedaço do pacote; tenta de novo uma vez, porque o TSE às vezes falha por um instante. */
async function doTse(url, headers) {
  for (const prazo of [8000, 6000]) {
    try {
      const r = await fetch(url, { headers, signal: AbortSignal.timeout(prazo) });
      if (r.status === 206) return Buffer.from(await r.arrayBuffer());
      await r.body?.cancel(); // 200 seria o pacote inteiro, de 1 GB
      if (r.status === 416) return 404;
    } catch { /* tenta de novo */ }
  }
  return 502;
}

export async function GET(request) {
  const q = new URL(request.url).searchParams;
  const uf = q.get("uf") || "";
  const [ano, n, p, t] = ["ano", "n", "p", "t"].map((c) => (/^\d{1,13}$/.test(q.get(c) || "") ? Number(q.get(c)) : NaN));
  if (!/^[A-Z]{2}$/.test(uf) || !(ano >= 2006 && ano <= 2100) || !(n > 0) || !(p >= 0) || !(t > 0 && t < 3e6)) return semFoto(400, "public, s-maxage=86400");

  const guardada = await doDeposito(ano, uf, n);
  if (guardada) return new Response(guardada, { headers: { "Content-Type": "image/webp", "X-Content-Type-Options": "nosniff", "Cache-Control": GUARDAR } });

  const dado = await doTse(`https://cdn.tse.jus.br/estatistica/sead/eleicoes/eleicoes${ano}/fotos/foto_cand${ano}_${uf}_div.zip`,
    { Range: `bytes=${p}-${p + t + 255}` }); // a folga cobre o cabeçalho dentro do zip
  if (typeof dado === "number") return semFoto(dado, "no-store");
  const nada = () => semFoto(404, "public, s-maxage=3600");
  if (dado.length < 30 || dado.readUInt32LE(0) !== 0x04034b50) return nada();
  const fimDoNome = 30 + dado.readUInt16LE(26);
  const numero = /(?:^|\/)F?([A-Z]{2})(\d+)_div\.(?:jpe?g|png)$/i.exec(dado.toString("latin1", 30, fimDoNome)); // até 2008 o nome diz .png, mas é JPEG
  const comeco = fimDoNome + dado.readUInt16LE(28);
  const foto = dado.subarray(comeco, comeco + t);
  if (numero?.[1] !== uf || Number(numero[2]) !== n || foto.length !== t || foto.readUInt16BE(0) !== 0xffd8) return nada();
  return new Response(foto, { headers: {
    "Content-Type": "image/jpeg", "X-Content-Type-Options": "nosniff",
    "Cache-Control": GUARDAR,
  } });
}
