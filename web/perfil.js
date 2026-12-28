// Estrutura do perfil de deputado e de senador: blocos simples com o detalhe recolhido, atalhos que rolam
// até cada bloco e telas de pesquisa (votos, propostas, gastos) abertas no lugar dos blocos.
import { h } from "./pautas.js";
import { icone } from "./icones.js";
import { marcarNoEndereco, noEndereco } from "./rotas.js";

/** Uma pergunta do perfil. `largo`: ocupa as duas colunas no computador. */
export const bloco = (id, titulo, { largo = false } = {}, ...filhos) =>
  h("section", { class: `pergunta${largo ? " pergunta-larga" : ""}`, id }, h("h2", null, titulo), ...filhos);

/** O que nem todo mundo precisa ler fica a um toque. */
export function detalhes(rotulo, ...filhos) {
  const cheios = filhos.flat(Infinity).filter(Boolean);
  return cheios.length > 0 && h("details", { class: "mais-detalhes" }, h("summary", null, rotulo), cheios);
}

export const nota = (...t) => h("p", { class: "nota-bloco" }, ...t);

/** `resumo(abrir)` monta os blocos; `telas`: { chave: [título, montar] }; `atalhos`: [[id do bloco, nome]].
    O endereço (?aba=chave) é quem diz a tela aberta: o "voltar" do navegador e os links enviados funcionam. */
export function corpoDoPerfil({ resumo, telas, atalhos }) {
  const corpo = h("div", { class: "perfil-corpo" });
  const prontas = {}; // trocar de tela não perde os filtros nem o que já foi carregado
  let blocos;

  function irPara(alvo) {
    const titulo = alvo.querySelector("h2");
    alvo.scrollIntoView();
    if (!titulo) return;
    titulo.tabIndex = -1;
    titulo.focus({ preventScroll: true });
  }

  function verResumo() {
    if (!blocos) {
      const conteudo = resumo(abrir);
      const nav = h("nav", { class: "atalhos", "aria-label": "Partes do perfil" }, atalhos
        .filter(([id]) => conteudo.querySelector(`#${id}`))
        .map(([id, nome]) => h("button", { type: "button", onclick: () => irPara(conteudo.querySelector(`#${id}`)) }, nome)));
      blocos = [nav, conteudo];
    }
    corpo.replaceChildren(...blocos);
  }

  function verTela(k) {
    const [titulo, montar] = telas[k];
    prontas[k] ||= h("section", { class: "perfil-tela" },
      h("button", { type: "button", class: "perfil-voltar", onclick: voltar }, icone("voltar", 18), "Voltar ao perfil"),
      h("h2", { class: "titulo-bloco" }, titulo), montar());
    corpo.replaceChildren(prontas[k]);
  }

  function abrir(k) {
    marcarNoEndereco("aba", k, { novaEntrada: true });
    verTela(k);
    irPara(corpo);
  }

  function voltar() {
    marcarNoEndereco("aba", "");
    verResumo();
    irPara(corpo.querySelector("#pesquisar") || corpo);
  }

  const pedida = noEndereco("aba");
  if (Object.hasOwn(telas, pedida)) verTela(pedida);
  else verResumo();
  return corpo;
}
