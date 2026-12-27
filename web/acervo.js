// Tudo o que a Câmara e o Senado já votaram com o voto de cada um registrado, por mandato (#/pautas?ver=historico).
// Lê só os arquivos do site: mandato novo entra sozinho.
import { CARGOS, DECIDE_NO_SENADO, fmtInt, getJSON, lerTotais } from "./cargos.js";
import { chaveMateria, classificar, norm, placarDe, tituloSimples } from "./pautas-regras.js";
import { enderecoDe, legislaturas, periodoPorExtenso } from "./legislatura.js";
import { marcarNoEndereco, noEndereco } from "./rotas.js";
import { h } from "./pautas.js";

const LOTE = 30;
const CASAS = [["", "As duas Casas"], ["camara", "Câmara"], ["senado", "Senado"]];
const SENADO_DE_LADO = /destac|requerimento|urgência/i;

/** Uma entrada por proposta: a votação que mais decide representa o assunto; no empate, a mais recente. */
function porProposta(votos) {
  const propostas = new Map();
  for (const v of votos) {
    const p = propostas.get(v.chave);
    if (!p) propostas.set(v.chave, { ...v, quantas: 1 });
    else propostas.set(v.chave, { ...(v.peso > p.peso || (v.peso === p.peso && v.data > p.data) ? v : p), quantas: p.quantas + 1 });
  }
  return [...propostas.values()];
}

const montar = (ementa, cod, extra = "") => ({
  titulo: tituloSimples(ementa).titulo || cod,
  // "PEC 45" e "PEC 45/2019" acham a mesma proposta.
  busca: norm(`${cod} ${ementa} ${extra}`),
});

async function daCamara(n, atual) {
  const { vots, materias } = await CARGOS.deputado.lerVotacoes(n);
  return porProposta(vots.flatMap((v) => {
    const m = materias[v.id.split("-")[0]];
    if (!m?.[4]) return []; // sem a ementa, não há como dizer do que se trata
    const [sigla, numero, ano, id, ementa, termos] = m;
    const cod = chaveMateria({ sigla, numero, ano });
    const { peso, frase } = classificar(v.descricao, v.aprovacao);
    return [{ chave: cod, cod, casa: "Câmara", data: v.data, peso, frase, placar: placarDe(v), href: id ? enderecoDe(n, atual, `#/proposta/${id}`) : null, ementa, termos }];
  })).map((p) => ({ ...p, ...montar(p.ementa, p.cod, p.termos) }));
}

async function doSenado(n) {
  const { vots } = await CARGOS.senador.lerVotacoes(n);
  return porProposta(vots.flatMap((v) => {
    if (!v.id || !v.ementa) return [];
    const decide = DECIDE_NO_SENADO.test(v.o_que) && !SENADO_DE_LADO.test(v.o_que);
    const frase = decide ? (v.aprovada ? "Aprovaram o texto" : "Rejeitaram o texto") : v.aprovada ? "Aprovaram uma parte ou um pedido" : "Rejeitaram uma parte ou um pedido";
    const cod = v.id.replace(/ \(.*$/, ""); // "PEC 32/2022 (fase 2)" é a mesma proposta
    return [{ chave: cod, cod, casa: "Senado", data: v.data, peso: decide ? 8 : 1, frase: v.aprovada == null ? "O Senado não diz o resultado" : frase, placar: v.placar, href: v.url, fora: true, ementa: v.ementa }];
  })).map((p) => ({ ...p, ...montar(p.ementa, p.cod) }));
}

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

const dataCurta = (d) => `${d.slice(8, 10)}/${d.slice(5, 7)}/${d.slice(0, 4)}`;

function linha(p) {
  const outras = p.quantas - 1;
  return h(p.href ? "a" : "div", { class: "pt-linha", href: p.href, ...(p.fora && p.href ? { target: "_blank", rel: "noopener" } : {}) },
    h("span", { class: "linha-papel" }, p.casa),
    h("span", { class: "pt-linha-titulo" }, p.titulo),
    h("span", { class: "pt-linha-data" }, dataCurta(p.data)),
    h("span", { class: "pt-linha-meta" }, [
      p.cod.replace(" ", "\u00a0"),
      `${p.frase}${p.placar ? `, ${p.placar[0]}\u00a0a\u00a0${p.placar[1]}` : ""}`,
      outras > 0 && `Teve mais ${fmtInt(outras)} ${outras === 1 ? "votação" : "votações"}`,
      p.fora && p.href && "Abre a página do Senado",
    ].filter(Boolean).join(". "), "."));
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
    status.textContent = achadas.length
      ? `${fmtInt(achadas.length)} ${achadas.length === 1 ? "proposta votada" : "propostas votadas"} ${quando}`
      : `Nenhuma proposta votada ${quando} com esses filtros.`;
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

  const total = totais && totais.votacoes.deputado + totais.votacoes.senador;
  return h("section", { class: "container section-pad pt pt-historico" },
    h("header", null, h("h1", { class: "titulo-lg" }, "O que o Congresso já votou"),
      h("p", { class: "pt-resumo" }, total ? `A base tem ${fmtInt(total)} votações da Câmara e do Senado desde ${totais.votacoes_desde}. Procure por assunto ou escolha o período.` : "Procure por assunto ou escolha o período."),
      topo),
    busca,
    h("div", { class: "pt-filtros", role: "group", "aria-label": "Casa e período" }, chips, periodo),
    status, lista, h("div", { class: "pt-acoes" }, mais, ampliar),
    h("p", { class: "pt-nota" }, "Uma linha por proposta, com a votação que mais decidiu. Ficam de fora as votações secretas do Senado e as que a fonte não liga a nenhuma proposta. Nas mais antigas, a Câmara guarda o placar, mas quase nunca diz se a proposta passou."));
}
