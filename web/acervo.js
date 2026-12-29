// Tudo o que a Câmara e o Senado já votaram com o voto de cada um registrado, por mandato (#/pautas?ver=historico).
// Lê só os arquivos do site: mandato novo entra sozinho.
import { CARGOS, lerTotais } from "./cargos.js";
import { acervoDaCamara, acervoDoSenado, contagemDoAcervo, dataCurta, detalheDoAcervo, norm, resumoDoAcervo, TITULO_DO_ACERVO } from "./pautas-regras.js";
import { enderecoDe, legislaturas, periodoPorExtenso } from "./legislatura.js";
import { marcarNoEndereco, noEndereco } from "./rotas.js";
import { h } from "./pautas.js";

const LOTE = 30;
const CASAS = [["", "As duas Casas"], ["camara", "Câmara"], ["senado", "Senado"]];
async function daCamara(n, atual) {
  const { vots, materias } = await CARGOS.deputado.lerVotacoes(n);
  return acervoDaCamara(vots, materias, (id) => enderecoDe(n, atual, `#/proposta/${id}`));
}

const doSenado = async (n) => acervoDoSenado((await CARGOS.senador.lerVotacoes(n)).vots);

const prontos = new Map();
function lerMandato(n, atual) {
  if (!prontos.has(n)) {
    prontos.set(n, Promise.all([daCamara(n, atual), doSenado(n)]).then((l) => l.flat()).catch((e) => {
      prontos.delete(n);
      throw e;
    }));
  }
  return prontos.get(n);
}

function linha(p) {
  return h(p.href ? "a" : "div", { class: "pt-linha", href: p.href, ...(p.fora && p.href ? { target: "_blank", rel: "noopener" } : {}) },
    h("span", { class: "linha-papel" }, p.casa),
    h("span", { class: "pt-linha-titulo" }, p.titulo),
    h("span", { class: "pt-linha-data" }, dataCurta(p.data)),
    h("span", { class: "pt-linha-meta" }, detalheDoAcervo(p)));
}

export async function paginaAcervo(topo) {
  const [{ atual, anteriores, arquivada }, totais] = await Promise.all([legislaturas(), lerTotais()]);
  const mandatos = [atual, ...[...anteriores].sort((a, b) => b - a)];
  const pedido = noEndereco("periodo");
  let casa = CASAS.some(([k]) => k === noEndereco("casa")) ? noEndereco("casa") : "";

  const busca = h("input", { type: "search", class: "pt-busca", placeholder: "Assunto ou número: escola, imposto, PEC 45", "aria-label": "Buscar nas votações", value: noEndereco("q") });
  const periodo = h("select", { class: "pt-ano", "aria-label": "Período" },
    mandatos.map((n) => h("option", { value: n }, periodoPorExtenso(n))),
    mandatos.length > 1 && h("option", { value: "todos" }, "Todos os períodos"));
  periodo.value = pedido === "todos" || mandatos.includes(Number(pedido)) ? pedido : String(arquivada || atual);
  const chips = CASAS.map(([k, rot]) => h("button", { type: "button", class: "pt-chip", "data-casa": k, onclick: () => { casa = k; mostrar(); } }, rot));
  const status = h("p", { class: "lista-status", role: "status" });
  const lista = h("div", { class: "pt-acervo" });
  const mais = h("button", { type: "button", class: "btn-outline btn-sm pt-mais", hidden: true }, "Ver mais");
  const ampliar = h("button", { type: "button", class: "btn-outline btn-sm pt-mais", hidden: true, onclick: () => { periodo.value = "todos"; carregar(); } }, "Procurar em todos os períodos");

  let propostas = [];
  let achadas = [];
  let vez = 0;

  async function carregar() {
    const minha = ++vez;
    status.textContent = "Carregando as votações…";
    ampliar.hidden = mais.hidden = true;
    lista.replaceChildren();
    try {
      const quais = periodo.value === "todos" ? mandatos : [Number(periodo.value)];
      const lidas = (await Promise.all(quais.map((n) => lerMandato(n, atual)))).flat();
      if (minha !== vez) return;
      propostas = lidas.sort((a, b) => b.data.localeCompare(a.data));
      mostrar();
    } catch {
      if (minha !== vez) return;
      status.textContent = "Não conseguimos carregar as votações.";
      lista.replaceChildren(h("button", { type: "button", class: "btn-outline btn-sm", onclick: carregar }, "Tentar de novo"));
    }
  }

  function mostrar() {
    const palavras = norm(busca.value).split(/\s+/).filter(Boolean);
    achadas = propostas.filter((p) => (!casa || norm(p.casa) === casa) && palavras.every((w) => p.busca.includes(w)));
    const quando = periodo.value === "todos" ? `desde ${periodoPorExtenso(mandatos.at(-1)).slice(0, 4)}` : `de ${periodoPorExtenso(Number(periodo.value))}`;
    status.textContent = contagemDoAcervo(achadas.length, quando);
    for (const b of chips) b.setAttribute("aria-pressed", String(b.dataset.casa === casa));
    ampliar.hidden = periodo.value === "todos" || !palavras.length || mandatos.length < 2;
    lista.replaceChildren();
    crescer();
    marcarNoEndereco("casa", casa);
    marcarNoEndereco("periodo", periodo.value === String(arquivada || atual) ? "" : periodo.value);
    marcarNoEndereco("q", busca.value.trim());
  }

  function crescer() {
    const primeira = lista.children.length;
    lista.append(...achadas.slice(primeira, primeira + LOTE).map(linha));
    mais.hidden = lista.children.length >= achadas.length;
    return lista.children[primeira];
  }

  busca.addEventListener("input", () => propostas.length && mostrar());
  periodo.addEventListener("change", carregar);
  mais.addEventListener("click", () => crescer()?.focus?.({ preventScroll: true }));
  carregar();

  return h("section", { class: "container section-pad pt pt-historico" },
    h("header", null, h("h1", { class: "titulo-lg" }, TITULO_DO_ACERVO),
      h("p", { class: "pt-resumo" }, resumoDoAcervo(totais)),
      topo),
    busca,
    h("div", { class: "pt-filtros", role: "group", "aria-label": "Casa e período" }, chips, periodo),
    status, lista, h("div", { class: "pt-acoes" }, mais, ampliar),
    h("p", { class: "pt-nota" }, "Uma linha por proposta, com a votação que mais decidiu. Ficam de fora as votações secretas do Senado e as que a fonte não liga a nenhuma proposta. Nas mais antigas, a Câmara guarda o placar, mas quase nunca diz se a proposta passou."));
}
