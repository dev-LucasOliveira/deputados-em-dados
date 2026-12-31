// Resultado que vem no link do teste de afinidade, com os nomes tirados do índice do próprio site.
import { decodificar } from "../web/cartao-afinidade.js";

export async function carregar(request) {
  const url = new URL(request.url);
  const codigo = url.searchParams.get("r") || url.pathname.match(/\/afinidade\/r\/([^/]+)/)?.[1] || "";
  const cartao = decodificar(codigo);
  if (!cartao) return { codigo: null, nomes: [] };
  try {
    const r = await fetch(`${url.origin}/data/deputados.json`, { signal: AbortSignal.timeout(6000) });
    if (!r.ok) throw new Error(r.status);
    const porId = new Map((await r.json()).map((d) => [d.id, d.nome]));
    const nomes = cartao.itens.filter(([id]) => porId.has(id)).map(([id, pct]) => ({ nome: porId.get(id), pct }));
    return { codigo, nomes };
  } catch {
    return { codigo, nomes: [] }; // índice fora do ar: prévia genérica
  }
}
