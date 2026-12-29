// Página mínima com as metatags de cada tela, só para os robôs que montam a prévia do link (WhatsApp, Telegram, X...).
// Quem abre o link recebe direto o site: a separação está nos rewrites de vercel.json.
import { SITE, telaDe } from "./_telas.mjs";

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
// Com dados, a CDN guarda por 1 h; sem dados, tenta de novo logo.
export const cache = (ok) => `public, max-age=0, s-maxage=${ok ? 3600 : 60}, stale-while-revalidate=86400`;

/** O endereço pedido, venha ele no caminho original ou nos parâmetros do rewrite. */
export function enderecoDe(request) {
  const url = new URL(request.url);
  const q = url.searchParams;
  const caminho = url.pathname.startsWith("/api/") ? `/${[q.get("rota"), q.get("resto")].filter(Boolean).join("/")}` : url.pathname;
  q.delete("rota");
  q.delete("resto");
  return `${caminho}${q.size ? `?${q}` : ""}`;
}

export async function GET(request) {
  const { origin } = new URL(request.url);
  const endereco = enderecoDe(request);
  const { titulo, texto, ok } = await telaDe(endereco, origin);
  const metas = [
    ["og:type", "website"], ["og:site_name", SITE], ["og:locale", "pt_BR"], ["og:title", titulo], ["og:description", texto],
    ["og:url", `${origin}${endereco}`], ["og:image", `${origin}/api/og?v=6&l=${encodeURIComponent(endereco)}`],
    ["og:image:type", "image/jpeg"], ["og:image:width", "1200"], ["og:image:height", "630"], ["og:image:alt", titulo],
  ].map(([p, c]) => `<meta property="${p}" content="${esc(c)}">`).join("\n");
  const html = `<!doctype html>
<html lang="pt-BR">
<head>
<meta charset="utf-8">
<title>${esc(titulo === SITE ? SITE : `${titulo} | ${SITE}`)}</title>
<meta name="description" content="${esc(texto)}">
<meta name="twitter:card" content="summary_large_image">
${metas}
</head>
<body><h1>${esc(titulo)}</h1><p>${esc(texto)}</p></body>
</html>`;
  return new Response(html, { headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": cache(ok) } });
}
