// Página "Correções" (#/correcoes): o que já foi corrigido e como avisar de um erro.
import { ABERTURA_CORRECOES, COMO_AVISAR, CORRECOES, ERRO_NA_FONTE, LINK_AVISAR, LINK_AVISOS, TITULO_CORRECOES } from "./correcoes-regras.js";
import { h, linkFora } from "./pautas.js";

export function paginaCorrecoes() {
  return h("div", { class: "container pagina-lista" },
    h("div", { class: "pagina-topo" },
      h("h1", { class: "titulo-lg" }, TITULO_CORRECOES),
      h("p", { class: "lead-copy" }, ABERTURA_CORRECOES)),
    h("h2", { class: "titulo-bloco" }, "Achou um erro?"),
    h("p", { class: "correcoes-texto" }, COMO_AVISAR),
    h("a", { class: "btn-dark", href: LINK_AVISAR, target: "_blank", rel: "noopener" }, "Avisar de um erro"),
    h("p", { class: "quiz-meta" }, linkFora(LINK_AVISOS, "Ver os avisos já enviados")),
    h("h2", { class: "titulo-bloco" }, "O que já corrigimos"),
    h("ol", { class: "correcoes", reversed: "" }, CORRECOES.map((c) => h("li", {},
      h("time", { datetime: c.data }, c.data.split("-").reverse().join("/")),
      h("h3", {}, c.titulo),
      h("p", {}, h("strong", {}, "Estava errado: "), c.errado),
      h("p", {}, h("strong", {}, "Como ficou: "), c.certo),
      linkFora(c.link, "Ver a mudança no código")))),
    h("p", { class: "quiz-meta" }, ERRO_NA_FONTE));
}
