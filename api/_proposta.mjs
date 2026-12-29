// Dados da proposta para a prévia do link. Usa as mesmas regras de título do site.
import { tituloSimples } from "../web/pautas-regras.js";
import { ler } from "./_camara.mjs";

export async function carregarProposta(id) {
  try {
    const { dados: p } = await ler(`/proposicoes/${id}`);
    const codigo = `${p.siglaTipo} ${p.numero}/${p.ano}`;
    return { codigo, ementa: p.ementa || "", titulo: tituloSimples(p.ementa, 160).titulo || codigo, situacao: p.statusProposicao?.descricaoSituacao || "" };
  } catch (e) {
    // API fora do ar: prévia genérica. A página (pagina.mjs) separa o que não existe do que falhou.
    return { naoExiste: Boolean(e.naoExiste) };
  }
}
