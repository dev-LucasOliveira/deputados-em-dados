// Página mínima com as metatags de cada tela, só para os robôs que montam a prévia do link (WhatsApp, Telegram, X...).
// Quem abre o link recebe direto o site: a separação está nos rewrites de vercel.json.
import { SITE, telaDe } from "./_telas.mjs";

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
// A CDN se renova a cada publicação, então o que sai só dos nossos arquivos pode ficar 7 dias. Mas nunca além
// de 1º de janeiro ou de fevereiro (posses): telas mudam de texto nesses dias sem publicação. Sem dados, 60 s.
function ateAPosse(agora = Date.now()) {
  const ano = new Date(agora).getUTCFullYear();
  const virada = [[ano, 0], [ano, 1], [ano + 1, 0]].map(([a, m]) => Date.UTC(a, m, 1, 3)).find((t) => t > agora); // 0h em Brasília
  return Math.max(60, Math.min(7 * 86_400, Math.floor((virada - agora) / 1000)));
}
export const cache = (ok) => `public, max-age=0, s-maxage=${ok ? ateAPosse() : 60}, stale-while-revalidate=${ok ? 86400 : 60}`;

/** Como `cache`, mas telas com dado da Câmara seguem o frescor de _camara.mjs. */
export function controleDe(endereco, ok = true) {
  const [, rota] = new URL(endereco, "http://x").pathname.split("/");
  const fresca = rota === "pautas" ? 60 : rota === "proposta" ? 600 : 0;
  if (!ok || !fresca) return cache(ok);
  return `public, max-age=0, s-maxage=${fresca}, stale-while-revalidate=${fresca}, stale-if-error=86400`;
}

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
  return new Response(html, { headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": controleDe(endereco, ok) } });
}
