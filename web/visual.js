// Peças visuais do início e do perfil: barra com o risco do comum, barra em partes, colunas de quantos
// votam assim, folhas de projetos, meia-lua do plenário e lista de caminhos.
import { h } from "./pautas.js";
import { icone } from "./icones.js";

const num = (n) => Math.round(n).toLocaleString("pt-BR");
const lado = (v) => Math.max(0, Math.min(100, v)).toFixed(1);

/** "R$ 214 mil", "R$ 3,2 milhões": o valor exato fica no detalhe. */
export function reais(n) {
  if (n >= 999500) return `R$ ${(n / 1e6).toLocaleString("pt-BR", { maximumFractionDigits: 1 })} ${n >= 2e6 ? "milhões" : "milhão"}`;
  return n >= 1000 ? `R$ ${num(n / 1000)} mil` : `R$ ${num(n)}`;
}

/** Número grande com a unidade ao lado. */
export const numeroGrande = (valor, unidade) => h("p", { class: "numero-grande" }, valor, unidade && h("small", null, ` ${unidade}`));

/** Barra de 0 a 100 com um risco preto no comum. */
export function barraComum(rotulo, valor, comum, texto = `${num(valor)} de cada 100`) {
  return h("div", { class: "barra-comum" },
    h("p", null, h("span", null, rotulo), h("strong", null, texto)),
    h("div", { class: "trilho", "aria-hidden": "true" },
      h("i", { style: `inline-size:${lado(valor)}%` }),
      comum != null && h("u", { style: `inset-inline-start:${lado(comum)}%` })));
}

/** Uma barra por item: [[rótulo, de 0 a 100, texto]]. */
export const listaDeBarras = (itens) => h("ul", { class: "cidades-barras" }, itens.map(([rotulo, parte, texto]) => h("li", null,
  h("p", null, h("span", null, rotulo), h("strong", null, texto)),
  h("div", { class: "trilho", "aria-hidden": "true" }, h("i", { style: `inline-size:${lado(parte)}%` })))));

/** Números soltos, sem barra: [[rótulo, valor, observações]]. Para o que não depende só da pessoa. */
export const medidas = (itens) => h("dl", { class: "medidas" }, itens.map(([rotulo, valor, ...notas]) => h("div", null,
  h("dt", null, rotulo), h("dd", null, h("strong", null, valor), notas.filter(Boolean).map((n) => h("span", null, n))))));

/** Uma barra só, dividida em até três partes: [[rótulo, valor]]. */
export function barraEmPartes(partes, formatar = reais) {
  const total = partes.reduce((s, [, v]) => s + v, 0) || 1;
  return [
    h("div", { class: "em-partes", "aria-hidden": "true" }, partes.map(([, v], i) => h("i", { class: `parte-${i}`, style: `inline-size:${((100 * v) / total).toFixed(2)}%` }))),
    h("ul", { class: "em-partes-lista" }, partes.map(([rotulo, v], i) => h("li", null, h("i", { class: `parte-${i}`, "aria-hidden": "true" }), h("span", null, rotulo), h("strong", null, formatar(v))))),
  ];
}

/** Vinte colunas de 5 em 5: quantas pessoas ficam em cada faixa, com a desta em preto. */
export function colunasDeQuantos(valores, valor, pontas) {
  const faixaDe = (v) => Math.min(19, Math.floor(v / 5));
  const quantos = Array(20).fill(0);
  for (const v of valores) quantos[faixaDe(v)]++;
  const maior = Math.max(1, ...quantos);
  const eu = faixaDe(valor);
  return h("div", { class: "quantos", "aria-hidden": "true" },
    h("p", { class: "quantos-aqui" }, h("span", { style: eu > 9 ? `inset-inline-end:${(19 - eu) * 5}%` : `inset-inline-start:${eu * 5}%` }, "Está aqui")),
    h("div", { class: "quantos-colunas" }, quantos.map((n, i) => h("i", { class: i === eu ? "eu" : null, style: `block-size:${((100 * n) / maior).toFixed(1)}%` }))),
    h("p", { class: "quantos-pontas" }, pontas.map((t) => h("span", null, t))));
}

const LIMITE_FOLHAS = 120;
/** Uma folha por projeto; as que viraram lei vêm primeiro, em preto. Acima do limite, só o número. */
export function folhas(total, leis) {
  if (!total || total > LIMITE_FOLHAS || leis > total) return null;
  return h("div", { class: "folhas", "aria-hidden": "true" }, Array.from({ length: total }, (_, i) => h("i", { class: i < leis ? "lei" : null })));
}

/** Lista de caminhos: [[endereço ou função, título, explicação]]. Endereço de fora do site abre em outra aba. */
export const caminhos = (itens) => h("ul", { class: "caminhos" }, itens.filter(Boolean).map(([destino, titulo, texto]) => {
  const acao = typeof destino === "function";
  const fora = !acao && /^https?:/.test(destino);
  return h("li", null, h(acao ? "button" : "a", acao ? { type: "button", onclick: destino } : { href: destino, target: fora ? "_blank" : null, rel: fora ? "noopener" : null },
    h("span", null, h("strong", null, titulo), texto && h("small", null, texto)), icone(fora ? "externo" : "seguir", 20)));
}));

const SVG = "http://www.w3.org/2000/svg";
const FILEIRAS = 9;
/** Plenário em meia-lua: uma marca por pessoa, Sim à esquerda e Não à direita.
    `votos`: [[id, "S" | "N" | outro, nome por extenso]]. Devolve { el, marcas }, marcas por id. */
export function meiaLua(votos, rotulo) {
  const grupo = (v) => (v === "S" ? 0 : v === "N" ? 2 : 1);
  const emOrdem = [...votos].sort((a, b) => grupo(a[1]) - grupo(b[1]));
  const raios = Array.from({ length: FILEIRAS }, (_, i) => 100 + (76 * i) / (FILEIRAS - 1));
  const soma = raios.reduce((a, b) => a + b);
  const lugares = [];
  let faltam = emOrdem.length;
  raios.forEach((r, i) => {
    const quantos = i === FILEIRAS - 1 ? faltam : Math.min(faltam, Math.round((emOrdem.length * r) / soma));
    faltam -= quantos;
    for (let k = 0; k < quantos; k++) {
      const a = quantos === 1 ? Math.PI / 2 : Math.PI * (1 - k / (quantos - 1));
      lugares.push([a, 180 + r * Math.cos(a), 180 - r * Math.sin(a)]);
    }
  });
  lugares.sort((a, b) => b[0] - a[0]);

  const marcas = new Map();
  const el = document.createElementNS(SVG, "svg");
  el.setAttribute("viewBox", "0 0 360 186");
  el.setAttribute("class", "meia-lua");
  el.setAttribute("role", "img");
  el.setAttribute("aria-label", rotulo);
  emOrdem.forEach(([id, voto, nome], i) => {
    const [, x, y] = lugares[i];
    const nao = voto === "N";
    const m = document.createElementNS(SVG, nao ? "rect" : "circle");
    const medidas = nao ? { x: x - 3, y: y - 3, width: 6, height: 6 } : { cx: x, cy: y, r: voto === "S" ? 3.3 : 2.7 };
    for (const [k, v] of Object.entries(medidas)) m.setAttribute(k, Number(v.toFixed(1)));
    m.setAttribute("class", nao ? "nao" : voto === "S" ? "sim" : "resto");
    if (nome) {
      const t = document.createElementNS(SVG, "title");
      t.textContent = nome;
      m.append(t);
    }
    marcas.set(id, m);
    el.append(m);
  });
  return { el, marcas };
}
