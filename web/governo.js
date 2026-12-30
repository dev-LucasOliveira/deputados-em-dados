// O que cada presidente eleito fez no cargo e a economia do período, dos dados de collector/presidentes.py.
// Usado no comparador e no perfil. app.js importa quem importa este arquivo: nada daqui roda antes de uma página abrir.
import { buscarDado } from "./dados.js";
import { h } from "./pautas.js";
import { criarTabela, fmtData } from "./app.js";
import { fmtDec, fmtInt, fmtPct } from "./formato.js";
import { jaComecou } from "./eleitos-dados.js";
import { bloco, detalhes, nota } from "./perfil.js";
import { anosNoGoverno, somarAtos, pontosNoTempo } from "./carreira.js";
import { barraComum, cartaoNoTempo, folhas, medidas, numeroGrande } from "./visual.js";

let guardado;
/** { ano da eleição: {inicio, ate, dias, mps, projetos, vetos, economia} }; vazio se o arquivo não abrir. */
export function lerGovernos() {
  guardado ||= buscarDado("data/presidentes.json").then((r) => (r.ok ? r.json() : null)).then((x) => x?.mandatos || {}).catch(() => ({}));
  return guardado;
}

const parte = (x, total) => (x == null || !total ? null : (100 * x) / total);
const MPS_VOTADAS = (g) => g.mps && g.mps.editadas - g.mps.analise;

// [rótulo, quantidade, total de que ela é parte]
const ATOS = [
  ["Medidas provisórias que editou", (g) => g.mps?.editadas],
  ["Medidas provisórias que o Congresso aprovou", (g) => g.mps?.aprovadas, MPS_VOTADAS],
  ["Projetos que enviou à Câmara", (g) => g.projetos.enviados],
  ["Projetos enviados que viraram lei", (g) => g.projetos.leis, (g) => g.projetos.enviados],
  ["Projetos do Congresso que vetou", (g) => g.vetos?.feitos],
  ["Vetos que o Congresso derrubou", (g) => g.vetos?.derrubados, (g) => g.vetos?.decididos],
];

const emAndamento = (g) => g.ate < g.fim;
const anosDe = (g) => `${g.inicio.slice(0, 4)} a ${emAndamento(g) ? "hoje" : g.fim.slice(0, 4)}`;

/** Avisos do que muda a leitura dos números, só os que valem para os mandatos em tela: `gerais`, do mandato todo, e `atos`, de leis e vetos. `quem` = [[nome, eleição, governo]]. */
function ressalvas(quem) {
  const gerais = [];
  const t = [];
  for (const [nome, ano, g] of quem) {
    if (ano === 2014) gerais.push(`${nome} foi afastada em 12 de maio de 2016 e ficou ${fmtInt(g.dias)} dias no cargo neste mandato. O que o governo Temer fez depois não entra.`);
    if (emAndamento(g)) {
      const espera = [g.mps.analise && `${fmtInt(g.mps.analise)} medidas provisórias`, g.vetos.feitos > g.vetos.decididos && `${fmtInt(g.vetos.feitos - g.vetos.decididos)} vetos`].filter(Boolean);
      gerais.push(`O mandato da eleição de ${ano} ainda não terminou: os números vão, no máximo, até ${fmtData(g.ate)}.`);
      if (espera.length) t.push(`Do mandato da eleição de ${ano}, ainda sem decisão do Congresso: ${espera.join(" e ")}, que ficam fora das porcentagens.`);
    }
  }
  if (quem.some(([, , g]) => !g.mps)) t.push("Medidas provisórias e vetos só aparecem da eleição de 2002 em diante. Até 2001 a mesma medida era editada de novo todo mês, o que infla a conta, e os vetos dos anos 1990 quase não estão nos dados do Senado.");
  if (quem.some(([, , g]) => g.vetos && g.vetos.decididos == null)) t.push("Até 2013 o Congresso passava anos sem votar os vetos. Por isso a parte derrubada só aparece da eleição de 2014 em diante.");
  if (quem.length > 1) t.push("Projetos levam anos para virar lei: os mandatos mais antigos tiveram mais tempo.");
  return { gerais, atos: t };
}

const O_QUE_E = "O que é cada coisa?";
const significados = () => h("ul", null,
    h("li", null, h("strong", null, "Medida provisória: "), "vale como lei assim que o presidente assina. Se o Congresso não aprovar em cerca de quatro meses, perde a validade. Às vezes o conteúdo vira lei por outro projeto, e isso não aparece aqui."),
    h("li", null, h("strong", null, "Projeto: "), "proposta de lei ou de mudança na Constituição que o governo manda para a Câmara votar. Os projetos do orçamento não entram na conta."),
    h("li", null, h("strong", null, "Veto: "), "quando o presidente recusa, inteiro ou em parte, um projeto que o Congresso aprovou. O Congresso pode derrubar o veto. Contamos como derrubado também o que caiu só em parte."));
const oQueSignifica = () => h("details", { class: "notice-banner" }, h("summary", null, O_QUE_E), significados());

const FONTE_ATOS = "Fontes: Senado Federal (medidas provisórias e vetos) e Câmara dos Deputados (projetos). Fazer mais ou menos não é nota: depende do Congresso e do momento do país.";

// ---------- Economia ----------
const MESES = ["jan.", "fev.", "mar.", "abr.", "maio", "jun.", "jul.", "ago.", "set.", "out.", "nov.", "dez."];
const mes = (t) => `${MESES[Number(t.slice(5)) - 1]} de ${t.slice(0, 4)}`;
const SEM = "sem dado";
const uma = (v) => v.toLocaleString("pt-BR", { minimumFractionDigits: 1, maximumFractionDigits: 1 });
const pct1 = (v) => `${uma(v)}%`;
const celula = (valor, quando) => h("span", null, h("strong", null, valor), " ", h("span", { class: "celula-nota" }, `(${quando})`));
const trajeto = (x) => x && [`de ${pct1(x[0][0])} para ${pct1(x[1][0])}`, `${mes(x[0][1])} a ${mes(x[1][1])}`];
// [rótulo, (economia) => [valor, quando]]
const ECONOMIA = [
  ["Inflação, média por ano", (e) => e?.inflacao && [pct1(e.inflacao.ano), `até ${mes(e.inflacao.ate)}`]],
  ["Crescimento da economia (PIB), média por ano", (e) => e?.pib && [pct1(e.pib.ano), e.pib.anos[0] === e.pib.anos[1] ? `só ${e.pib.anos[0]}` : `${e.pib.anos[0]} a ${e.pib.anos[1]}`]],
  ["Desemprego", (e) => trajeto(e?.desemprego)],
  ["Dívida pública, em relação ao PIB", (e) => trajeto(e?.divida)],
];
const dinheiro = (v) => `R$ ${v.toLocaleString("pt-BR", { minimumFractionDigits: Number.isInteger(v) ? 0 : 2, maximumFractionDigits: 2 })}`;
const antesEDepois = (x, frase) => x && { valores: x.map(([v]) => v), numero: `de ${pct1(x[0][0])} para ${pct1(x[1][0])}`, frase: frase(...x.map(([v]) => Math.round(v))), quando: `De ${mes(x[0][1])} a ${mes(x[1][1])}.` };
const LEGENDA = "Em cada mandato, a coluna clara é o mês antes da posse. A escura é o último mês publicado no cargo.";
/** As mesmas medidas de ECONOMIA, cada uma com a pergunta que responde e uma frase que traduz o número. */
const PERGUNTAS = [
  { pergunta: "Quanto os preços subiram?", medida: "Inflação, média por ano", ver: ({ inflacao: x }) => x && { valores: [x.ano], numero: `${pct1(x.ano)} por ano`, quando: `Média do mandato, até ${mes(x.ate)}.`,
    frase: `Uma compra de R$ 100 ficou, em média, ${dinheiro(Math.abs(x.ano))} mais ${x.ano < 0 ? "barata" : "cara"} a cada ano.` } },
  { pergunta: "Quanto a economia cresceu?", medida: "Produção do país (PIB), média por ano", ver: ({ pib: x }) => x && { valores: [x.ano], numero: `${pct1(x.ano)} por ano`, quando: x.anos[0] === x.anos[1] ? `Só o ano de ${x.anos[0]}.` : `Média de ${x.anos[0]} a ${x.anos[1]}, sem contar a inflação.`,
    frase: `Para cada R$ 100 produzidos num ano, o país produziu ${dinheiro(Math.abs(x.ano))} a ${x.ano < 0 ? "menos" : "mais"} no ano seguinte.` } },
  { pergunta: "O desemprego caiu ou subiu?", medida: "Parte de quem trabalha ou procura trabalho", legenda: LEGENDA, ver: (e) => antesEDepois(e.desemprego, (a, d) => `De cada 100 pessoas que trabalham ou procuram trabalho, cerca de ${a} estavam sem emprego antes da posse. No fim do período, ${a === d ? "também" : "eram"} ${d}.`) },
  { pergunta: "A dívida do governo caiu ou subiu?", medida: "Dívida pública, em relação ao que o país produz em um ano (PIB)", legenda: LEGENDA, ver: (e) => antesEDepois(e.divida, (a, d) => `Para cada R$ 100 que o país produz em um ano, o governo devia cerca de R$ ${a} antes da posse. No fim do período, ${a === d ? "também " : ""}R$ ${d}.`) },
];
export const DEPENDE = "Estes números não dependem só do presidente. Pandemia, crises, preços de fora, Congresso, Banco Central e o governo anterior também pesam.";
const FONTE_ECONOMIA = "Fontes: IBGE e Banco Central. Desemprego e dívida: do mês antes da posse ao último mês publicado no cargo. O desemprego nesta medida existe desde 2012, e a dívida, desde o fim de 2006.";
const tabelaDaEconomia = (colunas, governos) => criarTabela({ legenda: "A economia durante o mandato",
  colunas: [{ rot: "Medida" }, ...colunas.map((rot) => ({ rot }))],
  linhas: ECONOMIA.map(([rot, ver]) => [rot, ...governos.map((g) => { const x = ver(g.economia); return x ? celula(...x) : SEM; })]) });
/** Fora das barras de propósito: não é obra só do presidente. */
const economia = (colunas, governos) => [h("p", { class: "quiz-meta" }, DEPENDE), tabelaDaEconomia(colunas, governos), h("p", { class: "quiz-meta" }, FONTE_ECONOMIA)];

// ---------- Comparador ----------
/** null quando nenhum dos dois mandatos começou. `linhas` no formato das barras de comparar.js, com a conta em `nota`. */
export function compararGovernos(lados, rotulos, governos) {
  const gs = lados.map((l) => governos[l.n]);
  const quem = lados.map((l, i) => [l.p.nome, l.n, gs[i], rotulos[i]]).filter(([, , g]) => g);
  const avisos = lados.map((l, i) => !gs[i] && !jaComecou("presidente", l.n) && `${rotulos[i]}: o mandato começa em janeiro de ${l.n + 1}, então só há dados da eleição.`).filter(Boolean);
  if (!quem.length) return { avisos, linhas: [], economia: null };
  // Mandatos de duração diferente: por ano no cargo. Com menos de um ano, a média ainda não diz nada.
  const dias = quem.map(([, , g]) => g.dias);
  const porAno = Math.max(...dias) > 1.1 * Math.min(...dias) && Math.min(...dias) >= 365;
  const linhas = ATOS.map(([rot, quantos, total]) => {
    const valores = gs.map((g) => {
      if (!g) return null;
      const v = quantos(g) ?? null;
      return total ? parte(v, total(g)) : v != null && porAno ? (v * 365.25) / g.dias : v;
    });
    const nota = total && gs.map((g, i) => (valores[i] == null ? "sem dado" : `${fmtInt(quantos(g))} de ${fmtInt(total(g))}`)).join(" e ");
    return [!total && porAno ? `${rot}, por ano no cargo` : rot, total ? fmtPct : porAno ? fmtDec : fmtInt, Boolean(total), valores, [null, null], nota];
  }).filter(([, , , valores]) => valores.some((v) => v != null));
  const curto = Math.min(...dias) < 365 && "Um dos mandatos tem menos de um ano: os totais ainda não se comparam.";
  const { gerais, atos } = ressalvas(quem);
  return {
    titulo: "Relação com o Congresso", avisos: [...avisos, ...gerais, curto].filter(Boolean), linhas,
    antes: [atos.map((t) => h("p", { class: "quiz-meta" }, t)), oQueSignifica()], fonte: h("p", { class: "quiz-meta" }, FONTE_ATOS),
    economia: economia(quem.map(([, , , rot]) => rot), quem.map(([, , g]) => g)),
  };
}

/** Dois atos no mesmo cartão: quantos fez (coluna clara) e quantos passaram pelo Congresso (escura). `feitos` e `parte` são posições de ATOS. */
const PARES = [
  { pergunta: "Quantos projetos do governo viraram lei?", medida: "Projetos que o presidente enviou à Câmara", feitos: 2, parte: 3, nomes: "enviados", fez: (n) => `Enviou ${n}`, virou: "viraram lei", legenda: "Em cada mandato, a coluna clara são os projetos enviados. A escura são os que viraram lei." },
  { pergunta: "O Congresso aprovou as medidas provisórias?", medida: "Regras que valem na hora, mas dependem do Congresso para continuar", feitos: 0, parte: 1, nomes: "editadas", fez: (n) => `Editou ${n}`, virou: "foram aprovadas", legenda: "Em cada mandato, a coluna clara são as medidas editadas. A escura são as aprovadas." },
  { pergunta: "Quantos vetos o Congresso derrubou?", medida: "Projetos do Congresso que o presidente recusou, inteiros ou em parte", feitos: 4, parte: 5, nomes: "vetos", fez: (n) => `Vetou ${n}`, virou: "foram derrubados", legenda: "Em cada mandato, a coluna clara são os vetos. A escura são os derrubados." },
];
function cartaoDoPar(lados, { feitos, parte: qual, nomes, fez, virou, ...textos }) {
  const contar = (mandatos) => [somarAtos(mandatos, ATOS[feitos][1]), somarAtos(mandatos, ATOS[qual][1], ATOS[qual][2])];
  const so = (s, mandatos) => s.de.length < mandatos.length && `só ${anosNoGoverno(s.de)}`;
  return cartaoNoTempo({ ...textos, fmt: fmtInt,
    resumo: lados.map(({ nome, mandatos }) => {
      const [f, p] = contar(mandatos);
      if (!f) return [nome, SEM];
      const porAno = f.porAno > 0 && `${fmtDec(f.porAno)} por ano`;
      const entre = (s) => (so(s, mandatos) ? `, ${so(s, mandatos)}` : "");
      return [nome, fmtInt(f.valor), [[nomes, porAno].filter(Boolean).join(", ") + entre(f), p && `${fmtInt(p.parte)} de ${fmtInt(p.todo)} ${virou}: ${fmtPct(p.valor)}${entre(p)}`]];
    }),
    pontos: pontosNoTempo(lados, (m) => {
      const [f, p] = contar([m]);
      return f && { valores: [f.valor, p ? p.parte : null], numero: p ? `${fmtInt(p.parte)} de ${fmtInt(p.todo)}` : fmtInt(f.valor),
        frase: `${fez(fmtInt(f.valor))}.${p ? ` ${p.todo < f.valor ? `Dos ${fmtInt(p.todo)} casos já decididos` : "Desse total"}, ${fmtInt(p.parte)} ${virou}: ${fmtPct(p.valor)}.` : " Não há dado de quantos passaram pelo Congresso."}` };
    }) });
}

/** A carreira toda na Presidência. `lados` = [{ nome, mandatos: [{ n, g }] do mais antigo ao mais novo }].
 *  `atos` = um cartão por par de atos, com a soma de cada pessoa e a coluna de cada mandato. */
export function carreiraNoGoverno(lados) {
  const quem = lados.flatMap((l) => l.mandatos.filter((m) => m.g).map((m) => [l.nome, m.n, m.g]));
  if (!quem.length) return null;
  const { gerais, atos } = ressalvas(quem);
  return {
    avisos: gerais,
    economia: [nota("Toque num mandato para ver o que o número quer dizer."),
      h("div", { class: "no-tempo-grade" }, PERGUNTAS.map(({ ver, ...p }) => cartaoNoTempo({ ...p, fmt: uma,
        pontos: pontosNoTempo(lados, (m) => m.g?.economia && ver(m.g.economia)) }))),
      nota(DEPENDE), detalhes("De onde vêm estes números?", h("p", null, FONTE_ECONOMIA))],
    atos: h("div", { class: "no-tempo-grade" }, PARES.map((par) => cartaoDoPar(lados, par))),
    antes: [atos.map((t) => h("p", { class: "quiz-meta" }, t)), oQueSignifica()],
    fonte: h("p", { class: "quiz-meta" }, FONTE_ATOS),
  };
}

// ---------- Perfil ----------
/** Um bloco para os atos e outro para a economia: o mandato mais recente à vista e, no detalhe, a tabela com todos. */
export function blocosDoGoverno(eleicoes, governos) {
  const quem = eleicoes.map((e) => [e.nome, e.ano, governos[e.ano]]).filter(([, , g]) => g).sort((a, b) => a[1] - b[1]);
  if (!quem.length) return [];
  const { gerais, atos } = ressalvas(quem);
  const gs = quem.map(([, , g]) => g);
  const g = gs.at(-1);
  const colunas = gs.map(anosDe);
  const { enviados, leis } = g.projetos;
  const valor = (x, quantos, total) => {
    const v = quantos(x);
    const de = total?.(x);
    if (v == null || (total && !de)) return SEM;
    return total ? celula(fmtPct(parte(v, de)), `${fmtInt(v)} de ${fmtInt(de)}`) : h("strong", null, fmtInt(v));
  };
  const barra = (rotulo, v, de) => v != null && de > 0 && barraComum(rotulo, parte(v, de), null, `${fmtInt(v)} de ${fmtInt(de)}`);
  const periodo = nota(`Mandato de ${colunas.at(-1)}.`);
  const outros = gs.length > 1;
  return [
    bloco("governo", "O que fez no governo?", {}, periodo,
      numeroGrande(fmtInt(leis), leis === 1 ? "projeto do governo virou lei" : "projetos do governo viraram lei"),
      h("p", null, `Enviou ${fmtInt(enviados)} à Câmara.`),
      folhas(enviados, leis),
      barra("Medidas provisórias que o Congresso aprovou", g.mps?.aprovadas, MPS_VOTADAS(g)),
      barra("Vetos que o Congresso derrubou", g.vetos?.derrubados, g.vetos?.decididos),
      gerais.map((t) => nota(t)),
      detalhes(outros ? "Ver todos os números, por mandato" : "Ver todos os números",
        criarTabela({ legenda: outros ? "Leis e vetos em cada mandato" : "Leis e vetos no mandato", colunas: [{ rot: "Medida" }, ...colunas.map((rot) => ({ rot }))],
          linhas: ATOS.map(([rot, quantos, total]) => [rot, ...gs.map((x) => valor(x, quantos, total))]) }),
        atos.map((t) => h("p", null, t))),
      detalhes(O_QUE_E, significados()),
      h("p", { class: "pergunta-fonte" }, FONTE_ATOS)),
    bloco("economia", "Como foi a economia no período?", {}, periodo.cloneNode(true),
      medidas(ECONOMIA.map(([rot, ver]) => [rot, ver(g.economia)]).filter(([, x]) => x).map(([rot, x]) => [rot, ...x])),
      h("p", { class: "dica" }, DEPENDE),
      outros && detalhes("Ver os outros mandatos", tabelaDaEconomia(colunas, gs)),
      h("p", { class: "pergunta-fonte" }, FONTE_ECONOMIA)),
  ];
}
