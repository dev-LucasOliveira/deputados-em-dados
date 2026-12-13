// Dados da proposta para a prévia do link. Usa as mesmas regras de título do site.
import { tituloSimples } from "../web/pautas-regras.js";

export async function carregar(request) {
  const url = new URL(request.url);
  const id = url.searchParams.get("id") || url.pathname.match(/\/proposta\/(\d+)/)?.[1] || "";
  if (!/^\d+$/.test(id)) return { id: null };
  try {
    const r = await fetch(`https://dadosabertos.camara.leg.br/api/v2/proposicoes/${id}`, {
      headers: { Accept: "application/json", "User-Agent": "quadro-politico/1.0" },
      signal: AbortSignal.timeout(6000),
    });
    if (!r.ok) throw new Error(r.status);
    const p = (await r.json()).dados;
    const codigo = `${p.siglaTipo} ${p.numero}/${p.ano}`;
    return {
      id,
      codigo,
      titulo: tituloSimples(p.ementa, 160).titulo || codigo,
      situacao: p.statusProposicao?.descricaoSituacao || "",
    };
  } catch {
    return { id }; // API fora do ar: prévia genérica
  }
}

// Com dados, a CDN guarda por 1 h; sem dados, tenta de novo logo.
export const cache = (ok) => `public, max-age=0, s-maxage=${ok ? 3600 : 60}, stale-while-revalidate=86400`;
