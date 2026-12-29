// Dados da proposta para a prévia do link. Usa as mesmas regras de título do site.
import { tituloSimples } from "../web/pautas-regras.js";

export async function carregarProposta(id) {
  try {
    const r = await fetch(`https://dadosabertos.camara.leg.br/api/v2/proposicoes/${id}`, {
      headers: { Accept: "application/json", "User-Agent": "Mozilla/5.0 (compatible; dados-abertos)" },
      signal: AbortSignal.timeout(6000),
    });
    if (!r.ok) throw new Error(r.status);
    const p = (await r.json()).dados;
    const codigo = `${p.siglaTipo} ${p.numero}/${p.ano}`;
    return { codigo, ementa: p.ementa || "", titulo: tituloSimples(p.ementa, 160).titulo || codigo, situacao: p.statusProposicao?.descricaoSituacao || "" };
  } catch (e) {
    // API fora do ar: prévia genérica. A página (pagina.mjs) separa o que não existe do que falhou.
    return { naoExiste: e.message === "404" || e.message === "400" };
  }
}
