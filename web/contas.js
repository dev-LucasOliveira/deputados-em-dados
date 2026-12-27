// Quanto o governo do estado ou a prefeitura gastou em cada mandato e em quê, dos dados de collector/contas.py.
// Usado no comparador e no perfil de governador e prefeito, como governo.js faz com presidente.
// app.js importa quem importa este arquivo: nada daqui roda antes de uma página abrir.
import { h } from "./pautas.js";
import { criarTabela, norm } from "./app.js";
import { fmtBRL, fmtPct } from "./formato.js";
import { jaComecou } from "./eleitos-dados.js";

const guardados = new Map();
function ler(arquivo) {
  if (!guardados.has(arquivo)) guardados.set(arquivo, fetch(`data/contas/${arquivo}.json`).then((r) => (r.ok ? r.json() : null)).catch(() => null));
  return guardados.get(arquivo);
}

export const temContas = (cargo) => cargo === "governador" || cargo === "prefeito";
/** As contas do cargo no estado; null quando o cargo não as tem ou o arquivo não abre. */
export async function lerContas(cargo, uf) {
  if (!temContas(cargo) || !uf) return null;
  const [meta, dado] = await Promise.all([ler("meta"), ler(cargo === "governador" ? "estados" : uf)]);
  return meta && dado && { ...meta, ...dado };
}

// ---------- Conta de um mandato ----------
const AREAS = {
  saude: "Saúde", educacao: "Educação", seguranca: "Segurança", transporte: "Transporte", urbanismo: "Ruas, praças, limpeza e iluminação",
  assistencia: "Assistência social", saneamento: "Água e esgoto", previdencia: "Aposentadorias dos servidores",
};
const DO_CARGO = {
  governador: ["educacao", "saude", "seguranca", "transporte", "assistencia", "saneamento", "previdencia"],
  prefeito: ["educacao", "saude", "urbanismo", "transporte", "assistencia", "saneamento", "seguranca", "previdencia"],
};
const PRIMEIRO = { governador: 2015, prefeito: 2017 }; // primeiro ano que o coletor busca

/** Código da cidade no IBGE, pelo nome que ela tem no TSE. */
export const codigoDaCidade = (p, contas) => contas?.nomes?.[Object.keys(contas.nomes).find((n) => norm(n) === norm(p.municipio))];
const lugarDe = (p, contas) => contas.lugares[p.cargo === "governador" ? p.uf : codigoDaCidade(p, contas)] || {};

/** Médias por ano e por morador, a preços do último ano, dos anos do mandato que têm contas; `anos` vazio sem nenhum. */
function resumir(lugar, eleicao, contas) {
  const i = Object.fromEntries(contas.campos.map((c, k) => [c, k]));
  const todos = [1, 2, 3, 4].map((k) => eleicao + k).filter((a) => a <= contas.ultimo);
  const anos = todos.filter((a) => Array.isArray(lugar[a]));
  const porMorador = (campo) => {
    if (!anos.some((a) => lugar[a][i[campo]] != null)) return null;
    return anos.reduce((s, a) => s + ((lugar[a][i[campo]] || 0) * contas.inflacao[a]) / lugar[a][i.populacao], 0) / anos.length;
  };
  const noFim = (campo) => {
    const a = i[campo] != null && anos.findLast((x) => lugar[x][i[campo]] != null);
    return a ? { ano: a, valor: lugar[a][i[campo]] } : null;
  };
  const antes = Array.isArray(lugar[eleicao]) && i.divida != null ? lugar[eleicao][i.divida] : null;
  return {
    anos, completo: anos.length === 4,
    semPublicar: todos.filter((a) => typeof lugar[a] === "string"), semBuscar: todos.filter((a) => lugar[a] == null),
    total: porMorador("total"), areas: Object.fromEntries(Object.keys(AREAS).map((a) => [a, porMorador(a)])),
    folha: noFim("folha"), divida: noFim("divida"), dividaAntes: antes,
  };
}

const periodo = (anos) => (anos.length === 1 ? String(anos[0]) : anos.at(-1) - anos[0] === anos.length - 1 ? `${anos[0]} a ${anos.at(-1)}` : `${anos.slice(0, -1).join(", ")} e ${anos.at(-1)}`);
const meio = (valores) => {
  const v = valores.filter((x) => x != null).sort((a, b) => a - b);
  return v.length ? (v[(v.length - 1) >> 1] + v[v.length >> 1]) / 2 : null;
};
/** O comum entre os estados no mesmo mandato. Entre cidades não há: o tamanho varia demais e a base ainda se completa. */
function comumDosEstados(cargo, eleicao, contas) {
  if (cargo !== "governador") return () => null;
  const todos = Object.values(contas.lugares).map((l) => resumir(l, eleicao, contas)).filter((r) => r.anos.length);
  return (valor) => (todos.length > 20 ? meio(todos.map(valor)) : null);
}

// ---------- Textos ----------
const governoDe = (cargo, uf) => (cargo !== "governador" ? "a prefeitura" : uf === "DF" ? "o governo do Distrito Federal" : "o governo do estado");
function ressalvas(cargo, quem) {
  const t = [];
  for (const { rotulo, eleicao, r, uf } of quem) {
    if (!jaComecou(cargo, eleicao)) t.push(`${rotulo}: o mandato começa em janeiro de ${eleicao + 1}, então só há dados da eleição.`);
    else if (eleicao + 4 < PRIMEIRO[cargo]) t.push(`${rotulo}: o site só tem as contas de ${PRIMEIRO[cargo]} em diante.`);
    else if (r) {
      if (r.semPublicar.length) t.push(`${rotulo}: as contas de ${periodo(r.semPublicar)} não estavam publicadas no Tesouro Nacional, ou não fechavam, quando buscamos.`);
      if (r.semBuscar.length) t.push(`${rotulo}: ainda não buscamos as contas de ${periodo(r.semBuscar)}. O site completa as cidades aos poucos, das maiores para as menores.`);
      if (!r.semPublicar.length && !r.semBuscar.length && !r.anos.length) t.push(`${rotulo}: as contas do primeiro ano deste mandato ainda não saíram.`);
      else if (r.anos.length && r.anos.length < 4 && !r.semPublicar.length && !r.semBuscar.length) t.push(`${rotulo}: ${r.anos.length === 1 ? "só há contas" : "a média é"} de ${periodo(r.anos)}, ${r.anos.length === 1 ? "o único ano" : "os anos"} do mandato com contas publicadas até agora.`);
    }
    if (uf === "DF" && r?.anos.length) t.push("O Distrito Federal não tem prefeitos: o governo faz também o que seria das cidades, e por isso gasta mais por morador do que os estados. Parte da segurança, da saúde e da educação de lá é paga direto pelo governo federal (Fundo Constitucional) e pode não aparecer aqui.");
  }
  return [...new Set(t)];
}

const mandatoInteiro = (cargo) => h("p", { class: "quiz-meta" }, `São as contas ${cargo === "governador" ? "do governo" : "da prefeitura"} no mandato inteiro. Se a pessoa saiu antes do fim, os anos de quem ficou no lugar também entram.`);
const comoLer = (cargo, contas) => h("details", { class: "notice-banner" }, h("summary", null, "Como ler estes números?"),
  h("ul", null,
    h("li", null, h("strong", null, "Gastar mais não é nota: "), "não diz se o serviço foi bom. Lugares com mais dinheiro ou com menos gente gastam mais por morador."),
    h("li", null, h("strong", null, "Por morador, por ano: "), `o gasto de cada ano dividido pela população, e a média dos anos do mandato. Os valores estão a preços de ${contas.ultimo}, corrigidos pela inflação (IPCA).`),
    h("li", null, h("strong", null, "O primeiro ano vem planejado: "), "o orçamento dele foi aprovado na gestão anterior."),
    h("li", null, h("strong", null, "Cada governo registra do seu jeito: "), `o mesmo gasto pode aparecer em áreas diferentes. Parte do dinheiro vem ${cargo === "governador" ? "do governo federal" : "do estado e do governo federal"}, e a lei manda aplicar um mínimo em saúde e educação. A pandemia pesou em 2020 e 2021.`),
    cargo === "governador" && h("li", null, h("strong", null, "Salários e dívida: "), "comparados com a receita do estado em um ano. Pela lei, os salários do Executivo podem chegar a 49% da receita, e a dívida, a 200%. Ela já desconta o dinheiro em caixa: quando é negativa, o estado tem mais guardado do que deve. Pode saltar de um ano para outro quando o estado refaz a conta.")));
const FONTE = "Fonte: Tesouro Nacional (Siconfi), com as contas que cada governo declara. População usada pelo Tesouro. Inflação: IBGE, pelo Banco Central.";

const parte = (r, area) => (r.total && r.areas[area] != null ? `${fmtPct((100 * r.areas[area]) / r.total)} do gasto` : "sem dado");
const reais = (v) => fmtBRL(v);

// ---------- Comparador ----------
/** O mesmo formato de compararGovernos (governo.js); null quando o cargo não tem contas. `contas` tem as de cada lado. */
export function compararContas(cargo, lados, rotulos, contas) {
  if (!contas.some(Boolean)) return null;
  const rs = lados.map((l, i) => (contas[i] && jaComecou(cargo, l.n) ? resumir(lugarDe(l.p, contas[i]), l.n, contas[i]) : null));
  const avisos = ressalvas(cargo, lados.map((l, i) => ({ rotulo: rotulos[i], eleicao: l.n, r: rs[i], uf: l.p.uf })));
  if (!rs.some((r) => r?.anos.length)) return { avisos, linhas: [] };
  const comuns = lados.map((l, i) => (rs[i]?.anos.length ? comumDosEstados(cargo, l.n, contas[i]) : () => null));
  const linha = (rot, fmt, pct, valor, nota) => [rot, fmt, pct, rs.map((r) => (r ? valor(r) : null)), comuns.map((c) => c(valor)), nota && rs.map((r) => (r?.anos.length ? nota(r) : "sem dado")).join(" e ")];
  const linhas = [
    linha("Gasto total por morador, por ano", reais, false, (r) => r.total),
    ...DO_CARGO[cargo].map((a) => linha(`${AREAS[a]}, por morador, por ano`, reais, false, (r) => r.areas[a], (r) => parte(r, a))),
    ...(cargo === "governador" ? [
      linha("Salários do Executivo, em relação à receita", fmtPct, true, (r) => r.folha?.valor, (r) => (r.folha ? `fim de ${r.folha.ano}` : "sem dado")),
      linha("Dívida do estado, em relação à receita", fmtPct, true, (r) => r.divida?.valor,
        (r) => (r.divida ? `fim de ${r.divida.ano}${r.dividaAntes != null ? `, era ${fmtPct(r.dividaAntes)} antes da posse` : ""}` : "sem dado")),
    ] : []),
  ].filter(([, , , valores]) => valores.some((v) => v != null));
  const c = contas.find(Boolean);
  return { titulo: `As contas ${cargo === "governador" ? "do governo" : "da prefeitura"} no mandato`, avisos, linhas, antes: [mandatoInteiro(cargo), comoLer(cargo, c)], fonte: h("p", { class: "quiz-meta" }, FONTE) };
}

// ---------- Perfil ----------
/** Uma coluna por mandato da pessoa no cargo; null quando não há contas de nenhum. */
export function blocoContas(eleicoes, contas) {
  if (!contas) return null;
  const { cargo } = eleicoes[0];
  const quem = eleicoes.filter((e) => jaComecou(cargo, e.ano) && e.ano + 4 >= PRIMEIRO[cargo])
    .map((e) => ({ rotulo: `Mandato de ${e.ano + 1} a ${e.ano + 5}`, eleicao: e.ano, uf: e.uf, r: resumir(lugarDe(e, contas), e.ano, contas) })).sort((a, b) => a.eleicao - b.eleicao);
  if (!quem.length) return null;
  const com = quem.filter((q) => q.r.anos.length);
  const avisos = ressalvas(cargo, quem).map((t) => h("p", null, t));
  const titulo = h("h2", null, `Quanto ${governoDe(cargo, eleicoes[0].uf)} gastou?`);
  if (!com.length) return h("section", { class: "pergunta" }, titulo, avisos, h("p", { class: "pergunta-fonte" }, FONTE));
  const nota = (valor, texto) => h("span", null, h("strong", null, valor), texto && " ", texto && h("span", { class: "celula-nota" }, `(${texto})`));
  const celulas = (valor, fmt, extra) => com.map(({ r }) => (valor(r) == null ? "sem dado" : nota(fmt(valor(r)), extra?.(r))));
  const linhas = [
    ["Total", ...celulas((r) => r.total, reais)],
    ...DO_CARGO[cargo].filter((a) => com.some(({ r }) => r.areas[a] != null)).map((a) => [AREAS[a], ...celulas((r) => r.areas[a], reais, (r) => parte(r, a))]),
  ];
  const limites = cargo === "governador" && [
    ["Salários do Executivo", ...celulas((r) => r.folha?.valor, fmtPct, (r) => `fim de ${r.folha.ano}`)],
    ["Dívida do estado", ...celulas((r) => r.divida?.valor, fmtPct, (r) => `fim de ${r.divida.ano}${r.dividaAntes != null ? `, era ${fmtPct(r.dividaAntes)} antes da posse` : ""}`)],
  ];
  const colunas = [{ rot: "Área" }, ...com.map(({ r }) => ({ rot: `Média de ${periodo(r.anos)}`.replace(/^Média de (\d{4})$/, "$1") }))];
  return h("section", { class: "pergunta pergunta-larga" }, titulo,
    h("p", { class: "pergunta-resposta" }, `${reais(com.at(-1).r.total)} por morador${com.at(-1).r.anos.length === 1 ? ` em ${com.at(-1).r.anos[0]}` : `, por ano, na média de ${periodo(com.at(-1).r.anos)}`}.`),
    mandatoInteiro(cargo),
    criarTabela({ legenda: `Gasto por morador, por ano, a preços de ${contas.ultimo}`, colunas, linhas }),
    limites && criarTabela({ legenda: "Salários e dívida, em relação à receita do estado em um ano", colunas: [{ rot: "Medida" }, ...colunas.slice(1)], linhas: limites }),
    avisos, comoLer(cargo, contas), h("p", { class: "pergunta-fonte" }, FONTE));
}
