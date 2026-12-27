// Campo de busca com lista própria de sugestões: o <datalist> do navegador quase não aparece em vários celulares.
// app.js e este arquivo se importam por caminhos indiretos: nada daqui pode usar app.js antes de uma página abrir.
import { h } from "./pautas.js";
import { norm } from "./app.js";

/** `procurar(termos)` devolve [{ rotulo, detalhe, valor }]; `aoEscolher(valor)` recebe o tocado, ou null ao limpar o campo. */
export function campoBusca({ rotulo, placeholder, vazio = "Ninguém com esse nome.", procurar, aoEscolher }) {
  const input = h("input", { type: "search", placeholder, autocomplete: "off", enterkeyhint: "search" });
  const lista = h("ul", { class: "pt-sugestoes busca-sugestoes" });
  const recado = h("p", { class: "quiz-meta", role: "status" });
  const caixa = h("div", { class: "busca" }, h("label", { class: "filter-field" }, h("span", null, rotulo), input), recado, lista);
  let escolhido = "";
  let vez = 0; // descarta a busca que termina depois de outra letra

  const fechar = () => { vez++; lista.replaceChildren(); recado.textContent = ""; };
  const mostrarEscolhido = (texto) => { escolhido = texto; input.value = texto; fechar(); };
  function escolher(op) {
    mostrarEscolhido(op.rotulo);
    aoEscolher(op.valor);
  }
  async function sugerir() {
    const minha = ++vez;
    const termos = norm(input.value).split(/\s+/).filter(Boolean);
    if (!termos.length) {
      fechar();
      if (escolhido) { escolhido = ""; aoEscolher(null); }
      return;
    }
    let achados;
    try {
      achados = await procurar(termos);
    } catch {
      if (minha === vez) recado.textContent = "Não foi possível carregar os nomes.";
      return;
    }
    if (minha !== vez) return;
    recado.textContent = achados.length ? "" : vazio;
    lista.replaceChildren(...achados.map((op) => h("li", null, h("button", { type: "button", onclick: () => { escolher(op); input.focus({ preventScroll: true }); } },
      h("strong", null, op.rotulo), op.detalhe && h("small", null, op.detalhe)))));
  }
  input.addEventListener("input", sugerir);
  input.addEventListener("focus", () => input.select()); // tocar no campo já deixa digitar outro nome
  input.addEventListener("keydown", (e) => {
    if (e.key === "Enter") { e.preventDefault(); lista.querySelector("button")?.click(); }
    if (e.key === "Escape") mostrarEscolhido(escolhido);
  });
  // Tocar na sugestão não pode tirar o foco do campo antes do clique.
  lista.addEventListener("mousedown", (e) => e.preventDefault());
  caixa.addEventListener("focusout", (e) => { if (!caixa.contains(e.relatedTarget)) mostrarEscolhido(escolhido); });
  return { caixa, input, mostrarEscolhido };
}

/** Todos os termos aparecem no texto; quem começa pelo que foi digitado vem primeiro. */
export function filtrar(opcoes, termos, limite = 8) {
  const inicio = termos.join(" ");
  const passam = opcoes.filter((o) => termos.every((t) => o.texto.includes(t)));
  return [...passam.filter((o) => o.texto.startsWith(inicio)), ...passam.filter((o) => !o.texto.startsWith(inicio))].slice(0, limite);
}
