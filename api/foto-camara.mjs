// /api/foto-camara?id=204554: a foto oficial de um deputado. A Câmara não manda o cabeçalho de permissão (CORS),
// então o cartão em imagem não consegue desenhá-la direto do site dela.
const semFoto = (status, cache) => new Response(null, { status, headers: { "Cache-Control": cache } });

export async function GET(request) {
  const id = new URL(request.url).searchParams.get("id") || "";
  if (!/^\d{1,7}$/.test(id)) return semFoto(400, "public, s-maxage=86400");
  try {
    const r = await fetch(`https://www.camara.leg.br/internet/deputado/bandep/${id}.jpg`, { signal: AbortSignal.timeout(6000) });
    if (r.ok && r.headers.get("content-type")?.startsWith("image/jpeg")) {
      return new Response(await r.arrayBuffer(), { headers: {
        "Content-Type": "image/jpeg", "X-Content-Type-Options": "nosniff",
        "Cache-Control": "public, max-age=604800, s-maxage=31536000",
      } });
    }
    await r.body?.cancel();
    return semFoto(404, r.status >= 500 ? "no-store" : "public, s-maxage=3600");
  } catch {
    return semFoto(404, "no-store");
  }
}
