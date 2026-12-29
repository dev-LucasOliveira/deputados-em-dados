// Página "Dados para a sua IA" (#/dados-abertos): baixar as listas do site em texto ou JSON e copiar um pedido pronto.
import { ABERTURA_DADOS, ARQUIVOS_DADOS, AVISO_DADOS, PASTA_DADOS, PEDIDO_DADOS, PERGUNTAS_DADOS, TITULO_DADOS } from "./dados-regras.js";
import { h } from "./pautas.js";

export function paginaDadosAbertos() {
  const copiar = h("button", { type: "button", class: "btn-dark", onclick: async () => {
    try { await navigator.clipboard.writeText(PEDIDO_DADOS); copiar.textContent = "Pedido copiado"; }
    catch { window.prompt("Copie o pedido:", PEDIDO_DADOS); }
  } }, "Copiar o pedido");
  const baixar = (nome, titulo, tipo, texto) => h("a", { class: "btn-outline btn-sm", href: `/${PASTA_DADOS}/${nome}.${tipo}`, download: `republica-transparente-${nome}.${tipo}`, "aria-label": `${texto}: ${titulo}` }, texto);
  return h("div", { class: "container pagina-lista" },
    h("div", { class: "pagina-topo" },
      h("h1", { class: "titulo-lg" }, TITULO_DADOS),
      h("p", { class: "lead-copy" }, ABERTURA_DADOS)),
    h("h2", { class: "titulo-bloco" }, "1. Baixe um arquivo"),
    h("ul", { class: "arquivos" }, Object.entries(ARQUIVOS_DADOS).map(([nome, [titulo, oQueTem]]) => h("li", {},
      h("div", {}, h("strong", {}, titulo), h("span", {}, oQueTem)),
      h("div", { class: "arquivos-botoes" }, baixar(nome, titulo, "md", "Baixar texto"), baixar(nome, titulo, "json", "JSON"))))),
    h("p", { class: "quiz-meta" }, "O texto serve para a maioria das pessoas. JSON é para quem programa."),
    h("h2", { class: "titulo-bloco" }, "2. Mande para a IA com este pedido"),
    h("blockquote", { class: "pedido-ia" }, PEDIDO_DADOS),
    copiar,
    h("h2", { class: "titulo-bloco" }, "3. Pergunte"),
    h("ul", { class: "perguntas-ia" }, PERGUNTAS_DADOS.map((x) => h("li", {}, x))),
    h("p", { class: "quiz-meta" }, AVISO_DADOS, " ", h("a", { class: "link", href: "#/metodologia" }, "De onde vêm os números")));
}
