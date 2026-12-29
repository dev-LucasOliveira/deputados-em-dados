// Página "O país ano a ano" (#/linha-do-tempo). As regras e os textos estão em linha-do-tempo-regras.js.
// app.js importa este arquivo: nada daqui pode usar app.js antes de a página abrir.
import { h } from "./pautas.js";
import { buscarDado } from "./dados.js";
import { criarTabela } from "./app.js";
import { fmtInt } from "./formato.js";
import { DEPENDE } from "./governo.js";
import { detalhes } from "./perfil.js";
import { ABERTURA, ARQUIVO, eixo, faixas, governosDoAno, LUGARES, MEDIDAS, mudanca, nomeCurto, nomeDoLugar, paisesParaComparar, posicaoDoBrasil, quemGovernou, ranking, RECORTES, TITULO, valoresDe } from "./linha-do-tempo-regras.js";
import { telaAgora, trocarEndereco } from "./rotas.js";

const SVG = "http://www.w3.org/2000/svg";
const DE_CARA = 10;
const PASSO = 20;
const bandeira = (codigo) => h("img", { class: "bandeira", src: `/bandeiras/${codigo}.svg`, alt: "", width: 30, height: 20, loading: "lazy" });
const pct = (n) => `${n.toFixed(2)}%`;

/** Duas linhas, uma por lugar, com os governos embaixo. Toque, arraste ou setas do teclado escolhem o ano. */
function cartaoAnoAAno(d, chave) {
  const m = MEDIDAS[chave];
  const dados = d.medidas[chave];
  const { brasil } = dados.series;
  const { anos, governos } = d;
  const total = anos.length;
  const x = (i) => (100 * (i + 0.5)) / total;
  let [de, ate] = [0, 1]; // o eixo muda com o lugar: cabe do Haiti a Singapura
  const y = (v) => 100 - (100 * (v - de)) / (ate - de);
  const partes = faixas(governos, anos);
  let ano = total - 1;
  let lugar, outro;

  const svg = document.createElementNS(SVG, "svg");
  svg.setAttribute("viewBox", "0 0 100 100");
  svg.setAttribute("preserveAspectRatio", "none");
  svg.setAttribute("aria-hidden", "true");
  const linha = (valores, lado) => {
    const p = document.createElementNS(SVG, "path");
    p.setAttribute("class", `lado-${lado}`);
    p.setAttribute("d", valores.map((v, i) => (v == null ? "" : `${i && valores[i - 1] != null ? "L" : "M"}${x(i).toFixed(2)} ${y(v).toFixed(2)}`)).join(""));
    return p;
  };
  const fundos = partes.map((f) => h("span", { class: "ano-faixa", style: `inset-inline-start:${pct((100 * f.de) / total)};inline-size:${pct((100 * (f.ate - f.de)) / total)}` }));
  // Nome vizinho não encosta: um governo em cada linha, alternando.
  const nomes = partes.map((f, i) => h("span", { class: `ano-governo${i % 2 ? " embaixo" : ""}`, style: `inset-inline-start:${pct((50 * (f.de + f.ate)) / total)}` }, f.nome));
  const guia = h("span", { class: "ano-guia" });
  const bolas = [1, 0].map((lado) => h("i", { class: `ano-bola lado-${lado}` }));
  const area = h("div", { class: "ano-area", role: "slider", tabindex: "0", "aria-label": "Ano", "aria-valuemin": anos[0], "aria-valuemax": anos.at(-1) },
    fundos, svg, guia, bolas);

  const titulo = h("strong", null);
  const quem = h("p", { class: "nota-pequena" });
  const placar = h("dl", { class: "no-tempo-resumo" });
  const passo = (n, rotulo, sinal) => h("button", { type: "button", class: "btn-outline btn-sm", "aria-label": rotulo, onclick: () => ver(ano + n) }, sinal);
  const [antes, depois] = [passo(-1, "Ano anterior", "‹"), passo(1, "Ano seguinte", "›")];

  function ver(i) {
    ano = Math.max(0, Math.min(total - 1, i));
    const lados = [["Brasil", brasil, "BR"], [nomeDoLugar(lugar), outro, !LUGARES[lugar] && lugar]];
    titulo.textContent = anos[ano];
    quem.textContent = quemGovernou(governos, anos[ano]);
    placar.replaceChildren(...lados.map(([nome, v, pais], k) => h("div", { class: `lado-${k}` }, h("dt", { class: "no-tempo-quem" }, h("i", { "aria-hidden": "true" }), pais && bandeira(pais), nome),
      h("dd", null, h("strong", null, v[ano] == null ? "sem dado" : m.fmt(v[ano])), h("span", null, mudanca(v, anos, ano))))));
    guia.style.insetInlineStart = pct(x(ano));
    for (const [k, b] of [[1, bolas[0]], [0, bolas[1]]]) {
      const v = lados[k][1][ano];
      b.hidden = v == null;
      if (v != null) b.style.cssText = `inset-inline-start:${pct(x(ano))};inset-block-start:${pct(y(v))}`;
    }
    const doAno = governosDoAno(governos, anos[ano]);
    partes.forEach((f, k) => { for (const el of [fundos[k], nomes[k]]) el.classList.toggle("escolhido", doAno.includes(f.governo)); });
    [antes.disabled, depois.disabled] = [ano === 0, ano === total - 1];
    area.setAttribute("aria-valuenow", anos[ano]);
    area.setAttribute("aria-valuetext", `${anos[ano]}, ${quem.textContent}. ${lados.map(([nome, v]) => `${nome}: ${v[ano] == null ? "sem dado" : m.fmt(v[ano])}`).join(". ")}`);
  }
  const noPonto = (e) => { const r = area.getBoundingClientRect(); ver(Math.floor((total * (e.clientX - r.left)) / r.width)); };
  area.addEventListener("pointerdown", noPonto);
  area.addEventListener("pointermove", (e) => { if (e.pointerType === "mouse" || e.buttons) noPonto(e); });
  area.addEventListener("keydown", (e) => {
    const alvo = { ArrowLeft: ano - 1, ArrowDown: ano - 1, ArrowRight: ano + 1, ArrowUp: ano + 1, Home: 0, End: total - 1 }[e.key];
    if (alvo == null) return;
    e.preventDefault();
    ver(alvo);
  });

  const tabela = h("div");
  const el = h("section", { class: "no-tempo ano-a-ano" }, h("h2", null, m.pergunta), h("p", { class: "nota-pequena" }, m.medida),
    h("div", { class: "ano-escolhido" }, antes, h("div", null, titulo, quem), depois),
    placar, area,
    h("div", { class: "ano-pe", "aria-hidden": "true" }, h("div", { class: "ano-numeros" }, anos.map((a, i) => (a - anos[0]) % 10 === 0 && h("span", { style: `inset-inline-start:${pct(x(i))}` }, a))), h("div", { class: "ano-governos" }, nomes)),
    h("p", { class: "nota-pequena" }, m.fonte(dados)),
    detalhes("Ver todos os anos em tabela", tabela));

  return { el, comparar(novo) {
    lugar = novo;
    outro = valoresDe(dados, lugar);
    const e = eixo([...brasil, ...outro].filter((v) => v != null));
    [de, ate] = [e.de, e.ate];
    for (const velha of area.querySelectorAll(".ano-marca, .ano-rotulo")) velha.remove();
    const marcas = (classe, texto) => e.marcas.map((v) => h("span", { class: classe, style: `inset-block-start:${pct(y(v))}` }, texto && fmtInt(v)));
    svg.before(...marcas("ano-marca"));
    svg.after(...marcas("ano-rotulo", true));
    svg.replaceChildren(linha(outro, 1), linha(brasil, 0));
    const cel = (v) => (v == null ? "sem dado" : m.fmt(v));
    tabela.replaceChildren(criarTabela({ legenda: m.pergunta, compacta: true,
      colunas: [{ rot: "Ano" }, { rot: "Governo" }, { rot: "Brasil", num: true }, { rot: nomeDoLugar(lugar), num: true }],
      linhas: anos.map((a, i) => [String(a), governosDoAno(governos, a).map((g) => nomeCurto(g.nome)).join(" e "), cel(brasil[i]), cel(outro[i])]).reverse() }));
    ver(ano);
  } };
}

/** Todos os países em ordem, com bandeira. Tocar num país leva a comparação para o gráfico; o Brasil aparece sempre. */
function cartaoRanking(d, chave, comparar) {
  const m = MEDIDAS[chave];
  let recorte = "mundo";
  let visiveis = DE_CARA;
  const ano = h("select", null, d.anos.map((a, i) => h("option", { value: i }, a)).reverse());
  const status = h("p", { class: "nota-pequena", role: "status" });
  const corpo = h("div");
  const mais = h("button", { type: "button", class: "btn-outline" });
  const chips = Object.entries(RECORTES).map(([k, nome]) => h("button", { type: "button", class: "pt-chip", "data-valor": k, onclick: () => { recorte = k; visiveis = DE_CARA; mostrar(); } }, nome));
  const linha = (maior) => (x) => {
    const dentro = [h("span", { class: "rank-num" }, `${x.pos}º`), bandeira(x.codigo), h("span", { class: "rank-name" }, x.nome), h("strong", null, m.fmt(x.valor)),
      h("div", { class: "rank-bar-track" }, h("div", { class: "rank-bar-fill", style: `inline-size:${pct((100 * x.valor) / maior)}` }))];
    return h("li", { class: `rank-row rank-pais${x.codigo === "BR" ? " brasil" : ""}` }, x.codigo === "BR" ? h("div", null, dentro)
      : h("a", { href: `#/linha-do-tempo?com=${x.codigo}`, onclick: (e) => { if (e.metaKey || e.ctrlKey) return; e.preventDefault(); comparar(x.codigo); } }, dentro));
  };
  function mostrar() {
    const lista = ranking(d, chave, recorte, Number(ano.value));
    const br = lista.findIndex((x) => x.codigo === "BR");
    const ol = (quais, rotulo) => h("ol", { class: "rank-list", "aria-label": rotulo }, quais.map(linha(lista[0].valor)));
    for (const b of chips) b.setAttribute("aria-pressed", String(b.dataset.valor === recorte));
    status.textContent = posicaoDoBrasil(lista, d.anos[ano.value], recorte);
    corpo.replaceChildren(ol(lista.slice(0, visiveis), m.ranking), ...(br >= visiveis ? [h("div", { class: "rank-salto" }, ol([lista[br]], "Posição do Brasil"))] : []));
    const faltam = lista.length - visiveis;
    mais.hidden = faltam <= 0;
    mais.textContent = `Mostrar mais (faltam ${fmtInt(faltam)})`;
  }
  mais.addEventListener("click", () => { const antes = visiveis; visiveis += PASSO; mostrar(); corpo.querySelectorAll(".rank-pais a")[antes]?.focus(); });
  ano.addEventListener("input", mostrar);
  mostrar();
  return h("section", { class: "no-tempo ano-a-ano" }, h("h2", null, m.ranking), status,
    h("div", { class: "ano-filtros" }, h("div", { class: "pt-filtros", role: "group", "aria-label": "Lugares" }, chips), h("label", { class: "filter-field" }, h("span", null, "Ano"), ano)),
    corpo, h("div", { class: "load-more-wrap" }, mais),
    h("p", { class: "nota-pequena" }, `Toque num país para comparar com o Brasil. ${m.aviso} Fonte: Banco Mundial.`));
}

export async function paginaLinhaDoTempo(params) {
  const d = await buscarDado(`data/${ARQUIVO}`).then((r) => { if (!r.ok) throw new Error(`${ARQUIVO}: HTTP ${r.status}`); return r.json(); });
  const pedido = params.get("com") || "";
  let lugar = Object.hasOwn(LUGARES, pedido) || (Object.hasOwn(d.paises, pedido) && pedido !== "BR") ? pedido : "mundo";
  const medidas = Object.keys(MEDIDAS).filter((k) => d.medidas[k]);
  const cartoes = medidas.map((k) => cartaoAnoAAno(d, k));
  const listas = medidas.map((k, i) => cartaoRanking(d, k, (codigo) => { lugar = codigo; mostrar(); cartoes[i].el.scrollIntoView({ block: "start" }); cartoes[i].el.querySelector(".ano-area").focus({ preventScroll: true }); }));
  const pais = h("select", { onchange: () => { lugar = pais.value || "mundo"; mostrar(); } }, h("option", { value: "" }, "Escolha um país"), paisesParaComparar(d).map(([c, nome]) => h("option", { value: c }, nome)));
  const chips = Object.entries(LUGARES).map(([k, nome]) => h("button", { type: "button", class: "pt-chip", "data-valor": k, onclick: () => { lugar = k; mostrar(); } }, nome));
  function mostrar() {
    for (const b of chips) b.setAttribute("aria-pressed", String(b.dataset.valor === lugar));
    pais.value = LUGARES[lugar] ? "" : lugar;
    for (const c of cartoes) c.comparar(lugar);
    if (/^#\/linha-do-tempo/.test(telaAgora())) trocarEndereco(`#/linha-do-tempo${lugar === "mundo" ? "" : `?com=${lugar}`}`);
  }
  mostrar();
  return h("div", { class: "container pagina-lista" },
    h("div", { class: "pagina-topo" },
      h("h1", { class: "titulo-lg" }, TITULO),
      h("p", { class: "lead-copy" }, ABERTURA),
      h("div", { class: "pt-filtros", role: "group", "aria-label": "Comparar o Brasil com" }, h("span", { class: "nota-pequena" }, "Comparar com"), chips),
      h("label", { class: "filter-field" }, h("span", null, "Ou com um país"), pais)),
    h("div", { class: "no-tempo-grade" }, cartoes.flatMap((c, i) => [c.el, listas[i]])),
    h("p", { class: "quiz-meta" }, DEPENDE, " ", h("a", { class: "link", href: "#/metodologia" }, "Como fazemos a conta")));
}
