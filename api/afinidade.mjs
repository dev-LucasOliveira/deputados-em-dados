// /afinidade/r/{codigo}: página mínima com as metatags do resultado, que leva ao site.
// Robôs de prévia (WhatsApp etc.) não rodam o JavaScript do site.
import { carregar } from "./_afinidade.mjs";
import { SITE } from "./_telas.mjs";
import { cache } from "./previa.mjs";

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);

export async function GET(request) {
  const { codigo, nomes } = await carregar(request);
  const origem = new URL(request.url).origin;
  if (!codigo) return Response.redirect(`${origem}/afinidade`, 302);

  const nome = "Meu resultado no teste de afinidade";
  const resumo = nomes.length
    ? `Quem mais vota como eu na Câmara: ${nomes[0].nome} (${nomes[0].pct}%). Faça o seu teste.`
    : "Veja quem vota mais parecido comigo na Câmara e faça o seu teste.";
  const metas = [
    ["og:type", "website"],
    ["og:site_name", SITE],
    ["og:title", nome],
    ["og:description", resumo],
    ["og:url", `${origem}/afinidade/r/${codigo}`],
    ["og:image", `${origem}/api/og-afinidade?r=${codigo}`],
    ["og:image:width", "1200"],
    ["og:image:height", "630"],
  ].map(([p, c]) => `<meta property="${p}" content="${esc(c)}">`).join("\n");

  const destino = `/afinidade?r=${codigo}`; // o código já passou por decodificar: só [0-9.c-]
  const html = `<!doctype html>
<html lang="pt-BR">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(nome)} | ${SITE}</title>
<meta name="description" content="${esc(resumo)}">
<meta name="twitter:card" content="summary_large_image">
${metas}
<script>location.replace("${destino}")</script>
</head>
<body>
<p><a href="${destino}">${esc(nome)}</a></p>
</body>
</html>`;
  return new Response(html, {
    headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": cache(nomes.length > 0) },
  });
}
