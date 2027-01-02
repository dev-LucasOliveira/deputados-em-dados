// Página "Como ver como meu deputado votou" (#/como-meu-deputado-votou). As palavras estão em como-votou-regras.js.
import { ABERTURA_VOTOU, ALCANCE, AVISO_VOTOS, FONTE_VOTOU, LIMITES, PASSOS_VOTOU, TITULO_ALCANCE, TITULO_BUSCA_VOTOU, TITULO_LIMITES, TITULO_VOTOS, TITULO_VOTOU, VOTOS } from "./como-votou-regras.js";
import { h } from "./pautas.js";

export function paginaComoVotou() {
  const tela = h("div", { class: "container pagina-lista" },
    h("div", { class: "pagina-topo" },
      h("h1", { class: "titulo-lg" }, TITULO_VOTOU),
      h("p", { class: "lead-copy" }, ABERTURA_VOTOU)),
    h("ol", { class: "correcoes-texto" }, PASSOS_VOTOU.map((p, i) => h("li", {},
      h("p", {}, p.texto),
      p.rota && h("a", { class: i ? "btn-outline btn-sm" : "btn-dark btn-sm", href: `#${p.rota}` }, p.botao)))),
    h("h2", { class: "titulo-bloco" }, TITULO_VOTOS),
    h("ul", { class: "correcoes-texto" }, VOTOS.map(([nome, texto]) => h("li", {}, h("strong", {}, `${nome}: `), texto))),
    h("p", { class: "correcoes-texto" }, AVISO_VOTOS),
    h("h2", { class: "titulo-bloco" }, TITULO_LIMITES),
    h("ul", { class: "correcoes-texto" }, LIMITES.map((t) => h("li", {}, t))),
    h("h2", { class: "titulo-bloco" }, TITULO_ALCANCE),
    h("p", { class: "correcoes-texto" }, ALCANCE),
    h("p", { class: "quiz-meta" }, FONTE_VOTOU));
  tela.dataset.titulo = TITULO_BUSCA_VOTOU;
  return tela;
}
