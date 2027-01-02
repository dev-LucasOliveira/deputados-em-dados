// Tela das páginas de texto fixo (quanto ganha, glossário, perguntas frequentes). Os blocos vêm dos arquivos -regras.js:
// ["h2", texto], ["p", ...partes] e ["ul", ...itens]. Parte: texto ou { texto, href }; item: parte ou lista de partes.
// api/pagina.mjs monta os mesmos blocos para os robôs.
import { h } from "./pautas.js";

const parte = (x) => (typeof x === "string" ? x : x.href.startsWith("http") ? h("a", { href: x.href, target: "_blank", rel: "noopener" }, x.texto)
  : h("a", { class: "link", href: `#${x.href}` }, x.texto));

export function paginaTexto(h1, [abertura, ...blocos]) {
  return h("div", { class: "container pagina-lista" },
    h("div", { class: "pagina-topo" },
      h("h1", { class: "titulo-lg" }, h1),
      h("p", { class: "lead-copy" }, abertura.slice(1).map(parte))),
    blocos.map(([tipo, ...x]) => (tipo === "h2" ? h("h2", { class: "titulo-bloco" }, x[0])
      : tipo === "ul" ? h("ul", { class: "correcoes-texto" }, x.map((i) => h("li", {}, [i].flat().map(parte))))
      : h("p", { class: "correcoes-texto" }, x.map(parte)))));
}
