// Página "Quem mudou de partido" (#/trocas). As palavras estão em trocas-regras.js.
// app.js importa este arquivo: nada daqui pode usar app.js antes de a página abrir.
import { h, linkFora } from "./pautas.js";
import { buscarDado } from "./dados.js";
import { fmtInt } from "./formato.js";
import { enderecoDe, legislaturas } from "./legislatura.js";
import { dataCurta } from "./pautas-regras.js";
import { opcoesDeEstado } from "./politicos.js";
import { telaAgora, trocarEndereco } from "./rotas.js";
import { aberturaTrocas, ARQUIVO_TROCAS, CASAS_TROCAS, daCasaTrocas, FONTE_JANELA, frase, fraseJanela, NOTA_TROCAS, partidosDoMandato, TITULO_TROCAS, tituloTrocas } from "./trocas-regras.js";

const PASSO = 30;
const lerTrocas = () => buscarDado(`data/${ARQUIVO_TROCAS}`).then((r) => { if (!r.ok) throw new Error(`${ARQUIVO_TROCAS}: HTTP ${r.status}`); return r.json(); });

/** Linha do topo do perfil; nada para quem não mudou de partido ou se o arquivo faltar. */
export async function linhaDosPartidos(casa, id, leg) {
  const texto = partidosDoMandato(await lerTrocas().catch(() => null), casa, id, leg);
  return texto && h("p", { class: "quiz-meta", style: "margin:0.35rem 0 0;" }, texto);
}

export async function paginaTrocas(params) {
  const [d, { atual }] = await Promise.all([lerTrocas(), legislaturas()]);
  let casa = Object.hasOwn(CASAS_TROCAS, params.get("cargo") || "") ? params.get("cargo") : "deputado";
  const uf = h("select", null, h("option", { value: "" }, "Todos os estados"), opcoesDeEstado(params.get("uf")));
  const status = h("p", { class: "lista-status", role: "status" });
  const lista = h("div", { class: "pt-linhas trocas" });
  const botao = h("button", { type: "button", class: "btn-outline" });
  const mais = h("div", { class: "load-more-wrap" }, botao);
  const casas = Object.entries(CASAS_TROCAS).map(([k, c]) => h("button", { type: "button", class: "pt-chip", "data-valor": k, onclick: () => { casa = k; mostrar(); } }, c.nome));
  let linhas = [];
  const texto = fraseJanela(d);
  const janela = texto && h("p", { class: "quiz-meta" }, `${texto} `, linkFora(FONTE_JANELA, "Datas no site do TSE"));

  const linha = (x) => h("a", { class: "pt-linha", href: enderecoDe(d.legislatura, atual, `#/${casa}/${x.id}`) },
    h("span", { class: "pt-linha-titulo" }, x.nome, h("small", null, `, ${x.uf}`)),
    h("span", { class: "pt-linha-data" }, dataCurta(x.data)),
    h("span", { class: "pt-linha-meta" }, `${frase(x)}.`));
  function acrescentar() {
    const antes = lista.children.length;
    lista.append(...linhas.slice(antes, antes + PASSO).map(linha));
    const faltam = linhas.length - lista.children.length;
    mais.hidden = !faltam;
    botao.textContent = `Mostrar mais (faltam ${fmtInt(faltam)})`;
    return lista.children[antes];
  }
  botao.addEventListener("click", () => acrescentar()?.focus());
  function mostrar() {
    const c = daCasaTrocas(d, casa, uf.value);
    linhas = c.linhas;
    status.textContent = c.resumo;
    if (janela) janela.hidden = casa !== "deputado";
    for (const b of casas) b.setAttribute("aria-pressed", String(b.dataset.valor === casa));
    lista.replaceChildren();
    acrescentar();
    if (/^#\/trocas/.test(telaAgora())) {
      const q = new URLSearchParams(Object.entries({ cargo: casa === "deputado" ? "" : casa, uf: uf.value }).filter(([, v]) => v));
      trocarEndereco(`#/trocas${q.size ? `?${q}` : ""}`);
    }
  }
  uf.addEventListener("input", mostrar);
  mostrar();

  const tela = h("div", { class: "container pagina-lista" },
    h("div", { class: "pagina-topo" },
      h("h1", { class: "titulo-lg" }, TITULO_TROCAS),
      h("p", { class: "lead-copy" }, aberturaTrocas(d)),
      janela,
      h("div", { class: "pt-filtros", role: "group", "aria-label": "Casa" }, casas)),
    h("div", { class: "renova-escolha" },
      h("label", { class: "filter-field" }, h("span", null, "Estado"), uf)),
    status, lista, mais,
    h("p", { class: "quiz-meta" }, `${NOTA_TROCAS} Fontes: Câmara e Senado. `, h("a", { class: "link", href: "#/metodologia" }, "Como fazemos a conta")));
  tela.dataset.titulo = tituloTrocas(d);
  return tela;
}
