// De onde veio o dinheiro do estado ou da capital em cada mandato e quanto virou obra e equipamento.
// Dados de collector/receitas.py. No perfil e no comparador de governador e de prefeito de capital; as outras cidades não têm.
// app.js importa quem importa este arquivo: nada daqui roda antes de uma página abrir.
import { buscarDado } from "./dados.js";
import { h } from "./pautas.js";
import { criarTabela } from "./app.js";
import { fmtBRL, fmtInt } from "./formato.js";
import { anosNoGoverno, pontosNoTempo } from "./carreira.js";
import { temContas } from "./contas.js";
import { jaComecou } from "./eleitos-dados.js";
import { codigoDaCidade } from "./resultados-conta.js";
import { bloco, detalhes, nota } from "./perfil.js";
import { barraComum, barraEmPartes, cartaoNoTempo, numeroGrande } from "./visual.js";

let guardado;
export const lerReceitas = (cargo) => (temContas(cargo) ? (guardado ||= buscarDado("data/contas/receitas.json").then((r) => (r.ok ? r.json() : null)).catch(() => null)) : null);

const FONTE = "Fonte: Tesouro Nacional (Siconfi), relatório do fim de cada ano, com o que cada governo declara. Inflação: IBGE, pelo Banco Central.";
const deCem = (v) => (v > 0 && v < 0.5 ? "menos de R$ 1" : `R$ ${Math.round(v)}`);
const lista = (anos) => (anos.length === 1 ? String(anos[0]) : anos.at(-1) - anos[0] === anos.length - 1 ? `${anos[0]} a ${anos.at(-1)}` : `${anos.slice(0, -1).join(", ")} e ${anos.at(-1)}`);

/** As partes de cada R$ 100 nos anos do mandato que têm relatório; `faltam` são os anos encerrados sem ele. */
function resumir(lugar, recusados, eleicao, campos, contas) {
  const i = Object.fromEntries(campos.map((c, k) => [c, k]));
  const todos = [1, 2, 3, 4].map((k) => eleicao + k).filter((a) => a <= contas.ultimo);
  const anos = todos.filter((a) => Array.isArray(lugar[a]) && !recusados(a));
  const soma = (campo, porMorador) => anos.reduce((s, a) => s + (lugar[a][i[campo]] * contas.inflacao[a]) / (porMorador ? lugar[a][i.populacao] : 1), 0);
  const [receita, despesa] = [soma("receita"), soma("despesa")];
  // Inteiros, para as três partes somarem 100 na tela.
  const [proprio, repasse] = ["impostos", "transferencias"].map((c) => Math.round((100 * soma(c)) / receita));
  return {
    eleicao, anos, faltam: todos.filter((a) => !anos.includes(a)),
    proprio, repasse, resto: Math.max(0, 100 - proprio - repasse),
    investimento: (100 * soma("investimento")) / despesa, porMorador: soma("investimento", true) / anos.length,
  };
}

const meio = (valores) => {
  const v = [...valores].sort((a, b) => a - b);
  return v.length > 20 ? (v[(v.length - 1) >> 1] + v[v.length >> 1]) / 2 : null;
};

// Ano que contas.js não usa, porque o total não se confirma, também não entra aqui.
const recusadosDe = (contas, l) => (a) => contas.conferidos?.[l]?.[a]?.[2] === false;
const codigoDe = (p, contas) => (p.cargo === "governador" ? p.uf : codigoDaCidade(p, contas.nomes));
/** O mandato de uma pessoa; null fora dos estados e das capitais ou antes da posse. */
export function doMandato(p, eleicao, contas, receitas) {
  const codigo = contas && codigoDe(p, contas);
  const lugar = receitas.lugares[codigo];
  return lugar && jaComecou(p.cargo, eleicao) ? resumir(lugar, recusadosDe(contas, codigo), eleicao, receitas.campos, contas) : null;
}
/** Entre os 27 estados ou entre as 26 capitais, no mesmo mandato: devolve o comum de um campo. */
function comumEntreIguais(cargo, eleicao, contas, receitas) {
  const iguais = Object.entries(receitas.lugares).filter(([l]) => (l.length === 2) === (cargo === "governador"))
    .map(([l, x]) => resumir(x, recusadosDe(contas, l), eleicao, receitas.campos, contas)).filter((x) => x.anos.length);
  return (campo) => meio(iguais.map((x) => x[campo]));
}
const explicacao = (cargo, contas) => h("ul", null,
  h("li", null, "Investimento é obra, equipamento e compra de imóvel. Salário, remédio e conta de luz não entram."),
  h("li", null, "Investir mais não é nota: depende do dinheiro que há, e uma obra pode ter sido contratada antes."),
  h("li", null, `Lugares mais pobres arrecadam menos e dependem mais de repasses. ${cargo === "governador" ? "Já tiramos o que o estado é obrigado a passar às cidades e à educação básica (Fundeb)." : "Já tiramos o que a cidade é obrigada a passar à educação básica (Fundeb)."}`),
  h("li", null, "Empréstimos ficam de fora do dinheiro que entrou."),
  h("li", null, `Os valores estão a preços de ${contas.ultimo}, corrigidos pela inflação (IPCA). Se a pessoa saiu antes do fim, os anos de quem ficou no lugar também entram.`));

// ---------- Comparador ----------
/** Anos sem relatório, só nos mandatos que têm algum: os outros já aparecem sem dado. `quem` = [[rótulo, resumo]]. */
const avisosDeFalta = (quem) => quem.filter(([, r]) => r?.anos.length && r.faltam.length)
  .map(([rot, r]) => `${rot}: impostos próprios e obras não incluem ${lista(r.faltam)}. O relatório não estava publicado ou não fechava.`);
const SO_CAPITAIS = "Impostos próprios e obras: só temos esses dados das capitais.";

/** Um mandato de cada lado: { avisos, linhas, explicacao, fonte }, ou null quando nenhum dos dois tem relatório. */
export function compararReceitas(cargo, lados, rotulos, contas, receitas) {
  if (!receitas) return null;
  const rs = lados.map((l, i) => doMandato(l.p, l.n, contas[i], receitas));
  if (!rs.some((r) => r?.anos.length)) return null;
  const comuns = lados.map((l, i) => (rs[i]?.anos.length ? comumEntreIguais(cargo, l.n, contas[i], receitas) : () => null));
  const linha = (rot, fmt, pct, campo) => [rot, fmt, pct, rs.map((r) => (r?.anos.length ? r[campo] : null)), comuns.map((c) => c(campo)), cargo === "prefeito" && "O comum é entre as capitais"];
  return {
    avisos: [...avisosDeFalta(rs.map((r, i) => [rotulos[i], r])), cargo === "prefeito" && rs.some((r) => !r) && SO_CAPITAIS].filter(Boolean),
    linhas: [
      linha("De cada R$ 100 que entraram, quanto veio de impostos e taxas próprios", deCem, true, "proprio"),
      linha("De cada R$ 100 gastos, quanto virou obra e equipamento", deCem, true, "investimento"),
      linha("Obras e equipamentos, por morador, por ano", fmtBRL, false, "porMorador"),
    ],
    explicacao: explicacao(cargo, contas.find(Boolean)),
    fonte: h("p", { class: "quiz-meta" }, `Impostos próprios e obras. ${FONTE}`),
  };
}

/** A carreira toda, mandato por mandato, ou null. `lados` = [{ nome, mandatos: [{ n, p }], contas }]. */
export function carreiraNasReceitas(cargo, lados, receitas) {
  if (!receitas) return null;
  const feitos = lados.map((l) => l.mandatos.map((m) => doMandato(m.p, m.n, l.contas, receitas)));
  if (!feitos.flat().some((r) => r?.anos.length)) return null;
  const contas = lados.map((l) => l.contas).find(Boolean);
  const cartao = (textos, ver) => cartaoNoTempo({ ...textos, pontos: pontosNoTempo(lados, (_, i, j) => {
    const r = feitos[i][j];
    return r?.anos.length ? { ...ver(r), quando: `${r.anos.length > 1 ? "Soma de" : "Só o ano de"} ${lista(r.anos)}.` } : null;
  }) });
  const doEstado = cargo === "governador";
  return [
    h("div", { class: "no-tempo-grade" },
      cartao({ pergunta: `Quanto ${doEstado ? "o estado" : "a cidade"} arrecadou por conta própria?`, medida: "De cada R$ 100 que entraram, quantos vieram de impostos e taxas próprios", fmt: fmtInt }, (r) => ({ valores: [r.proprio], numero: `${deCem(r.proprio)} de cada R$ 100`,
        frase: `${deCem(r.repasse).replace(/^m/, "M")} vieram de repasses, ${doEstado ? "quase todos do governo federal" : "do estado e do governo federal"}. O resto veio de outras fontes.` })),
      cartao({ pergunta: "Quanto virou obra e equipamento?", medida: `Em reais por morador, por ano, a preços de ${contas.ultimo}`, fmt: fmtInt }, (r) => ({ valores: [r.porMorador], numero: `${fmtBRL(r.porMorador)} por morador`,
        frase: `De cada R$ 100 gastos, ${deCem(r.investimento)} ${Math.round(r.investimento) <= 1 ? "virou" : "viraram"} obra, equipamento ou imóvel.` }))),
    avisosDeFalta(lados.flatMap((l, i) => l.mandatos.map((m, j) => [`${l.nome}, ${anosNoGoverno([m])}`, feitos[i][j]]))).map((t) => h("p", { class: "quiz-meta" }, t)),
    detalhes("Como ler estes números?", explicacao(cargo, contas)), h("p", { class: "quiz-meta" }, FONTE)];
}

// ---------- Perfil ----------
/** O mandato mais recente com relatório e, no detalhe, uma linha por mandato; null fora dos estados e das capitais. */
export function blocoReceitas(eleicoes, contas, receitas) {
  if (!contas || !receitas) return null;
  const { cargo } = eleicoes[0];
  const estado = cargo === "governador";
  const mandatos = eleicoes.map((e) => doMandato(e, e.ano, contas, receitas))
    .filter((r) => r?.anos.length).sort((a, b) => b.eleicao - a.eleicao);
  if (!mandatos.length) return null;
  const [r] = mandatos;
  const comum = comumEntreIguais(cargo, r.eleicao, contas, receitas);
  const grupo = estado ? "os estados" : "as capitais";
  const [investe, arrecada] = [comum("investimento"), comum("proprio")];
  const faltas = mandatos.flatMap((x) => x.faltam).sort();
  return bloco("receitas", "De onde veio o dinheiro?", {},
    nota(r.anos.length === 1 ? `Contas de ${r.anos[0]}.` : `Soma de ${lista(r.anos)}.`),
    h("h3", null, "De cada R$ 100 que entraram"),
    barraEmPartes([[estado ? "Impostos e taxas do próprio estado" : "Impostos e taxas da própria cidade", r.proprio],
      [estado ? "Repasses, quase todos do governo federal" : "Repasses do estado e do governo federal", r.repasse], ["Outras fontes", r.resto]], deCem),
    arrecada != null && h("p", null, `O comum entre ${grupo}: ${deCem(arrecada)} de impostos e taxas próprios.`),
    h("h3", null, "Quanto virou obra e equipamento"),
    numeroGrande(fmtBRL(r.porMorador), "por morador, por ano"),
    barraComum("De cada R$ 100 gastos", r.investimento, investe, deCem(r.investimento)),
    investe != null && h("p", null, `O comum entre ${grupo}: ${deCem(investe)}. É o risco preto na barra.`),
    faltas.length > 0 && h("p", null, `Falta o dado de ${lista(faltas)}: o relatório não estava publicado ou não fechava.`),
    mandatos.length > 1 && detalhes("Comparar os mandatos", criarTabela({
      compacta: true, legenda: "De cada R$ 100, em cada mandato",
      colunas: [{ rot: "Anos" }, { rot: "Impostos próprios", num: true }, { rot: "Obras e equipamentos", num: true }],
      linhas: mandatos.map((x) => [lista(x.anos), deCem(x.proprio), deCem(x.investimento)]),
    })),
    detalhes("Como ler estes números?", explicacao(cargo, contas)),
    h("p", { class: "pergunta-fonte" }, FONTE));
}
