// Quanto o governo do estado ou a prefeitura gastou em cada mandato e em quê, dos dados de collector/contas.py.
// Usado no comparador e no perfil de governador e prefeito, como governo.js faz com presidente.
// app.js importa quem importa este arquivo: nada daqui roda antes de uma página abrir.
import { buscarDado } from "./dados.js";
import { h } from "./pautas.js";
import { criarTabela } from "./app.js";
import { fmtBRL, fmtInt, fmtPct } from "./formato.js";
import { anosNoGoverno, pontosNoTempo } from "./carreira.js";
import { jaComecou } from "./eleitos-dados.js";
import { codigoDaCidade } from "./resultados-conta.js";
import { bloco, detalhes, nota } from "./perfil.js";
import { cartaoNoTempo, cartoesPorAssunto, listaDeBarras, medidas, numeroGrande, quantoFoiPara } from "./visual.js";

const guardados = new Map();
function ler(arquivo) {
  if (!guardados.has(arquivo)) guardados.set(arquivo, buscarDado(`data/contas/${arquivo}.json`).then((r) => (r.ok ? r.json() : null)).catch(() => null));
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

const DUVIDOSO = "duvidoso"; // no lugar dos valores do ano: o próprio Tesouro traz outro total para o mesmo ano
/** {ano: valores}, sem os anos que collector/contas.py conferiu e não confirmou. */
function semDuvidosos(chave, contas) {
  const conferidos = Object.entries(contas.conferidos?.[chave] || {}).filter(([, [, , bate]]) => !bate);
  return { ...contas.lugares[chave], ...Object.fromEntries(conferidos.map(([ano]) => [ano, DUVIDOSO])) };
}
const lugarDe = (p, contas) => semDuvidosos(p.cargo === "governador" ? p.uf : codigoDaCidade(p, contas.nomes), contas);

/** Médias por ano e por morador, a preços do último ano, dos anos do mandato que têm contas; `anos` vazio sem nenhum. */
function resumir(lugar, eleicao, contas) {
  const i = Object.fromEntries(contas.campos.map((c, k) => [c, k]));
  const todos = [1, 2, 3, 4].map((k) => eleicao + k).filter((a) => a <= contas.ultimo);
  const anos = todos.filter((a) => Array.isArray(lugar[a]));
  const porMorador = (campo, quais = anos) => {
    const com = quais.filter((a) => lugar[a][i[campo]] != null);
    return com.length ? com.reduce((s, a) => s + (lugar[a][i[campo]] * contas.inflacao[a]) / lugar[a][i.populacao], 0) / com.length : null;
  };
  // Ano sem registro de uma área fica fora da média dela, e a parte do gasto usa só os mesmos anos.
  // Ano sem área nenhuma ganha um aviso só, em ressalvas(); `so` marca a área que falta em outros anos.
  const comAreas = anos.filter((a) => Object.keys(AREAS).some((k) => lugar[a][i[k]] != null));
  const area = (campo) => {
    const com = anos.filter((a) => lugar[a][i[campo]] != null);
    return { valor: porMorador(campo), parte: com.length ? (100 * porMorador(campo)) / porMorador("total", com) : null, so: com.length && com.length < comAreas.length ? com : null };
  };
  const areas = Object.keys(AREAS).map((a) => [a, area(a)]);
  // Área que dobra ou cai à metade de um ano para o outro, e pesa ao menos 10 reais em cada 100: em geral é registro, não gasto novo.
  const parteEm = (a, campo) => (Array.isArray(lugar[a]) && lugar[a][i[campo]] != null ? (100 * lugar[a][i[campo]]) / lugar[a][i.total] : null);
  const saltos = anos.flatMap((a) => Object.keys(AREAS).flatMap((k) => {
    const [x, y] = [parteEm(a - 1, k), parteEm(a, k)];
    return x != null && y != null && Math.abs(x - y) >= 10 && Math.max(x, y) >= 2 * Math.min(x, y) ? [[k, a, x, y]] : [];
  }));
  const noFim = (campo) => {
    const a = i[campo] != null && anos.findLast((x) => lugar[x][i[campo]] != null);
    return a ? { ano: a, valor: lugar[a][i[campo]] } : null;
  };
  const antes = Array.isArray(lugar[eleicao]) && i.divida != null ? lugar[eleicao][i.divida] : null;
  return {
    anos, completo: anos.length === 4,
    duvidosos: todos.filter((a) => lugar[a] === DUVIDOSO), semPublicar: todos.filter((a) => typeof lugar[a] === "string" && lugar[a] !== DUVIDOSO), semBuscar: todos.filter((a) => lugar[a] == null),
    total: porMorador("total"), areas: Object.fromEntries(areas.map(([a, x]) => [a, x.valor])), partes: Object.fromEntries(areas), semAreas: anos.filter((a) => !comAreas.includes(a)), saltos,
    folha: noFim("folha"), divida: noFim("divida"), dividaAntes: antes,
  };
}

/** O mandato de uma pessoa, para os rankings; null antes da posse. */
export const contasDoMandato = (p, contas) => (contas && jaComecou(p.cargo, p.ano) ? resumir(lugarDe(p, contas), p.ano, contas) : null);

const periodo = (anos) => (anos.length === 1 ? String(anos[0]) : anos.at(-1) - anos[0] === anos.length - 1 ? `${anos[0]} a ${anos.at(-1)}` : `${anos.slice(0, -1).join(", ")} e ${anos.at(-1)}`);
const meio = (valores) => {
  const v = valores.filter((x) => x != null).sort((a, b) => a - b);
  return v.length ? (v[(v.length - 1) >> 1] + v[v.length >> 1]) / 2 : null;
};
/** O comum entre os estados no mesmo mandato. Entre cidades não há: o tamanho varia demais e a base ainda se completa. */
function comumDosEstados(cargo, eleicao, contas) {
  if (cargo !== "governador") return () => null;
  const todos = Object.keys(contas.lugares).map((l) => resumir(semDuvidosos(l, contas), eleicao, contas)).filter((r) => r.anos.length);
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
      if (r.duvidosos.length) t.push(`${rotulo}: não usamos as contas de ${periodo(r.duvidosos)}. O valor declarado foge muito do normal, e não há outro relatório oficial que o confirme.`);
      if (r.semAreas.length) t.push(`${rotulo}: as contas de ${periodo(r.semAreas)} saíram sem a divisão por área. O valor de cada área é a média dos outros anos.`);
      for (const [k, a, x, y] of r.saltos) t.push(`${rotulo}: a parte de “${AREAS[k]}” foi de ${fmtPct(x)} do gasto em ${a - 1} para ${fmtPct(y)} em ${a}. Uma mudança desse tamanho pode ser só outra forma de registrar as contas.`);
      if (r.semPublicar.length) t.push(`${rotulo}: as contas de ${periodo(r.semPublicar)} não estavam publicadas no Tesouro Nacional, ou não fechavam, quando buscamos.`);
      if (r.semBuscar.length) t.push(`${rotulo}: ainda não buscamos as contas de ${periodo(r.semBuscar)}. O site completa as cidades aos poucos, das maiores para as menores.`);
      if (!r.duvidosos.length && !r.semPublicar.length && !r.semBuscar.length && !r.anos.length) t.push(`${rotulo}: as contas do primeiro ano deste mandato ainda não saíram.`);
      else if (r.anos.length && r.anos.length < 4 && !r.duvidosos.length && !r.semPublicar.length && !r.semBuscar.length) t.push(`${rotulo}: ${r.anos.length === 1 ? "só há contas" : "a média é"} de ${periodo(r.anos)}, ${r.anos.length === 1 ? "o único ano" : "os anos"} do mandato com contas publicadas até agora.`);
    }
    if (uf === "DF" && r?.anos.length) t.push("O Distrito Federal não tem prefeitos: o governo faz também o que seria das cidades, e por isso gasta mais por morador do que os estados. Parte da segurança, da saúde e da educação de lá é paga direto pelo governo federal (Fundo Constitucional) e pode não aparecer aqui.");
  }
  return [...new Set(t)];
}

const doMandatoInteiro = (cargo) => `São as contas ${cargo === "governador" ? "do governo" : "da prefeitura"} no mandato inteiro. Se a pessoa saiu antes do fim, os anos de quem ficou no lugar também entram.`;
const COMO_LER = "Como ler estes números?";
const explicacao = (cargo, contas) => h("ul", null,
    h("li", null, h("strong", null, "Gastar mais não é nota: "), "não diz se o serviço foi bom. Lugares com mais dinheiro ou com menos gente gastam mais por morador."),
    h("li", null, h("strong", null, "Por morador, por ano: "), `o gasto de cada ano dividido pela população, e a média dos anos do mandato. Os valores estão a preços de ${contas.ultimo}, corrigidos pela inflação (IPCA).`),
    h("li", null, h("strong", null, "O primeiro ano vem planejado: "), "o orçamento dele foi aprovado na gestão anterior."),
    h("li", null, h("strong", null, "Cada governo registra do seu jeito: "), `o mesmo gasto pode aparecer em áreas diferentes. Parte do dinheiro vem ${cargo === "governador" ? "do governo federal" : "do estado e do governo federal"}, e a lei manda aplicar um mínimo em saúde e educação. A pandemia pesou em 2020 e 2021.`),
    cargo === "governador" && h("li", null, h("strong", null, "Salários e dívida: "), "comparados com a receita do estado em um ano. Pela lei, os salários do Executivo podem chegar a 49% da receita, e a dívida, a 200%. Ela já desconta o dinheiro em caixa: quando é negativa, o estado tem mais guardado do que deve. Pode saltar de um ano para outro quando o estado refaz a conta."));
const FONTE = "Fonte: Tesouro Nacional (Siconfi), com as contas que cada governo declara. População usada pelo Tesouro. Inflação: IBGE, pelo Banco Central.";

const parte = (r, area) => {
  const { parte: p, so } = r.partes[area];
  return p == null ? "sem dado" : `${fmtPct(p)} do gasto${so ? `, só ${periodo(so)}` : ""}`;
};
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
  return { titulo: `As contas ${cargo === "governador" ? "do governo" : "da prefeitura"} no mandato`, avisos, linhas, antes: [h("p", { class: "quiz-meta" }, doMandatoInteiro(cargo)), h("details", { class: "notice-banner" }, h("summary", null, COMO_LER), explicacao(cargo, c))], fonte: h("p", { class: "quiz-meta" }, FONTE) };
}

/** A carreira toda de quem governa, mandato por mandato: { titulo, conteudo }, ou null. `lados` = [{ nome, mandatos: [{ n, p }], contas }]. */
export function carreiraNasContas(cargo, lados) {
  const c = lados.map((l) => l.contas).find(Boolean);
  if (!c) return null;
  const feitos = lados.map((l) => l.mandatos.map((m) => (l.contas ? resumir(lugarDe(m.p, l.contas), m.n, l.contas) : null)));
  const antigo = (m) => m.n + 4 < PRIMEIRO[cargo];
  const avisos = [lados.some((l) => l.mandatos.some(antigo)) && `O site só tem as contas de ${PRIMEIRO[cargo]} em diante: os mandatos de antes ficam sem dado.`,
    ...ressalvas(cargo, lados.flatMap((l, i) => l.mandatos.map((m, j) => ({ rotulo: `${l.nome}, ${anosNoGoverno([m])}`, eleicao: m.n, r: feitos[i][j], uf: m.p.uf, antigo: antigo(m) }))).filter((q) => !q.antigo))]
    .filter(Boolean).map((t) => h("p", { class: "quiz-meta" }, t));
  const titulo = `As contas ${cargo === "governador" ? "do governo" : "da prefeitura"} em cada mandato`;
  if (!feitos.flat().some((r) => r?.anos.length)) return { titulo, conteudo: avisos };
  const cartao = (textos, ver) => cartaoNoTempo({ ...textos, pontos: pontosNoTempo(lados, (_, i, j) => {
    const r = feitos[i][j];
    return r?.anos.length ? ver(r) : null;
  }) });
  const quando = (r, anos = r.anos) => `${anos.length > 1 ? "Média de" : "Só o ano de"} ${periodo(anos)}.`;
  const porMorador = `Em reais por morador, por ano, a preços de ${c.ultimo}`;
  const noFimDe = (r) => `no fim de ${r.divida.ano}`;
  const sobreADivida = (v) => (v < 0 ? `tinha R$ ${fmtInt(-v)} guardados além do que devia` : `devia R$ ${fmtInt(v)}`);
  const doEstado = cargo === "governador";
  const cartoes = [
    cartao({ pergunta: `Quanto ${doEstado ? "o governo" : "a prefeitura"} gastou?`, medida: porMorador, fmt: fmtInt }, (r) => r.total != null && { valores: [r.total], numero: `${reais(r.total)} por morador`,
      frase: `É o gasto de um ano. Por dia, dá cerca de ${reais(r.total / 365)} para cada morador.`, quando: quando(r) }),
    doEstado && cartao({ pergunta: "Quanto da receita foi para salários?", medida: "Salários do Executivo, em relação ao que o estado recebe em um ano", fmt: fmtInt }, (r) => r.folha && { valores: [r.folha.valor], numero: fmtPct(r.folha.valor),
      frase: `De cada R$ 100 da receita, cerca de R$ ${fmtInt(r.folha.valor)} pagaram salários. O limite da lei é R$ 49.`, quando: `No fim de ${r.folha.ano}.` }),
    doEstado && cartao({ pergunta: "A dívida do estado caiu ou subiu?", medida: "Em relação ao que o estado recebe em um ano", fmt: fmtInt, legenda: "Em cada mandato, a coluna clara é antes da posse. A escura é a última conta do mandato. Abaixo da linha, o estado tem mais guardado do que deve." },
      (r) => r.divida && { valores: r.dividaAntes != null ? [r.dividaAntes, r.divida.valor] : [r.divida.valor], numero: r.dividaAntes != null ? `de ${fmtPct(r.dividaAntes)} para ${fmtPct(r.divida.valor)}` : fmtPct(r.divida.valor),
        frase: `Para cada R$ 100 que recebe em um ano, o estado ${r.dividaAntes != null ? `${sobreADivida(r.dividaAntes)} antes da posse. ${noFimDe(r).replace("no", "No")}, ${sobreADivida(r.divida.valor)}.` : `${sobreADivida(r.divida.valor)} ${noFimDe(r)}.`}`,
        quando: r.dividaAntes != null ? `Compara antes da posse com o fim de ${r.divida.ano}.` : `No fim de ${r.divida.ano}.` }),
  ].filter(Boolean);
  return { titulo, conteudo: [
    nota(`Toque num mandato para ver o que o número quer dizer. ${doMandatoInteiro(cargo)}`),
    h("div", { class: "no-tempo-grade" }, cartoes),
    h("h3", { class: "por-assunto-titulo" }, "Em que o dinheiro foi gasto?"),
    cartoesPorAssunto(DO_CARGO[cargo].map((a) => [AREAS[a], cartao({ pergunta: quantoFoiPara(AREAS[a]), medida: porMorador, fmt: fmtInt }, (r) => {
      const v = r.areas[a];
      const { parte: de100, so } = r.partes[a];
      return v != null && { valores: [v], numero: `${reais(v)} por morador`, frase: de100 ? `De cada R$ 100 gastos, ${de100 < 1 ? "menos de R$ 1 foi" : `cerca de R$ ${fmtInt(de100)} ${Math.round(de100) === 1 ? "foi" : "foram"}`} para esta área.` : "", quando: quando(r, so || r.anos.filter((x) => !r.semAreas.includes(x))) };
    })])),
    avisos, detalhes(COMO_LER, explicacao(cargo, c)), h("p", { class: "quiz-meta" }, FONTE)] };
}

// ---------- Perfil ----------
/** O mandato mais recente com contas à vista e, no detalhe, uma coluna por mandato; null quando não há contas de nenhum. */
export function blocoContas(eleicoes, contas) {
  if (!contas) return null;
  const { cargo } = eleicoes[0];
  const quem = eleicoes.filter((e) => jaComecou(cargo, e.ano) && e.ano + 4 >= PRIMEIRO[cargo])
    .map((e) => ({ rotulo: `Mandato de ${e.ano + 1} a ${e.ano + 4}`, eleicao: e.ano, uf: e.uf, r: resumir(lugarDe(e, contas), e.ano, contas) })).sort((a, b) => a.eleicao - b.eleicao);
  if (!quem.length) return null;
  const com = quem.filter((q) => q.r.anos.length);
  const avisos = ressalvas(cargo, quem).map((t) => h("p", null, t));
  const titulo = `Quanto ${governoDe(cargo, eleicoes[0].uf)} gastou?`;
  if (!com.length) return bloco("gastos", titulo, {}, avisos, h("p", { class: "pergunta-fonte" }, FONTE));
  const comNota = (valor, texto) => h("span", null, h("strong", null, valor), texto && " ", texto && h("span", { class: "celula-nota" }, `(${texto})`));
  const celulas = (valor, fmt, extra) => com.map(({ r }) => (valor(r) == null ? "sem dado" : comNota(fmt(valor(r)), extra?.(r))));
  const linhas = [
    ["Total", ...celulas((r) => r.total, reais)],
    ...DO_CARGO[cargo].filter((a) => com.some(({ r }) => r.areas[a] != null)).map((a) => [AREAS[a], ...celulas((r) => r.areas[a], reais, (r) => parte(r, a))]),
  ];
  const limites = cargo === "governador" && [
    ["Salários do Executivo", ...celulas((r) => r.folha?.valor, fmtPct, (r) => `fim de ${r.folha.ano}`)],
    ["Dívida do estado", ...celulas((r) => r.divida?.valor, fmtPct, (r) => `fim de ${r.divida.ano}${r.dividaAntes != null ? `, era ${fmtPct(r.dividaAntes)} antes da posse` : ""}`)],
  ];
  const colunas = [{ rot: "Área" }, ...com.map(({ r }) => ({ rot: `Média de ${periodo(r.anos)}`.replace(/^Média de (\d{4})$/, "$1") }))];
  const { r } = com.at(-1);
  const comum = comumDosEstados(cargo, com.at(-1).eleicao, contas)((x) => x.total);
  const areas = DO_CARGO[cargo].filter((a) => r.areas[a] != null).sort((a, b) => r.areas[b] - r.areas[a]);
  return bloco("gastos", titulo, {},
    nota(r.anos.length === 1 ? `Contas de ${r.anos[0]}.` : `Média por ano, de ${periodo(r.anos)}.`),
    numeroGrande(reais(r.total), "por morador"),
    comum != null && h("p", null, `O comum entre os estados: ${reais(comum)}.`),
    h("h3", null, "De cada R$ 100, para onde foram"),
    listaDeBarras(areas.map((a) => [r.partes[a].so ? `${AREAS[a]} (só ${periodo(r.partes[a].so)})` : AREAS[a], r.partes[a].parte, r.partes[a].parte < 0.5 ? "menos de R$ 1" : `R$ ${Math.round(r.partes[a].parte)}`])),
    nota("O resto vai para áreas menores, para a administração e para a dívida. Gastar mais não quer dizer serviço melhor."),
    limites && (r.folha || r.divida) && h("h3", null, "Salários e dívida, perto do que o estado recebe em um ano"),
    limites && (r.folha || r.divida) && medidas([
      r.folha && ["Salários do Executivo", fmtPct(r.folha.valor), `fim de ${r.folha.ano}`, "A lei permite até 49%"],
      r.divida && ["Dívida do estado", r.dividaAntes != null ? `de ${fmtPct(r.dividaAntes)} para ${fmtPct(r.divida.valor)}` : fmtPct(r.divida.valor), r.dividaAntes != null ? `antes da posse e fim de ${r.divida.ano}` : `fim de ${r.divida.ano}`, "A lei permite até 200%"],
    ].filter(Boolean)),
    avisos,
    detalhes("Ver os valores por morador", h("p", null, doMandatoInteiro(cargo)),
      criarTabela({ legenda: `Gasto por morador, por ano, a preços de ${contas.ultimo}`, colunas, linhas }),
      limites && criarTabela({ legenda: "Salários e dívida, em relação à receita do estado em um ano", colunas: [{ rot: "Medida" }, ...colunas.slice(1)], linhas: limites })),
    detalhes(COMO_LER, explicacao(cargo, contas)), h("p", { class: "pergunta-fonte" }, FONTE));
}
