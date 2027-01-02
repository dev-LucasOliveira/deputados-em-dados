// Comparação de duas pessoas do mesmo cargo, no mesmo período ou em períodos diferentes (#/comparar).
// A escolha pode começar na lista: os botões "Comparar" dos cartões enchem a barra do rodapé, guardada
// em sessionStorage porque trocar de período recarrega a página.
// app.js, politicos.js e este arquivo se importam: nada daqui pode usar os outros antes de uma página abrir.
import { h } from "./pautas.js";
import { campoBusca, filtrar } from "./busca.js";
import { CARGOS, cargoPadrao } from "./cargos.js";
import { cargosComDados, ehTse, eleicaoEmTela, jaComecou, mesmaCidade, nomePeriodo, periodosDe } from "./eleitos-dados.js";
import { avisoGastoRecente, enderecoDe, legislaturas, mandatoAcabou, periodoPorExtenso } from "./legislatura.js";
import { anosDosMandatos, anosNoGoverno, somarCarreira, trechosNoGoverno } from "./carreira.js";
import { carreiraNasCasas, compararCasas, lerCasa } from "./casas.js";
import { carreiraNasContas, compararContas, lerContas } from "./contas.js";
import { carreiraNoGoverno, compararGovernos, lerGovernos } from "./governo.js";
import { carreiraNoGasto, carreiraNosResultados, compararGastoFederal, compararResultados, lerResultados, tituloResultados } from "./resultados.js";
import { TITULO_BUSCA_COMPARAR } from "./comparar-regras.js";
import { carreiraNasReceitas, compararReceitas, lerReceitas } from "./receitas.js";
import { trocarEndereco } from "./rotas.js";
import { lerPessoas, linkDe, opcoesDeEstado, partidoDe, rolarAteMarcado, ufDe } from "./politicos.js";
import { avisoLicencas, criarTabela, fmtData, fmtInt, imgDeputado, NOME_UF, norm } from "./app.js";

const TODOS = "todos"; // no endereço, no lugar do mandato: a carreira toda no cargo
const enderecoComparar = (cargo, lados, carreira = false) =>
  `#/comparar?cargo=${cargo}${lados.map((l, i) => (l?.id ? `&${"ab"[i]}=${l.id}.${!carreira ? l.n : ehTse(cargo) ? `${l.n}.${TODOS}` : TODOS}` : "")).join("")}`;

// ---------- Mandatos de cada pessoa no cargo ----------
/** A mesma pessoa em outra eleição para o mesmo cargo, pela ligação dos dados: o número muda a cada eleição, e há nomes iguais. */
const ligados = (p, q) => (p.id === q.id && p.ano === q.ano) || p.tambem.some((l) => l[0] === q.ano && l[1] === q.cargo && `${l[2]}-${l[3]}` === q.id);
/** As eleições que uma pessoa venceu: { p, eleicoes, mandatos: [{ n, p, g }] do mais antigo ao mais novo, futuros: [anos] }. `governos` só existe para presidente. */
function carreiraDe(eleicoes, governos) {
  const [antes, depois] = [true, false].map((sim) => eleicoes.filter((p) => jaComecou(p.cargo, p.ano) === sim).sort((a, b) => a.ano - b.ano));
  return { p: (antes.at(-1) || depois[0]), eleicoes, mandatos: antes.map((p) => ({ n: p.ano, p, g: governos?.[p.ano] })), futuros: depois.map((p) => p.ano) };
}
/** Todas as carreiras de uma lista de vencedores, sem quem só venceu e ainda não tomou posse. */
function carreirasDosEleitos(vencedores, governos) {
  const todos = [];
  for (const p of [...vencedores].sort((a, b) => b.ano - a.ano)) {
    let quem = todos.find((q) => q.eleicoes.some((e) => ligados(e, p)));
    if (!quem) todos.push(quem = { eleicoes: [] });
    quem.eleicoes.push(p);
  }
  return todos.map((q) => carreiraDe(q.eleicoes, governos)).filter((q) => q.mandatos.length);
}
const porCargo = new Map();
/** Todo mundo que passou pelo cargo, uma vez só: { p: a pessoa no mandato mais novo, mandatos: [{ n, p }] do mais novo ao mais antigo }. */
function carreirasDe(cargo, periodos) {
  if (!porCargo.has(cargo)) {
    const pronto = Promise.all([...periodos].sort((a, b) => b - a).map(async (n) => [n, await lerPessoas(cargo, n)])).then((listas) => {
      const todos = new Map(); // pelo número oficial: há nomes iguais de pessoas diferentes
      for (const [n, lista] of listas) for (const p of lista) {
        if (!todos.has(p.id)) todos.set(p.id, { p, mandatos: [] });
        todos.get(p.id).mandatos.push({ n, p });
      }
      return todos;
    });
    pronto.catch(() => porCargo.delete(cargo)); // sem rede agora, tenta de novo na próxima
    porCargo.set(cargo, pronto);
  }
  return porCargo.get(cargo);
}

const anosDe = (mandatos) => anosDosMandatos(mandatos.map((m) => m.n));
// O mandato de senador dura 8 anos e os dados vêm de 4 em 4: lá a conta é em períodos.
const contarMandatos = (cargo, k) => (cargo === "senador" ? `${k} ${k === 1 ? "período" : "períodos"} de 4 anos` : `${k} ${k === 1 ? "mandato" : "mandatos"}`);

// ---------- Escolha feita na lista ----------
const GUARDADO = "comparar";
let escolha = []; // até dois { cargo, id, n, nome }
try {
  escolha = JSON.parse(sessionStorage.getItem(GUARDADO)) || [];
} catch {} // navegação que bloqueia o armazenamento: a escolha vale só nesta página

const mesmo = (x, y) => x.cargo === y.cargo && String(x.id) === String(y.id) && x.n === y.n;
let barra;
let rotaComBarra = false;
let recado = "";

function pintarBotao(b) {
  const p = b.pessoa;
  const sim = escolha.some((x) => mesmo(x, p));
  b.textContent = sim ? "Escolhido, tirar" : "Comparar";
  b.classList.toggle("on", sim);
  b.setAttribute("aria-label", sim ? `Tirar ${p.nome} da comparação` : `Comparar ${p.nome}`);
}

function guardar(nova, aviso = "") {
  escolha = nova;
  recado = aviso;
  try {
    sessionStorage.setItem(GUARDADO, JSON.stringify(escolha));
  } catch {}
  for (const b of document.querySelectorAll(".btn-comparar")) pintarBotao(b);
  pintarBarra();
}

/** Botão do cartão: põe ou tira a pessoa da comparação. `n` é o mandato em tela. */
export function botaoComparar(p, n) {
  const pessoa = { cargo: p.cargo, id: p.id, n, nome: p.nome };
  if (p.tse) pessoa.n = p.ano;
  const b = h("button", { type: "button", class: "btn-comparar", onclick: () => {
    if (escolha.some((x) => mesmo(x, pessoa))) return guardar(escolha.filter((x) => !mesmo(x, pessoa)));
    if (escolha.length && escolha[0].cargo !== pessoa.cargo) return guardar([pessoa], "A comparação é só entre pessoas do mesmo cargo. Começamos de novo.");
    if (escolha.length === 2) return guardar(escolha, "Já há duas pessoas. Tire uma para escolher outra.");
    guardar([...escolha, pessoa]);
  } });
  b.pessoa = pessoa;
  pintarBotao(b);
  return b;
}

async function pintarBarra() {
  const { atual } = await legislaturas();
  if (!barra) {
    barra = h("section", { class: "comp-barra", "aria-label": "Comparação" }, h("div", { class: "comp-barra-itens" }), h("p", { class: "comp-barra-recado", role: "status" }), h("a", { class: "btn-dark" }, "Comparar os dois"));
    document.body.append(barra);
  }
  const [itens, texto, link] = barra.children;
  const aberta = rotaComBarra && escolha.length > 0;
  barra.hidden = !aberta;
  document.body.classList.toggle("com-barra", aberta);
  itens.replaceChildren(...escolha.map((p) => h("span", { class: "comp-barra-item" },
    h("span", null, h("strong", null, p.nome), h("small", null, nomePeriodo(p.cargo, p.n))),
    h("button", { type: "button", "aria-label": `Tirar ${p.nome}, ${nomePeriodo(p.cargo, p.n)}`, onclick: () => {
      guardar(escolha.filter((x) => x !== p));
      barra.querySelector("button")?.focus();
    } }, "×"))));
  texto.textContent = recado || (escolha.length === 1 ? "Escolha mais uma pessoa. Pode ser de outro período." : "");
  texto.hidden = !texto.textContent;
  link.hidden = escolha.length < 2;
  if (escolha.length === 2) link.href = enderecoDe(atual, atual, enderecoComparar(escolha[0].cargo, escolha));
}

/** A barra só aparece onde dá para escolher gente. Chamada a cada troca de página. */
export function barraNaRota(rota) {
  const rotasLista = ["politicos", "estado", ...Object.values(CARGOS).flatMap((c) => c.rotasAntigas || [])];
  rotaComBarra = rotasLista.includes(rota);
  recado = "";
  pintarBarra();
}

// ---------- Números de cada cargo ----------
const MINIMO = 365; // o mesmo corte do comum de cada mandato
const diasDe = (p) => p.dias ?? p.m.dias;

function comumDe(lista, valor) {
  const v = lista.filter((p) => diasDe(p) >= MINIMO).map(valor).filter((x) => x != null).sort((a, b) => a - b);
  return v.length ? (v[(v.length - 1) >> 1] + v[v.length >> 1]) / 2 : null;
}

/** Linhas de barras: [rótulo, formato, é porcentagem, valores dos dois, comuns dos dois]. */
function medidas(cargo, lados, periodosDiferentes) {
  return CARGOS[cargo].medidasComparar(lados, periodosDiferentes, comumDe);
}

// ---------- Votações em comum (só no mesmo mandato) ----------
function tabelaDivergencias(cargo, [a, b], divergencias, materias, endereco) {
  const info = CARGOS[cargo];
  const rotulos = info.rotulosVoto || {};
  const wrap = h("div", { style: "margin-block-start:2.25rem;" });
  const voto = (v) => h("span", { class: `voto-${v}` }, rotulos[v] || v);
  let lim = 10;
  function pintar() {
    const faltam = divergencias.length - lim;
    wrap.replaceChildren(
      h("h2", { class: "titulo-md", style: "margin-block-end:0.85rem;" }, "Onde os dois votaram diferente"),
      criarTabela({
        legenda: `${fmtInt(divergencias.length)} ${divergencias.length === 1 ? "votação" : "votações"} em que um votou de um jeito e o outro de outro`,
        colunas: [{ rot: "Data", num: true }, { rot: "Votação" }, { rot: a.d.nome }, { rot: b.d.nome }, { rot: "Governo pediu" }],
        linhas: divergencias.slice(0, lim).map(([v, ca, cb]) => [
          fmtData(v.data), h("div", null, info.celulaVotacao(v, materias, endereco)), voto(ca), voto(cb),
          info.rotuloGoverno(v),
        ]),
      }));
    if (faltam > 0) wrap.append(h("div", { class: "load-more-wrap" }, h("button", { type: "button", class: "btn-outline", onclick: () => { lim += 40; pintar(); } }, `Mostrar mais (faltam ${fmtInt(faltam)})`)));
  }
  pintar();
  return wrap;
}

function votosEmComum(cargo, lados, { vots, materias }, endereco) {
  const info = CARGOS[cargo];
  const [va, vb] = lados.map((l) => info.votosDe(l.d));
  let iguais = 0;
  const divergencias = [];
  for (const [i, x] of va) {
    const y = vb.get(i);
    if (!y) continue;
    if (x === y) iguais++;
    else if (vots[i]) divergencias.push([vots[i], x, y]);
  }
  const comuns = iguais + divergencias.length;
  if (!comuns) return [h("p", { class: "notice-banner" }, "Os dois não têm nenhuma votação em comum neste período."), null];
  divergencias.sort((x, y) => y[0].data.localeCompare(x[0].data));
  const celula = (rot, valor) => h("div", { class: "kpi-cell" }, h("div", { class: "kpi-label" }, rot), h("div", { class: "kpi-value" }, valor));
  return [
    h("div", { class: "kpi-grid", style: "margin-block-end:1.75rem;" },
      celula(info.rotuloVotacoesComuns || "Votações em que os dois votaram", fmtInt(comuns)),
      celula("Votaram igual", fmtInt(iguais)), celula("Votaram diferente", fmtInt(divergencias.length))),
    divergencias.length > 0 && tabelaDivergencias(cargo, lados, divergencias, materias, endereco),
  ];
}

// ---------- Resultado ----------
/** 5694 dias viram "15 anos e 7 meses". */
function tempoDe(dias) {
  const meses = Math.round(dias / 30.4375);
  if (!meses) return `${fmtInt(dias)} ${dias === 1 ? "dia" : "dias"}`;
  const [a, m] = [Math.floor(meses / 12), meses % 12];
  return [a && `${a} ${a === 1 ? "ano" : "anos"}`, m && `${m} ${m === 1 ? "mês" : "meses"}`].filter(Boolean).join(" e ");
}

/** Os dois cartões do alto: quem é e, em destaque, que período está em jogo. */
function topo(cargo, lados, atual) {
  const emCurso = (n) => n === atual && !mandatoAcabou(n);
  return h("div", { class: "comp-headers" }, lados.map((l, i) => {
    const { p, mandatos } = l;
    const lugar = [partidoDe(p), p.municipio, ufDe(p)].filter(Boolean).join(", ");
    const noGoverno = mandatos && ehTse(cargo); // aqui, qualquer cargo que só conhecemos pela eleição
    const semDatas = mandatos ? mandatos.some((m) => m.p.semDatas) : p.semDatas;
    const dias = mandatos ? mandatos.reduce((t, m) => t + (noGoverno ? m.g?.dias || 0 : diasDe(m.p)), 0) : diasDe(p);
    const periodo = noGoverno ? anosNoGoverno(mandatos) : ehTse(cargo) ? `Eleição de ${l.n}` : mandatos ? anosDe(mandatos) : nomePeriodo(cargo, l.n);
    const ultimo = noGoverno && mandatos.at(-1);
    const agora = ultimo && (ultimo.g ? trechosNoGoverno(mandatos).at(-1).hoje : !jaComecou(cargo, ultimo.n + 4));
    const detalhe = noGoverno ? `${contarMandatos(cargo, mandatos.length)}${agora && mandatos.length > 1 ? ", contando o atual" : ""}${dias ? `. ${tempoDe(dias)} no cargo${agora ? " até agora" : ""}` : ""}` : ehTse(cargo) ? "" : [
      mandatos && `${contarMandatos(cargo, mandatos.length)}${mandatos.length > 1 && emCurso(mandatos[0].n) ? ", contando o atual" : ""}`,
      !semDatas && `${tempoDe(dias)} no cargo${emCurso(mandatos ? mandatos[0].n : l.n) ? " até agora" : ""}`].filter(Boolean).join(". ");
    return h("div", { class: `comp-dep-box${i ? " side-b" : ""}` }, imgDeputado(p),
      h("div", null,
        h("strong", { class: "titulo-md" }, l.d?.nome || p.nome),
        h("span", { class: "quiz-meta" }, lugar),
        h("p", { class: "comp-periodo" }, h("strong", null, periodo), detalhe && h("span", null, detalhe)),
        p.etiqueta && h("p", { class: "etiqueta" }, p.etiqueta),
        h("div", null, h("a", { class: "link", href: ehTse(cargo) ? linkDe(p) : enderecoDe(mandatos ? mandatos[0].n : l.n, atual, linkDe(p)) }, "Ver perfil"))));
  }));
}

/** Uma medida, com uma barra para cada lado. `apoios` = texto menor sob o nome de cada um. */
function linhaDeBarras({ titulo, rot, fmt, pct, valores, comuns = [], rotulos, notas, apoios = [] }) {
  const max = pct ? Math.max(100, ...valores.map((v) => v || 0)) : Math.max(...valores.map((v) => v || 0), ...comuns.map((v) => v || 0), 1) * 1.12;
  const parte = (v) => (100 * v) / max;
  return h("div", { class: "comp-row" },
    h("div", { class: "comp-row-head" }, h(titulo, null, rot), notas.filter(Boolean).map((t) => h("span", null, t))),
    valores.map((v, i) => h("div", { class: "comp-bar-line" },
      h("span", { class: "comp-bar-name" }, rotulos[i]),
      h("span", { class: "comp-bar-val" }, v == null ? "sem dado" : fmt(v)),
      h("div", { class: "track-line" },
        h("div", { class: i ? "track-fill-b" : "track-fill-a", style: `inline-size:${v == null || v < 0 ? 0 : Math.max(1, parte(v)).toFixed(1)}%` }),
        comuns[i] != null && h("div", { class: "track-median", style: `inset-inline-start:${Math.min(99.5, parte(comuns[i])).toFixed(1)}%` })),
      apoios[i] && h("span", { class: "comp-bar-apoio" }, apoios[i]))));
}

/** Uma medida que não é número: uma frase para cada lado. */
const linhaDeTexto = (rot, textos, rotulos) => h("div", { class: "comp-row" }, h("div", { class: "comp-row-head" }, h("h2", null, rot)),
  textos.map((t, i) => h("div", { class: "comp-bar-line" }, h("span", { class: "comp-bar-name" }, rotulos[i]), h("span", { class: "comp-bar-apoio" }, t || "sem dado"))));

/** 0,04 por ano não pode virar "0 por ano". */
const fmtPorAno = (v) => v.toLocaleString("pt-BR", { maximumFractionDigits: v < 1 ? 2 : 1 });

/** A carreira toda no cargo, dos dois lados. `lados` = [{ p, mandatos, numeros }]. */
function confrontoDeCarreira(cargo, lados, atual) {
  const rotulos = lados.map((l) => l.p.nome);
  const medidas = CARGOS[cargo].medidasCarreira;
  const somas = lados.map((l) => somarCarreira(cargo, l.numeros));
  const temDado = ({ k }) => somas.some((s) => s[k]);
  const apoio = (l, feito, semPorAno) => feito && [
    !semPorAno && feito.porAno > 0 && `${fmtPorAno(feito.porAno)} por ano`,
    feito.de.length < l.mandatos.length && `só ${anosDosMandatos(feito.de)}`, // o mandato que falta nunca vira zero
  ].filter(Boolean).join(", ");
  const faltam = medidas.filter((m) => !temDado(m)).map((m) => m.rot);
  const semDatas = lados.filter((l) => l.mandatos.some((m) => m.p.semDatas)).map((l) => l.p.nome);
  const parcial = lados.some((l, i) => medidas.some(({ k }) => somas[i][k]?.de.length < l.mandatos.length));
  const primeiro = lados.some((l) => l.mandatos.at(-1).n === 49);
  const avisoGasto = cargo === "deputado" && lados.flatMap((l) => l.mandatos).map((m) => avisoGastoRecente(m.n)).find(Boolean);
  return h("div", null, topo(cargo, lados, atual),
    h("div", { class: "notice-banner", role: "note" }, h("strong", null, `É a soma de tudo o que cada um fez como ${CARGOS[cargo].um}. `),
      "Quem ficou mais tempo tende a ter totais maiores: veja também o valor por ano. As porcentagens foram refeitas com todos os votos, e os gastos estão em valores da época, sem corrigir a inflação."),
    medidas.filter(temDado).map(({ k, rot, fmt, pct, semPorAno }) => linhaDeBarras({
      titulo: "h2", rot, fmt, pct, rotulos, valores: somas.map((s) => s[k]?.valor), notas: [/governo/.test(k) && "O governo de cada época", k === "cota_mensal" && avisoGasto], apoios: lados.map((l, i) => apoio(l, somas[i][k], semPorAno)) })),
    [parcial && "Onde aparece “só” e os anos, a fonte oficial não tem o dado dos outros mandatos, e eles ficaram fora da conta.",
      semDatas.length > 0 && `Onde falta o valor por ano de ${semDatas.join(" e ")}, a fonte não informa as datas de todos os mandatos.`,
      cargo === "senador" ? "As emendas, a equipe, a moradia e os gastos fora da cota só aparecem na comparação por período: não há dados dos mais antigos."
        : "O limite da cota, o tamanho da equipe e a moradia só aparecem na comparação por mandato.",
      primeiro && "Os dados do site começam em 1991: o que veio antes não entra.",
      faltam.length > 0 && `Sem dados suficientes na fonte oficial: ${faltam.join("; ")}.`]
      .filter(Boolean).map((t) => h("p", { class: "quiz-meta" }, t)));
}

const listar = (itens) => (itens.length < 2 ? itens.join("") : `${itens.slice(0, -1).join(", ")} e ${itens.at(-1)}`);
/** O que fica de fora da carreira de quem conhecemos pela eleição: intervalos, mandatos que não começaram e outras cidades ou estados. */
function avisosDosMandatos(cargo, lados) {
  return lados.flatMap((l) => {
    const trechos = trechosNoGoverno(l.mandatos);
    const lugarDe = (p) => (p.municipio ? `${p.municipio}, ${p.uf}` : NOME_UF[p.uf]);
    const fora = [...new Set(l.fora.map(lugarDe))].map((lugar) => [lugar, l.fora.filter((p) => lugarDe(p) === lugar)]);
    return [
      ...trechos.slice(1).map((t, i) => [trechos[i].ate + 1, t.de - 1]).map(([de, ate]) => (cargo === "presidente" ? `${l.nome} não governou de ${de} a ${ate}: esses anos não entram.`
        : `De ${de} a ${ate}, ${l.nome} não aparece entre os eleitos para o cargo: esses anos não entram.`)),
      ...l.futuros.map((ano) => `${l.nome} também venceu a eleição de ${ano}. Esse mandato começa em ${ano + 1} e ainda não entra.`),
      ...fora.map(([lugar, ps]) => `${l.nome} também venceu em ${lugar} (${listar(ps.map((p) => p.ano).sort())}). É outro lugar, e por isso não entra aqui.`),
      ...l.mandatos.filter((m) => m.p.mesmaChapa).map((m) => `Na eleição de ${m.n}, a Justiça Eleitoral lista dois nomes na mesma chapa, ${l.nome} e ${m.p.mesmaChapa.nome}, e não diz qual ficou no cargo.`),
    ];
  });
}
const NAO_SE_SOMA = () => h("p", { class: "quiz-meta" }, "Votos recebidos e bens declarados são de cada eleição e não se somam. Para comparar, escolha “Um mandato”.");

/** A carreira toda de quem governa: nada de soma única, cada mandato aparece separado. `lados` = [{ nome, p, mandatos, futuros, resultados, contas }]. */
function confrontoDeGoverno(cargo, lados, atual, receitas) {
  const doPais = cargo === "presidente";
  const governo = doPais && carreiraNoGoverno(lados);
  const avisos = avisosDosMandatos(cargo, lados);
  const grupo = (titulo, ...conteudo) => h("section", { class: "comp-grupo" }, h("h2", { class: "titulo-md" }, titulo), conteudo);
  const resultados = carreiraNosResultados(cargo, lados);
  const gasto = doPais && carreiraNoGasto(lados);
  const contas = carreiraNasContas(cargo, lados);
  const dinheiro = carreiraNasReceitas(cargo, lados, receitas);
  return h("div", null, topo(cargo, lados, atual),
    h("div", { class: "notice-banner", role: "note" }, h("p", null, h("strong", null, "Cada mandato aparece separado, do primeiro ao último. "), doPais ? "Só entra o tempo em que a pessoa governou." : "Sabemos quem venceu cada eleição, mas não quem saiu antes do fim. Por isso, os números são sempre do mandato inteiro."),
      [...avisos, ...(governo?.avisos || [])].map((t) => h("p", null, t))),
    governo && grupo("A economia em cada mandato", governo.economia),
    resultados && grupo(`${tituloResultados(cargo)} em cada mandato`, resultados),
    governo && grupo("Relação com o Congresso, na soma dos mandatos", governo.antes,
      h("p", { class: "nota-pequena" }, "No alto de cada cartão está a soma. Quem governou por mais tempo tende a ter totais maiores: veja também o valor por ano."),
      governo.atos, governo.fonte),
    contas && grupo(contas.titulo, contas.conteudo),
    dinheiro && grupo("De onde veio o dinheiro e quanto virou obra", dinheiro),
    !governo && !resultados && !contas && h("p", { class: "quiz-meta" }, "Ainda não temos dados do que aconteceu nestes mandatos."),
    gasto && grupo("O gasto do governo federal", gasto),
    NAO_SE_SOMA());
}

/** A carreira toda de deputado estadual e vereador: a soma do que fizeram na mesma casa, só onde ela publica. `lados` = [{ nome, p, mandatos, futuros, casas }]. */
function confrontoDeCasa(cargo, lados, atual) {
  const { avisos, linhas, cartoes, fonte } = carreiraNasCasas(cargo, lados);
  return h("div", null, topo(cargo, lados, atual),
    h("div", { class: "notice-banner", role: "note" },
      linhas.length > 0 && h("p", null, h("strong", null, "É a soma do que cada um fez na mesma casa. "), "Quem ficou mais tempo tende a ter totais maiores: veja também o valor por ano de mandato."),
      [...avisosDosMandatos(cargo, lados), ...avisos].map((t) => h("p", null, t))),
    cartoes, fonte, NAO_SE_SOMA());
}

/** As contas do mandato e, junto delas, o que veio de impostos próprios e o que virou obra. */
function contasEReceitas(cargo, lados, rotulos, contas, receitas) {
  const [a, b] = [compararContas(cargo, lados, rotulos, contas), compararReceitas(cargo, lados, rotulos, contas, receitas)];
  return a && b ? { ...a, titulo: a.titulo || `As contas ${cargo === "governador" ? "do governo" : "da prefeitura"} no mandato`, avisos: [...a.avisos, ...b.avisos], linhas: [...a.linhas, ...b.linhas],
    antes: [a.antes, h("details", { class: "notice-banner" }, h("summary", null, "Impostos próprios e obras: como ler?"), b.explicacao)], fonte: [a.fonte, b.fonte] } : a;
}

function confronto(cargo, lados, votacoes, atual, governos, contas, resultados, casas, receitas) {
  const info = CARGOS[cargo];
  const daEleicao = ehTse(cargo);
  const outroPeriodo = lados[0].n !== lados[1].n;
  const outroGrupo = outroPeriodo || (info.porEstado && ufDe(lados[0].p) !== ufDe(lados[1].p)); // cada um tem o seu comum
  const grupoDe = (l) => [info.porEstado && ufDe(l.p), outroPeriodo && nomePeriodo(cargo, l.n)].filter(Boolean).join(", ");
  const rotulos = lados.map((l) => (outroPeriodo ? `${l.d.nome}, ${nomePeriodo(cargo, l.n)}` : l.d.nome));
  const avisos = lados.flatMap((l, i) => [
    avisoLicencas(l.d, `${rotulos[i]}: `),
    ...(l.d.m.avisos || []).map((t) => h("p", { class: "notice-banner" }, `${rotulos[i]}: ${t}`)),
  ]);
  const [resumo, tabela] = outroPeriodo || !votacoes ? [] : votosEmComum(cargo, lados, votacoes, (hash) => enderecoDe(lados[0].n, atual, hash));

  // Sem o dado nos dois períodos não há comparação: a medida sai das barras e a tela diz quais foram.
  const completa = ([, , , valores, comuns]) => valores.some((v) => v != null) && (daEleicao || comuns.every((v) => v != null));
  const todas = medidas(cargo, lados, outroPeriodo);
  const linhas = todas.filter(completa);
  const faltam = daEleicao ? [] : todas.filter((l) => !completa(l)).map(([rot]) => rot);
  const governo = governos ? compararGovernos(lados, rotulos, governos) : compararCasas(cargo, lados, casas) || contasEReceitas(cargo, lados, rotulos, contas, receitas);
  // Vêm primeiro, em tabelas sem barras: o que não depende só de quem governa, e o gasto federal.
  const separadas = [
    ["A economia no período", governo?.economia],
    [tituloResultados(cargo), compararResultados(cargo, lados, rotulos, resultados, contas)],
    ["O gasto do governo federal", governos && compararGastoFederal(lados, rotulos, resultados)],
  ].filter(([, conteudo]) => conteudo);
  const comBarras = governo?.linhas.length > 0;
  const comTitulos = comBarras || separadas.length > 0;
  const oComumDe = (comuns, fmt) => (comuns.every((v) => v == null) ? "" : outroGrupo ? lados.map((l, i) => comuns[i] != null && `${fmt(comuns[i])} (${grupoDe(l)})`).filter(Boolean).join(", ") : fmt(comuns[0]));
  const barra = ([rot, fmt, pct, valores, comuns, nota, apoios]) => {
    const oComum = oComumDe(comuns, fmt);
    return linhaDeBarras({ titulo: comTitulos ? "h3" : "h2", rot, fmt, pct, valores, comuns, rotulos, notas: [nota, oComum && `O comum: ${oComum}`], apoios });
  };

  const moradia = info.moradiaDe && lados.map((l) => info.moradiaDe(l));
  const tem = (re) => linhas.some(([rot]) => re.test(rot));

  return h("div", null, topo(cargo, lados, atual), avisos,
    governo?.avisos.length > 0 && h("div", { class: "notice-banner", role: "note" }, governo.avisos.map((t) => h("p", null, t))),
    separadas.map(([titulo, conteudo]) => h("section", { class: "comp-grupo" }, h("h2", { class: "titulo-md" }, titulo), conteudo)),
    comBarras && h("section", { class: "comp-grupo" }, h("h2", { class: "titulo-md" }, governo.titulo), governo.antes, governo.linhas.map(barra), governo.fonte),
    comTitulos && h("h2", { class: "titulo-md comp-grupo" }, "Na eleição"),
    daEleicao && h("div", { class: "notice-banner", role: "note" }, comTitulos ? "Dados do TSE. " : "A comparação é só da eleição, com dados do TSE. ", "O número de votos depende de quantos eleitores há em cada lugar, e os bens são os que a própria pessoa informou, sem corrigir a inflação."),
    outroPeriodo && !daEleicao && h("div", { class: "notice-banner", role: "note" }, h("strong", null, "São períodos diferentes. "),
      `Por isso não há votações em comum${tem(/por ano/i) ? ", e os projetos aparecem por ano no cargo" : ""}. O governo de cada período pode ser outro. ${tem(/cota|gast/i) ? "Os gastos estão em valores da época, sem corrigir a inflação. " : ""}Uma lei leva anos para sair: o período mais antigo teve mais tempo.`),
    resumo, linhas.map(barra), moradia?.some(Boolean) && linhaDeTexto("Onde mora em Brasília", moradia, rotulos), faltam.length > 0 && h("p", { class: "quiz-meta" }, `Sem dados suficientes na fonte oficial${outroPeriodo ? ", em pelo menos um dos períodos" : ""}: ${faltam.join("; ")}.`), tabela);
}

// ---------- Página ----------
export async function paginaComparar(params) {
  const { atual, arquivada } = await legislaturas();
  const cargos = await cargosComDados(Object.keys(CARGOS));
  let cargo = cargos.includes(params.get("cargo")) ? params.get("cargo") : cargoPadrao();
  let emTela; // período de partida e períodos com dados do cargo escolhido
  let periodos;
  async function prepararCargo() {
    periodos = await periodosDe(cargo);
    emTela = ehTse(cargo) ? await eleicaoEmTela(cargo) : arquivada || atual;
  }
  await prepararCargo();

  let carreira = ["a", "b"].some((k) => params.get(k)?.endsWith(`.${TODOS}`)); // vale para os dois lados
  const ler = (txt) => {
    const [id, n] = (txt || "").split(".");
    // Quem vem da Justiça Eleitoral tem o estado no número: "SP-250001234567".
    return id ? { id: /^\d+$/.test(id) ? Number(id) : id, uf: id.includes("-") ? id.split("-")[0] : "", n: periodos.includes(Number(n)) ? Number(n) : emTela } : { id: null, uf: "", n: emTela };
  };
  let lados = [ler(params.get("a")), ler(params.get("b"))];
  if (!params.get("a") && !params.get("b")) {
    if (escolha.length && (!params.get("cargo") || params.get("cargo") === escolha[0].cargo)) {
      cargo = escolha[0].cargo;
      await prepararCargo();
      lados = lados.map((_, i) => ler(escolha[i] && `${escolha[i].id}.${escolha[i].n}`));
    } else if (CARGOS[cargo].exemploComparar) {
      const noCargo = (await lerPessoas(cargo, emTela)).filter((p) => p.noCargo);
      lados = CARGOS[cargo].exemploComparar(noCargo).map((d) => ({ id: d?.id ?? null, n: emTela }));
    }
  }

  // Sem o estado, os cargos que só abrem por estado ainda não têm lista.
  const pessoasDe = (l, n = l.n) => (CARGOS[cargo].porEstado && !l.uf ? [] : lerPessoas(cargo, n, l.uf));
  const saida = h("div", { "aria-live": "polite" });
  const area = h("div", { class: "comp-pickers" });
  const chips = cargos.map((c) => [c, CARGOS[c]]).map(([c, info]) => h("button", { type: "button", class: "pt-chip", "data-cargo": c, onclick: async () => {
    if (c === cargo) return;
    cargo = c;
    await prepararCargo();
    lados = lados.map(() => ({ id: null, uf: "", n: emTela }));
    await completarLados();
    montar();
  } }, info.titulo));

  const modos = [false, true].map((toda) => h("button", { type: "button", class: "pt-chip", onclick: () => {
    if (toda === carreira) return;
    carreira = toda;
    montar();
  } }));
  const escolhaDeModo = h("div", { class: "comp-modo", role: "group", "aria-label": "Que período comparar" }, modos);
  const abertura = h("p", { class: "lead-copy" });
  function pintarModo() {
    abertura.textContent = `Escolha o cargo, o período e as duas pessoas. ${carreira && governa() ? "Na carreira toda, aparecem todos os mandatos de cada um no cargo, um por um." : carreira ? "Na carreira toda, somamos os mandatos de cada um no cargo." : "O traço na barra marca o comum entre quem tinha o mesmo cargo no mesmo período."}`;
    modos[0].textContent = cargo === "senador" ? "Um período de 4 anos" : "Um mandato";
    modos[1].textContent = "Carreira toda";
    modos.forEach((b, i) => b.setAttribute("aria-pressed", String(Boolean(i) === carreira)));
  }

  // ---------- Quem governou cada lugar ----------
  const governa = () => CARGOS[cargo].executivo;
  const mesmaPessoa = (p, q) => p.id === q.id || norm(p.nome) === norm(q.nome) || p.tambem.some((l) => l[0] === q.ano && l[1] === q.cargo && `${l[2]}-${l[3]}` === q.id);
  /** Quem venceu cada eleição no país, no estado ou na cidade, da mais nova para a mais antiga. */
  const vencedoresDe = async (uf, cidade) => (await Promise.all(periodos.map((n) => lerPessoas(cargo, n, uf)))).flat()
    .filter((p) => (!uf || p.uf === uf) && (!cidade || mesmaCidade(p.municipio, cidade)));
  /** O mandato mais recente já começado, de preferência de alguém que não está do outro lado. */
  function sugerido(vencedores, outro) {
    const comecou = vencedores.filter((p) => jaComecou(cargo, p.ano));
    return comecou.find((p) => !outro || !mesmaPessoa(p, outro)) || comecou[0] || vencedores[0];
  }
  const doLado = (quem, l) => quem.eleicoes.some((e) => e.id === l.id && e.ano === l.n);
  const governosDoCargo = () => (cargo === "presidente" ? lerGovernos() : null);
  /** Todos os mandatos de quem está neste lado, no mesmo lugar; `fora` são as eleições que venceu em outra cidade ou estado. Null se não achar a pessoa. */
  async function carreiraDoLado(l) {
    const achar = async (n, uf, id) => (await lerPessoas(cargo, n, uf)).find((p) => p.id === id || p.outrosIds?.includes(id));
    const p = await achar(l.n, String(l.id).split("-")[0], l.id);
    if (!p) return null;
    const outras = await Promise.all(p.tambem.filter((x) => x[1] === cargo).map(([n, , uf, id]) => achar(n, uf, `${uf}-${id}`)));
    const todas = [p, ...outras.filter(Boolean)];
    const aqui = todas.filter((q) => q.uf === p.uf && mesmaCidade(q.municipio, p.municipio));
    return { ...carreiraDe(aqui, await governosDoCargo()), fora: todas.filter((q) => !aqui.includes(q)) };
  }
  const por = (lado, p) => Object.assign(lado, { id: p?.id ?? null, n: p?.ano ?? lado.n });
  /** Falta alguém: em cargo de governo, entra quem governou o mesmo lugar em outro mandato. */
  async function completarLados() {
    if (!governa()) return;
    const [cheio] = lados.filter((l) => l.id);
    if (!cheio && cargo !== "presidente") return;
    if (lados.every((l) => l.id)) return;
    const deLa = cheio && (await pessoasDe(cheio)).find((p) => p.id === cheio.id);
    if (cheio && !deLa) return;
    const vencedores = await vencedoresDe(deLa?.uf, deLa?.municipio);
    let outro = deLa;
    for (const l of lados) {
      if (l.id) continue;
      const p = sugerido(vencedores, outro);
      if (p) { por(l, p); l.uf = CARGOS[cargo].porEstado || cargo === "governador" ? p.uf : ""; outro = p; }
    }
  }

  let vez = 0; // descarta a comparação que termina de carregar depois de outra escolha
  async function mostrar() {
    const minha = ++vez;
    trocarEndereco(enderecoComparar(cargo, lados, carreira));
    const vazio = (...t) => saida.replaceChildren(h("div", null, ...t));
    const quem = lados.filter((l) => l.id);
    if (quem.length < 2) {
      const lista = h("a", { class: "btn-outline btn-sm", href: ehTse(cargo) ? `#/politicos?cargo=${cargo}` : enderecoDe(quem[0]?.n ?? emTela, atual, `#/politicos?cargo=${cargo}`) }, `Escolher na lista de ${CARGOS[cargo].varios}`);
      if (!quem.length) return vazio(h("p", { class: "lead-copy" }, "Escolha duas pessoas para ver a comparação. Não sabe os nomes? Veja quem estava no cargo."), lista);
      // Uma só escolhida: o par mais à mão é ela mesma em outro período.
      const [l] = quem;
      const outros = ehTse(cargo) || carreira ? [] : (await Promise.all(periodos.filter((n) => n !== l.n).map(async (n) => (await lerPessoas(cargo, n)).some((p) => p.id === l.id) && n))).filter(Boolean);
      const nome = (await pessoasDe(l)).find((p) => p.id === l.id)?.nome;
      if (minha !== vez) return;
      return vazio(h("p", { class: "lead-copy" }, "Falta escolher a segunda pessoa."), h("div", { class: "perfil-acoes" },
        outros.map((n) => h("button", { type: "button", class: "btn-dark btn-sm", onclick: () => { lados = [l, { id: l.id, n }]; montar(); } }, `Comparar com ${nome} de ${nomePeriodo(cargo, n)}`)), lista));
    }
    if (carreira && lados[0].id === lados[1].id) return vazio(h("p", { class: "lead-copy" }, "É a mesma pessoa dos dois lados. Troque uma delas ou compare um mandato com outro."));
    if (lados[0].id === lados[1].id && lados[0].n === lados[1].n) return vazio(h("p", { class: "lead-copy" }, "É a mesma pessoa no mesmo período. Troque um dos lados."));
    vazio(h("p", { class: "lista-status" }, "Carregando a comparação…"));
    try {
      if (carreira && ehTse(cargo)) {
        const completos = await Promise.all(lados.map(async (l) => {
          const uf = String(l.id).split("-")[0];
          const [quem, resultados, contas] = await Promise.all([carreiraDoLado(l), lerResultados(cargo, uf), lerContas(cargo, uf)]);
          return quem && { ...quem, nome: quem.p.nome, resultados, contas, casas: await Promise.all(quem.mandatos.map((m) => lerCasa(cargo, m.p, m.n))) };
        }));
        const receitas = await lerReceitas(cargo);
        if (minha !== vez) return;
        if (completos.some((l) => !l)) return vazio(h("p", { class: "lead-copy" }, "Não achamos uma das pessoas. Escolha de novo."));
        const semMandato = completos.find((l) => !l.mandatos.length);
        if (semMandato) return vazio(h("p", { class: "lead-copy" }, `${semMandato.nome} venceu a eleição de ${semMandato.futuros[0]}, e o mandato ainda não começou. Escolha outra pessoa ou compare “Um mandato”.`));
        if (completos[0].eleicoes.some((e) => e.id === completos[1].p.id && e.ano === completos[1].p.ano)) return vazio(h("p", { class: "lead-copy" }, "É a mesma pessoa dos dois lados. Troque uma delas ou compare um mandato com outro."));
        saida.replaceChildren(governa() ? confrontoDeGoverno(cargo, completos, atual, receitas) : confrontoDeCasa(cargo, completos, atual));
        return;
      }
      if (carreira) {
        const todos = await carreirasDe(cargo, periodos);
        const completos = await Promise.all(lados.map(async (l) => {
          const quem = todos.get(l.id);
          return { ...quem, numeros: await Promise.all(quem.mandatos.map(async ({ n, p }) => ({ n, m: await CARGOS[cargo].lerNumeros(p, n), dias: diasDe(p), semDatas: p.semDatas }))) };
        }));
        if (minha === vez) saida.replaceChildren(confrontoDeCarreira(cargo, completos, atual));
        return;
      }
      const info = CARGOS[cargo];
      const [completos, votacoes, governos, contas, resultados, receitas] = await Promise.all([
        Promise.all(lados.map(async (l) => {
          const [lista, d, comum, recursos] = await Promise.all([pessoasDe(l), info.lerPerfil(l.id, l.n), info.lerComum(l.n, l.uf), info.lerRecursos?.(l.n)]);
          return { n: l.n, lista, d, comum, recursos, p: lista.find((p) => p.id === l.id) };
        })),
        lados[0].n === lados[1].n && info.lerVotacoes ? info.lerVotacoes(lados[0].n) : null,
        cargo === "presidente" ? lerGovernos() : null,
        Promise.all(lados.map((l) => lerContas(cargo, String(l.id).split("-")[0]))),
        Promise.all(lados.map((l) => lerResultados(cargo, String(l.id).split("-")[0]))),
        lerReceitas(cargo),
      ]);
      const casas = await Promise.all(completos.map((l) => lerCasa(cargo, l.p, l.n)));
      if (minha === vez) saida.replaceChildren(confronto(cargo, completos, votacoes, atual, governos, contas, resultados, casas, receitas));
    } catch (e) {
      if (minha === vez) vazio(h("p", { class: "notice-banner" }, `Não foi possível carregar a comparação: ${e.message}`));
    }
  }

  /** Uma escolha por lugar: estado, cidade (só prefeito) e um campo com quem venceu cada eleição, "Nome (ano)". */
  async function camposDeGoverno(lado, i) {
    const doPais = cargo === "presidente";
    const comCidade = CARGOS[cargo].porEstado;
    const pessoa = h("select");
    const nota = h("p", { class: "quiz-meta", role: "status" });
    const daVez = lado.id && (await pessoasDe(lado)).find((p) => p.id === lado.id);
    if (!daVez) lado.id = null;
    let vencedores = [];
    let minha = 0;
    async function preencher(cidade, sugerir) {
      const esta = ++minha;
      const pronto = doPais || (lado.uf && (cidade || !comCidade));
      pessoa.disabled = true;
      pessoa.replaceChildren(h("option", { value: "" }, pronto ? "Carregando…" : comCidade ? "Escolha antes a cidade" : "Escolha antes o estado"));
      if (sugerir) lado.id = null;
      if (!pronto) return;
      const lidos = await vencedoresDe(doPais ? "" : lado.uf, cidade);
      if (esta !== minha) return;
      vencedores = lidos;
      if (sugerir) {
        const outro = lados[1 - i];
        por(lado, sugerido(vencedores, outro.id && (await pessoasDe(outro)).find((p) => p.id === outro.id)));
      }
      if (carreira) {
        const quem = carreirasDosEleitos(vencedores, await governosDoCargo());
        if (esta !== minha) return;
        const eleito = quem.find((q) => doLado(q, lado));
        if (eleito && !eleito.mandatos.some((m) => m.n === lado.n)) por(lado, eleito.p); // o escolhido era um mandato que ainda não começou
        if (!eleito) lado.id = null;
        pessoa.replaceChildren(...(eleito ? [] : [h("option", { value: "", selected: true }, "Escolha")]),
          ...quem.map((q) => h("option", { value: `${q.p.id}.${q.p.ano}`, selected: q === eleito }, `${q.p.nome} (${anosNoGoverno(q.mandatos)})`)));
      } else pessoa.replaceChildren(...vencedores.map((p) => h("option", { value: `${p.id}.${p.ano}`, selected: p.id === lado.id && p.ano === lado.n }, `${p.nome} (${p.ano})`)));
      pessoa.disabled = !vencedores.length;
      nota.textContent = vencedores.length ? "" : "Não encontramos quem venceu aqui.";
    }
    pessoa.addEventListener("input", () => {
      por(lado, vencedores.find((p) => `${p.id}.${p.ano}` === pessoa.value));
      mostrar();
    });
    if (daVez && !doPais) lado.uf = daVez.uf;
    const estado = !doPais && h("select", null, h("option", { value: "" }, "Escolha o estado"), opcoesDeEstado(lado.uf).filter((o) => !comCidade || o.value !== "DF"));
    const cidade = comCidade && campoBusca({
      rotulo: "Cidade", placeholder: "Digite a cidade", vazio: "Nenhuma cidade com esse nome no estado.",
      procurar: async (termos) => filtrar([...new Set((await lerPessoas(cargo, emTela, lado.uf)).map((p) => p.municipio))].sort((a, b) => a.localeCompare(b, "pt-BR"))
        .map((c) => ({ rotulo: c, valor: c, texto: norm(c) })), termos),
      aoEscolher: async (c) => { await preencher(c, true); mostrar(); },
    });
    if (cidade) {
      cidade.input.disabled = !lado.uf;
      cidade.mostrarEscolhido(daVez?.municipio || "");
    }
    if (estado) estado.addEventListener("input", async () => {
      lado.uf = estado.value;
      if (cidade) { cidade.input.disabled = !lado.uf; cidade.mostrarEscolhido(""); }
      await preencher("", true);
      mostrar();
    });
    await preencher(daVez?.municipio, false);
    return [estado && h("label", { class: "filter-field" }, h("span", null, "Estado"), estado), cidade && cidade.caixa,
      h("label", { class: "filter-field" }, h("span", null, `${CARGOS[cargo].um.replace(/^./, (c) => c.toUpperCase())}${carreira ? "" : " e ano da eleição"}`), pessoa), nota];
  }

  /** Câmara e Senado: cada pessoa aparece uma vez na busca e, ao lado, só os mandatos que ela teve. */
  async function camposDeCarreira(lado) {
    const detalhe = ({ p, mandatos }) => `${partidoDe(p)}, ${ufDe(p)}. ${contarMandatos(cargo, mandatos.length)}, ${anosDe(mandatos)}`;
    let opcoes;
    const seletor = h("select");
    const campo = h("label", { class: "filter-field" }, h("span", null, cargo === "senador" ? "Qual período" : "Qual mandato"), seletor);
    const nota = h("p", { class: "quiz-meta", role: "status" });
    const mandatosNoSeletor = (mandatos) => {
      seletor.replaceChildren(...mandatos.map(({ n }) => h("option", { value: n, selected: n === lado.n }, `${periodoPorExtenso(n)}${n === atual && !mandatoAcabou(n) ? " (atual)" : ""}`)));
    };
    /** Em um mandato, o seletor; na carreira, a frase que diz o que entra. */
    function pintar(quem) {
      campo.hidden = carreira || !quem;
      nota.textContent = !quem ? "" : carreira ? `Entra tudo: ${contarMandatos(cargo, quem.mandatos.length)}, ${anosDe(quem.mandatos)}.`
        : quem.mandatos.length === 1 ? `Só tem este ${cargo === "senador" ? "período" : "mandato"} nos dados do site.` : "";
      if (quem) mandatosNoSeletor(quem.mandatos);
    }
    seletor.addEventListener("input", () => { lado.n = Number(seletor.value); mostrar(); });
    const busca = campoBusca({
      rotulo: "Nome", placeholder: "Digite um nome",
      procurar: async (termos) => {
        opcoes ??= [...(await carreirasDe(cargo, periodos)).values()].map((quem) => ({ rotulo: quem.p.nome, detalhe: detalhe(quem), valor: quem,
          texto: norm(`${[...new Set(quem.mandatos.map((m) => m.p.nome))].join(" ")} ${detalhe(quem)}`) }));
        return filtrar(opcoes, termos);
      },
      aoEscolher: (quem) => {
        lado.id = quem?.p.id ?? null;
        if (quem) lado.n = quem.mandatos.some((m) => m.n === emTela) ? emTela : quem.mandatos[0].n;
        pintar(quem);
        mostrar();
      },
    });
    const completar = async () => {
      const quem = (await carreirasDe(cargo, periodos)).get(lado.id);
      if (quem && !quem.mandatos.some((m) => m.n === lado.n)) lado.n = quem.mandatos[0].n;
      if (!quem) lado.id = null;
      busca.mostrarEscolhido(quem?.p.nome || "");
      pintar(quem);
    };
    const neste = !carreira && lado.id && (await pessoasDe(lado)).find((p) => p.id === lado.id);
    if (neste) {
      // Os outros mandatos chegam depois, para a comparação não esperar por eles.
      const { id } = lado;
      busca.mostrarEscolhido(neste.nome);
      mandatosNoSeletor([{ n: lado.n }]);
      carreirasDe(cargo, periodos).then((todos) => { if (lado.id === id && !carreira) pintar(todos.get(id)); }, () => {});
    } else if (lado.id) await completar();
    else pintar(null);
    return [busca.caixa, campo, nota];
  }

  /** Um campo só para o nome: as sugestões já dizem o período. Vereadores são muitos: a busca fica em uma eleição. */
  async function camposDeNome(lado) {
    const { porEstado } = CARGOS[cargo];
    const umaEleicao = cargo === "vereador";
    const quando = (n) => (ehTse(cargo) ? String(n) : periodoPorExtenso(n));
    const rotulo = (p, n) => `${p.nome} (${quando(n)})`;
    const detalhe = (p) => [partidoDe(p), p.municipio || ufDe(p)].filter(Boolean).join(", ");
    const nota = h("p", { class: "quiz-meta", role: "status" });
    const opcoes = new Map(); // por estado e eleição: as pessoas prontas para a busca
    /** Deputado estadual, na carreira toda: cada pessoa uma vez só, com todos os anos. */
    const carreirasDoEstado = async () => carreirasDosEleitos(await vencedoresDe(lado.uf));
    const naCarreira = carreira && !umaEleicao;
    const rotuloDe = (q) => `${q.p.nome} (${anosNoGoverno(q.mandatos)})`;
    const opcoesDe = async (n) => {
      const chave = `${lado.uf} ${n}`;
      if (!opcoes.has(chave)) {
        opcoes.set(chave, (await lerPessoas(cargo, n, lado.uf)).map((p) => ({ rotulo: rotulo(p, n), detalhe: detalhe(p), valor: { id: p.id, n }, texto: norm(`${p.nome} ${detalhe(p)} ${quando(n)}`) })));
      }
      return opcoes.get(chave);
    };
    const busca = campoBusca({
      rotulo: "Nome", placeholder: "Digite um nome",
      procurar: async (termos) => {
        if (naCarreira) {
          if (!opcoes.has(lado.uf)) opcoes.set(lado.uf, (await carreirasDoEstado()).map((q) => ({ rotulo: rotuloDe(q), detalhe: detalhe(q.p), valor: { id: q.p.id, n: q.p.ano }, texto: norm(`${q.eleicoes.map((p) => p.nome).join(" ")} ${detalhe(q.p)} ${anosNoGoverno(q.mandatos)}`) })));
          return filtrar(opcoes.get(lado.uf), termos);
        }
        const todas = (await Promise.all((umaEleicao ? [lado.n] : periodos).map(opcoesDe))).flat(); // o mandato mais novo vem antes
        return filtrar(todas, termos);
      },
      aoEscolher: (v) => { nota.textContent = ""; Object.assign(lado, v || { id: null }); mostrar(); },
    });
    const daVez = lado.id && (await pessoasDe(lado)).find((p) => p.id === lado.id);
    const eleito = daVez && naCarreira && (await carreirasDoEstado()).find((q) => doLado(q, lado));
    if (eleito) por(lado, eleito.p); // o escolhido podia ser um mandato que ainda não começou
    if (!daVez || (naCarreira && !eleito)) lado.id = null;
    else busca.mostrarEscolhido(eleito ? rotuloDe(eleito) : rotulo(daVez, lado.n));
    const estado = porEstado && h("select", null, h("option", { value: "" }, "Escolha o estado"), opcoesDeEstado(lado.uf).filter((o) => cargo === "estadual" || o.value !== "DF"));
    const eleicao = umaEleicao && h("select", null, periodos.map((n) => h("option", { value: n, selected: n === lado.n }, String(n))));
    busca.input.disabled = Boolean(porEstado && !lado.uf);
    for (const el of [estado, eleicao]) if (el) el.addEventListener("input", () => {
      const tinha = lado.id;
      if (estado) lado.uf = estado.value;
      if (eleicao) lado.n = Number(eleicao.value);
      lado.id = null;
      busca.input.disabled = !lado.uf;
      busca.mostrarEscolhido("");
      nota.textContent = tinha ? "Escolha outra pessoa." : "";
      mostrar();
    });
    return [estado && h("label", { class: "filter-field" }, h("span", null, "Estado"), estado),
      eleicao && h("label", { class: "filter-field" }, h("span", null, carreira ? "Uma eleição que a pessoa venceu" : "Eleição"), eleicao), busca.caixa, nota];
  }

  let montagem = 0; // trocar de cargo depressa: vale o último
  async function montar() {
    const minha = ++montagem;
    pintarModo();
    for (const b of chips) b.setAttribute("aria-pressed", String(b.dataset.cargo === cargo));
    const campos = await Promise.all(lados.map(governa() ? camposDeGoverno : ehTse(cargo) ? camposDeNome : camposDeCarreira));
    if (minha !== montagem) return;
    area.replaceChildren(...campos.map((c, i) => h("fieldset", { class: "comp-lado" }, h("legend", null, i ? "Segunda pessoa (barra dourada)" : "Primeira pessoa (barra preta)"), c)));
    mostrar();
  }
  await completarLados();
  await montar();

  const tela = h("div", { class: "container section-pad" },
    h("h1", { class: "titulo-lg" }, "Compare dois políticos"),
    abertura,
    rolarAteMarcado(h("div", { class: "pt-filtros em-linha", role: "group", "aria-label": "Cargo" }, chips)),
    escolhaDeModo, area, saida);
  tela.dataset.titulo = TITULO_BUSCA_COMPARAR;
  return tela;
}
