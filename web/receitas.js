// De onde veio o dinheiro do estado ou da capital em cada mandato e quanto virou obra e equipamento.
// Dados de collector/receitas.py. Só no perfil de governador e de prefeito de capital; as outras cidades não têm.
// app.js importa quem importa este arquivo: nada daqui roda antes de uma página abrir.
import { h } from "./pautas.js";
import { criarTabela } from "./app.js";
import { fmtBRL } from "./formato.js";
import { temContas } from "./contas.js";
import { jaComecou } from "./eleitos-dados.js";
import { codigoDaCidade } from "./resultados-conta.js";
import { bloco, detalhes, nota } from "./perfil.js";
import { barraComum, barraEmPartes, numeroGrande } from "./visual.js";

let guardado;
export const lerReceitas = (cargo) => (temContas(cargo) ? (guardado ||= fetch("data/contas/receitas.json").then((r) => (r.ok ? r.json() : null)).catch(() => null)) : null);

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

/** O mandato mais recente com relatório e, no detalhe, uma linha por mandato; null fora dos estados e das capitais. */
export function blocoReceitas(eleicoes, contas, receitas) {
  if (!contas || !receitas) return null;
  const { cargo, uf } = eleicoes[0];
  const estado = cargo === "governador";
  const codigo = estado ? uf : codigoDaCidade(eleicoes[0], contas.nomes);
  const lugar = receitas.lugares[codigo];
  if (!lugar) return null;
  // Ano que contas.js não usa, porque o total não se confirma, também não entra aqui.
  const recusadosDe = (l) => (a) => contas.conferidos?.[l]?.[a]?.[2] === false;
  const mandatos = eleicoes.filter((e) => jaComecou(cargo, e.ano)).map((e) => resumir(lugar, recusadosDe(codigo), e.ano, receitas.campos, contas))
    .filter((r) => r.anos.length).sort((a, b) => b.eleicao - a.eleicao);
  if (!mandatos.length) return null;
  const [r] = mandatos;
  // Entre os 27 estados ou entre as 26 capitais, no mesmo mandato.
  const iguais = Object.entries(receitas.lugares).filter(([l]) => (l.length === 2) === estado)
    .map(([l, x]) => resumir(x, recusadosDe(l), r.eleicao, receitas.campos, contas)).filter((x) => x.anos.length);
  const comum = (campo) => meio(iguais.map((x) => x[campo]));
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
    detalhes("Como ler estes números?", h("ul", null,
      h("li", null, "Investimento é obra, equipamento e compra de imóvel. Salário, remédio e conta de luz não entram."),
      h("li", null, "Investir mais não é nota: depende do dinheiro que há, e uma obra pode ter sido contratada antes."),
      h("li", null, `Lugares mais pobres arrecadam menos e dependem mais de repasses. ${estado ? "Já tiramos o que o estado é obrigado a passar às cidades e à educação básica (Fundeb)." : "Já tiramos o que a cidade é obrigada a passar à educação básica (Fundeb)."}`),
      h("li", null, "Empréstimos ficam de fora do dinheiro que entrou."),
      h("li", null, `Os valores estão a preços de ${contas.ultimo}, corrigidos pela inflação (IPCA). Se a pessoa saiu antes do fim, os anos de quem ficou no lugar também entram.`))),
    h("p", { class: "pergunta-fonte" }, FONTE));
}
