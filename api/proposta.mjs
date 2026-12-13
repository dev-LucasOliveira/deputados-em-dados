// /proposta/{id}: página mínima com as metatags da proposta, que leva ao site.
// Robôs de prévia (WhatsApp etc.) não enxergam o que vem depois do "#".
import { cache, carregar } from "./_proposta.mjs";

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);

export async function GET(request) {
  const { id, codigo, titulo, situacao } = await carregar(request);
  const origem = new URL(request.url).origin;
  if (!id) return Response.redirect(`${origem}/`, 302);

  const nome = codigo ? `${codigo}: ${titulo}` : "Proposta na Câmara";
  const resumo = `${situacao ? `Situação: ${situacao}. ` : ""}Veja em que pé está e como os deputados votaram.`;
  const metas = [
    ["og:type", "article"],
    ["og:site_name", "Quadro Político"],
    ["og:title", nome],
    ["og:description", resumo],
    ["og:url", `${origem}/proposta/${id}`],
    ["og:image", `${origem}/api/og?id=${id}`],
    ["og:image:width", "1200"],
    ["og:image:height", "630"],
  ].map(([p, c]) => `<meta property="${p}" content="${esc(c)}">`).join("\n");

  const html = `<!doctype html>
<html lang="pt-BR">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(nome)} — Quadro Político</title>
<meta name="description" content="${esc(resumo)}">
<meta name="twitter:card" content="summary_large_image">
${metas}
<script>location.replace("/#/proposta/${id}")</script>
</head>
<body>
<p><a href="/#/proposta/${id}">${esc(nome)}</a></p>
</body>
</html>`;
  return new Response(html, {
    headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": cache(!!codigo) },
  });
}
