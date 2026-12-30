// Página "Quem chega e quem sai" (#/renovacao). As regras e os textos estão em renovacao-regras.js.
// app.js importa este arquivo: nada daqui pode usar app.js antes de a página abrir.
import { h } from "./pautas.js";
import { buscarDado } from "./dados.js";
import { imgDeputado } from "./app.js";
import { fmtInt, NOME_UF } from "./formato.js";
import { iniciais } from "./eleitos-regras.js";
import { enderecoDe, legislaturas } from "./legislatura.js";
import { opcoesDeEstado } from "./politicos.js";
import { ARQUIVO, CASAS, daCasa, explica, GRUPOS, textos } from "./renovacao-regras.js";
import { telaAgora, trocarEndereco } from "./rotas.js";
import { barraEmPartes } from "./visual.js";

const PASSO = 24;

function cartao(p, atual) {
  const [urlFoto, urlFotoReserva] = p.fotos;
  const dentro = [
    h("div", { class: "dep-photo-frame" }, imgDeputado({ nome: p.nome, urlFoto: urlFoto || iniciais(p.nome), urlFotoReserva, semFoto: !urlFoto })),
    h("h2", { class: "dep-card-name" }, p.nome),
    h("p", { class: "dep-card-party" }, `${p.partido}, ${p.uf}`),
    p.detalhe && h("p", { class: "renova-detalhe" }, p.detalhe),
    p.etiqueta && h("p", { class: "etiqueta" }, p.etiqueta)];
  if (!p.perfil) return h("div", { class: "dep-card" }, dentro);
  const [cargo, id, leg] = p.perfil;
  return h("a", { class: "dep-card", href: enderecoDe(leg, atual, `#/${cargo}/${id}`) }, dentro);
}

export async function paginaRenovacao(params) {
  const [d, { atual }] = await Promise.all([
    buscarDado(`data/${ARQUIVO}`).then((r) => { if (!r.ok) throw new Error(`${ARQUIVO}: HTTP ${r.status}`); return r.json(); }), legislaturas()]);
  const t = textos(d);
  let casa = Object.hasOwn(CASAS, params.get("cargo") || "") ? params.get("cargo") : "deputado";
  let grupo = Object.hasOwn(GRUPOS, params.get("ver") || "") ? params.get("ver") : "chegam";

  const uf = h("select", null, h("option", { value: "" }, "Todos os estados"), opcoesDeEstado(params.get("uf")));
  const resumo = h("div", { class: "renova-resumo" });
  const status = h("p", { class: "lista-status", role: "status" });
  const grade = h("div", { class: "dep-grid-4 compacta" });
  const botao = h("button", { type: "button", class: "btn-outline" });
  const mais = h("div", { class: "load-more-wrap" }, botao);
  const chip = (valor, rotulo, escolher) => h("button", { type: "button", class: "pt-chip", "data-valor": valor, onclick: () => { escolher(valor); mostrar(); } }, rotulo);
  const casas = Object.entries(CASAS).map(([k, c]) => chip(k, c.nome, (v) => { casa = v; }));
  const grupos = Object.entries(GRUPOS).map(([k, rot]) => chip(k, rot, (v) => { grupo = v; }));
  let lista = [];

  function acrescentar() {
    const antes = grade.children.length;
    grade.append(...lista.slice(antes, antes + PASSO).map((p) => cartao(p, atual)));
    const faltam = lista.length - grade.children.length;
    mais.hidden = !faltam;
    botao.textContent = `Mostrar mais (faltam ${fmtInt(faltam)})`;
    return grade.children[antes];
  }
  botao.addEventListener("click", () => {
    const novo = acrescentar();
    if (novo && !novo.href) novo.tabIndex = -1;
    novo?.focus();
  });

  function mostrar() {
    const c = daCasa(d, casa);
    const doEstado = (g) => c[g].filter((p) => !uf.value || p.uf === uf.value);
    lista = doEstado(grupo);
    resumo.replaceChildren(...barraEmPartes(c.partes, fmtInt), h("p", { class: "nota-bloco" }, c.frase), ...(c.nota ? [h("p", { class: "quiz-meta" }, c.nota)] : []));
    for (const b of casas) b.setAttribute("aria-pressed", String(b.dataset.valor === casa));
    for (const b of grupos) {
      b.setAttribute("aria-pressed", String(b.dataset.valor === grupo));
      b.textContent = `${GRUPOS[b.dataset.valor]} (${fmtInt(doEstado(b.dataset.valor).length)})`;
    }
    status.textContent = lista.length ? explica(grupo, casa) : `Ninguém nesta lista${uf.value ? ` em ${NOME_UF[uf.value]}` : ""}.`;
    grade.replaceChildren();
    acrescentar();
    if (/^#\/renovacao/.test(telaAgora())) {
      const q = new URLSearchParams(Object.entries({ cargo: casa === "deputado" ? "" : casa, ver: grupo === "chegam" ? "" : grupo, uf: uf.value }).filter(([, v]) => v));
      trocarEndereco(`#/renovacao${q.size ? `?${q}` : ""}`);
    }
  }
  uf.addEventListener("input", mostrar);
  mostrar();

  const tela = h("div", { class: "container pagina-lista" },
    h("div", { class: "pagina-topo" },
      h("h1", { class: "titulo-lg" }, t.titulo),
      h("p", { class: "lead-copy" }, t.abertura),
      h("div", { class: "pt-filtros", role: "group", "aria-label": "Casa" }, casas)),
    resumo,
    h("div", { class: "renova-escolha" },
      h("div", { class: "pt-filtros", role: "group", "aria-label": "Lista" }, grupos),
      h("label", { class: "filter-field" }, h("span", null, "Estado"), uf)),
    status, grade, mais,
    h("p", { class: "quiz-meta" }, t.quando, " ", h("a", { class: "link", href: "#/metodologia" }, "Como fazemos a conta")));
  tela.dataset.titulo = t.tituloAba;
  return tela;
}
