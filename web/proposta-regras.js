// Regras fixas da página de proposta. Funções puras, sem DOM e sem rede.
import { classificar, norm } from "./pautas-regras.js";

export const TIPOS_EXPLICADOS = {
  PL: { nome: "Projeto de lei", explica: "Cria ou muda uma lei comum." },
  PLP: { nome: "Projeto de lei complementar", explica: "Lei que detalha a Constituição e precisa do voto de mais da metade de todos os deputados." },
  PEC: { nome: "Proposta de emenda à Constituição", explica: "Muda a Constituição. Precisa de 3 em cada 5 votos, em dois turnos, na Câmara e no Senado." },
  MPV: { nome: "Medida provisória", explica: "Regra do presidente que já vale, mas só continua se o Congresso aprovar." },
  PDL: { nome: "Projeto de decreto legislativo", explica: "Decisão só do Congresso, como aprovar um acordo internacional ou cancelar um ato do governo." },
  PDC: { nome: "Projeto de decreto legislativo", explica: "Decisão só do Congresso, como aprovar um acordo internacional ou cancelar um ato do governo." },
  PRC: { nome: "Projeto de resolução", explica: "Regra interna da Câmara." },
  REQ: { nome: "Requerimento", explica: "Um pedido sobre o andamento dos trabalhos. Não é uma lei." },
};

const CAMINHOS = {
  PL: ["Comissões", "Plenário da Câmara", "Senado", "Presidente", "Virou lei"],
  PLP: ["Comissões", "Plenário da Câmara", "Senado", "Presidente", "Virou lei"],
  PEC: ["Comissões", "Plenário da Câmara", "Senado", "Promulgada"],
  MPV: ["Comissão mista", "Plenário da Câmara", "Senado", "Presidente", "Virou lei"],
  PDL: ["Comissões", "Plenário da Câmara", "Senado", "Promulgado"],
  PDC: ["Comissões", "Plenário da Câmara", "Senado", "Promulgado"],
  PRC: ["Comissões", "Plenário da Câmara", "Promulgada"],
};

/** Onde a proposta está no caminho. Sem certeza, não marca nenhuma etapa. */
export function andamento({ sigla, situacao, orgao, doSenado, apensada }) {
  let nomes = CAMINHOS[sigla] || [];
  // O que nasceu no Senado já passou por lá antes de chegar à Câmara.
  if (doSenado && sigla === "PEC") nomes = ["Senado", "Comissões", "Plenário da Câmara", "Promulgada"];
  if (doSenado && (sigla === "PL" || sigla === "PLP")) nomes = ["Senado", "Comissões", "Plenário da Câmara", "Presidente", "Virou lei"];
  const s = norm(situacao);
  const em = (nome, frase) => {
    const i = nomes.indexOf(nome);
    return {
      frase,
      etapas: i < 0 ? [] : nomes.map((n, k) => ({ nome: n, estado: k < i ? "feito" : k === i ? "atual" : "" })),
    };
  };
  const parado = (frase) => ({ frase, etapas: [] });

  if (s.includes("transformad") && s.includes("norma")) {
    return { frase: sigla === "PEC" ? "Aprovada: já faz parte da Constituição." : "Aprovado: já está valendo.",
      etapas: nomes.map((nome) => ({ nome, estado: "feito" })) };
  }
  if (/arquiv|retirad|devolvid|recusad|perdeu a eficacia|prejudicialidade$|vetado totalmente/.test(s)) {
    return parado("Parou: não está mais andando.");
  }
  // A Câmara às vezes não informa a situação, só a proposta principal.
  if (s.includes("conjunto") || s.includes("apensa") || (!s && apensada)) return parado("Anda junto com outra proposta parecida.");
  if (s.includes("veto")) return parado("O presidente vetou e o Congresso ainda vai analisar o veto.");
  if (s.includes("sancao") || s.includes("envio ao executivo")) return em("Presidente", "Falta o presidente assinar (sanção) ou vetar.");
  if (s.includes("senado")) return em("Senado", "Saiu da Câmara e agora está com o Senado.");
  if (!nomes.length) return parado(situacao ? "Veja a situação oficial abaixo." : "A Câmara não informa a situação atual.");
  if (s.includes("promulga")) return em(nomes.at(-1), "Falta só a promulgação.");
  if (orgao === "PLEN" || s.includes("redacao final")) return em("Plenário da Câmara", "Está no Plenário, com todos os deputados.");
  if (s.includes("pronta para pauta")) return parado("Está pronta para ser votada. Falta entrar na pauta.");
  if (/parecer|relator|comissao|vistas|interstic|recurso/.test(s) && orgao !== "MESA") {
    return em(nomes.includes("Comissão mista") ? "Comissão mista" : "Comissões", "Está sendo analisada nas comissões.");
  }
  if (orgao === "MESA") return parado("Aguarda um passo burocrático na direção da Câmara.");
  return parado(situacao ? "Veja a situação oficial abaixo." : "A Câmara não informa a situação atual.");
}

// Códigos de tramitação da Câmara que marcam a história de uma proposta.
const APRESENTACAO = "100";
const RELATOR = "320";
const PARECER_APROVADO = "240";
const VOTO_PLENARIO = ["1235", "1236"];

/** Só os momentos que mudam o rumo: pedidos, destaques e emendas ficam de fora. */
export function marcos(tramitacoes) {
  const passos = [];
  for (const t of [...tramitacoes].sort((a, b) => a.sequencia - b.sequencia)) {
    const codigo = String(t.codTipoTramitacao);
    const despacho = norm(t.despacho);
    let texto = null;
    // A Câmara usa o mesmo código para requerimentos: só o primeiro registro é a proposta.
    if (codigo === APRESENTACAO && !passos.length) texto = "Foi apresentada";
    else if (codigo === RELATOR && !passos.some((p) => p.texto === "Ganhou um relator")) texto = "Ganhou um relator";
    else if (codigo === PARECER_APROVADO && t.siglaOrgao !== "PLEN") texto = `Aprovada em comissão (${t.siglaOrgao})`;
    else if (VOTO_PLENARIO.includes(codigo)) {
      const voto = classificar(t.despacho, codigo === "1236" ? 0 : 1);
      if (["turno1", "merito", "redacao", "senado"].includes(voto.tipo)) texto = `Plenário: ${voto.frase.toLowerCase()}`;
    }
    if (!texto && /(remessa|envio|oficio|autografo).*(ao|para o|pelo) senado|(ao|para o) senado federal/.test(despacho)) texto = "Enviada ao Senado";
    if (!texto && /(remessa|envio|enviad[ao]).*(a|para) sancao/.test(despacho)) texto = "Enviada ao presidente";
    if (!texto && /^transformad[oa] n[ao] /.test(despacho)) texto = "Virou norma";
    if (!texto || passos.at(-1)?.texto === texto) continue;
    passos.push({ data: (t.dataHora || "").slice(0, 10), texto });
  }
  return passos;
}
