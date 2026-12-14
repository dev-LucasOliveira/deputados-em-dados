// ============================================================================
// Quadro Político — Aplicativo Editorial Completo (Câmara dos Deputados)
// ============================================================================

import { paginaPautas, secaoVotosDe } from "./pautas.js";
import { paginaProposta } from "./proposta.js";
import { caminho, enderecoDe, legislaturas, periodoDe } from "./legislatura.js";

const $app = document.getElementById("app");
const abaAberta = new Map(); // id do deputado -> aba, para o "voltar" cair no mesmo lugar
const cache = new Map();

function getJSON(url) {
  if (!cache.has(url)) {
    cache.set(
      url,
      caminho(url).then((real) => fetch(real)).then((r) => {
        if (!r.ok) throw new Error(`${url}: HTTP ${r.status}`);
        return r.json();
      })
    );
  }
  return cache.get(url);
}

// ---------- Helpers DOM & Formatação ----------
function h(tag, attrs = {}, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v == null || v === false) continue;
    if (k === "class") el.className = v;
    else if (k === "html") el.innerHTML = v;
    else if (k.startsWith("on") && typeof v === "function") el.addEventListener(k.slice(2), v);
    else el.setAttribute(k, v === true ? "" : String(v));
  }
  for (const child of kids.flat(Infinity)) {
    if (child != null && child !== false) {
      el.append(child.nodeType ? child : document.createTextNode(String(child)));
    }
  }
  return el;
}

const fmtInt = (n) => (n == null ? "—" : Math.round(n).toLocaleString("pt-BR"));
const fmtDec = (n) => (n == null ? "—" : n.toLocaleString("pt-BR", { maximumFractionDigits: 1 }));
const fmtPct = (n) => (n == null ? "—" : `${n.toLocaleString("pt-BR", { maximumFractionDigits: 1 })}%`);
const fmtPct0 = (n) => (n == null ? "—" : `${Math.round(n)}%`);
const fmtBRL = (n) => (n == null ? "—" : n.toLocaleString("pt-BR", { style: "currency", currency: "BRL", maximumFractionDigits: 0 }));
const fmtData = (s) => (s ? s.slice(0, 10).split("-").reverse().join("/") : "—");
const norm = (s) => (s || "").normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase();
const fichaProp = (id) => `https://www.camara.leg.br/proposicoesWeb/fichadetramitacao?idProposicao=${id}`;

// ---------- Definições de Métricas e Rankings ----------
const METRICAS = [
  { k: "projetos_peso", rot: "Projetos de peso apresentados", dica: "PL, PLP e PEC de autoria ou coautoria nesta legislatura.", fmt: fmtInt },
  { k: "projetos_peso_por_ano", rot: "Projetos de peso por ano", dica: "Projetos apresentados por ano em exercício (licenças não contam).", fmt: fmtDec },
  { k: "leis_principal", rot: "Leis como primeiro autor", dica: "Proposições legislativas que viraram norma jurídica e têm o parlamentar como primeiro signatário.", fmt: fmtInt },
  { k: "leis_coautor", rot: "Leis que assinou junto", dica: "Outras leis em que o parlamentar assina como coautor, sem ser o primeiro signatário.", fmt: fmtInt },
  { k: "participacao_votos", rot: "Participação em votações nominais", dica: "% das votações nominais do Plenário em que registrou voto enquanto estava em exercício (licenças não contam).", fmt: fmtPct, pct: true },
  { k: "presenca_plenario", rot: "Presença em sessões do Plenário", dica: "% das sessões deliberativas com presença registrada enquanto estava em exercício (licenças não contam).", fmt: fmtPct, pct: true },
  { k: "alinhamento_governo", rot: "Alinhamento com o Governo", dica: "% de votos Sim/Não iguais à orientação da liderança do Governo (mede posição, não qualidade).", fmt: fmtPct, pct: true },
  { k: "alinhamento_partido", rot: "Alinhamento com o partido", dica: "% de votos iguais à orientação do partido ou federação em que estava no dia de cada votação. Só aparece com pelo menos 20 votações orientadas.", fmt: fmtPct, pct: true },
  { k: "cota_mensal", rot: "Cota parlamentar média mensal", dica: "Despesa líquida com a CEAP por mês em exercício. O teto varia conforme o estado de origem.", fmt: fmtBRL },
  { k: "cota_teto_pct", rot: "Quanto usou do limite da cota", dica: "% do limite do seu estado usado nos dias em exercício. Permite comparar estados com limites diferentes. Pode passar de 100%: líderes e presidentes de comissão têm um adicional, e há passagens reembolsadas fora do limite.", fmt: fmtPct, pct: true },
  { k: "cota_total", rot: "Cota parlamentar acumulada", dica: "Total líquido utilizado da cota parlamentar nesta legislatura.", fmt: fmtBRL },
];

const RANKINGS = {
  leis: {
    aba: "Leis aprovadas",
    titulo: "Quem é primeiro autor de mais leis?",
    sub: "Leis em que o parlamentar é o primeiro a assinar a proposta. As que só assinou junto aparecem à parte.",
    chave: "leis_principal",
    desc: true,
    val: (d) => fmtInt(d.m.leis_principal),
    unid: (d) => `como 1º autor · ${textoCoautor(d.m)}`,
  },
  projetos: {
    aba: "Projetos apresentados",
    titulo: "Quem mais apresentou projetos de peso?",
    sub: "Projetos de Lei (PL), Lei Complementar (PLP) e Emendas à Constituição (PEC).",
    chave: "projetos_peso",
    desc: true,
    val: (d) => fmtInt(d.m.projetos_peso),
    unid: () => "projetos",
  },
  faltas: {
    aba: "Menor participação",
    titulo: "Quem menos participou de votações?",
    sub: "Menor taxa de registro em votações nominais do Plenário. Conta só o tempo em exercício, entre quem tem o tempo mínimo.",
    chave: "participacao_votos",
    desc: false,
    val: (d) => fmtPct(d.m.participacao_votos),
    unid: () => "das votações",
  },
  gastos: {
    aba: "Gastos da cota",
    titulo: "Quem mais usou do limite da cota?",
    sub: "Quanto cada um usou do limite do seu estado, nos dias em exercício. O limite é maior para quem mora longe de Brasília.",
    chave: "cota_teto_pct",
    desc: true,
    val: (d) => fmtPct(d.m.cota_teto_pct),
    unid: () => "do limite",
  },
  governo: {
    aba: "Alinhamento com o governo",
    titulo: "Quem mais votou junto com o Governo?",
    sub: "Proporção de votos Sim/Não coincidentes com a orientação da liderança do Governo.",
    chave: "alinhamento_governo",
    desc: true,
    val: (d) => fmtPct(d.m.alinhamento_governo),
    unid: () => "alinhado",
  },
};

const RANKING_COTA_REAIS = {
  titulo: "Quem mais utilizou a cota por mês?",
  sub: "Média mensal líquida da Cota para o Exercício da Atividade Parlamentar (tetos variam por UF).",
  chave: "cota_mensal",
  val: (d) => fmtBRL(d.m.cota_mensal),
  unid: () => "/mês",
};

// Comparações usam o % do limite do estado; sem ele, o valor em reais.
const chaveCota = () => (medianas.cota_teto_pct != null ? "cota_teto_pct" : "cota_mensal");
const textoCota = (m) => (m.cota_teto_pct != null ? `${fmtPct(m.cota_teto_pct)} do limite (${fmtBRL(m.cota_mensal)}/mês)` : `${fmtBRL(m.cota_mensal)}/mês`);

const GRUPOS = {
  legislativa: "Proposições legislativas (PL, PLP, PEC, PDL…)",
  fiscalizacao: "Fiscalização e controle (RIC, PFC…)",
  indicacao: "Indicações ao Executivo",
  requerimento: "Requerimentos diversos",
  parecer: "Pareceres de relatoria",
  outros: "Outras (emendas, destaques etc.)",
};

const VOTO_ROT = { S: "Sim", N: "Não", A: "Abstenção", O: "Obstrução", P: "Art. 17 (Presidência)" };

const UFS = [
  "AC", "AL", "AM", "AP", "BA", "CE", "DF", "ES", "GO", "MA", "MG",
  "MS", "MT", "PA", "PB", "PE", "PI", "PR", "RJ", "RN", "RO", "RR",
  "RS", "SC", "SE", "SP", "TO",
];

// ---------- Deputados de alto reconhecimento público ----------
// Camada 1: 30 nomes de maior apelo nacional e presença nas redes sociais.
const TOP_VIRAIS = new Set([
  209787, // Nikolas Ferreira (PL-MG)
  220645, // Erika Hilton (PSOL-SP)
  204534, // Tabata Amaral (PSB-SP)
  220639, // Guilherme Boulos (PSOL-SP)
  160541, // Arthur Lira (PP-AL)
  160674, // Hugo Motta (REPUBLICANOS-PB)
  107283, // Gleisi Hoffmann (PT-PR)
  204536, // Kim Kataguiri (MISSÃO-SP)
  156190, // Marcel van Hattem (NOVO-RS)
  220633, // Ricardo Salles (NOVO-SP)
  204535, // Sâmia Bomfim (PSOL-SP)
  204515, // André Janones (REDE-MG)
  204507, // Carla Zambelli (PL-SP)
  204374, // Bia Kicis (PL-DF)
  74646,  // Aécio Neves (PSDB-MG)
  160976, // Tiririca (PSD-SP)
  220623, // Duda Salabert (PSOL-MG)
  160601, // Pr. Marco Feliciano (PL-SP)
  220637, // Marina Silva (REDE-SP)
  220655, // Mario Frias (PL-SP)
  220568, // Gustavo Gayer (PL-GO)
  204411, // Filipe Barros (PL-PR)
  204464, // Talíria Petrone (PSOL-RJ)
  220598, // Tarcísio Motta (PSOL-RJ)
  74858,  // Lindbergh Farias (PT-RJ)
  178947, // Sóstenes Cavalcante (PL-RJ)
  220657, // André Fernandes (PL-CE)
  204369, // Caroline de Toni (PL-SC)
  204460, // Carlos Jordy (PL-RJ)
  178908, // Delegado Éder Mauro (PL-PA)
]);

// Camada 2 (completa): ~79 nomes conhecidos, incluindo lideranças de bancada e imprensa política.
const DEPUTADOS_DESTAQUE = new Set([
  ...TOP_VIRAIS,
  160541, // Arthur Lira (PP-AL)
  160674, // Hugo Motta (REPUBLICANOS-PB)
  209787, // Nikolas Ferreira (PL-MG)
  220645, // Erika Hilton (PSOL-SP)
  204534, // Tabata Amaral (PSB-SP)
  220639, // Guilherme Boulos (PSOL-SP)
  92346,  // Eduardo Bolsonaro (PL-SP)
  107283, // Gleisi Hoffmann (PT-PR)
  74646,  // Aécio Neves (PSDB-MG)
  204536, // Kim Kataguiri (UNIÃO-SP)
  156190, // Marcel van Hattem (NOVO-RS)
  220633, // Ricardo Salles (PL-SP)
  204535, // Sâmia Bomfim (PSOL-SP)
  74848,  // Jandira Feghali (PCdoB-RJ)
  204515, // André Janones (AVANTE-MG)
  204507, // Carla Zambelli (PL-SP)
  204374, // Bia Kicis (PL-DF)
  74398,  // Maria do Rosário (PT-RS)
  74858,  // Lindbergh Farias (PT-RJ)
  141470, // José Guimarães (PT-CE)
  73604,  // Rui Falcão (PT-SP)
  178975, // Baleia Rossi (MDB-SP)
  178854, // Elmar Nascimento (UNIÃO-BA)
  160527, // Aguinaldo Ribeiro (PP-PB)
  160976, // Tiririca (PL-SP)
  178908, // Delegado Éder Mauro (PL-PA)
  220654, // Delegado Paulo Bilynskyj (PL-SP)
  220642, // Delegado Bruno Lima (PP-SP)
  220623, // Duda Salabert (PDT-MG)
  206018, // Célia Xakriabá (PSOL-MG)
  204369, // Caroline de Toni (PL-SC)
  220715, // Amom Mandel (CIDADANIA-AM)
  204528, // Adriana Ventura (NOVO-SP)
  74171,  // Chico Alencar (PSOL-RJ)
  220598, // Tarcísio Motta (PSOL-RJ)
  152605, // Glauber Braga (PSOL-RJ)
  73531,  // Ivan Valente (PSOL-SP)
  74784,  // Luiza Erundina (PSOL-SP)
  178987, // Orlando Silva (PCdoB-SP)
  160601, // Pr. Marco Feliciano (PL-SP)
  178947, // Sóstenes Cavalcante (PL-RJ)
  178937, // Altineu Côrtes (PL-RJ)
  204506, // Marcos Pereira (REPUBLICANOS-SP)
  220655, // Mario Frias (PL-SP)
  220568, // Gustavo Gayer (PL-GO)
  160592, // Zeca Dirceu (PT-PR)
  204503, // Alexandre Padilha (PT-SP)
  220637, // Marina Silva (REDE-SP)
  73441,  // Celso Russomanno (REPUBLICANOS-SP)
  220611, // General Pazuello (PL-RJ)
  204572, // Capitão Alberto Neto (PL-AM)
  204464, // Talíria Petrone (PSOL-RJ)
  220615, // Pastor Henrique Vieira (PSOL-RJ)
  204407, // Fernanda Melchionna (PSOL-RS)
  204453, // Natália Bonavides (PT-RN)
  74161,  // Reginaldo Lopes (PT-MG)
  220574, // Cabo Gilberto Silva (PL-PB)
  204411, // Filipe Barros (PL-PR)
  220550, // Mauricio Marcon (PODE-RS)
  204526, // Luiz Philippe de Orleans e Bragança (PL-SP)
  220559, // Julia Zanatta (PL-SC)
  204462, // Chris Tonietto (PL-RJ)
  220552, // Tenente Coronel Zucco (REPUBLICANOS-RS)
  204441, // Otoni de Paula (MDB-RJ)
  220644, // Rosangela Moro (UNIÃO-SP)
  220683, // Beto Richa (PSDB-PR)
  204531, // Guilherme Derrite (PL-SP)
  220657, // André Fernandes (PL-CE)
  204444, // Helio Lopes (PL-RJ)
  204460, // Carlos Jordy (PL-RJ)
  204473, // General Girão (PL-RN)
  73701,  // Benedita da Silva (PT-RJ)
  74400,  // Paulo Pimenta (PT-RS)
  122158, // Pedro Paulo (PSD-RJ)
  160553, // Antonio Brito (PSD-BA)
  74159,  // Odair Cunha (PT-MG)
  220526, // Gilvan da Federal (PL-ES)
  204501, // Alencar Santana (PT-SP)
  73433,  // Arlindo Chinaglia (PT-SP)
  220665, // Clarissa Tércio (PP-PE)
]);

// ---------- Estado Base ----------
let indice, ativos, medianas, meta, afinidade, porId;

// Rótulos e cortes vêm de meta.json, para o site atravessar a troca de legislatura sozinho.
const legislatura = () => meta.legislatura;
const anoInicio = () => 2023 + 4 * (meta.legislatura - 57);
const periodo = () => `${anoInicio()}–${anoInicio() + 4}`;
// "n dias de exercício" numa legislatura madura; proporcionalmente menos no começo dela.
const minDias = (n) => Math.round((n * (meta.dias_minimos ?? 365)) / 365);
const rotuloMinimo = () => (minDias(365) >= 365 ? "1 ano" : `${minDias(365)} dias`);
// Legislatura guardada de antes do teste (56ª para trás) não tem afinidade.json.
const temTeste = () => afinidade.pautas.length > 0;
// O teste de afinidade usa votações da 57ª; depois dela, só quem estava lá tem voto.
const notaPautas = () => (legislatura() === 57 ? "" : " As pautas são da 57ª Legislatura (2023–2027): a comparação vale só para quem já era deputado.");

async function carregarBase() {
  if (!indice) {
    [indice, medianas, meta, afinidade] = await Promise.all([
      getJSON("data/deputados.json"),
      getJSON("data/medianas.json"),
      getJSON("data/meta.json"),
      getJSON("data/afinidade.json").catch(async (e) => {
        if (!(await legislaturas()).arquivada) throw e;
        return { pautas: [], niveis: {}, votos: [] };
      }),
    ]);
    if (medianas.cota_teto_pct == null) {
      METRICAS.splice(METRICAS.findIndex((m) => m.k === "cota_teto_pct"), 1);
      Object.assign(RANKINGS.gastos, RANKING_COTA_REAIS);
    }
    if (!temTeste()) for (const a of document.querySelectorAll('[data-nav="afinidade"]')) a.remove();
    ativos = indice.filter((d) => d.m.dias >= minDias(365));
    for (const el of document.querySelectorAll(".brand-leg")) el.textContent = `CÂMARA · LEG. ${legislatura()}`;
    porId = new Map(indice.map((d) => [d.id, d]));
    const elMeta = document.getElementById("rodape-meta");
    if (elMeta) {
      elMeta.textContent = `Legislatura ${legislatura()} (${periodo()}) · ${indice.length} parlamentares com exercício · atualizado em ${fmtData(meta.gerado_em)}.`;
    }
  }
}

// ---------- Componentes Reutilizáveis ----------
function imgDeputado(d) {
  const img = h("img", { src: d.urlFoto, alt: `Foto oficial de ${d.nome}`, loading: "lazy" });
  img.addEventListener("error", () => {
    img.style.opacity = "0";
  });
  return img;
}

// "outra/outras" só quando já há uma lei como primeiro autor
function textoCoautor(m) {
  const n = m.leis_coautor;
  if (!n) return m.leis_principal ? "não assinou junto nenhuma outra" : "não assinou junto nenhuma";
  const outras = m.leis_principal ? (n === 1 ? "outra " : "outras ") : "";
  return `assinou junto ${outras}${fmtInt(n)}`;
}
const textoLeis = (d) => `1º autor de ${fmtInt(d.m.leis_principal)}, ${textoCoautor(d.m)}`;
function fraseLeis(m) {
  const n = m.leis_principal;
  if (!n) return m.leis_coautor
    ? `Não é primeiro autor de nenhuma lei, mas ${textoCoautor(m)}.`
    : "Não assinou nenhuma lei, nem como primeiro autor nem junto.";
  return `É primeiro autor de ${fmtInt(n)} ${n === 1 ? "lei" : "leis"} e ${textoCoautor(m)}.`;
}

const textoLicenca = (l) =>
  `${l.motivo.startsWith("por ") ? "Afastamento" : "Licença"} ${l.fim ? `de ${fmtData(l.inicio)} a ${fmtData(l.fim)}` : `desde ${fmtData(l.inicio)}`}, ${l.motivo}`;

function avisoLicencas(d, prefixo = "") {
  const lista = d.m.licencas;
  if (!lista?.length) return null;
  const nota = "Esse tempo não conta como falta.";
  if (lista.length === 1) return h("p", { class: "notice-banner", role: "note" }, `${prefixo}${textoLicenca(lista[0])}. ${nota}`);
  return h(
    "details",
    { class: "notice-banner aviso-licencas" },
    h("summary", {}, `${prefixo}${lista.length} licenças (não contam como falta)`),
    h("ul", {}, lista.map((l) => h("li", {}, textoLicenca(l))))
  );
}

function cardDeputadoEditorial(d) {
  return h(
    "a",
    { class: "dep-card", href: `#/deputado/${d.id}` },
    h(
      "div",
      { class: "dep-photo-frame" },
      imgDeputado(d),
      h("span", { class: "dep-photo-badge" }, "foto oficial")
    ),
    h("h3", { class: "dep-card-name" }, d.nome),
    h("p", { class: "dep-card-party" }, `${d.siglaPartido} · ${d.siglaUf}`),
    h(
      "div",
      { class: "dep-card-metrics" },
      h("div", {}, h("strong", {}, fmtPct0(d.m.presenca_plenario)), h("span", {}, "presença")),
      h("div", {}, h("strong", {}, fmtInt(d.m.projetos_peso)), h("span", {}, "projetos")),
      h("div", {}, h("strong", {}, fmtInt(d.m.leis_principal)), h("span", {}, "leis, 1º autor"))
    ),
    h("p", { class: "dep-card-party" }, textoCoautor(d.m).replace(/^./, (c) => c.toUpperCase()))
  );
}

function criarTabela({ legenda, colunas, linhas }) {
  const id = "tbl-" + Math.random().toString(36).slice(2, 8);
  return h(
    "div",
    { class: "table-wrap", tabindex: "0", role: "region", "aria-labelledby": id },
    h(
      "table",
      {},
      h("caption", { id }, legenda),
      h(
        "thead",
        {},
        h("tr", {}, colunas.map((c) => h("th", { scope: "col", class: c.num ? "num" : "" }, c.rot)))
      ),
      h(
        "tbody",
        {},
        linhas.map((linha) =>
          h(
            "tr",
            {},
            linha.map((cel, i) =>
              h("td", { class: colunas[i].num ? "num" : "", "data-rot": colunas[i].rot }, cel)
            )
          )
        )
      )
    )
  );
}

function iconeLupa() {
  return h("span", {
    class: "search-icon",
    "aria-hidden": "true",
    html: `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="11" cy="11" r="7.5"/><path d="M20 20l-3.8-3.8"/></svg>`,
  });
}

// ---------- Motor de Cálculo de Afinidade & Espectro Político ----------
function calcularAfinidade(respostas, pautasSel) {
  // pautasSel: array de objetos pauta com campo .idx (posição original em afinidade.pautas)
  const pautas = pautasSel;
  const qtdPerguntas = pautas.length;

  // 1. Afinidade individual com todos os 648 deputados
  const matches = [];
  const partyAcc = new Map(); // partido -> { ig, tot }

  for (const [did, seq] of afinidade.votos) {
    const dep = porId.get(did);
    if (!dep) continue;
    let iguais = 0;
    let comuns = 0;
    for (let k = 0; k < qtdPerguntas; k++) {
      const resp = respostas[k];
      if (resp !== "S" && resp !== "N") continue;
      const votoDep = seq[pautas[k].idx]; // usa o idx original para indexar votos
      if (votoDep === "S" || votoDep === "N") {
        comuns++;
        if (votoDep === resp) iguais++;
        const st = partyAcc.get(dep.siglaPartido) || { ig: 0, tot: 0 };
        st.tot++;
        if (votoDep === resp) st.ig++;
        partyAcc.set(dep.siglaPartido, st);
      }
    }
    const minComum = Math.max(2, Math.floor(qtdPerguntas * 0.45));
    if (comuns >= minComum) {
      matches.push({ dep, iguais, comuns, pct: (100 * iguais) / comuns, seq });
    }
  }

  matches.sort((a, b) => b.pct - a.pct || b.comuns - a.comuns);

  // 2. Afinidade por Partido
  const partidos = [...partyAcc.entries()]
    .filter(([, v]) => v.tot >= Math.max(10, qtdPerguntas * 2))
    .map(([sigla, v]) => ({ sigla, pct: (100 * v.ig) / v.tot }))
    .sort((a, b) => b.pct - a.pct);

  // 3. Eixos Políticos (Econômico & Costumes/Institucional) + Governo vs Oposição
  // dir = +1 significa que votar "Sim" alinha ao polo Governista/Progressista/Estadista (-1 no eixo X clássico esq..dir -> vamos mapear -100 = Esquerda/Progressista, +100 = Direita/Conservador)
  let econSoma = 0, econN = 0;
  let costSoma = 0, costN = 0;
  let govIguais = 0, govTot = 0;

  for (let k = 0; k < qtdPerguntas; k++) {
    const resp = respostas[k];
    if (resp !== "S" && resp !== "N") continue;
    const p = pautas[k];
    // Se p.dir === 1 (pauta progressista/governista) e usuário votou Sim -> -1 (esquerda). Se votou Não -> +1 (direita).
    // Se p.dir === -1 (pauta conservadora/oposição) e usuário votou Sim -> +1 (direita). Se votou Não -> -1 (esquerda).
    const sinalDireita = (resp === "S" ? 1 : -1) * (p.dir === -1 ? 1 : -1);
    if (p.eixo === "econ") {
      econSoma += sinalDireita;
      econN++;
    } else {
      costSoma += sinalDireita;
      costN++;
    }
    if (p.gov === "Sim" || p.gov === "Não") {
      govTot++;
      const govCod = p.gov === "Sim" ? "S" : "N";
      if (resp === govCod) govIguais++;
    }
  }

  const eixoEcon = econN ? Math.round((100 * econSoma) / econN) : 0; // -100 (Estado/Redistribuição) a +100 (Mercado/Desoneração)
  const eixoCost = costN ? Math.round((100 * costSoma) / costN) : 0; // -100 (Progressista) a +100 (Conservador)
  const mediaGeral = Math.round(((econN ? eixoEcon : 0) + (costN ? eixoCost : 0)) / ((econN ? 1 : 0) + (costN ? 1 : 0) || 1));
  const govPct = govTot ? Math.round((100 * govIguais) / govTot) : null;

  let perfilRotulo = "Centro / Independente";
  if (mediaGeral <= -45) perfilRotulo = "Campo Progressista / Esquerda";
  else if (mediaGeral < -15) perfilRotulo = "Centro-Esquerda";
  else if (mediaGeral >= 45) perfilRotulo = "Campo Conservador / Direita";
  else if (mediaGeral > 15) perfilRotulo = "Centro-Direita";

  return { matches, partidos, eixoEcon, eixoCost, mediaGeral, govPct, perfilRotulo, pautas };
}

// ---------- Bloco Educativo de Pauta (Contexto + Os Dois Lados) ----------
function renderBlocoEducativoPauta(p, { aberto = true } = {}) {
  if (!p.contexto && !p.arg_sim) return null;
  const linkFonte = p.idProp ? fichaProp(p.idProp) : `https://dadosabertos.camara.leg.br/api/v2/votacoes/${p.idVotacao}`;
  return h(
    "details",
    { class: "quiz-edu", open: aberto ? true : null },
    h("summary", {}, "Entenda o contexto e os dois lados desta votação"),
    h(
      "div",
      { class: "quiz-edu-body" },
      p.contexto ? h("p", { class: "quiz-edu-context" }, h("strong", { style: "color:var(--ink);" }, "Por que isso importa: "), p.contexto) : null,
      p.arg_sim || p.arg_nao
        ? h(
            "div",
            { class: "quiz-edu-sides" },
            p.arg_sim
              ? h(
                  "div",
                  { class: "quiz-side-box side-sim" },
                  h("span", { class: "quiz-side-kicker" }, "Quem votou SIM defendeu"),
                  h("p", {}, p.arg_sim)
                )
              : null,
            p.arg_nao
              ? h(
                  "div",
                  { class: "quiz-side-box side-nao" },
                  h("span", { class: "quiz-side-kicker" }, "Quem votou NÃO argumentou"),
                  h("p", {}, p.arg_nao)
                )
              : null
          )
        : null,
      h(
        "div",
        { class: "quiz-edu-source" },
        `Votada em ${fmtData(p.data)} · `,
        h("a", { href: linkFonte, target: "_blank", rel: "noopener" }, `Consultar ficha oficial da ${p.cod} na Câmara ↗`)
      )
    )
  );
}

// ---------- Widget de Quiz (embutido na Home ou completo em #/afinidade) ----------
function criarQuizWidget({ nivelInicial = "rapido", compacto = false } = {}) {
  let nivel = nivelInicial;
  let passo = 0;
  let respostas = [];

  const wrap = h("div", {});
  const card = h("div", { class: "quiz-card", "aria-live": "polite" });

  function qtdAtual() {
    return afinidade.niveis[nivel] || 5;
  }

  function sortearPautasNivel(total) {
    // Para o completo (25) usa todas; para rápido e médio sorteia aleatoriamente do pool de 25
    if (total >= afinidade.pautas.length) return afinidade.pautas.slice();
    return afinidade.pautas.slice().sort(() => Math.random() - 0.5).slice(0, total);
  }

  let pautasSelecionadas = sortearPautasNivel(qtdAtual());

  function reiniciar(novoNivel) {
    nivel = novoNivel;
    passo = 0;
    respostas = [];
    pautasSelecionadas = sortearPautasNivel(qtdAtual());
    render();
  }

  function render() {
    const total = qtdAtual();
    const pautas = pautasSelecionadas;

    if (passo < total) {
      const p = pautas[passo];
      const steps = h(
        "div",
        { class: "quiz-steps", "aria-hidden": "true" },
        Array.from({ length: total }, (_, i) =>
          h("div", { class: "quiz-step-bar" + (i < passo ? " done" : i === passo ? " active" : "") })
        )
      );

      card.replaceChildren(
        steps,
        h("p", { class: "quiz-meta" }, `Votação ${passo + 1} de ${total} · ${p.cod} · ${p.tema}`),
        h("h3", { class: "quiz-title" }, p.titulo),
        h("p", { class: "quiz-desc" }, p.resumo),
        renderBlocoEducativoPauta(p, { aberto: !compacto && window.innerWidth >= 768 }),
        h(
          "div",
          { class: "quiz-btns" },
          h(
            "button",
            {
              type: "button",
              class: "btn-dark",
              onclick: () => {
                respostas.push("S");
                passo++;
                render();
              },
            },
            "Sim"
          ),
          h(
            "button",
            {
              type: "button",
              class: "btn-outline",
              onclick: () => {
                respostas.push("N");
                passo++;
                render();
              },
            },
            "Não"
          )
        ),
        h(
          "div",
          { style: "display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:.5rem;" },
          h(
            "button",
            {
              type: "button",
              class: "quiz-skip",
              onclick: () => {
                respostas.push("P");
                passo++;
                render();
              },
            },
            "Pular esta votação"
          ),
          passo > 0
            ? h(
                "button",
                {
                  type: "button",
                  class: "quiz-skip",
                  onclick: () => {
                    respostas.pop();
                    passo--;
                    render();
                  },
                },
                "← Voltar anterior"
              )
            : null
        )
      );
      return;
    }

    // Resultado
    const res = calcularAfinidade(respostas, pautasSelecionadas);
    const respondidas = respostas.filter((r) => r === "S" || r === "N").length;

    if (respondidas < 2 || !res.matches.length) {
      card.replaceChildren(
        h("p", { class: "mono-kicker" }, "Respostas insuficientes"),
        h("h3", { class: "quiz-title" }, "Responda ao menos 2 votações para calcular sua afinidade."),
        h("button", { type: "button", class: "btn-dark", onclick: () => reiniciar(nivel) }, "Recomeçar teste")
      );
      return;
    }

    if (compacto) {
      const top4 = res.matches.slice(0, 4);
      card.replaceChildren(
        h("p", { class: "mono-kicker" }, `Resultado · ${res.perfilRotulo}`),
        h("h3", { class: "quiz-title" }, "Deputados que mais votaram como você"),
        h(
          "ul",
          { class: "match-list", style: "margin-block: 1rem;" },
          top4.map((m) =>
            h(
              "li",
              { class: "match-item" },
              h(
                "a",
                { href: `#/deputado/${m.dep.id}` },
                imgDeputado(m.dep),
                h(
                  "div",
                  {},
                  h("strong", { style: "display:block;" }, m.dep.nome),
                  h("span", { class: "quiz-meta", style: "margin:0;" }, `${m.dep.siglaPartido} · ${m.dep.siglaUf} (${m.iguais}/${m.comuns} iguais)`)
                ),
                h("span", { class: "match-pct" }, fmtPct0(m.pct))
              )
            )
          )
        ),
        h(
          "div",
          { style: "display:flex; flex-wrap:wrap; gap:0.75rem; margin-block-start:1.25rem;" },
          h("a", { class: "btn-dark btn-sm", href: "#/afinidade?nivel=medio" }, "Fazer teste médio (12 pautas) →"),
          h("a", { class: "btn-outline btn-sm", href: "#/afinidade?nivel=completo" }, "Bússola completa (25 pautas)"),
          h("button", { type: "button", class: "quiz-skip", style: "margin:0 0 0 auto;", onclick: () => reiniciar(nivel) }, "Refazer")
        )
      );
      return;
    }

    // Resultado completo na página #/afinidade
    card.replaceChildren(renderResultadoCompletoAfinidade(res, respostas, nivel, reiniciar));
  }

  wrap.append(card);
  render();
  return { el: wrap, reiniciar };
}

function renderBussolaSVG(x, y) {
  // x: -100..100 (esquerda..direita econômica), y: -100..100 (progressista..conservador; invertido no SVG onde topo = conservador, base = progressista)
  const cx = 180 + (x / 100) * 100;
  const cy = 155 - (y / 100) * 100;
  return h("div", {
    html: `
    <svg class="compass-svg" viewBox="0 0 360 310" role="img" aria-label="Mapa político em dois eixos">
      <rect x="70" y="45" width="220" height="220" fill="#F7F5EE" stroke="#14191D" stroke-width="1"/>
      <line x1="180" y1="45" x2="180" y2="265" stroke="#B8B6AC" stroke-dasharray="3 3"/>
      <line x1="70" y1="155" x2="290" y2="155" stroke="#B8B6AC" stroke-dasharray="3 3"/>
      <text x="180" y="30" text-anchor="middle" font-family="IBM Plex Mono, monospace" font-size="10" fill="#4A5156">CONSERVADOR / ORDEM</text>
      <text x="180" y="288" text-anchor="middle" font-family="IBM Plex Mono, monospace" font-size="10" fill="#4A5156">PROGRESSISTA / DIREITOS</text>
      <text x="62" y="158" text-anchor="end" font-family="IBM Plex Mono, monospace" font-size="10" fill="#4A5156">ESTADO</text>
      <text x="298" y="158" text-anchor="start" font-family="IBM Plex Mono, monospace" font-size="10" fill="#4A5156">MERCADO</text>
      <circle cx="${cx.toFixed(1)}" cy="${cy.toFixed(1)}" r="14" fill="rgba(14,105,60,0.18)"/>
      <circle cx="${cx.toFixed(1)}" cy="${cy.toFixed(1)}" r="6.5" fill="#0E693C" stroke="#FFFFFF" stroke-width="2"/>
    </svg>`,
  });
}

function renderResultadoCompletoAfinidade(res, respostas, nivel, reiniciar) {
  const topMais = res.matches.slice(0, 8);
  const topMenos = res.matches.slice(-5).reverse();

  return h(
    "div",
    {},
    h(
      "div",
      { style: "display:flex; flex-wrap:wrap; justify-content:space-between; align-items:flex-end; gap:1rem; padding-block-end:1.25rem; border-block-end:1px solid var(--line);" },
      h(
        "div",
        {},
        h("p", { class: "mono-kicker" }, "Seu posicionamento nas votações"),
        h("h2", { class: "serif-lg" }, res.perfilRotulo),
        h(
          "p",
          { style: "color:var(--ink-soft); margin:0.4rem 0 0;" },
          `Calculado contra todos os ${indice.length} deputados da Legislatura ${legislatura()} nas pautas que você respondeu.${notaPautas()}`
        )
      ),
      h(
        "div",
        { style: "display:flex; gap:0.6rem; flex-wrap:wrap;" },
        nivel !== "completo"
          ? h(
              "button",
              {
                type: "button",
                class: "btn-dark btn-sm",
                onclick: () => reiniciar(nivel === "rapido" ? "medio" : "completo"),
              },
              nivel === "rapido" ? "Expandir para Médio (12 pautas)" : "Expandir para Completo (25 pautas)"
            )
          : null,
        h("button", { type: "button", class: "btn-outline btn-sm", onclick: () => reiniciar(nivel) }, "Refazer este teste")
      )
    ),

    h(
      "div",
      { class: "results-grid" },
      // Coluna esquerda: Deputados mais próximos e mais distantes
      h(
        "div",
        {},
        h("p", { class: "mono-kicker" }, "Maior sintonia"),
        h("h3", { class: "serif-md", style: "margin-block-end:0.85rem;" }, "Deputados que votaram mais parecido com você"),
        h(
          "ul",
          { class: "match-list" },
          topMais.map((m) =>
            h(
              "li",
              { class: "match-item" },
              h(
                "a",
                { href: `#/deputado/${m.dep.id}` },
                imgDeputado(m.dep),
                h(
                  "div",
                  {},
                  h("strong", { style: "display:block; font-size:1.02rem;" }, m.dep.nome),
                  h("span", { class: "quiz-meta", style: "margin:0;" }, `${m.dep.siglaPartido} · ${m.dep.siglaUf} · ${m.iguais} de ${m.comuns} votos iguais`)
                ),
                h("span", { class: "match-pct" }, fmtPct0(m.pct))
              )
            )
          )
        ),

        h("p", { class: "mono-kicker", style: "margin-block-start:2rem;" }, "Menor sintonia"),
        h("h3", { class: "serif-md", style: "margin-block-end:0.85rem;" }, "Quem mais divergiu das suas escolhas"),
        h(
          "ul",
          { class: "match-list" },
          topMenos.map((m) =>
            h(
              "li",
              { class: "match-item" },
              h(
                "a",
                { href: `#/deputado/${m.dep.id}` },
                imgDeputado(m.dep),
                h(
                  "div",
                  {},
                  h("strong", { style: "display:block;" }, m.dep.nome),
                  h("span", { class: "quiz-meta", style: "margin:0;" }, `${m.dep.siglaPartido} · ${m.dep.siglaUf} · ${m.iguais} de ${m.comuns} votos iguais`)
                ),
                h("span", { class: "match-pct low" }, fmtPct0(m.pct))
              )
            )
          )
        )
      ),

      // Coluna direita: Bússola 2D + Partidos + Alinhamento com Governo
      h(
        "div",
        { style: "display:grid; gap:1.5rem; align-content:start;" },
        h(
          "div",
          { class: "spectrum-card" },
          h("p", { class: "mono-kicker" }, "Bússola de votações"),
          h("h3", { class: "serif-md" }, "Seus dois eixos temáticos"),
          renderBussolaSVG(res.eixoEcon, res.eixoCost),
          h(
            "div",
            { style: "display:grid; gap:0.4rem; font-size:0.85rem; color:var(--ink-soft);" },
            h("div", {}, h("strong", {}, "Eixo Econômico: "), res.eixoEcon < -15 ? "Mais favorável ao Estado e tributação progressiva" : res.eixoEcon > 15 ? "Mais favorável ao mercado e desoneração" : "Equilibrado entre Estado e mercado"),
            h("div", {}, h("strong", {}, "Eixo Institucional / Costumes: "), res.eixoCost < -15 ? "Mais alinhado a pautas progressistas e direitos" : res.eixoCost > 15 ? "Mais alinhado a pautas conservadoras e rigor penal" : "Posição intermediária"),
            res.govPct != null
              ? h("div", {}, h("strong", {}, "Orientação do Governo Federal: "), `Você coincidiu em ${res.govPct}% das pautas com orientação.`)
              : null
          )
        ),

        h(
          "div",
          { class: "spectrum-card" },
          h("p", { class: "mono-kicker" }, "Sintonia partidária"),
          h("h3", { class: "serif-md" }, "Bancadas mais próximas das suas respostas"),
          h(
            "div",
            { class: "party-bar-list" },
            res.partidos.slice(0, 8).map((pt) =>
              h(
                "div",
                { class: "party-bar-item" },
                h("span", {}, pt.sigla),
                h("div", { class: "track-line" }, h("div", { class: "track-fill-b", style: `inline-size:${pt.pct.toFixed(1)}%` })),
                h("span", { style: "text-align:end;" }, fmtPct0(pt.pct))
              )
            )
          )
        )
      )
    ),

    // Gabarito das pautas respondidas
    h(
      "div",
      { style: "margin-block-start:2.25rem;" },
      criarTabela({
        legenda: "Suas respostas vs. placar real do Plenário da Câmara",
        colunas: [{ rot: "Proposição" }, { rot: "Tema" }, { rot: "Seu voto" }, { rot: "Plenário (Sim × Não)", num: true }, { rot: "Governo" }],
        linhas: res.pautas.map((p, i) => [
          `${p.cod} — ${p.titulo}`,
          p.tema,
          respostas[i] === "S" ? h("span", { class: "voto-S" }, "Sim") : respostas[i] === "N" ? h("span", { class: "voto-N" }, "Não") : "Pulou",
          `${fmtInt(p.placar[0])} × ${fmtInt(p.placar[1])}`,
          p.gov || "Liberado",
        ]),
      })
    )
  );
}

// ============================================================================
// PÁGINA 1: HOME EDITORIAL (Fiel às 5 referências enviadas)
// ============================================================================
async function paginaHome() {
  await carregarBase();

  // --- 1. HERO ---
  const inputBusca = h("input", {
    type: "search",
    placeholder: "Buscar deputado…",
    autocomplete: "off",
    "aria-label": "Buscar deputado pelo nome",
  });
  const dropdown = h("ul", { class: "search-dropdown", hidden: true });

  function atualizarSugestoes() {
    const q = norm(inputBusca.value.trim());
    dropdown.replaceChildren();
    if (q.length < 2) {
      dropdown.hidden = true;
      return;
    }
    const achados = indice.filter((d) => norm(d.nome).includes(q)).slice(0, 7);
    dropdown.hidden = false;
    if (!achados.length) {
      dropdown.append(h("li", { style: "padding:0.75rem; color:var(--ink-muted); font-size:0.9rem;" }, "Nenhum deputado encontrado."));
      return;
    }
    for (const d of achados) {
      dropdown.append(
        h(
          "li",
          {},
          h(
            "a",
            { href: `#/deputado/${d.id}` },
            imgDeputado(d),
            h("div", {}, h("strong", {}, d.nome), h("span", { class: "dep-meta" }, `${d.siglaPartido} · ${d.siglaUf}`))
          )
        )
      );
    }
  }
  inputBusca.addEventListener("input", atualizarSugestoes);
  const formBusca = h(
    "form",
    {
      class: "search-wrap",
      onsubmit: (e) => {
        e.preventDefault();
        const q = inputBusca.value.trim();
        const primeiro = dropdown.querySelector("a");
        if (primeiro && !dropdown.hidden) location.hash = primeiro.getAttribute("href");
        else location.hash = q ? `#/deputados?q=${encodeURIComponent(q)}` : "#/deputados";
      },
    },
    h("div", { class: "search-box" }, iconeLupa(), inputBusca, h("button", { type: "submit", class: "btn-dark btn-sm" }, "Buscar")),
    dropdown
  );
  document.addEventListener("click", (e) => {
    if (!formBusca.contains(e.target)) dropdown.hidden = true;
  });

  const secHero = h(
    "section",
    { class: "container hero-section" },
    h("p", { class: "mono-kicker" }, `Câmara dos Deputados · Legislatura ${legislatura()} · ${periodo()}`),
    h("h1", { class: "serif-xl" }, "Conheça o que", h("br"), "seu deputado", h("br"), h("em", {}, "de fato"), " fez."),
    h("p", { class: "lead-copy" }, "Projetos, votações, presença e gastos, direto dos registros oficiais.", h("br"), "Sem opinião, sem ruído de rede social."),
    formBusca,
    h(
      "div",
      { class: "hero-explore" },
      h("span", {}, "Ou explore:"),
      h("a", { class: "link-green", href: "#destaque" }, "Rankings →"),
      h("a", { class: "link-green", href: "#/comparar" }, "Comparar dois deputados →"),
      temTeste() && h("a", { class: "link-green", href: "#/afinidade" }, "Teste de afinidade →"),
      h("a", { class: "link-green", href: "#/jogos" }, "Desafios políticos →")
    )
  );

  // --- 2. FAIXA DE NÚMEROS ---
  const secStats = h(
    "section",
    { "aria-label": "Resumo da base de dados" },
    h(
      "div",
      { class: "stats-strip" },
      h("div", { class: "container", style: "display:contents;" }),
      ...[
        [fmtInt(indice.length), "deputados analisados na legislatura"],
        [fmtInt(meta.votacoes ?? 1147), "votações nominais de Plenário"],
        ...(temTeste() ? [["25", "pautas-chave no teste de afinidade"]] : []),
        ["100%", "dados públicos oficiais da Câmara"],
      ].map(([val, rot]) => h("div", { class: "stat-cell" }, h("strong", {}, val), h("span", {}, rot)))
    )
  );

  // --- 3. SEÇÃO ESCURA: "EM DESTAQUE — O que os números mostram" ---
  let rankAtivo = "leis";
  const tituloRank = h("h3", { class: "rank-panel-title" });
  const subRank = h("p", { class: "rank-panel-sub" });
  const listaRank = h("ol", { class: "rank-list" });
  const menuRank = h("div", { class: "rank-menu", role: "tablist", "aria-label": "Categorias de ranking" });

  function renderRanking() {
    const cfg = RANKINGS[rankAtivo];
    tituloRank.textContent = cfg.titulo;
    subRank.textContent = cfg.sub;

    const ordenados = ativos
      .filter((d) => d.m[cfg.chave] != null)
      .sort((a, b) => (cfg.desc ? b.m[cfg.chave] - a.m[cfg.chave] : a.m[cfg.chave] - b.m[cfg.chave]))
      .slice(0, 6);

    const maxVal = Math.max(...ordenados.map((d) => Math.abs(d.m[cfg.chave])), 1);

    listaRank.replaceChildren(
      ...ordenados.map((d, idx) =>
        h(
          "li",
          { class: "rank-row" },
          h(
            "a",
            { href: `#/deputado/${d.id}` },
            h("span", { class: "rank-num" }, String(idx + 1).padStart(2, "0")),
            h("div", {}, h("span", { class: "rank-name" }, d.nome), h("span", { class: "rank-party" }, `${d.siglaPartido} · ${d.siglaUf}`)),
            h("div", { class: "rank-val" }, h("strong", {}, cfg.val(d)), h("small", {}, cfg.unid(d))),
            h("div", { class: "rank-bar-track" }, h("div", { class: "rank-bar-fill", style: `inline-size:${Math.max(4, (100 * Math.abs(d.m[cfg.chave])) / maxVal).toFixed(1)}%` }))
          )
        )
      )
    );

    for (const btn of menuRank.children) {
      btn.setAttribute("aria-selected", String(btn.dataset.k === rankAtivo));
    }
  }

  for (const [k, cfg] of Object.entries(RANKINGS)) {
    menuRank.append(
      h(
        "button",
        {
          type: "button",
          role: "tab",
          class: "rank-tab",
          "data-k": k,
          onclick: () => {
            rankAtivo = k;
            renderRanking();
          },
        },
        h("span", {}, cfg.aba),
        h("span", { class: "dot" })
      )
    );
  }
  renderRanking();

  const secDark = h(
    "section",
    { class: "dark-band", id: "destaque" },
    h(
      "div",
      { class: "container dark-grid" },
      h(
        "div",
        {},
        h("p", { class: "mono-kicker on-dark" }, "Em destaque"),
        h("h2", { class: "serif-lg", style: "color:#fff;" }, "O que os números", h("br"), "mostram"),
        menuRank,
        h(
          "p",
          { class: "dark-footnote" },
          "Números são fatos com contexto, não notas. Períodos de licença não contam; missões oficiais e suplências ainda podem influenciar cada indicador. ",
          h("a", { href: "#/metodologia" }, "Ver metodologia")
        )
      ),
      h(
        "div",
        {},
        tituloRank,
        subRank,
        listaRank,
        h(
          "div",
          { style: "margin-block-start:1.25rem;" },
          h(
            "a",
            {
              class: "link-green",
              style: "color:var(--green-bright);",
              href: `#/deputados`,
            },
            "Explorar todos os deputados e ordenar por qualquer métrica →"
          )
        )
      )
    )
  );

  // --- 4. EXPLORAR: "Conheça quem está lá" (4 cartões editoriais) ---
  const vitrineIds = [209787, 220645, 160674, 204534]; // Nikolas, Érika Hilton, Hugo Motta, Tabata
  const vitrine = vitrineIds
    .map((id) => ativos.find((d) => d.id === id))
    .filter(Boolean);
  while (vitrine.length < 4) vitrine.push(ativos[vitrine.length * 13]);

  const secExplorar = h(
    "section",
    { class: "container section-pad" },
    h(
      "div",
      { class: "section-head" },
      h("div", {}, h("p", { class: "mono-kicker" }, "Explorar"), h("h2", { class: "serif-lg" }, "Conheça quem está lá")),
      h("a", { class: "link-green", href: "#/deputados" }, `Ver todos os ${indice.length} →`)
    ),
    h("div", { class: "dep-grid-4" }, vitrine.map(cardDeputadoEditorial))
  );

  // --- 5. FAIXA VERDE-SÁLVIA: "TESTE DE AFINIDADE — Quem votou mais parecido com você?" ---
  const quizHome = temTeste() && criarQuizWidget({ nivelInicial: "rapido", compacto: true });
  const secAfinidade = quizHome && h(
    "section",
    { class: "sage-band", id: "teste-rapido" },
    h(
      "div",
      { class: "container affinity-split" },
      h(
        "div",
        {},
        h("p", { class: "mono-kicker" }, "Teste de afinidade"),
        h("h2", { class: "serif-lg" }, "Quem votou mais", h("br"), "parecido com você?"),
        h(
          "p",
          { class: "lead-copy", style: "max-inline-size:42ch;" },
          "Responda a cinco votações reais do Plenário e veja os deputados mais próximos da sua posição. Nada é salvo."
        ),
        h(
          "p",
          { class: "quiz-meta", style: "margin-block-start:1.5rem;" },
          `Compara em tempo real com todos os ${indice.length} deputados. Quer ir além?`
        ),
        h(
          "div",
          { style: "display:flex; flex-wrap:wrap; gap:0.65rem; margin-block-start:0.85rem;" },
          h("a", { class: "btn-outline btn-sm", href: "#/afinidade?nivel=rapido" }, "Rápido (5 pautas)"),
          h("a", { class: "btn-outline btn-sm", href: "#/afinidade?nivel=medio" }, "Médio (12 pautas)"),
          h("a", { class: "btn-dark btn-sm", href: "#/afinidade?nivel=completo" }, "Completo + Bússola (25 pautas)")
        )
      ),
      quizHome.el
    )
  );

  // --- 6. COMPARADOR + MINI-JOGOS INTERATIVOS ---
  const depA = ativos.find((d) => d.nome === "Tabata Amaral") || ativos[0];
  const depB = ativos.find((d) => d.nome === "Nikolas Ferreira") || ativos[1];

  function miniRow(rot, va, vb, md, fmt) {
    const max = Math.max(va || 0, vb || 0, md || 0, 1) * 1.12;
    return h(
      "div",
      { class: "mini-bar-row" },
      h("div", { class: "mini-bar-head" }, h("span", {}, rot), h("span", {}, `mediana ${fmt(md)}`)),
      h(
        "div",
        { class: "mini-bar-pair" },
        h("span", {}, fmt(va)),
        h("div", { class: "track-line" }, h("div", { class: "track-fill-a", style: `inline-size:${((100 * (va || 0)) / max).toFixed(1)}%` }), h("div", { class: "track-median", style: `inset-inline-start:${((100 * md) / max).toFixed(1)}%` })),
        h("span", { style: "color:var(--green);" }, fmt(vb)),
        h("div", { class: "track-line" }, h("div", { class: "track-fill-b", style: `inline-size:${((100 * (vb || 0)) / max).toFixed(1)}%` }), h("div", { class: "track-median", style: `inset-inline-start:${((100 * md) / max).toFixed(1)}%` }))
      )
    );
  }

  const secDual = h(
    "section",
    { class: "container section-pad" },
    h(
      "div",
      { class: "dual-promo" },
      // Caixa Comparador
      h(
        "div",
        { class: "editorial-box" },
        h(
          "div",
          {},
          h("p", { class: "mono-kicker" }, "Comparador lado a lado"),
          h("h2", { class: "serif-md" }, "Compare dois deputados com a mediana da Câmara"),
          h("p", { style: "color:var(--ink-soft); font-size:0.95rem; margin:0.5rem 0 1.25rem;" }, `Exemplo: ${depA.nome} (${depA.siglaPartido}-${depA.siglaUf}) vs. ${depB.nome} (${depB.siglaPartido}-${depB.siglaUf})`),
          h(
            "div",
            { class: "mini-bars" },
            miniRow("Presença no Plenário", depA.m.presenca_plenario, depB.m.presenca_plenario, medianas.presenca_plenario, fmtPct0),
            miniRow("Projetos de peso", depA.m.projetos_peso, depB.m.projetos_peso, medianas.projetos_peso, fmtInt),
            medianas.cota_teto_pct != null
              ? miniRow("Limite da cota usado", depA.m.cota_teto_pct, depB.m.cota_teto_pct, medianas.cota_teto_pct, fmtPct0)
              : miniRow("Cota mensal média", depA.m.cota_mensal, depB.m.cota_mensal, medianas.cota_mensal, fmtBRL)
          )
        ),
        h(
          "div",
          { style: "display:flex; flex-wrap:wrap; gap:0.75rem;" },
          h("a", { class: "btn-dark btn-sm", href: `#/comparar?a=${depA.id}&b=${depB.id}` }, "Ver confronto completo →"),
          h("a", { class: "btn-outline btn-sm", href: "#/comparar" }, "Escolher outros dois")
        )
      ),

      // Caixa Mini-Jogos / Desafios
      h(
        "div",
        { class: "editorial-box dark" },
        h(
          "div",
          {},
          h("p", { class: "mono-kicker on-dark" }, "Desafios interativos"),
          h("h2", { class: "serif-md", style: "color:#fff;" }, "Mini-jogos para conhecer os políticos sem viés de rede social"),
          h(
            "ul",
            { style: "padding-inline-start:1.1rem; color:#B8C0C5; font-size:0.94rem; line-height:1.65; margin-block:1rem 0;" },
            h("li", {}, h("strong", { style: "color:#fff;" }, "Painel 10 (??): "), "10 políticos ocultos para adivinhar números e votos no estilo Reels/Podcast, com Modo Estúdio."),
            h("li", {}, h("strong", { style: "color:#fff;" }, "Trivia Infinita: "), "perguntas rápidas de educação política e desafios gerados sobre os deputados."),
            h("li", {}, h("strong", { style: "color:#fff;" }, "Duelo, Plenário & Escolha às Cegas: "), "compare currículos reais sem ver nome nem partido.")
          )
        ),
        h(
          "div",
          {},
          h("a", { class: "btn-outline btn-sm", style: "background:#fff; color:var(--ink); border-color:#fff;", href: "#/jogos" }, "Jogar os desafios →")
        )
      )
    )
  );

  // --- 7. POR ESTADO: "Encontre a bancada do seu estado" (grade 11 colunas) ---
  const contagemUF = {};
  for (const d of indice) contagemUF[d.siglaUf] = (contagemUF[d.siglaUf] || 0) + 1;

  const secEstados = h(
    "section",
    { class: "container section-pad section-border" },
    h(
      "div",
      { class: "section-head" },
      h("div", {}, h("p", { class: "mono-kicker" }, "Por estado"), h("h2", { class: "serif-lg" }, "Encontre a bancada do seu estado")),
      h("span", { style: "font-size:0.9rem; color:var(--ink-soft);" }, "Selecione um estado")
    ),
    h(
      "div",
      { class: "uf-grid" },
      ...UFS.map((uf) =>
        h(
          "a",
          { class: "uf-cell", href: `#/deputados?uf=${uf}`, "aria-label": `${uf}: ${contagemUF[uf] || 0} deputados` },
          h("span", { class: "uf-sigla" }, uf),
          h("span", { class: "uf-count" }, fmtInt(contagemUF[uf] || 0))
        )
      ),
      h("div", { class: "uf-filler", "aria-hidden": "true" })
    ),
    h("p", { class: "uf-caption" }, "Número de deputados que exerceram mandato por estado na legislatura, incluindo suplentes.")
  );

  return h("div", {}, secHero, secStats, secDark, secExplorar, secAfinidade, secDual, secEstados);
}

// ============================================================================
// PÁGINA 2: DIRETÓRIO DE DEPUTADOS (#/deputados)
// ============================================================================
async function paginaDeputados(params) {
  await carregarBase();
  const partidos = [...new Set(indice.map((d) => d.siglaPartido))].sort();

  const inpNome = h("input", { type: "search", placeholder: "Ex.: Tabata, Nikolas, Lira…", value: params.get("q") || "" });
  const selUf = h(
    "select",
    {},
    h("option", { value: "" }, "Todos os estados"),
    UFS.map((u) => h("option", { value: u, selected: params.get("uf") === u }, u))
  );
  const selPart = h(
    "select",
    {},
    h("option", { value: "" }, "Todos os partidos"),
    partidos.map((p) => h("option", { value: p, selected: params.get("partido") === p }, p))
  );
  const selOrd = h(
    "select",
    {},
    h("option", { value: "nome" }, "Ordem alfabética"),
    METRICAS.map((m) => h("option", { value: m.k, selected: params.get("ord") === m.k }, m.rot))
  );
  const chkAtivos = h("input", { type: "checkbox", checked: params.get("todos") !== "1" });

  const statusTxt = h("p", { class: "mono-kicker", "aria-live": "polite" });
  const grade = h("div", { class: "dep-grid-4" });
  const maisWrap = h("div", { class: "load-more-wrap" });
  let limite = 48;

  function renderLista(resetarLimite = true) {
    if (resetarLimite) limite = 48;
    const q = norm(inpNome.value.trim());
    const uf = selUf.value;
    const pt = selPart.value;
    const ord = selOrd.value;
    const so1ano = chkAtivos.checked;

    let lista = indice.filter(
      (d) =>
        (!so1ano || d.m.dias >= minDias(365)) &&
        (!q || norm(d.nome).includes(q)) &&
        (!uf || d.siglaUf === uf) &&
        (!pt || d.siglaPartido === pt)
    );

    if (ord !== "nome") {
      const asc = ord === "participacao_votos" && params.get("dir") === "asc";
      lista = lista.slice().sort((a, b) => {
        const va = a.m[ord] ?? null;
        const vb = b.m[ord] ?? null;
        if (va == null || vb == null) return (va == null) - (vb == null);
        return asc ? va - vb : vb - va;
      });
    }

    const visiveis = lista.slice(0, limite);
    statusTxt.textContent = `${lista.length} parlamentar(es) encontrados (exibindo ${visiveis.length})`;
    grade.replaceChildren(...visiveis.map(cardDeputadoEditorial));

    if (visiveis.length < lista.length) {
      maisWrap.replaceChildren(
        h(
          "button",
          {
            type: "button",
            class: "btn-outline",
            onclick: () => {
              limite += 48;
              renderLista(false);
            },
          },
          `Carregar mais deputados (${lista.length - visiveis.length} restantes)`
        )
      );
    } else {
      maisWrap.replaceChildren();
    }
  }

  [inpNome, selUf, selPart, selOrd, chkAtivos].forEach((el) => el.addEventListener("input", () => renderLista(true)));
  renderLista(true);

  return h(
    "div",
    { class: "container section-pad" },
    h("p", { class: "mono-kicker" }, `Diretório completo · Legislatura ${legislatura()}`),
    h("h1", { class: "serif-lg" }, "Deputados federais"),
    h("p", { class: "lead-copy" }, "Filtre por estado ou partido e ordene por qualquer indicador objetivo de produção, presença ou uso da cota parlamentar."),
    h(
      "div",
      { class: "filter-bar" },
      h("label", { class: "filter-field" }, h("span", {}, "Buscar nome"), inpNome),
      h("label", { class: "filter-field" }, h("span", {}, "Estado (UF)"), selUf),
      h("label", { class: "filter-field" }, h("span", {}, "Partido"), selPart),
      h("label", { class: "filter-field" }, h("span", {}, "Ordenar por"), selOrd),
      h("label", { class: "filter-check" }, chkAtivos, `Apenas com ≥ ${rotuloMinimo()} em exercício`)
    ),
    statusTxt,
    grade,
    maisWrap
  );
}

// Link de quem não está na legislatura em tela (não se reelegeu, ou é novo).
async function deputadoAusente(id) {
  const { atual, anteriores, arquivada } = await legislaturas();
  const outras = [atual, ...anteriores].filter((n) => n !== (arquivada || atual));
  return h(
    "div",
    { class: "container section-pad" },
    h("h1", { class: "serif-lg" }, "Deputado não encontrado"),
    h("p", { class: "lead-copy" }, `Não há registro deste deputado na Legislatura ${legislatura()}.`),
    outras.map((n) => h("p", {}, h("a", { class: "btn-outline btn-sm", href: enderecoDe(n, atual, `#/deputado/${id}`) }, `Procurar na Legislatura ${n} (${periodoDe(n)})`)))
  );
}

// ---------- Resumo do perfil em perguntas ----------
// "Perto do comum" = até `folga` de distância da mediana da Câmara.
function faixa(valor, comum, folga) {
  if (valor == null || comum == null) return null;
  return valor > comum + folga ? "Acima do comum" : valor < comum - folga ? "Abaixo do comum" : "Perto do comum";
}

const de100 = (n) => `${Math.round(n)} de cada 100`;

function ladoDoGoverno(a) {
  if (a >= 80) return "Quase sempre com o governo.";
  if (a >= 60) return "Mais com o governo do que contra.";
  if (a > 40) return "Dividido: ora com o governo, ora contra.";
  if (a > 20) return "Mais contra o governo do que a favor.";
  return "Quase sempre contra o governo.";
}

function comecoDaEmenta(ementa) {
  const t = (ementa || "").replace(/^[\s\S]*NOVA EMENTA:/i, "").replace(/\s+/g, " ").trim();
  return t.length <= 110 ? t : `${t.slice(0, 110).replace(/\s+\S*$/, "")}…`;
}

function blocoPergunta(pergunta, resposta, ...detalhes) {
  return h("section", { class: "pergunta" }, h("h2", {}, pergunta), h("p", { class: "pergunta-resposta" }, resposta), ...detalhes);
}

const milhar = (n) => n.toLocaleString("pt-BR", { style: "currency", currency: "BRL", notation: "compact", maximumFractionDigits: 1 });
const CARGO = { "DEPUTADO FEDERAL": "deputado federal", "DEPUTADO ESTADUAL": "deputado estadual", "DEPUTADO DISTRITAL": "deputado distrital", SENADOR: "senador", GOVERNADOR: "governador", "1º SUPLENTE": "1º suplente de senador", "2º SUPLENTE": "2º suplente de senador" };

// Frases sem gênero; "ELEITO POR QP" e "ELEITO POR MÉDIA" são a mesma notícia para o leitor.
function resultadoDaEleicao(t, ano) {
  if (!t.cargo) return `Não aparece entre os candidatos de ${ano}.`;
  const cargo = CARGO[t.cargo] || t.cargo.toLowerCase();
  const r = t.resultado || "";
  if (r.startsWith("#")) return `O TSE ainda não publicou o resultado para ${cargo}.`;
  const venceu = r.startsWith("ELEITO");
  if (/SUPLENTE|VICE/.test(t.cargo)) return `Concorreu como ${cargo} em uma chapa que ${venceu ? "venceu" : "não venceu"}.`;
  if (venceu) return `Ganhou a eleição para ${cargo}.`;
  return r === "SUPLENTE" ? `Não se elegeu ${cargo}: ficou na suplência.` : `Não se elegeu ${cargo}.`;
}

function barrasDeBens(pares) {
  const maior = Math.max(...pares.map(([, v]) => v), 1);
  return h("div", { class: "bens" }, pares.map(([ano, v]) =>
    h("div", { class: "bens-linha" },
      h("span", {}, String(ano)),
      h("span", { class: "bens-trilho" }, h("span", { class: "bens-barra", style: `inline-size:${(100 * v) / maior}%` })),
      h("strong", {}, v ? milhar(v) : "nenhum")
    )
  ));
}

function origemDaCampanha(receitas, ano) {
  const total = Object.values(receitas).reduce((s, v) => s + v, 0);
  if (!total) return null;
  const nomes = { partido: "do partido", pessoas: "de pessoas", proprio: "do próprio bolso", outros: "de outras fontes" };
  const partes = Object.entries(nomes)
    .map(([k, nome]) => [Math.round((100 * (receitas[k] || 0)) / total), nome])
    .filter(([p]) => p >= 1)
    .sort((a, b) => b[0] - a[0])
    .map(([p, nome]) => `${p}% ${nome}`);
  return `A campanha de ${ano} recebeu ${milhar(total)}: ${partes.join(", ")}.`;
}

// Na legislatura que a eleição abriu o bloco conta a chegada; na anterior, o que veio depois.
function blocoEleicao(t, tse) {
  if (!t || (!t.cargo && t.bens_antes == null)) return null;
  const chegada = tse.ano < anoInicio();
  const bens = [[tse.anterior, t.bens_antes], [tse.ano, t.bens]].filter(([, v]) => v != null);
  return h(
    "section",
    { class: "pergunta pergunta-larga" },
    h("h2", {}, chegada ? "Como chegou lá?" : `E na eleição de ${tse.ano}?`),
    h("p", { class: "pergunta-resposta" }, resultadoDaEleicao(t, tse.ano)),
    t.votos > 0 && h("p", {}, `Recebeu ${fmtInt(t.votos)} votos.`),
    t.receitas && h("p", {}, origemDaCampanha(t.receitas, tse.ano)),
    bens.length > 0 && h("h3", {}, "Bens que declarou à Justiça Eleitoral"),
    bens.length > 0 && barrasDeBens(bens),
    h("p", { class: "pergunta-fonte" }, "Fonte: TSE. Os bens são informados pela própria pessoa, sem correção pela inflação; um aumento não indica irregularidade.")
  );
}

// Emenda só vale na legislatura que a apresentou: arquivo de outra não aparece.
function blocoEmendas(e, emendas) {
  if (!e || emendas.anos[0] <= anoInicio()) return null;
  const parte = (v) => Math.round((100 * v) / e.total);
  const [primeiro, ultimo] = [emendas.anos[0], emendas.anos[emendas.anos.length - 1]];
  return h(
    "section",
    { class: "pergunta pergunta-larga" },
    h("h2", {}, "Para onde mandou dinheiro?"),
    h("p", { class: "pergunta-resposta" }, `${milhar(e.total)} em emendas pagas${primeiro === ultimo ? ` em ${primeiro}` : `, de ${primeiro} a ${ultimo}`}.`),
    h("p", {}, "Emenda é a parte do orçamento federal que cada deputado escolhe onde aplicar."),
    e.herdado > 0 && h("p", {}, `${e.herdado >= e.total ? "Todo esse valor é" : `Desse total, ${milhar(e.herdado)} são`} de emendas que eram de um ex-parlamentar e passaram para o nome de quem assumiu.`),
    e.cidades.length > 0 && h("h3", {}, e.n_cidades > e.cidades.length ? `Cidades que mais receberam, entre ${fmtInt(e.n_cidades)}` : "Cidades que receberam"),
    e.cidades.length > 0 && h("ul", {}, e.cidades.map(([cidade, uf, v]) => h("li", {}, `${nomeDeCidade(cidade)} (${uf}): ${milhar(v)}`))),
    e.cidades.length > 0 && h("p", {}, "Conta a cidade de quem recebeu: prefeituras, órgãos, entidades e empresas."),
    parte(e.especial) >= 1 && h("p", {}, `${parte(e.especial)}% foi por “emenda Pix”: cai direto no caixa da prefeitura ou do estado, sem obra ou serviço definido na emenda.`),
    parte(e.sem_destino) >= 1 && h("p", {}, `De ${parte(e.sem_destino)}% não dá para saber o destino: a base só registra o repasse pelo Banco do Brasil.`),
    h("p", { class: "pergunta-fonte" }, `Fonte: Portal da Transparência, pagamentos até ${emendas.ate}. Só emendas individuais; as de comissão e de bancada não são de uma pessoa só.`)
  );
}

// O Portal grava as cidades em maiúsculas.
const nomeDeCidade = (c) => c.toLocaleLowerCase("pt-BR").replace(/(^|[\s'-])(\p{L})/gu, (_, a, b) => a + b.toLocaleUpperCase("pt-BR")).replace(/ (D[aeo]s?|E) /g, (t) => t.toLowerCase()).replace(/ D'/g, " d'");

// Sem os dados de gabinete (ou com pouco tempo em exercício), fica só a cota.
function blocoCusto(m, c, custo, verGastos) {
  const linha = (...t) => h("p", {}, ...t);
  const completo = c?.mensal != null && m.cota_mensal != null;
  const comparado = (valor, comum) => {
    const f = faixa(valor, comum, comum * 0.15);
    return f ? ` ${f}, que é ${fmtBRL(comum)}.` : "";
  };
  const usoDaCota = () => {
    if (m.cota_teto_pct == null) return `${comparado(m.cota_mensal, medianas.cota_mensal)} O limite muda de um estado para outro.`;
    const f = faixa(m.cota_teto_pct, medianas.cota_teto_pct, medianas.cota_teto_pct * 0.15);
    return ` Usou ${Math.round(m.cota_teto_pct)}% do limite do seu estado.${f ? ` ${f}, que é ${Math.round(medianas.cota_teto_pct)}%.` : ""}`;
  };
  const resposta = completo
    ? `Cerca de ${milhar(custo.salario + c.mensal + m.cota_mensal)} por mês.`
    : m.cota_mensal == null ? "Ficou pouco tempo em exercício para calcular a média." : `${fmtBRL(m.cota_mensal)} por mês de cota parlamentar.`;
  const parte = (nome, ...t) => h("li", {}, h("strong", {}, `${nome}: `), ...t);

  return blocoPergunta(
    completo ? "Quanto custa?" : "Quanto gasta?",
    resposta,
    completo
      ? h(
          "ul",
          {},
          parte("Salário", `${fmtBRL(custo.salario)} brutos, igual para todos.`),
          parte("Equipe do gabinete", `${fmtBRL(c.mensal)} em média.${comparado(c.mensal, custo.mediana_gabinete)}`, c.pessoas > 0 ? ` Hoje são ${fmtInt(c.pessoas)} pessoas.` : ""),
          parte("Cota para despesas do mandato", `${fmtBRL(m.cota_mensal)} em média.${usoDaCota()}`)
        )
      : linha("A cota paga despesas do mandato. Salário e equipe não entram nessa conta.", m.cota_mensal != null ? usoDaCota() : ""),
    completo && c.moradia && linha(c.moradia === "imovel" ? "Mora em apartamento funcional da Câmara." : "Recebe auxílio-moradia."),
    completo && h("p", { class: "pergunta-fonte" }, "Fonte: Câmara dos Deputados. Não entram 13º, moradia, saúde nem viagens oficiais."),
    h("button", { type: "button", class: "btn-outline btn-sm", onclick: verGastos }, "Ver em que gastou")
  );
}

// Dias no Plenário somados na legislatura, como a Câmara publica. Ano faltando: não mostrar soma parcial.
function diasNoPlenario(presenca, id) {
  if (presenca?.legislatura !== legislatura()) return null;
  const porAno = presenca.deputados[id];
  if (!porAno || !presenca.anos.every((a) => porAno[a])) return null;
  const [presente, justificadas, sem] = [0, 1, 2].map((i) => presenca.anos.reduce((s, a) => s + porAno[a][i], 0));
  const total = presente + justificadas + sem;
  return total >= 10 ? { presente, justificadas, sem, total } : null; // o mesmo mínimo do %
}

function linhasDoPlenario(dias, comum) {
  const nDias = (n) => `${fmtInt(n)} ${n === 1 ? "dia" : "dias"}`;
  const item = (nome, n) => h("li", {}, h("strong", {}, `${nome}: `), nDias(n));
  return [
    h("p", {}, `Dias com sessão no Plenário enquanto era deputado: ${fmtInt(dias.total)}.`),
    h("ul", {}, item("Presente", dias.presente), item("Faltou com justificativa", dias.justificadas), item("Faltou sem justificativa", dias.sem)),
    h("p", {}, `O comum, a cada 100 dias: ${comum.presente} presente e ${comum.sem_justificativa} de falta sem justificativa.`),
    h("p", { class: "pergunta-fonte" }, "Fonte: Câmara dos Deputados, que decide quais justificativas aceita (doença e missão oficial, por exemplo)."),
  ];
}

function perguntasDoPerfil(d, verGastos, tse, emendas, custo, presenca) {
  const m = d.m;
  const linha = (...t) => h("p", {}, ...t);

  const comparecimento = faixa(m.participacao_votos, medianas.participacao_votos, 5);
  const dias = diasNoPlenario(presenca, d.id);
  const aparece = blocoPergunta(
    "Aparece para votar?",
    m.participacao_votos == null ? "Ficou pouco tempo em exercício para medir." : `Votou em ${de100(m.participacao_votos)} votações.`,
    comparecimento && linha(`${comparecimento}, que é ${Math.round(medianas.participacao_votos)}.`),
    // Sem os dias separados, fica a porcentagem de sessões.
    ...(dias
      ? linhasDoPlenario(dias, presenca.comum)
      : [m.presenca_plenario != null && linha(`Registrou presença em ${de100(m.presenca_plenario)} sessões do Plenário (o comum: ${Math.round(medianas.presenca_plenario)}).`)])
  );

  const lado = blocoPergunta(
    "De que lado vota?",
    m.alinhamento_governo == null ? "Há poucos votos para dizer." : ladoDoGoverno(m.alinhamento_governo),
    m.alinhamento_governo != null && linha(`Votou como o governo orientou em ${de100(m.alinhamento_governo)} vezes.`),
    m.alinhamento_partido != null && m.alinhamento_partido < 80 && linha(`Diverge do próprio partido mais que o comum: seguiu a orientação em ${de100(m.alinhamento_partido)} vezes.`)
  );

  const temas = d.temas.slice(0, 3).map(([t]) => t);
  const leis = d.proposicoes.filter((p) => p.lei && p.principal).slice(0, 2);
  const trabalho = blocoPergunta(
    "Pelo que trabalha?",
    temas.length ? `Temas mais frequentes: ${temas.join("; ")}.` : "Sem temas registrados nos projetos.",
    linha(`Assinou ${fmtInt(m.projetos_peso)} projetos de lei ou de mudança na Constituição, como autor ou coautor (o comum: ${fmtInt(medianas.projetos_peso)}).`),
    linha(fraseLeis(m)),
    leis.length > 0 &&
      h("ul", {}, leis.map((p) => h("li", {}, h("a", { class: "table-link", href: p.url || fichaProp(p.id), target: "_blank", rel: "noopener" }, `${p.tipo} ${p.numero}/${p.ano}`), `: ${comecoDaEmenta(p.ementa)}`)))
  );

  const quanto = blocoCusto(m, custo?.deputados[d.id], custo, verGastos);

  return h("div", { class: "perguntas" }, aparece, lado, trabalho, quanto, emendas && blocoEmendas(emendas.deputados[d.id], emendas), tse && blocoEleicao(tse.deputados[d.id], tse));
}

// ============================================================================
// PÁGINA 3: PERFIL DO DEPUTADO (#/deputado/:id)
// ============================================================================
async function paginaDeputado(id) {
  await carregarBase();
  if (!porId.has(Number(id))) return deputadoAusente(id);
  const [d, vots, tse, emendas, custo, presenca] = await Promise.all([
    getJSON(`data/deputados/${id}.json`),
    getJSON("data/votacoes.json"),
    getJSON("data/tse.json").catch(() => null), // sem o arquivo, o perfil fica sem o bloco
    getJSON("data/emendas.json").catch(() => null),
    getJSON("data/custo.json").catch(() => null),
    getJSON("data/presenca.json").catch(() => null),
  ]);

  const painel = h("div", { role: "tabpanel" });
  const barraAbas = h("div", { class: "tabs-bar", role: "tablist" });

  const dep = { id: Number(d.id), nome: d.nome };
  let abaVotos;

  const secoes = {
    resumo: () =>
      h(
        "div",
        {},
        perguntasDoPerfil(d, () => ativarAba("gastos"), tse, emendas, custo, presenca),
        h("h2", { class: "pt-sub" }, "Últimos votos"),
        secaoVotosDe(dep, d.votos, vots, { resumo: true, verTodas: () => ativarAba("votos") }),
        h(
          "details",
          { class: "todos-numeros" },
          h("summary", {}, "Ver todos os números"),
          h(
          "div",
          { class: "kpi-grid" },
          METRICAS.map((m) =>
            h(
              "div",
              { class: "kpi-cell", title: m.dica },
              h("div", { class: "kpi-label" }, m.rot),
              h("div", { class: "kpi-value" }, m.fmt(d.m[m.k])),
              h("div", { class: "kpi-median" }, `Mediana Câmara: ${m.fmt(medianas[m.k])}`)
            )
          )
        ),
        h(
          "div",
          { class: "results-grid", style: "margin-block-start:2.25rem;" },
          criarTabela({
            legenda: "Produção por categoria de proposição (autoria ou coautoria)",
            colunas: [{ rot: "Grupo" }, { rot: "Quantidade", num: true }],
            linhas: Object.entries(d.m.por_grupo)
              .sort((a, b) => b[1] - a[1])
              .map(([g, n]) => [GRUPOS[g] || g, fmtInt(n)]),
          }),
          d.temas.length
            ? criarTabela({
                legenda: "Áreas temáticas mais frequentes nos projetos",
                colunas: [{ rot: "Tema oficial da Câmara" }, { rot: "Projetos", num: true }],
                linhas: d.temas.map(([t, n]) => [t, fmtInt(n)]),
              })
            : h("div", {})
        )
        )
      ),
    proposicoes: () => renderAbaProposicoes(d),
    // Guardada: trocar de aba não perde os filtros nem o que já foi carregado.
    votos: () => (abaVotos ||= secaoVotosDe(dep, d.votos, vots)),
    gastos: () => renderAbaGastos(d, custo?.deputados[d.id]),
  };

  const abas = [
    ["resumo", "Visão geral"],
    ["votos", "Como votou"],
    ["proposicoes", `Proposições (${d.proposicoes.length})`],
    ["gastos", "Gastos"],
  ];

  function ativarAba(k) {
    abaAberta.set(id, k);
    for (const b of barraAbas.children) b.setAttribute("aria-selected", String(b.dataset.k === k));
    painel.replaceChildren(secoes[k]());
  }

  for (const [k, rot] of abas) {
    barraAbas.append(h("button", { type: "button", role: "tab", class: "tab-btn", "data-k": k, onclick: () => ativarAba(k) }, rot));
  }
  ativarAba(abaAberta.get(id) || "resumo");

  return h(
    "div",
    { class: "container section-pad" },
    h("p", { style: "margin:0 0 1rem;" }, h("a", { class: "link-green", href: "#/deputados" }, "← Todos os deputados")),
    h(
      "div",
      { class: "profile-hero" },
      h(
        "div",
        { class: "profile-top-mobile" },
        h("div", { class: "profile-portrait" }, imgDeputado(d)),
        h(
          "div",
          { style: "min-inline-size:0;" },
          h("p", { class: "mono-kicker" }, `${d.siglaPartido} · ${d.siglaUf}`),
          h("h1", { class: "serif-lg" }, d.nome),
          h("p", { class: "quiz-meta", style: "margin:0.35rem 0 0;" }, d.m.dias ? `Em exercício entre ${fmtData(d.m.inicio)} e ${fmtData(d.m.fim)} · ${fmtInt(d.m.dias)} dias` : "Sem período em exercício registrado")
        )
      ),
      h(
        "div",
        {},
        h(
          "div",
          { style: "display:flex; flex-wrap:wrap; gap:0.65rem;" },
          h("a", { class: "btn-dark btn-sm", href: `#/comparar?a=${d.id}` }, "Comparar deputado"),
          h("a", { class: "btn-outline btn-sm", href: d.pagina_camara, target: "_blank", rel: "noopener" }, "Ficha na Câmara ↗")
        )
      )
    ),
    avisoLicencas(d),
    d.m.avisos.map((av) => h("p", { class: "notice-banner", role: "note" }, "Nota de contexto: ", av)),
    barraAbas,
    painel
  );
}

function renderAbaProposicoes(d) {
  const tipos = [...new Set(d.proposicoes.map((p) => p.tipo))].sort();
  const selTipo = h("select", {}, h("option", { value: "" }, "Todos os tipos"), tipos.map((t) => h("option", { value: t }, t)));
  const inpBusca = h("input", { type: "search", placeholder: "Palavra-chave na ementa…" });
  const chkLei = h("input", { type: "checkbox" });
  const area = h("div", {});
  let lim = 30;

  function atualizar(resetar = true) {
    if (resetar) lim = 30;
    const q = norm(inpBusca.value.trim());
    const filtradas = d.proposicoes.filter(
      (p) => (!selTipo.value || p.tipo === selTipo.value) && (!chkLei.checked || p.lei) && (!q || norm(p.ementa).includes(q))
    );
    const visiveis = filtradas.slice(0, lim);
    area.replaceChildren(
      h("p", { class: "mono-kicker" }, `${filtradas.length} proposição(ões) encontradas (exibindo ${visiveis.length})`),
      criarTabela({
        legenda: "Proposições legislativas e de fiscalização (com link para o inteiro teor)",
        colunas: [{ rot: "Proposição" }, { rot: "Data", num: true }, { rot: "Ementa" }, { rot: "Situação" }],
        linhas: visiveis.map((p) => [
          h(
            "a",
            { class: "table-link", href: p.url || fichaProp(p.id), target: "_blank", rel: "noopener" },
            `${p.tipo} ${p.numero}/${p.ano}`,
            p.principal ? "" : " (coautor)"
          ),
          fmtData(p.data),
          p.ementa,
          h("span", { class: "badge" + (p.lei ? " lei" : "") }, p.lei ? "Virou lei" : p.situacao || "Em tramitação"),
        ]),
      }),
      ...(visiveis.length < filtradas.length
        ? [
            h(
              "div",
              { class: "load-more-wrap" },
              h(
                "button",
                {
                  type: "button",
                  class: "btn-outline",
                  onclick: () => {
                    lim += 40;
                    atualizar(false);
                  },
                },
                `Mostrar mais proposições (${filtradas.length - visiveis.length} restantes)`
              )
            ),
          ]
        : [])
    );
  }

  [selTipo, inpBusca, chkLei].forEach((el) => el.addEventListener("input", () => atualizar(true)));
  atualizar(true);

  return h(
    "div",
    {},
    h(
      "div",
      { class: "filter-bar", style: "margin-block-start:0;" },
      h("label", { class: "filter-field" }, h("span", {}, "Tipo"), selTipo),
      h("label", { class: "filter-field" }, h("span", {}, "Buscar na ementa"), inpBusca),
      h("label", { class: "filter-check" }, chkLei, "Somente as que viraram lei")
    ),
    area
  );
}

function tituloVotacao(v) {
  return v.prop ? `${v.prop} — ${v.descricao}` : v.descricao;
}
function linkVotacao(v) {
  return v.idProp ? fichaProp(v.idProp) : `https://dadosabertos.camara.leg.br/api/v2/votacoes/${v.id}`;
}

// Nomes da cota como a Câmara publica → em português comum. Categoria nova cai na limpeza do texto cru.
const CATEGORIAS_COTA = {
  "divulgacao da atividade parlamentar": "Divulgação do mandato",
  "locacao ou fretamento de veiculos automotores": "Aluguel de veículos",
  "manutencao de escritorio de apoio a atividade parlamentar": "Escritório de apoio",
  "passagem aerea sigepa": "Passagem aérea (comprada pelo sistema da Câmara)",
  "passagem aerea rpa": "Passagem aérea (por requisição à companhia)",
  "passagem aerea reembolso": "Passagem aérea (reembolso)",
  "passagem aerea missao oficial": "Passagem aérea em missão oficial",
  "combustiveis e lubrificantes": "Combustível",
  "telefonia": "Telefone",
  "hospedagem exceto do parlamentar no distrito federal": "Hospedagem fora de Brasília",
  "servico de taxi pedagio e estacionamento": "Táxi, pedágio e estacionamento",
  "fornecimento de alimentacao do parlamentar": "Alimentação do deputado",
  "passagens terrestres maritimas ou fluviais": "Passagem por terra ou água",
  "complementacao do auxilio moradia": "Complemento do auxílio-moradia",
  "servicos postais": "Correios",
  "servico de seguranca prestado por empresa especializada": "Segurança particular",
  "assinatura de publicacoes": "Assinatura de jornais e publicações",
  "locacao ou fretamento de aeronaves": "Aluguel de avião ou helicóptero",
  "locacao ou fretamento de embarcacoes": "Aluguel de barco",
  "aquisicao de tokens e certificados digitais": "Certificado digital",
  "participacao em curso palestra ou evento similar": "Cursos e eventos",
  "consultorias pesquisas e trabalhos tecnicos": "Consultorias e estudos",
};
const chaveTexto = (s) => norm(s).replace(/[^a-z0-9]+/g, " ").trim();
const nomeCategoria = (cat) => CATEGORIAS_COTA[chaveTexto(cat)] || cat.replace(/\s+,\s*/g, ", ").replace(/\.\s*$/, "");

// Só o que os arquivos da Câmara mostram; categoria desconhecida recebe o texto geral.
function explicaNegativo(cat) {
  const k = chaveTexto(cat);
  if (k === "complementacao do auxilio moradia")
    return "parte da cota pode completar o aluguel do deputado em Brasília. A Câmara publica esses lançamentos com sinal de menos, e por isso eles diminuem o total.";
  if (k === "passagem aerea missao oficial")
    return "a Câmara publica esses lançamentos como débito, com sinal de menos, sem detalhar o motivo. Eles diminuem o total.";
  return "os abatimentos registrados pela Câmara (como o estorno de uma passagem não usada) somam mais que os gastos. A diferença diminui o total.";
}

// Junta grafias do mesmo fornecedor: acento, caixa, pontuação e "LTDA/EIRELI/ME…" no fim.
function juntarFornecedores(lista) {
  const grupos = new Map();
  for (const [nome, val] of lista) {
    const limpo = nome.replace(/\*+/g, "").replace(/^cia a[eé]rea\s*-\s*/i, "").trim();
    const base = chaveTexto(limpo).replace(/( (ltda|eireli|epp|me|s a|sa))+$/, "");
    const k = base.replace(/ /g, "") || limpo;
    const g = grupos.get(k);
    if (g) g[1] += val;
    else grupos.set(k, [limpo, val]); // a lista vem do maior para o menor: fica a grafia principal
  }
  return [...grupos.values()].sort((a, b) => b[1] - a[1]);
}

const MESES = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"];

function barras(linhas, maior) {
  return h("div", { class: "bens cota-barras" }, linhas.map(([rot, v]) =>
    h("div", { class: "bens-linha" },
      h("span", {}, rot),
      h("span", { class: "bens-trilho", "aria-hidden": "true" }, h("span", { class: "bens-barra", style: `inline-size:${(100 * Math.max(v, 0)) / maior}%` })),
      h("strong", {}, fmtBRL(v))
    )
  ));
}

// Um total por ano e, dentro de cada ano, os meses na mesma escala.
function graficoCota(serie) {
  if (!serie.length) return null;
  const anos = new Map();
  for (const [ym, v] of serie) {
    const [ano, mes] = ym.split("-");
    if (!anos.has(ano)) anos.set(ano, []);
    anos.get(ano).push([MESES[Number(mes) - 1], v]);
  }
  const totais = [...anos].map(([ano, m]) => [ano, m.reduce((s, [, v]) => s + v, 0)]).reverse();
  const maiorMes = Math.max(...serie.map(([, v]) => v), 1);
  return h(
    "section",
    { class: "cota-grafico" },
    h("h3", {}, "Gasto da cota por ano"),
    barras(totais, Math.max(...totais.map(([, v]) => v), 1)),
    totais.map(([ano], i) =>
      h("details", { open: i === 0 }, h("summary", {}, `Mês a mês em ${ano}`), barras(anos.get(ano), maiorMes))
    ),
    serie.some(([, v]) => v < 0) && h("p", { class: "cota-nota" }, "Mês com valor negativo: os abatimentos lançados pela Câmara passaram os gastos daquele mês.")
  );
}

function renderAbaGastos(d, c) {
  const total = d.m.cota_total;
  return h(
    "div",
    { style: "display:grid; gap:2rem;" },
    h(
      "p",
      { style: "margin:0; color:var(--ink-soft);" },
      "Total líquido acumulado na legislatura: ",
      h("strong", { style: "color:var(--ink);" }, fmtBRL(total)),
      ` · Média mensal: ${fmtBRL(d.m.cota_mensal)} (mediana da Câmara: ${fmtBRL(medianas.cota_mensal)}).`,
      d.m.cota_teto_pct != null ? ` Usou ${fmtPct(d.m.cota_teto_pct)} do limite do seu estado (mediana: ${fmtPct(medianas.cota_teto_pct)}).` : null
    ),
    c?.total > 0 &&
      criarTabela({
        legenda: "Equipe do gabinete (verba de gabinete) por ano",
        colunas: [{ rot: "Ano" }, { rot: "Valor gasto", num: true }, { rot: "Meses publicados", num: true }],
        // Mesmos meses da média: os anteriores à legislatura são de outro mandato.
        linhas: Object.entries(c.anos)
          .map(([ano, lista]) => [ano, lista.filter((v, i) => v > 0 && !(Number(ano) === anoInicio() && i === 0))])
          .filter(([, lista]) => lista.length)
          .reverse()
          .map(([ano, lista]) => [ano, fmtBRL(lista.reduce((s, v) => s + v, 0)), fmtInt(lista.length)]),
      }),
    criarTabela({
      legenda: "Despesas da Cota Parlamentar por categoria",
      colunas: [{ rot: "Categoria de despesa" }, { rot: "Valor líquido", num: true }, { rot: "% do total", num: true }],
      // Percentual de valor negativo (ou sobre total zerado) não diz nada: fica o traço.
      linhas: d.cota_categorias.map(([cat, val]) => [nomeCategoria(cat), fmtBRL(val), fmtPct(total > 0 && val >= 0 ? (100 * val) / total : null)]),
    }),
    d.cota_categorias.some(([, v]) => v < 0) &&
      h(
        "div",
        { class: "cota-nota" },
        d.cota_categorias.filter(([, v]) => v < 0).map(([cat]) => h("p", {}, h("strong", {}, `Por que "${nomeCategoria(cat)}" está negativo? `), "Nesta categoria, " + explicaNegativo(cat)))
      ),
    h(
      "div",
      { class: "results-grid", style: "margin-block-start:0;" },
      criarTabela({
        legenda: "Principais fornecedores contratados",
        colunas: [{ rot: "Fornecedor" }, { rot: "Total recebido", num: true }],
        linhas: juntarFornecedores(d.cota_fornecedores).map(([f, val]) => [f, fmtBRL(val)]),
      }),
      graficoCota(d.cota_mensal_serie)
    )
  );
}

// ============================================================================
// PÁGINA 4: COMPARADOR LADO A LADO (#/comparar)
// ============================================================================
async function paginaComparar(params) {
  await carregarBase();
  const rotulo = (d) => `${d.nome} (${d.siglaPartido}-${d.siglaUf})`;
  const datalist = h("datalist", { id: "dl-deputados" }, indice.map((d) => h("option", { value: rotulo(d) })));

  const padraoA = porId.get(Number(params.get("a"))) || ativos.find((d) => d.nome === "Tabata Amaral") || ativos[0];
  const padraoB = porId.get(Number(params.get("b"))) || (params.get("a") ? null : ativos.find((d) => d.nome === "Nikolas Ferreira") || ativos[1]);

  const inpA = h("input", { type: "search", list: "dl-deputados", placeholder: "Digite o nome do Deputado A…", value: padraoA ? rotulo(padraoA) : "" });
  const inpB = h("input", { type: "search", list: "dl-deputados", placeholder: "Digite o nome do Deputado B…", value: padraoB ? rotulo(padraoB) : "" });
  const saida = h("div", { "aria-live": "polite" });

  function resolver(txt) {
    const t = txt.trim();
    if (!t) return null;
    return indice.find((d) => rotulo(d) === t) || indice.find((d) => norm(d.nome) === norm(t)) || indice.find((d) => norm(d.nome).includes(norm(t)));
  }

  async function atualizarComparacao() {
    const a = resolver(inpA.value);
    const b = resolver(inpB.value);
    if (!a || !b) {
      saida.replaceChildren(h("p", { style: "color:var(--ink-muted);" }, "Selecione o segundo deputado acima para exibir a comparação completa."));
      return;
    }
    history.replaceState(null, "", `#/comparar?a=${a.id}&b=${b.id}`);
    saida.replaceChildren(h("p", { class: "mono-kicker" }, "Cruzando histórico de votações e produção…"));
    const [da, db, vots] = await Promise.all([
      getJSON(`data/deputados/${a.id}.json`),
      getJSON(`data/deputados/${b.id}.json`),
      getJSON("data/votacoes.json"),
    ]);
    saida.replaceChildren(renderConfronto(da, db, vots));
  }

  [inpA, inpB].forEach((el) => el.addEventListener("change", atualizarComparacao));
  setTimeout(atualizarComparacao, 0);

  return h(
    "div",
    { class: "container section-pad" },
    datalist,
    h("p", { class: "mono-kicker" }, "Comparador objetivo"),
    h("h1", { class: "serif-lg" }, "Dois deputados, frente a frente"),
    h("p", { class: "lead-copy" }, "Compare produção, presença, alinhamento e cota parlamentar. O traço âmbar em cada barra marca a mediana da Câmara."),
    h(
      "div",
      { class: "comp-pickers" },
      h("label", { class: "filter-field" }, h("span", {}, "Deputado A (barra escura)"), inpA),
      h("label", { class: "filter-field" }, h("span", {}, "Deputado B (barra verde)"), inpB)
    ),
    saida
  );
}

function renderConfronto(a, b, vots) {
  const mapaB = new Map(b.votos);
  let iguais = 0;
  const divergencias = [];
  for (const [idx, ca] of a.votos) {
    const cb = mapaB.get(idx);
    if (!cb) continue;
    if (ca === cb) iguais++;
    else if (vots[idx]) divergencias.push([vots[idx], ca, cb]);
  }
  const comuns = iguais + divergencias.length;
  divergencias.reverse();

  return h(
    "div",
    {},
    h(
      "div",
      { class: "comp-headers" },
      h(
        "div",
        { class: "comp-dep-box" },
        imgDeputado(a),
        h("div", {}, h("strong", { class: "serif-md", style: "display:block;" }, a.nome), h("span", { class: "quiz-meta" }, `${a.siglaPartido} · ${a.siglaUf}`), h("div", {}, h("a", { class: "link-green", href: `#/deputado/${a.id}` }, "Abrir perfil →")))
      ),
      h(
        "div",
        { class: "comp-dep-box side-b" },
        imgDeputado(b),
        h("div", {}, h("strong", { class: "serif-md", style: "display:block;" }, b.nome), h("span", { class: "quiz-meta" }, `${b.siglaPartido} · ${b.siglaUf}`), h("div", {}, h("a", { class: "link-green", href: `#/deputado/${b.id}` }, "Abrir perfil →")))
      )
    ),
    avisoLicencas(a, `${a.nome}: `),
    avisoLicencas(b, `${b.nome}: `),
    ...a.m.avisos.map((av) => h("p", { class: "notice-banner" }, `${a.nome}: ${av}`)),
    ...b.m.avisos.map((av) => h("p", { class: "notice-banner" }, `${b.nome}: ${av}`)),

    // Resumo de concordância em votações
    comuns
      ? h(
          "div",
          { class: "kpi-grid", style: "margin-block-end:1.75rem;" },
          h("div", { class: "kpi-cell" }, h("div", { class: "kpi-label" }, "Votações nominais em comum"), h("div", { class: "kpi-value" }, fmtInt(comuns))),
          h("div", { class: "kpi-cell" }, h("div", { class: "kpi-label" }, "Votaram igual"), h("div", { class: "kpi-value" }, fmtPct((100 * iguais) / comuns))),
          h("div", { class: "kpi-cell" }, h("div", { class: "kpi-label" }, "Votaram diferente"), h("div", { class: "kpi-value" }, fmtInt(divergencias.length)))
        )
      : null,

    // Barras de métricas
    ...METRICAS.map((m) => {
      const va = a.m[m.k];
      const vb = b.m[m.k];
      const md = medianas[m.k];
      const max = m.pct ? Math.max(100, va || 0, vb || 0) : Math.max(va || 0, vb || 0, md || 0, 1) * 1.12;
      return h(
        "div",
        { class: "comp-row" },
        h("div", { class: "comp-row-head" }, h("h3", {}, m.rot), h("span", {}, `Mediana da Câmara: ${m.fmt(md)}`)),
        h(
          "div",
          { class: "comp-bar-line" },
          h("span", { class: "comp-bar-name" }, a.nome),
          h("span", { class: "comp-bar-val" }, m.fmt(va)),
          h(
            "div",
            { class: "track-line" },
            h("div", { class: "track-fill-a", style: `inline-size:${va == null ? 0 : Math.max(1, (100 * va) / max).toFixed(1)}%` }),
            md != null ? h("div", { class: "track-median", style: `inset-inline-start:${Math.min(99.5, (100 * md) / max).toFixed(1)}%` }) : null
          )
        ),
        h(
          "div",
          { class: "comp-bar-line" },
          h("span", { class: "comp-bar-name" }, b.nome),
          h("span", { class: "comp-bar-val", style: "color:var(--green);" }, m.fmt(vb)),
          h(
            "div",
            { class: "track-line" },
            h("div", { class: "track-fill-b", style: `inline-size:${vb == null ? 0 : Math.max(1, (100 * vb) / max).toFixed(1)}%` }),
            md != null ? h("div", { class: "track-median", style: `inset-inline-start:${Math.min(99.5, (100 * md) / max).toFixed(1)}%` }) : null
          )
        )
      );
    }),

    // Tabela de divergências paginada
    divergencias.length ? renderTabelaDivergencias(a, b, divergencias) : null
  );
}

function renderTabelaDivergencias(a, b, divergencias) {
  const wrap = h("div", { style: "margin-block-start:2.25rem;" });
  let lim = 30;
  function pintar() {
    const visiveis = divergencias.slice(0, lim);
    wrap.replaceChildren(
      h("h2", { class: "serif-md", style: "margin-block-end:0.85rem;" }, "Onde os dois votaram diferente"),
      criarTabela({
        legenda: `${divergencias.length} divergências em votações nominais do Plenário (exibindo ${visiveis.length})`,
        colunas: [{ rot: "Data", num: true }, { rot: "Votação" }, { rot: a.nome }, { rot: b.nome }, { rot: "Governo" }],
        linhas: visiveis.map(([v, ca, cb]) => [
          fmtData(v.data),
          h("a", { class: "table-link", href: linkVotacao(v), target: "_blank", rel: "noopener" }, tituloVotacao(v).slice(0, 210)),
          h("span", { class: `voto-${ca}` }, VOTO_ROT[ca] || ca),
          h("span", { class: `voto-${cb}` }, VOTO_ROT[cb] || cb),
          v.gov || "—",
        ]),
      }),
      ...(visiveis.length < divergencias.length
        ? [
            h(
              "div",
              { class: "load-more-wrap" },
              h(
                "button",
                {
                  type: "button",
                  class: "btn-outline",
                  onclick: () => {
                    lim += 40;
                    pintar();
                  },
                },
                `Mostrar mais divergências (${divergencias.length - visiveis.length} restantes)`
              )
            ),
          ]
        : [])
    );
  }
  pintar();
  return wrap;
}

// ============================================================================
// PÁGINA 5: CENTRAL DE AFINIDADE — 3 NÍVEIS (RÁPIDO, MÉDIO E COMPLETO)
// ============================================================================
async function paginaAfinidade(params) {
  await carregarBase();
  if (!temTeste()) {
    return h(
      "section",
      { class: "container section-pad" },
      h("h1", { class: "serif-lg" }, "Teste de afinidade"),
      h("p", { class: "lead-copy" }, `Não há teste para a Legislatura ${legislatura()}.`)
    );
  }
  const nivelParam = params.get("nivel");
  let nivel = ["rapido", "medio", "completo"].includes(nivelParam) ? nivelParam : "medio";

  const widget = criarQuizWidget({ nivelInicial: nivel, compacto: false });
  const seletor = h("div", { class: "tier-selector", role: "group", "aria-label": "Duração do formulário de afinidade" });

  const opcoes = [
    ["rapido", "Rápido · 5 pautas (~1 min)"],
    ["medio", "Médio · 12 pautas (~3 min)"],
    ["completo", "Completo · 25 pautas + Bússola (~6 min)"],
  ];

  function trocarNivel(novo) {
    nivel = novo;
    history.replaceState(null, "", `#/afinidade?nivel=${novo}`);
    for (const b of seletor.children) b.setAttribute("aria-pressed", String(b.dataset.n === novo));
    widget.reiniciar(novo);
  }

  for (const [cod, rot] of opcoes) {
    seletor.append(
      h(
        "button",
        {
          type: "button",
          class: "tier-btn",
          "data-n": cod,
          "aria-pressed": String(cod === nivel),
          onclick: () => trocarNivel(cod),
        },
        rot
      )
    );
  }

  return h(
    "div",
    {},
    h(
      "section",
      { class: "sage-band", style: "border-block-start:0;" },
      h(
        "div",
        { class: "container" },
        h("p", { class: "mono-kicker" }, "Teste de afinidade & Bússola política"),
        h("h1", { class: "serif-lg" }, "Com quais deputados e lados políticos você realmente concorda?"),
        h(
          "p",
          { class: "lead-copy" },
          "Escolha a extensão do formulário abaixo. Suas respostas em pautas reais votadas na Câmara são comparadas com os votos nominais de todos os 648 parlamentares e posicionam você nos eixos Econômico e Institucional/Costumes."
        ),
        seletor
      )
    ),
    h("section", { class: "container section-pad", style: "padding-block-start:2.5rem;" }, widget.el)
  );
}

// ============================================================================
// PÁGINA 6: MINI-JOGOS / DESAFIOS CÍVICOS (#/jogos)
// ============================================================================
async function paginaJogos(params) {
  await carregarBase();
  const palco = h("div", { class: "game-stage", "aria-live": "polite" });
  const nav = h("div", { class: "games-nav", role: "tablist" });

  const jogos = [
    {
      id: "trivia",
      kicker: "Jogo 01 · +15.000 perguntas",
      titulo: "Trivia Política Infinita",
      desc: "Polêmicas, votos inesperados, gastos e educação política sobre os deputados mais conhecidos — com avanço automático de 7s.",
      render: () => jogoTriviaInfinita(),
    },
    {
      id: "painel10",
      kicker: "Jogo 02 · Formato Reels / Podcast",
      titulo: "Painel 10 (??)",
      desc: "10 políticos ocultos com ??. Adivinhe os números ou votos de cada um e revele um por um — com Modo Estúdio para gravar conteúdo.",
      render: () => jogoPainel10(params),
    },
    {
      id: "duelo",
      kicker: "Jogo 03 · Frente a frente",
      titulo: "Duelo de Trabalho",
      desc: "Dois deputados reais frente a frente: adivinhe quem é primeiro autor de mais leis, teve maior presença ou menor gasto mensal.",
      render: () => jogoDueloTrabalho(),
    },
    {
      id: "plenario",
      kicker: "Jogo 04 · Pulsação da Câmara",
      titulo: "Como o Plenário votou?",
      desc: "Veja uma pauta importante da legislatura e tente acertar se foi aprovada com folga, dividida ou rejeitada.",
      render: () => jogoComoPlenarioVotou(),
    },
    {
      id: "cegas",
      kicker: "Jogo 05 · Sem viés de imagem",
      titulo: "Escolha às Cegas",
      desc: "Compare três currículos reais de mandato sem foto, nome nem partido. Escolha o que você prefere e revele quem é.",
      render: () => jogoEscolhaAsCegas(),
    },
  ].filter((j) => j.id !== "plenario" || temTeste()); // usa as pautas do teste

  const modoInicial = jogos.some((j) => j.id === params.get("modo")) ? params.get("modo") : "trivia";

  function abrirJogo(id) {
    for (const b of nav.children) b.setAttribute("aria-selected", String(b.dataset.id === id));
    const j = jogos.find((x) => x.id === id) || jogos[0];
    palco.replaceChildren(j.render());
  }

  for (const j of jogos) {
    nav.append(
      h(
        "button",
        { type: "button", role: "tab", class: "game-tab-card", "data-id": j.id, onclick: () => abrirJogo(j.id) },
        h("p", { class: "mono-kicker", style: "margin-block-end:0.35rem;" }, j.kicker),
        h("h2", { class: "serif-md", style: "margin-block-end:0.4rem;" }, j.titulo),
        h("p", { style: "margin:0; font-size:0.88rem; color:var(--ink-soft);" }, j.desc)
      )
    );
  }
  abrirJogo(modoInicial);

  return h(
    "div",
    { class: "container section-pad" },
    h("p", { class: "mono-kicker" }, "Desafios cívicos & gerador de conteúdo"),
    h("h1", { class: "serif-lg" }, "Conheça os políticos pelo que fizeram"),
    h("p", { class: "lead-copy" }, `${jogos.length === 5 ? "Cinco" : "Quatro"} mini-jogos construídos 100% sobre os registros oficiais da Câmara — feitos tanto para testar seus conhecimentos quanto para gravar vídeos, quizzes em grupo e debates.`),
    nav,
    palco
  );
}

// --- PRNG determinístico para seeds compartilháveis ---
function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// --- Jogo 01: Painel 10 (??) — Inspirado no formato @projetotriviafutebol ---
function jogoPainel10(params) {
  const mapaVotosAfinidade = new Map(afinidade.votos);

  const TEMAS_PAINEL = [
    { id: "leis", tipo: "metrica", rot: "Leis como 1º autor", titulo: "DE QUANTAS LEIS CADA UM É O PRIMEIRO AUTOR?", sub: "Propostas que viraram lei em que o deputado assina primeiro. Ao revelar, aparecem também as que só assinou junto.", val: (d) => d.m.leis_principal, fmt: (v, d) => `${fmtInt(v)} ${v === 1 ? "LEI" : "LEIS"} (+${fmtInt(d.m.leis_coautor)} JUNTO)` },
    { id: "cota_mensal", tipo: "metrica", rot: "Uso da cota", titulo: "QUANTO DO LIMITE DA COTA ELES USAM?", sub: "Parte usada do limite do estado de cada um, nos dias em exercício.", val: (d) => d.m[chaveCota()], fmt: (v) => (chaveCota() === "cota_teto_pct" ? fmtPct(v) : fmtBRL(v)) },
    { id: "presenca", tipo: "metrica", rot: "Presença no Plenário", titulo: "QUAL A PRESENÇA DELES NAS SESSÕES?", sub: "% de sessões deliberativas do Plenário com presença registrada.", val: (d) => d.m.presenca_plenario, fmt: (v) => fmtPct(v) },
    { id: "projetos", tipo: "metrica", rot: "Projetos de peso", titulo: "QUANTOS PROJETOS DE PESO APRESENTARAM?", sub: `Soma de PL, PLP e PEC apresentados desde ${anoInicio()}.`, val: (d) => d.m.projetos_peso, fmt: (v) => `${fmtInt(v)} PROJ.` },
    { id: "votos", tipo: "metrica", rot: "Participação em votações", titulo: "EM QUANTOS % DAS VOTAÇÕES ELES VOTARAM?", sub: "Taxa de registro em votações nominais do Plenário.", val: (d) => d.m.participacao_votos, fmt: (v) => fmtPct(v) },
    { id: "governo", tipo: "metrica", rot: "Alinhamento com o Governo", titulo: "QUANTO ELES VOTAM COM O GOVERNO?", sub: "% de votos Sim/Não coincidentes com a orientação do Governo.", val: (d) => d.m.alinhamento_governo, fmt: (v) => fmtPct(v) },
    { id: "cota_total", tipo: "metrica", rot: "Cota total na legislatura", titulo: `QUANTO JÁ GASTARAM DA COTA DESDE ${anoInicio()}?`, sub: `Soma líquida acumulada na Cota Parlamentar na ${legislatura()}ª Legislatura.`, val: (d) => d.m.cota_total, fmt: (v) => fmtBRL(v) },
    ...afinidade.pautas.map((p, idxPauta) => ({
      id: `pauta_${idxPauta}`,
      tipo: "voto",
      idxPauta,
      rot: `Voto: ${p.cod} (${p.titulo.slice(0, 28)}…)`,
      titulo: `COMO ELES VOTARAM EM: ${p.titulo.toUpperCase()}?`,
      sub: `${p.cod} · ${p.resumo}`,
      val: (d) => {
        const seq = mapaVotosAfinidade.get(d.id);
        if (!seq) return null;
        const c = seq[idxPauta];
        return c === "S" ? 2 : c === "N" ? 0 : 1;
      },
      fmt: (_v, d) => {
        const seq = mapaVotosAfinidade.get(d.id);
        const c = seq ? seq[idxPauta] : ".";
        return c === "S" ? "SIM" : c === "N" ? "NÃO" : "AUSENTE";
      },
      cls: (_v, d) => {
        const seq = mapaVotosAfinidade.get(d.id);
        const c = seq ? seq[idxPauta] : ".";
        return c === "S" ? "" : c === "N" ? "is-nao" : "is-ausente";
      },
    })),
  ];

  let seed = Number(params.get("seed")) || Math.floor(Math.random() * 900000) + 100000;
  let temaId = params.get("tema") || "aleatorio";
  let filtroElenco = params.get("elenco") || "destaques";
  let filtroUf = params.get("uf") || "";
  let filtroPart = params.get("partido") || "";
  let modoEstudio = false;

  const partidos = [...new Set(ativos.map((d) => d.siglaPartido))].sort();
  const selElenco = h(
    "select",
    {},
    h("option", { value: "destaques", selected: filtroElenco === "destaques" }, "Mais conhecidos (Destaque nacional)"),
    h("option", { value: "todos", selected: filtroElenco === "todos" }, "Todos os deputados ativos")
  );
  const selTema = h(
    "select",
    {},
    h("option", { value: "aleatorio" }, "Tema aleatório (toda rodada muda)"),
    TEMAS_PAINEL.map((t) => h("option", { value: t.id, selected: temaId === t.id }, t.rot))
  );
  const selUf = h(
    "select",
    {},
    h("option", { value: "" }, "Todo o Brasil"),
    UFS.map((u) => h("option", { value: u, selected: filtroUf === u }, u))
  );
  const selPart = h(
    "select",
    {},
    h("option", { value: "" }, "Todos os partidos"),
    partidos.map((p) => h("option", { value: p, selected: filtroPart === p }, p))
  );

  const raiz = h("div", {});
  const palco = h("div", { class: "board10-stage" });

  function gerarTabuleiro() {
    const rng = mulberry32(seed);
    const tema =
      temaId === "aleatorio"
        ? TEMAS_PAINEL[Math.floor(rng() * TEMAS_PAINEL.length)]
        : TEMAS_PAINEL.find((t) => t.id === temaId) || TEMAS_PAINEL[0];

    let base = ativos.filter((d) => d.m.dias >= minDias(700) && tema.val(d) != null);
    if (filtroUf) {
      const pUf = base.filter((d) => d.siglaUf === filtroUf);
      if (pUf.length >= 10) base = pUf;
    }
    if (filtroPart) {
      const pPt = base.filter((d) => d.siglaPartido === filtroPart);
      if (pPt.length >= 10) base = pPt;
    }

    // Prioriza 100% TOP_VIRAIS (22 nomes mais conhecidos); só completa com DEPUTADOS_DESTAQUE se houver filtro de UF/partido.
    let embaralhados;
    if (filtroElenco === "destaques") {
      const top = base.filter((d) => TOP_VIRAIS.has(d.id)).map((d) => ({ d, r: rng() })).sort((a, b) => a.r - b.r).map((x) => x.d);
      const mid = base.filter((d) => !TOP_VIRAIS.has(d.id) && DEPUTADOS_DESTAQUE.has(d.id)).map((d) => ({ d, r: rng() })).sort((a, b) => a.r - b.r).map((x) => x.d);
      const rest = base.filter((d) => !DEPUTADOS_DESTAQUE.has(d.id)).map((d) => ({ d, r: rng() })).sort((a, b) => a.r - b.r).map((x) => x.d);
      embaralhados = [...top, ...mid, ...rest].slice(0, 10);
    } else {
      embaralhados = base
        .map((d) => ({ d, r: rng() }))
        .sort((a, b) => a.r - b.r)
        .slice(0, 10)
        .map((x) => x.d);
    }

    let maxVal = -Infinity;
    if (tema.tipo === "metrica") {
      maxVal = Math.max(...embaralhados.map((d) => tema.val(d)));
    }

    const revelados = new Array(10).fill(false);
    let proximoIdx = 0;
    const btnProx = h("button", { type: "button", class: "btn-accent-bright" });
    const btnCopia = h("button", { type: "button", class: "btn-dark-ghost" }, "Copiar link desta rodada");
    const btnEstudio = h("button", { type: "button", class: "btn-dark-ghost" }, "Modo Estúdio (Tela Limpa)");

    const grid = h("div", { class: "board10-grid" });

    const cards = embaralhados.map((d, idx) => {
      const v = tema.val(d);
      const ansTxt = tema.fmt(v, d);
      const ansCls = tema.cls ? tema.cls(v, d) : "";
      const ansEl = h("div", { class: `board10-answer ${ansCls}` }, "??");

      const cardBtn = h(
        "button",
        {
          type: "button",
          class: "board10-card",
          "aria-label": `Revelar resposta de ${d.nome}`,
          onclick: () => revelarCard(idx),
        },
        h(
          "div",
          { class: "board10-photo" },
          imgDeputado(d),
          h("span", { class: "board10-num" }, `#${idx + 1}`)
        ),
        h(
          "div",
          { class: "board10-info" },
          h("span", { class: "board10-name" }, d.nome),
          h("span", { class: "board10-party" }, `${d.siglaPartido} · ${d.siglaUf}`)
        ),
        ansEl
      );
      return { cardBtn, ansEl, ansTxt, isTop: tema.tipo === "metrica" && v === maxVal };
    });

    function atualizarToolbar() {
      const faltam = revelados.filter((x) => !x).length;
      btnProx.textContent = faltam ? `Revelar próximo (${10 - faltam + 1}/10)` : "Todos os 10 revelados ✓";
      btnProx.disabled = faltam === 0;
      btnEstudio.textContent = modoEstudio ? "✕ Sair do Modo Estúdio" : "Modo Estúdio (Tela Limpa)";
    }

    function revelarCard(idx) {
      if (revelados[idx]) return;
      revelados[idx] = true;
      const item = cards[idx];
      item.cardBtn.classList.add("is-revealed");
      if (item.isTop) item.cardBtn.classList.add("is-winner");
      item.ansEl.textContent = item.ansTxt;
      while (proximoIdx < 10 && revelados[proximoIdx]) proximoIdx++;
      atualizarToolbar();
    }

    btnProx.onclick = () => {
      if (proximoIdx < 10) revelarCard(proximoIdx);
    };

    const btnTudo = h(
      "button",
      {
        type: "button",
        class: "btn-dark-ghost",
        onclick: () => cards.forEach((_, idx) => revelarCard(idx)),
      },
      "Revelar todos"
    );

    const btnReset = h(
      "button",
      {
        type: "button",
        class: "btn-dark-ghost",
        onclick: () => {
          revelados.fill(false);
          proximoIdx = 0;
          cards.forEach((item) => {
            item.cardBtn.classList.remove("is-revealed", "is-winner");
            item.ansEl.textContent = "??";
          });
          atualizarToolbar();
        },
      },
      "Ocultar (??)"
    );

    const btnNova = h(
      "button",
      {
        type: "button",
        class: "btn-dark-ghost",
        onclick: () => {
          seed = Math.floor(Math.random() * 900000) + 100000;
          gerarTabuleiro();
        },
      },
      "↻ Nova rodada"
    );

    btnEstudio.onclick = () => {
      modoEstudio = !modoEstudio;
      palco.classList.toggle("is-studio", modoEstudio);
      atualizarToolbar();
    };

    btnCopia.onclick = async () => {
      const url = `${location.origin}${location.pathname}#/jogos?modo=painel10&seed=${seed}&elenco=${encodeURIComponent(filtroElenco)}&tema=${encodeURIComponent(temaId)}&uf=${encodeURIComponent(filtroUf)}&partido=${encodeURIComponent(filtroPart)}`;
      try {
        await navigator.clipboard.writeText(url);
        btnCopia.textContent = "Link copiado ✓";
        setTimeout(() => (btnCopia.textContent = "Copiar link desta rodada"), 2000);
      } catch {
        location.hash = `#/jogos?modo=painel10&seed=${seed}&tema=${encodeURIComponent(temaId)}`;
      }
    };

    grid.replaceChildren(...cards.map((c) => c.cardBtn));
    atualizarToolbar();

    palco.replaceChildren(
      h(
        "div",
        { class: "board10-header" },
        h("p", { class: "mono-kicker on-dark", style: "margin-bottom:0.35rem;" }, `Quadro Político · Desafio #${seed}`),
        h("h3", { class: "board10-question" }, tema.titulo),
        h("p", { style: "margin:0; font-size:0.84rem; color:#9BA2A8;" }, tema.sub)
      ),
      grid,
      h("div", { class: "board10-toolbar" }, btnProx, btnTudo, btnReset, btnNova, btnEstudio, btnCopia)
    );
  }

  [selElenco, selTema, selUf, selPart].forEach((el) =>
    el.addEventListener("change", () => {
      filtroElenco = selElenco.value;
      temaId = selTema.value;
      filtroUf = selUf.value;
      filtroPart = selPart.value;
      seed = Math.floor(Math.random() * 900000) + 100000;
      gerarTabuleiro();
    })
  );

  gerarTabuleiro();

  raiz.append(
    h(
      "div",
      { class: "studio-controls" },
      h("label", { class: "filter-field" }, h("span", {}, "Elenco"), selElenco),
      h("label", { class: "filter-field" }, h("span", {}, "Pergunta / Tema"), selTema),
      h("label", { class: "filter-field" }, h("span", {}, "Filtrar Estado"), selUf),
      h("label", { class: "filter-field" }, h("span", {}, "Filtrar Partido"), selPart)
    ),
    palco
  );
  return raiz;
}

// --- Jogo 02: Trivia Política Infinita (+15.000 perguntas dinâmicas + banco cívico) ---
function jogoTriviaInfinita() {
  const BANCO_CIVICO = [
    { cat: "Política Geral", p: "Quantos deputados federais compõem a Câmara dos Deputados no Brasil?", op: ["513 deputados", "450 deputados", "594 deputados", "81 deputados"], c: 0, exp: "A Câmara possui 513 deputados eleitos pelo sistema proporcional por 4 anos. Somando os 81 senadores, o Congresso Nacional tem 594 parlamentares." },
    { cat: "Política Geral", p: "Qual é o tempo de mandato de um Senador da República no Brasil?", op: ["4 anos", "6 anos", "8 anos", "10 anos"], c: 2, exp: "Senadores têm mandato de 8 anos (duas legislaturas), com renovação alternada de 1/3 e 2/3 das cadeiras a cada 4 anos." },
    { cat: "Política Geral", p: "Para aprovar uma Proposta de Emenda à Constituição (PEC) na Câmara, quantos votos favoráveis são necessários?", op: ["Maioria simples dos presentes", "257 votos (maioria absoluta)", "308 votos (3/5) em dois turnos", "410 votos (4/5) em turno único"], c: 2, exp: "Uma PEC exige quórum qualificado de 3/5 da Casa (308 dos 513 deputados) em dois turnos de votação na Câmara e mais dois turnos no Senado." },
    { cat: "Política Geral", p: "Qual é a principal responsabilidade constitucional das prefeituras (Prefeito)?", op: ["Forças Armadas e política externa", "Saúde básica, educação infantil e transporte local", "Segurança pública estadual e ensino médio", "Emissão de moeda e juros"], c: 1, exp: "Municípios cuidam da atenção básica de saúde (UBS), creches/ensino fundamental, transporte municipal, limpeza urbana e zoneamento." },
    { cat: "Política Geral", p: "Quem tem o poder exclusivo de julgar o Presidente da República por crimes de responsabilidade (impeachment)?", op: ["O Supremo Tribunal Federal", "A Câmara dos Deputados", "O Senado Federal", "O Tribunal Superior Eleitoral"], c: 2, exp: "A Câmara autoriza a abertura do processo (por 2/3 dos votos, 342), mas quem julga o Presidente é o Senado Federal, presidido pelo presidente do STF." },
    { cat: "Política Geral", p: "Para que serve a Lei Orçamentária Anual (LOA)?", op: ["Definir a taxa Selic do ano seguinte", "Detalhar todas as receitas previstas e despesas autorizadas do governo no ano", "Criar novos partidos políticos", "Alterar as alíquotas do código penal"], c: 1, exp: "A LOA é o orçamento efetivo da União (ou estado/município) para o ano seguinte: nenhum recurso público pode ser gasto sem previsão orçamentária." },
    { cat: "Política Geral", p: "Quantos senadores representa cada estado brasileiro e o Distrito Federal?", op: ["Proporcional à população (entre 1 e 10)", "Sempre 3 senadores por unidade federativa", "Sempre 2 senadores por estado", "Depende do PIB estadual"], c: 1, exp: "Ao contrário da Câmara (que varia de 8 a 70 deputados por estado conforme a população), o Senado garante equilíbrio federativo com exatos 3 senadores por estado e DF." },
    { cat: "Política Geral", p: "O que é uma Medida Provisória (MPV)?", op: ["Uma lei que só vale após 2 anos de aprovação", "Norma com força de lei editada pelo Presidente em caso de relevância e urgência", "Decreto de um vereador sobre trânsito", "Decisão judicial que não cabe recurso"], c: 1, exp: "A MP tem efeito imediato, mas perde a validade se não for convertida em lei pelo Congresso Nacional em até 120 dias (60 + 60)." },
    { cat: "Política Geral", p: "Qual órgão do Congresso Nacional é responsável por aprovar ou rejeitar indicações ao STF e embaixadas?", op: ["A Câmara dos Deputados", "O Senado Federal", "O Tribunal de Contas da União", "A Casa Civil"], c: 1, exp: "Cabe privativamente ao Senado sabatinar e aprovar por voto secreto autoridades como ministros do STF, procurador-geral da República, diretor do BC e embaixadores." },
    { cat: "Política Geral", p: "O que é a Cota para o Exercício da Atividade Parlamentar (CEAP)?", op: ["O salário líquido mensal do deputado", "Verba de reembolso de despesas ligadas ao mandato (passagens, escritório, combustível)", "Dinheiro de emendas para obras em prefeituras", "Fundo eleitoral de campanha"], c: 1, exp: "A CEAP não é salário: reembolsa gastos operacionais comprovados do mandato, com teto que varia conforme o estado de origem (entre ~R$ 42 mil e ~R$ 58 mil/mês, em 2026)." },
    { cat: "Política Geral", p: "Em eleições para Deputado Federal, Estadual e Vereador, qual sistema de votação é usado no Brasil?", op: ["Sistema majoritário de dois turnos", "Sistema proporcional de lista aberta", "Voto distrital puro", "Colégio eleitoral indireto"], c: 1, exp: "Os votos nos candidatos e legendas definem quantas cadeiras cada partido/federação conquista (quociente eleitoral), elegendo os mais votados dentro daquela lista." },
    { cat: "Política Geral", p: "O que significa quando uma proposição está marcada como 'Transformada em Norma Jurídica'?", op: ["Foi rejeitada e arquivada", "Está parada na comissão esperando relator", "Foi aprovada, sancionada/promulgada e virou lei em vigor", "Virou requerimento de audiência pública"], c: 2, exp: "Apenas uma pequena fração dos projetos apresentados conclui todo o rito Câmara + Senado + Sanção e se torna efetivamente lei." },
    { cat: "Política Geral", p: "Quem fiscaliza diretamente o trabalho do Prefeito e vota o orçamento municipal?", op: ["O Governador do Estado", "Os Vereadores da Câmara Municipal", "Os Deputados Federais", "A Polícia Federal"], c: 1, exp: "O Poder Legislativo municipal (Câmara de Vereadores) tem como funções centrais legislar sobre temas locais e fiscalizar as contas e atos da Prefeitura." },
    { cat: "Política Geral", p: "O que é o 'Voto de Artigo 17' que aparece nas votações da Câmara?", op: ["Abstenção por motivo de viagem", "O registro do Presidente da Câmara, que em regra não vota salvo empate ou votação secreta/PEC", "Voto em bloco partidário", "Voto anulado por erro no painel"], c: 1, exp: "Pelo art. 17 do Regimento Interno, o presidente da sessão só desempata votações nominais ou vota quando exigido quórum especial/secreto." },
    { cat: "Política Geral", p: "O que são 'Emendas Parlamentares'?", op: ["Correções ortográficas no texto da Constituição", "Recursos do orçamento público indicados por deputados e senadores para obras e serviços", "Projetos que mudam o Código Penal", "Multas aplicadas a partidos"], c: 1, exp: "Deputados e senadores destinam parte do orçamento federal para saúde, educação e infraestrutura em municípios e estados via emendas." },
  ];

  const mapaVotosAfinidade = new Map(afinidade.votos);
  let categoria = "polemicas"; // polemicas | tudo | geral | deputados
  let acertos = 0;
  let respondidas = 0;
  let streak = 0;
  let timerAuto = null;

  function limparTimer() {
    if (timerAuto) {
      clearInterval(timerAuto);
      timerAuto = null;
    }
  }
  window.addEventListener("hashchange", limparTimer, { once: true });

  const raiz = h("div", {});
  const selCat = h(
    "select",
    { style: "inline-size:100%; max-inline-size:360px;" },
    h("option", { value: "polemicas", selected: true }, "Polêmicas & Contrastes (Padrão)"),
    h("option", { value: "tudo" }, "Tudo misturado (Polêmicas + Gerais + Deputados)"),
    h("option", { value: "deputados" }, "Só Desafios sobre Deputados Reais"),
    h("option", { value: "geral" }, "Só Educação Política & Cargos")
  );
  const hudStats = h("div", { class: "mono-kicker", style: "margin:0;" });
  const palco = h("div", {});

  function embaralhar(arr) {
    return arr.map((x) => ({ x, r: Math.random() })).sort((a, b) => a.r - b.r).map((o) => o.x);
  }

  const todosAtivos = ativos.filter((d) => d.m.dias >= minDias(700));
  const virais = todosAtivos.filter((d) => TOP_VIRAIS.has(d.id));
  const famosos = todosAtivos.filter((d) => DEPUTADOS_DESTAQUE.has(d.id));
  const poolVirais = virais.length >= 15 ? virais : todosAtivos;
  const poolFamosos = famosos.length >= 20 ? famosos : todosAtivos;

  // Pré-computa todos os "votos inesperados" reais (quando um deputado famoso votou CONTRA a maioria da sua própria bancada/campo!)
  const votosInesperados = [];
  for (let idxP = 0; idxP < afinidade.pautas.length; idxP++) {
    const pauta = afinidade.pautas[idxP];
    const porPartido = new Map();
    for (const d of todosAtivos) {
      const c = (mapaVotosAfinidade.get(d.id) || "")[idxP];
      if (c !== "S" && c !== "N") continue;
      const st = porPartido.get(d.siglaPartido) || { S: 0, N: 0 };
      st[c]++;
      porPartido.set(d.siglaPartido, st);
    }
    for (const d of poolVirais) {
      const c = (mapaVotosAfinidade.get(d.id) || "")[idxP];
      if (c !== "S" && c !== "N") continue;
      const st = porPartido.get(d.siglaPartido);
      if (!st || st.S + st.N < 5) continue;
      const maioral = st.S >= st.N ? "S" : "N";
      const pctMaioria = Math.round((100 * Math.max(st.S, st.N)) / (st.S + st.N));
      if (c !== maioral && pctMaioria >= 68) {
        votosInesperados.push({ dep: d, idxP, pauta, votoDep: c, maioral, pctMaioria });
      }
    }
  }

  // Carrega em background os JSONs detalhados dos 26 nomes principais (habilita formatos de categorias de gasto + acordos/divergências reais entre duplas)
  const detalhesVirais = new Map();
  Promise.all(poolVirais.map((d) => getJSON(`data/deputados/${d.id}.json`).then((det) => detalhesVirais.set(d.id, det)).catch(() => {})));

  function gastoCat(did, padraoRegex) {
    const det = detalhesVirais.get(did);
    if (!det || !det.cota_categorias) return null;
    let soma = 0;
    for (const [cat, val] of det.cota_categorias) {
      if (padraoRegex.test(cat)) soma += val;
    }
    return soma;
  }

  function concordanciaDupla(idA, idB) {
    const da = detalhesVirais.get(idA);
    const db = detalhesVirais.get(idB);
    if (!da || !db) return null;
    const mb = new Map(db.votos);
    let ig = 0, tot = 0;
    for (const [idx, ca] of da.votos) {
      const cb = mb.get(idx);
      if ((ca === "S" || ca === "N") && (cb === "S" || cb === "N")) {
        tot++;
        if (ca === cb) ig++;
      }
    }
    return tot >= 50 ? { ig, tot, pct: Math.round((100 * ig) / tot) } : null;
  }

  // Índices de pautas polêmicas + campos ideológicos para contrastes
  const PAUTAS_QUENTES = [17, 11, 4, 9, 1, 0, 5, 19, 16, 2, 3, 24, 21, 14, 10].filter((i) => i < afinidade.pautas.length);
  const ESQUERDA_PART = new Set(["PT", "PSOL", "PCdoB", "PDT", "PSB", "REDE"]);
  const DIREITA_PART = new Set(["PL", "NOVO", "PP", "REPUBLICANOS", "UNIÃO", "MISSÃO"]);

  // Baralho embaralhado de 22 formatos distintos (garante passar por todos antes de repetir o mesmo molde!)
  let baralhoFormatos = [];
  const ultimasPerguntas = new Set();

  function puxarFormato() {
    if (!baralhoFormatos.length) {
      baralhoFormatos = embaralhar(Array.from({ length: 22 }, (_, i) => i));
    }
    return baralhoFormatos.pop();
  }

  function formatar4Nomes(grupo) {
    return grupo.map((d) => `${d.nome} (${d.siglaPartido}-${d.siglaUf})`);
  }

  function tentarFormatoPolemico(fmt) {
    // "Base" e "Governo Lula" (5 e 6) só valem para a 57ª.
    if ((fmt === 5 || fmt === 6) && legislatura() !== 57) return null;

    // 0: Voto que contrariou a própria bancada (furou a bolha)
    if (fmt === 0 && votosInesperados.length >= 2) {
      const caso = votosInesperados[Math.floor(Math.random() * votosInesperados.length)];
      let outros = embaralhar(poolVirais.filter((d) => d.id !== caso.dep.id && (mapaVotosAfinidade.get(d.id) || "")[caso.idxP] === caso.maioral)).slice(0, 3);
      if (outros.length < 3) {
        outros = embaralhar(poolFamosos.filter((d) => d.id !== caso.dep.id && (mapaVotosAfinidade.get(d.id) || "")[caso.idxP] === caso.maioral)).slice(0, 3);
      }
      if (outros.length === 3) {
        const grupo = embaralhar([caso.dep, ...outros]);
        const acaoTxt = caso.votoDep === "S" ? "VOTOU SIM (A FAVOR)" : "VOTOU NÃO (CONTRA)";
        const maioriaTxt = caso.maioral === "S" ? "Sim" : "Não";
        return {
          cat: "Polêmica · Furou a bolha",
          p: `Em "${caso.pauta.titulo}" (${caso.pauta.cod}), qual destes 4 foi na contramão e ${acaoTxt}?`,
          op: formatar4Nomes(grupo),
          c: grupo.indexOf(caso.dep),
          exp: `${caso.dep.nome} (${caso.dep.siglaPartido}) ${acaoTxt}, contrariando ${caso.pctMaioria}% do próprio partido (que votou ${maioriaTxt}).`,
        };
      }
    }

    // 1: Quem votou SIM/NÃO em pauta quente
    if (fmt === 1 && PAUTAS_QUENTES.length) {
      const idxP = PAUTAS_QUENTES[Math.floor(Math.random() * PAUTAS_QUENTES.length)];
      const pauta = afinidade.pautas[idxP];
      const sim = poolVirais.filter((d) => (mapaVotosAfinidade.get(d.id) || "")[idxP] === "S");
      const nao = poolVirais.filter((d) => (mapaVotosAfinidade.get(d.id) || "")[idxP] === "N");
      const alvoSim = nao.length >= 3 && sim.length >= 1 && Math.random() < 0.5;
      if (alvoSim || (sim.length >= 3 && nao.length >= 1)) {
        const minoria = alvoSim ? sim : nao;
        const maioria = alvoSim ? nao : sim;
        const alvo = minoria[Math.floor(Math.random() * minoria.length)];
        const dist = embaralhar(maioria).slice(0, 3);
        const grupo = embaralhar([alvo, ...dist]);
        const pos = alvoSim ? "SIM (a favor)" : "NÃO (contra)";
        return {
          cat: "Votação Polêmica",
          p: `Na votação de "${pauta.titulo}" (${pauta.cod}), qual destes 4 deputados votou ${pos}?`,
          op: formatar4Nomes(grupo),
          c: grupo.indexOf(alvo),
          exp: `${alvo.nome} (${alvo.siglaPartido}) votou ${pos} em ${fmtData(pauta.data)}. Os outros três (${dist.map((x) => x.nome).join(", ")}) votaram ${alvoSim ? "Não" : "Sim"}.`,
        };
      }
    }

    // 2: Inimigos no mesmo lado (1 esquerda + 1 direita que votaram IGUAL em apenas 1 das 4 pautas!)
    if (fmt === 2) {
      const esq = embaralhar(poolVirais.filter((d) => ESQUERDA_PART.has(d.siglaPartido)))[0];
      const dir = embaralhar(poolVirais.filter((d) => DIREITA_PART.has(d.siglaPartido)))[0];
      if (esq && dir) {
        const sE = mapaVotosAfinidade.get(esq.id) || "";
        const sD = mapaVotosAfinidade.get(dir.id) || "";
        const iguais = [];
        const difs = [];
        afinidade.pautas.forEach((p, idx) => {
          if ((sE[idx] === "S" || sE[idx] === "N") && (sD[idx] === "S" || sD[idx] === "N")) {
            if (sE[idx] === sD[idx]) iguais.push({ p, voto: sE[idx] === "S" ? "SIM" : "NÃO" });
            else difs.push(p);
          }
        });
        if (iguais.length >= 1 && difs.length >= 3) {
          const alvo = iguais[Math.floor(Math.random() * iguais.length)];
          const opPautas = embaralhar([alvo.p, ...embaralhar(difs).slice(0, 3)]);
          return {
            cat: "Aliança Improvável",
            p: `Em qual destas 4 pautas ${esq.nome} (${esq.siglaPartido}) e ${dir.nome} (${dir.siglaPartido}) votaram DO MESMO LADO?`,
            op: opPautas.map((p) => `${p.titulo} (${p.cod})`),
            c: opPautas.indexOf(alvo.p),
            exp: `Surpresa: ambos votaram ${alvo.voto} em "${alvo.p.titulo}" (${alvo.p.cod}). Nas outras três votações, eles ficaram em lados opostos.`,
          };
        }
      }
    }

    // 3: Falso consenso (2 do mesmo campo político que DIVERGIRAM numa votação!)
    if (fmt === 3) {
      const mesmoCampo = Math.random() < 0.5 ? poolVirais.filter((d) => ESQUERDA_PART.has(d.siglaPartido)) : poolVirais.filter((d) => DIREITA_PART.has(d.siglaPartido));
      const [a, b] = embaralhar(mesmoCampo).slice(0, 2);
      if (a && b) {
        const sA = mapaVotosAfinidade.get(a.id) || "";
        const sB = mapaVotosAfinidade.get(b.id) || "";
        const difs = [], igs = [];
        afinidade.pautas.forEach((p, idx) => {
          if ((sA[idx] === "S" || sA[idx] === "N") && (sB[idx] === "S" || sB[idx] === "N")) {
            if (sA[idx] !== sB[idx]) difs.push({ p, vA: sA[idx] === "S" ? "Sim" : "Não", vB: sB[idx] === "S" ? "Sim" : "Não" });
            else igs.push(p);
          }
        });
        if (difs.length >= 1 && igs.length >= 3) {
          const alvo = difs[Math.floor(Math.random() * difs.length)];
          const opPautas = embaralhar([alvo.p, ...embaralhar(igs).slice(0, 3)]);
          return {
            cat: "Fogo Amigo · Divergência",
            p: `${a.nome} (${a.siglaPartido}) e ${b.nome} (${b.siglaPartido}) costumam votar juntos, mas DIVERGIRAM em qual destas pautas?`,
            op: opPautas.map((p) => `${p.titulo} (${p.cod})`),
            c: opPautas.indexOf(alvo.p),
            exp: `Em "${alvo.p.titulo}", ${a.nome} votou ${alvo.vA} e ${b.nome} votou ${alvo.vB}. Nas outras três, votaram igual.`,
          };
        }
      }
    }

    // 4: Fidelidade partidária (quem mais divergiu do próprio partido)
    if (fmt === 4) {
      const grupo = embaralhar(poolVirais.filter((d) => d.m.alinhamento_partido != null && d.m.n_alinhamento_partido >= 15)).slice(0, 4);
      if (grupo.length === 4) {
        const ord = grupo.slice().sort((a, b) => a.m.alinhamento_partido - b.m.alinhamento_partido);
        if (ord[0].m.alinhamento_partido < ord[1].m.alinhamento_partido - 2) {
          return {
            cat: "Fidelidade Partidária",
            p: `Qual destes 4 deputados mais DIVERGIU das orientações do seu próprio partido nas votações?`,
            op: formatar4Nomes(grupo),
            c: grupo.indexOf(ord[0]),
            exp: `${ord[0].nome} seguiu o partido em ${fmtPct(ord[0].m.alinhamento_partido)} das vezes. Demais: ${ord.slice(1).map((x) => `${x.nome}: ${fmtPct(x.m.alinhamento_partido)}`).join(" · ")}.`,
          };
        }
      }
    }

    // 5: Oposição votando junto com o Governo Lula
    if (fmt === 5) {
      const grupo = embaralhar(poolVirais.filter((d) => DIREITA_PART.has(d.siglaPartido) && d.m.alinhamento_governo != null)).slice(0, 4);
      if (grupo.length === 4) {
        const maisGov = grupo.slice().sort((a, b) => b.m.alinhamento_governo - a.m.alinhamento_governo)[0];
        return {
          cat: "Contraste · Governo vs. Oposição",
          p: `Entre estes 4 deputados de partidos fora da base, qual votou MAIS vezes junto com a orientação do Governo Lula?`,
          op: formatar4Nomes(grupo),
          c: grupo.indexOf(maisGov),
          exp: `${maisGov.nome} (${maisGov.siglaPartido}) votou com o Governo em ${fmtPct(maisGov.m.alinhamento_governo)} das vezes. Comparativo: ${grupo.map((x) => `${x.nome}: ${fmtPct(x.m.alinhamento_governo)}`).join(" · ")}.`,
        };
      }
    }

    // 6: Base/Esquerda divergindo do Governo Lula
    if (fmt === 6) {
      const grupo = embaralhar(poolVirais.filter((d) => ESQUERDA_PART.has(d.siglaPartido) && d.m.alinhamento_governo != null)).slice(0, 4);
      if (grupo.length === 4) {
        const menosGov = grupo.slice().sort((a, b) => a.m.alinhamento_governo - b.m.alinhamento_governo)[0];
        return {
          cat: "Contraste · Base vs. Governo",
          p: `Entre estes 4 nomes da esquerda/centro-esquerda, qual mais DIVERGIU das orientações do Governo no Plenário?`,
          op: formatar4Nomes(grupo),
          c: grupo.indexOf(menosGov),
          exp: `${menosGov.nome} (${menosGov.siglaPartido}) seguiu o Governo em ${fmtPct(menosGov.m.alinhamento_governo)} das vezes — menor taxa do grupo (${grupo.map((x) => `${x.nome}: ${fmtPct(x.m.alinhamento_governo)}`).join(" · ")}).`,
        };
      }
    }

    // 7..14 (sem o 11): Métricas gerais comparadas entre 4 nomes conhecidos (Maior gasto, Menor gasto, Mais faltas votação, Mais faltas sessão, Mais projetos/ano, Mais leis, Zero leis)
    if (fmt === 7 || fmt === 8 || fmt === 9 || fmt === 10 || fmt === 12 || fmt === 13 || fmt === 14) {
      const specs = {
        7: { cat: "Dinheiro Público · Cota", k: chaveCota(), maior: true, p: "Entre estes 4 deputados, quem usou a MAIOR parte do limite da cota do seu estado?", fmt: (d) => textoCota(d.m) },
        8: { cat: "Economia · Cota", k: chaveCota(), maior: false, p: "Entre estes 4 deputados, quem usou a MENOR parte do limite da cota do seu estado?", fmt: (d) => textoCota(d.m) },
        9: { cat: "Participação · Votações", k: "participacao_votos", maior: false, p: "Entre estes 4 deputados, quem participou de MENOS votações nominais enquanto estava em exercício?", fmt: (d) => `${fmtPct(d.m.participacao_votos)} de participação` },
        10: { cat: "Presença · Sessões", k: "presenca_plenario", maior: false, p: "Qual destes 4 parlamentares teve a MENOR presença nas sessões deliberativas do Plenário?", fmt: (d) => `${fmtPct(d.m.presenca_plenario)} de presença` },
        12: { cat: "Produção · Ritmo Anual", k: "projetos_peso_por_ano", maior: true, p: "Qual destes 4 deputados apresentou MAIS projetos de peso por ano de mandato?", fmt: (d) => `${fmtDec(d.m.projetos_peso_por_ano)}/ano` },
        13: { cat: "Entrega Real · Leis", k: "leis_principal", maior: true, p: "Entre estes 4 deputados, quem é primeiro autor de MAIS leis?", fmt: (d) => textoLeis(d) },
        14: { cat: "Discurso vs. Entrega", k: "leis_principal", maior: false, p: "Qual destes 4 deputados é primeiro autor de MENOS leis nesta legislatura?", fmt: (d) => `${textoLeis(d)} (${fmtInt(d.m.projetos_peso)} proj.)` },
      }[fmt];

      const grupo = embaralhar(poolVirais.filter((d) => d.m[specs.k] != null)).slice(0, 4);
      const ord = grupo.slice().sort((a, b) => (specs.maior ? b.m[specs.k] - a.m[specs.k] : a.m[specs.k] - b.m[specs.k]));
      if (ord[0].m[specs.k] !== ord[1].m[specs.k]) {
        return {
          cat: specs.cat,
          p: specs.p,
          op: formatar4Nomes(grupo),
          c: grupo.indexOf(ord[0]),
          exp: `${ord[0].nome} (${specs.fmt(ord[0])}). Comparativo completo: ${grupo.map((d) => `${d.nome}: ${specs.fmt(d)}`).join(" · ")}.`,
        };
      }
    }

    // 15..18: Raio-X por CATEGORIA REAL DE GASTO da Cota Parlamentar (usa detalhesVirais carregados em background!)
    if (fmt >= 15 && fmt <= 18 && detalhesVirais.size >= 12) {
      const catSpecs = {
        15: { cat: "Cota · Divulgação", rx: /divulga/i, p: "Qual destes 4 deputados gastou MAIS verba da Cota com Divulgação da Atividade Parlamentar (mídia/gráfica)?" },
        16: { cat: "Cota · Passagens Aéreas", rx: /passagem|a[eé]rea/i, p: "Entre estes 4 deputados, quem gastou MAIS com Passagens Aéreas nesta legislatura?" },
        17: { cat: "Cota · Carros e Combustível", rx: /loca[çc][ãa]o|ve[ií]culo|combust/i, p: "Qual destes 4 deputados gastou MAIS com Locação de Veículos e Combustíveis?" },
        18: { cat: "Cota · Consultorias", rx: /consultoria|pesquisa|t[eé]cnico/i, p: "Quem destes 4 parlamentares gastou MAIS com Consultorias e Trabalhos Técnicos pagos pela Cota?" },
      }[fmt];

      const comDet = poolVirais.filter((d) => detalhesVirais.has(d.id));
      const grupo = embaralhar(comDet).slice(0, 4);
      const vals = grupo.map((d) => ({ d, v: gastoCat(d.id, catSpecs.rx) || 0 })).sort((a, b) => b.v - a.v);
      if (vals[0].v > vals[1].v + 500) {
        return {
          cat: catSpecs.cat,
          p: catSpecs.p,
          op: formatar4Nomes(grupo),
          c: grupo.indexOf(vals[0].d),
          exp: `${vals[0].d.nome} gastou ${fmtBRL(vals[0].v)} nessa rubrica. Demais: ${vals.slice(1).map((x) => `${x.d.nome}: ${fmtBRL(x.v)}`).join(" · ")}.`,
        };
      }
    }

    // 19: Verdadeiro ou Falso — Voto polêmico surpreendente
    if (fmt === 19) {
      const idxP = PAUTAS_QUENTES[Math.floor(Math.random() * PAUTAS_QUENTES.length)];
      const pauta = afinidade.pautas[idxP];
      const votantes = poolVirais.filter((d) => {
        const c = (mapaVotosAfinidade.get(d.id) || "")[idxP];
        return c === "S" || c === "N";
      });
      if (votantes.length) {
        const alvo = votantes[Math.floor(Math.random() * votantes.length)];
        const votoReal = (mapaVotosAfinidade.get(alvo.id) || "")[idxP]; // S ou N
        const mostrarVerdade = Math.random() < 0.5;
        const votoAfirmado = mostrarVerdade ? votoReal : votoReal === "S" ? "N" : "S";
        const textoAfirmado = votoAfirmado === "S" ? "VOTOU A FAVOR (SIM)" : "VOTOU CONTRA (NÃO)";
        return {
          cat: "Verdadeiro ou Falso · Voto",
          p: `Verdadeiro ou Falso: ${alvo.nome} (${alvo.siglaPartido}-${alvo.siglaUf}) ${textoAfirmado} em "${pauta.titulo}" (${pauta.cod}).`,
          op: ["Verdadeiro", "Falso"],
          c: mostrarVerdade ? 0 : 1,
          dep: alvo,
          exp: `${mostrarVerdade ? "Verdadeiro" : "Falso"}: o voto oficial registrado por ${alvo.nome} foi ${votoReal === "S" ? "SIM" : "NÃO"} em ${fmtData(pauta.data)}.`,
        };
      }
    }

    // 20: Verdadeiro ou Falso — Fato numérico de impacto (gasto > R$ 1,5M ou 0 leis)
    if (fmt === 20) {
      const alvo = poolVirais[Math.floor(Math.random() * poolVirais.length)];
      const ehGasto = Math.random() < 0.5;
      if (ehGasto) {
        const limite = 1500000;
        const real = alvo.m.cota_total >= limite;
        const afirmaMaior = Math.random() < 0.65;
        const verdade = afirmaMaior ? real : !real;
        return {
          cat: "Verdadeiro ou Falso · Cota",
          p: `Verdadeiro ou Falso: ${alvo.nome} (${alvo.siglaPartido}) já gastou ${afirmaMaior ? "MAIS" : "MENOS"} de R$ 1,5 milhão na Cota Parlamentar nesta legislatura.`,
          op: ["Verdadeiro", "Falso"],
          c: verdade ? 0 : 1,
          dep: alvo,
          exp: `${verdade ? "Verdadeiro" : "Falso"}: o gasto líquido acumulado de ${alvo.nome} na legislatura é de ${fmtBRL(alvo.m.cota_total)} (média de ${fmtBRL(alvo.m.cota_mensal)}/mês).`,
        };
      }
      const zeroLei = alvo.m.leis_principal === 0;
      const afirmaZero = Math.random() < 0.65;
      const verdade = afirmaZero ? zeroLei : !zeroLei;
      return {
        cat: "Verdadeiro ou Falso · Leis",
        p: `Verdadeiro ou Falso: ${alvo.nome} (${alvo.siglaPartido}) ${afirmaZero ? "não é primeiro autor de NENHUMA lei" : "é primeiro autor de pelo menos 1 lei"} nesta legislatura.`,
        op: ["Verdadeiro", "Falso"],
        c: verdade ? 0 : 1,
        dep: alvo,
        exp: `${verdade ? "Verdadeiro" : "Falso"}: ${alvo.nome} apresentou ${fmtInt(alvo.m.projetos_peso)} projetos de peso. Leis: ${textoLeis(alvo)}.`,
      };
    }

    // 21: % de concordância real entre dois rivais ou aliados (usa detalhesVirais)
    if (fmt === 21 && detalhesVirais.size >= 12) {
      const comDet = poolVirais.filter((d) => detalhesVirais.has(d.id));
      const [a, b] = embaralhar(comDet).slice(0, 2);
      const stat = a && b ? concordanciaDupla(a.id, b.id) : null;
      if (stat) {
        const faixas = [
          { rot: "Menos de 30% das votações", ok: stat.pct < 30 },
          { rot: "Entre 30% e 54% das votações", ok: stat.pct >= 30 && stat.pct < 55 },
          { rot: "Entre 55% e 79% das votações", ok: stat.pct >= 55 && stat.pct < 80 },
          { rot: "80% ou mais das votações", ok: stat.pct >= 80 },
        ];
        return {
          cat: "Raio-X de Votos · Dupla",
          p: `Considerando TODAS as votações nominais em comum (${fmtInt(stat.tot)}), ${a.nome} (${a.siglaPartido}) e ${b.nome} (${b.siglaPartido}) votaram igual em quantos % das vezes?`,
          op: faixas.map((f) => f.rot),
          c: faixas.findIndex((f) => f.ok),
          exp: `Os dois concordaram em ${stat.pct}% (${fmtInt(stat.ig)} de ${fmtInt(stat.tot)} votações nominais em comum).`,
        };
      }
    }

    return null;
  }

  function gerarPerguntaPolemica() {
    for (let tent = 0; tent < 24; tent++) {
      const fmt = puxarFormato();
      const q = tentarFormatoPolemico(fmt);
      if (q && !ultimasPerguntas.has(q.p)) {
        ultimasPerguntas.add(q.p);
        if (ultimasPerguntas.size > 40) {
          const primeira = ultimasPerguntas.values().next().value;
          ultimasPerguntas.delete(primeira);
        }
        return q;
      }
    }
    return gerarPerguntaDeputado();
  }

  function gerarPerguntaDeputado() {
    let tipo = Math.floor(Math.random() * 4);
    if (tipo === 2 && !temTeste()) tipo = 0;
    const pool = poolVirais;

    if (tipo === 0) {
      const alvo = pool[Math.floor(Math.random() * pool.length)];
      const outrosPartidos = embaralhar([...new Set(pool.map((d) => d.siglaPartido))].filter((p) => p !== alvo.siglaPartido)).slice(0, 3);
      const ops = embaralhar([alvo.siglaPartido, ...outrosPartidos]);
      return {
        cat: "Deputados Reais",
        p: `A qual partido político pertence o(a) deputado(a) ${alvo.nome} (${alvo.siglaUf})?`,
        op: ops,
        c: ops.indexOf(alvo.siglaPartido),
        dep: alvo,
        exp: `${alvo.nome} exerce mandato pelo ${alvo.siglaPartido} (${alvo.siglaUf}), com ${fmtPct(alvo.m.presenca_plenario)} de presença em Plenário e ${fmtInt(alvo.m.projetos_peso)} projetos de peso.`,
      };
    }

    if (tipo === 1) {
      const criterios = [
        { k: "leis_principal", maior: true, txt: "é primeiro autor de MAIS leis", fmt: (d) => textoLeis(d) },
        { k: "presenca_plenario", maior: true, txt: "registrou a MAIOR presença no Plenário", fmt: (d) => fmtPct(d.m.presenca_plenario) },
        { k: chaveCota(), maior: false, txt: "usou a MENOR parte do limite da cota do seu estado", fmt: (d) => textoCota(d.m) },
        { k: "projetos_peso", maior: true, txt: "apresentou MAIS projetos de peso (PL, PLP, PEC)", fmt: (d) => `${fmtInt(d.m.projetos_peso)} projetos` },
      ];
      const crit = criterios[Math.floor(Math.random() * criterios.length)];
      const grupo = embaralhar(pool.filter((d) => d.m[crit.k] != null)).slice(0, 4);
      const [vencedor, segundo] = grupo.slice().sort((a, b) => (crit.maior ? b.m[crit.k] - a.m[crit.k] : a.m[crit.k] - b.m[crit.k]));
      // Empate (comum em leis: muitos têm zero) não tem uma resposta certa.
      if (vencedor.m[crit.k] === segundo.m[crit.k]) return gerarPerguntaDeputado();
      return {
        cat: "Deputados Reais",
        p: `Entre estes quatro deputados, quem ${crit.txt}?`,
        op: grupo.map((d) => `${d.nome} (${d.siglaPartido}-${d.siglaUf})`),
        c: grupo.indexOf(vencedor),
        exp: `Resposta: ${vencedor.nome} (${crit.fmt(vencedor)}). Comparativo: ${grupo.map((d) => `${d.nome}: ${crit.fmt(d)}`).join(" · ")}.`,
      };
    }

    if (tipo === 2) {
      const idxPauta = Math.floor(Math.random() * afinidade.pautas.length);
      const pauta = afinidade.pautas[idxPauta];
      const votantes = pool.filter((d) => {
        const s = mapaVotosAfinidade.get(d.id);
        return s && (s[idxPauta] === "S" || s[idxPauta] === "N");
      });
      const alvo = votantes[Math.floor(Math.random() * votantes.length)];
      const votoReal = mapaVotosAfinidade.get(alvo.id)[idxPauta] === "S" ? "Votou Sim" : "Votou Não";
      const ops = ["Votou Sim", "Votou Não", "Esteve ausente / não votou"];
      return {
        cat: "Votações Nominais",
        p: `Como ${alvo.nome} (${alvo.siglaPartido}-${alvo.siglaUf}) votou na pauta "${pauta.titulo}" (${pauta.cod})?`,
        op: ops,
        c: ops.indexOf(votoReal),
        dep: alvo,
        exp: `${alvo.nome} registrou "${votoReal}" em ${fmtData(pauta.data)}. Placar geral do Plenário: ${fmtInt(pauta.placar[0])} Sim × ${fmtInt(pauta.placar[1])} Não.`,
      };
    }

    const alvo = pool[Math.floor(Math.random() * pool.length)];
    const ufs = embaralhar(UFS.filter((u) => u !== alvo.siglaUf)).slice(0, 3);
    const ops = embaralhar([alvo.siglaUf, ...ufs]);
    return {
      cat: "Deputados Reais",
      p: `Qual estado brasileiro o(a) deputado(a) ${alvo.nome} (${alvo.siglaPartido}) representa na Câmara?`,
      op: ops,
      c: ops.indexOf(alvo.siglaUf),
      dep: alvo,
      exp: `${alvo.nome} representa ${alvo.siglaUf} pelo ${alvo.siglaPartido}, tendo participado de ${fmtPct(alvo.m.participacao_votos)} das votações nominais.`,
    };
  }

  function sortearPergunta() {
    if (categoria === "geral") return BANCO_CIVICO[Math.floor(Math.random() * BANCO_CIVICO.length)];
    if (categoria === "polemicas") return gerarPerguntaPolemica();
    if (categoria === "deputados") return Math.random() < 0.6 ? gerarPerguntaPolemica() : gerarPerguntaDeputado();
    const r = Math.random();
    if (r < 0.45) return gerarPerguntaPolemica();
    if (r < 0.72) return gerarPerguntaDeputado();
    return BANCO_CIVICO[Math.floor(Math.random() * BANCO_CIVICO.length)];
  }

  function proxima() {
    limparTimer();
    hudStats.textContent = `Acertos: ${acertos}/${respondidas} · Sequência: ${streak}`;
    const q = sortearPergunta();
    const feedback = h("div", {});
    const botoes = q.op.map((txt, idx) =>
      h(
        "button",
        {
          type: "button",
          class: "trivia-opt",
          onclick: () => {
            respondidas++;
            const acertou = idx === q.c;
            if (acertou) {
              acertos++;
              streak++;
            } else {
              streak = 0;
            }
            hudStats.textContent = `Acertos: ${acertos}/${respondidas} · Sequência: ${streak}`;

            botoes.forEach((b, j) => {
              b.disabled = true;
              if (j === q.c) b.classList.add("is-right");
              else if (j === idx) b.classList.add("is-wrong");
            });

            let seg = 7;
            const btnProx = h("button", { type: "button", class: "btn-dark btn-sm", onclick: proxima }, `Próxima pergunta (${seg}s) →`);
            const btnPausa = h("button", { type: "button", class: "btn-outline btn-sm" }, "Pausar");
            const barraFill = h("div", {
              style: "block-size:3px; background:var(--green); inline-size:100%; transition:inline-size 1s linear;",
            });

            timerAuto = setInterval(() => {
              if (!document.body.contains(raiz)) {
                limparTimer();
                return;
              }
              seg--;
              if (seg <= 0) {
                proxima();
                return;
              }
              btnProx.textContent = `Próxima pergunta (${seg}s) →`;
              barraFill.style.inlineSize = `${(seg / 7) * 100}%`;
            }, 1000);

            requestAnimationFrame(() => {
              barraFill.style.inlineSize = `${(6 / 7) * 100}%`;
            });

            btnPausa.onclick = () => {
              if (timerAuto) {
                limparTimer();
                btnPausa.textContent = "Pausado";
                btnPausa.disabled = true;
                btnProx.textContent = "Próxima pergunta →";
              }
            };

            feedback.replaceChildren(
              h(
                "div",
                { style: "margin-block-start:1.25rem; background:var(--bg-cream); border:1px solid var(--line); overflow:hidden;" },
                h("div", { style: "block-size:3px; background:var(--line);" }, barraFill),
                h(
                  "div",
                  { style: "padding:1.05rem;" },
                  h("p", { style: "margin:0 0 0.45rem; font-weight:600;" }, acertou ? "✓ Resposta certa!" : "✗ Não foi dessa vez."),
                  h("p", { style: "margin:0 0 0.9rem; font-size:0.92rem; color:var(--ink-soft);" }, q.exp),
                  h(
                    "div",
                    { style: "display:flex; flex-wrap:wrap; gap:0.65rem; align-items:center;" },
                    btnProx,
                    btnPausa,
                    q.dep ? h("a", { class: "link-green", href: `#/deputado/${q.dep.id}` }, `Ver perfil de ${q.dep.nome}`) : null
                  )
                )
              )
            );
          },
        },
        h("span", { class: "trivia-opt-key" }, ["A", "B", "C", "D"][idx] + ")"),
        h("span", {}, txt)
      )
    );

    palco.replaceChildren(
      h("p", { class: "quiz-meta" }, q.cat),
      q.dep
        ? h(
            "div",
            { style: "display:flex; align-items:center; gap:0.85rem; margin-block-end:0.85rem;" },
            h("img", { src: q.dep.urlFoto, alt: q.dep.nome, style: "inline-size:48px; block-size:60px; object-fit:cover; background:var(--bg-hatch);" }),
            h("h3", { class: "quiz-title", style: "margin:0;" }, q.p)
          )
        : h("h3", { class: "quiz-title" }, q.p),
      h("div", { class: "trivia-options" }, botoes),
      feedback
    );
  }

  selCat.addEventListener("change", () => {
    categoria = selCat.value;
    proxima();
  });

  proxima();

  raiz.append(
    h("div", { class: "trivia-hud" }, selCat, hudStats),
    palco
  );
  return raiz;
}

// --- Jogo 1: Duelo de Trabalho ---
function jogoDueloTrabalho() {
  const POOL_PERGUNTAS = [
    { rot: "Quem é primeiro autor de mais LEIS nesta legislatura?", k: "leis_principal", maiorVence: true, fmt: (v, d) => textoLeis(d) },
    { rot: "Quem registrou MAIOR presença em sessões deliberativas do Plenário?", k: "presenca_plenario", maiorVence: true, fmt: fmtPct },
    { rot: "Quem apresentou MAIS projetos de peso (PL, PLP e PEC)?", k: "projetos_peso", maiorVence: true, fmt: (v) => `${fmtInt(v)} projetos` },
    { rot: "Quem usou a MENOR parte do limite da cota do seu estado?", k: chaveCota(), maiorVence: false, fmt: (v, d) => textoCota(d.m) },
    { rot: "Quem participou de MAIS votações nominais no Plenário?", k: "participacao_votos", maiorVence: true, fmt: fmtPct },
    { rot: "Quem apresentou mais projetos de peso POR ANO de mandato?", k: "projetos_peso_por_ano", maiorVence: true, fmt: (v) => `${fmtDec(v)}/ano` },
    { rot: "Quem votou mais vezes ALINHADO ao Governo?", k: "alinhamento_governo", maiorVence: true, fmt: fmtPct },
    { rot: "Quem votou mais vezes ALINHADO ao próprio partido?", k: "alinhamento_partido", maiorVence: true, fmt: fmtPct },
  ];
  const sortearPerguntas = () => POOL_PERGUNTAS.slice().sort(() => Math.random() - 0.5).slice(0, 5);
  let perguntas = sortearPerguntas();

  let rodada = 0;
  let pontos = 0;
  const raiz = h("div", {});

  function sortearPar(cfg) {
    const elegiveis = ativos.filter((d) => d.m[cfg.k] != null && d.m.dias >= minDias(700));
    const virais = elegiveis.filter((d) => TOP_VIRAIS.has(d.id));
    const pool = virais.length >= 10 ? virais : elegiveis;
    for (let tent = 0; tent < 40; tent++) {
      const a = pool[Math.floor(Math.random() * pool.length)];
      const b = pool[Math.floor(Math.random() * pool.length)];
      if (a.id !== b.id && Math.abs(a.m[cfg.k] - b.m[cfg.k]) > (cfg.k === "leis_principal" ? 0 : 5)) {
        return [a, b];
      }
    }
    return [pool[0], pool[1]];
  }

  function proxima() {
    if (rodada >= perguntas.length) {
      raiz.replaceChildren(
        h("p", { class: "mono-kicker" }, "Fim do desafio"),
        h("h3", { class: "serif-lg" }, `Você acertou ${pontos} de ${perguntas.length} rodadas`),
        h("p", { style: "color:var(--ink-soft); margin-block:0.75rem 1.5rem;" }, "Aparência e fama nas redes nem sempre correspondem aos números reais de presença, leis aprovadas e uso da cota."),
        h("button", { type: "button", class: "btn-dark", onclick: () => { perguntas = sortearPerguntas(); rodada = 0; pontos = 0; proxima(); } }, "Jogar novamente com novos deputados")
      );
      return;
    }

    const cfg = perguntas[rodada];
    const [a, b] = sortearPar(cfg);
    const va = a.m[cfg.k];
    const vb = b.m[cfg.k];
    const vencedorId = cfg.maiorVence ? (va > vb ? a.id : b.id) : va < vb ? a.id : b.id;

    const feedback = h("div", { style: "margin-block-start:1.5rem;" });
    const btnA = criarBotaoDuelo(a);
    const btnB = criarBotaoDuelo(b);

    function criarBotaoDuelo(dep) {
      const valSpan = h("span", { class: "mono-kicker", style: "margin:0; display:none; font-size:0.9rem;" }, cfg.fmt(dep.m[cfg.k], dep));
      const btn = h(
        "button",
        {
          type: "button",
          class: "duel-choice",
          onclick: () => responder(dep.id),
        },
        imgDeputado(dep),
        h("strong", { class: "serif-md" }, dep.nome),
        h("span", { class: "quiz-meta", style: "margin:0;" }, `${dep.siglaPartido} · ${dep.siglaUf}`),
        valSpan
      );
      btn._valSpan = valSpan;
      btn._dep = dep;
      return btn;
    }

    function responder(escolhidoId) {
      btnA.disabled = true;
      btnB.disabled = true;
      btnA._valSpan.style.display = "block";
      btnB._valSpan.style.display = "block";

      const acertou = escolhidoId === vencedorId;
      if (acertou) pontos++;

      for (const btn of [btnA, btnB]) {
        if (btn._dep.id === vencedorId) btn.classList.add("correct");
        else if (btn._dep.id === escolhidoId) btn.classList.add("wrong");
      }

      feedback.replaceChildren(
        h(
          "div",
          { style: "display:flex; flex-wrap:wrap; align-items:center; justify-content:space-between; gap:1rem; padding-block-start:1rem; border-block-start:1px solid var(--line);" },
          h("p", { style: "margin:0; font-weight:500;" }, acertou ? "✓ Você acertou!" : "✗ Não foi dessa vez.", ` (${a.nome}: ${cfg.fmt(va)} · ${b.nome}: ${cfg.fmt(vb)})`),
          h(
            "div",
            { style: "display:flex; gap:0.75rem; align-items:center;" },
            h("a", { class: "link-green", href: `#/comparar?a=${a.id}&b=${b.id}` }, "Comparar os dois"),
            h("button", { type: "button", class: "btn-dark btn-sm", onclick: () => { rodada++; proxima(); } }, rodada + 1 < perguntas.length ? "Próxima rodada →" : "Ver pontuação")
          )
        )
      );
    }

    raiz.replaceChildren(
      h("p", { class: "quiz-meta" }, `Rodada ${rodada + 1} de ${perguntas.length} · Pontos: ${pontos}`),
      h("h3", { class: "quiz-title" }, cfg.rot),
      h("div", { class: "duel-grid" }, btnA, h("span", { class: "vs-pill" }, "VS"), btnB),
      feedback
    );
  }

  proxima();
  return raiz;
}

// --- Jogo 2: Como o Plenário Votou? ---
function jogoComoPlenarioVotou() {
  const pool = afinidade.pautas.slice().sort(() => Math.random() - 0.5).slice(0, 6);
  let i = 0;
  let acertos = 0;
  const raiz = h("div", {});

  function render() {
    if (i >= pool.length) {
      raiz.replaceChildren(
        h("p", { class: "mono-kicker" }, "Resultado final"),
        h("h3", { class: "serif-lg" }, `Você acertou ${acertos} de ${pool.length} resultados do Plenário`),
        h("p", { style: "color:var(--ink-soft); margin-block:0.75rem 1.5rem;" }, "Quer descobrir quais deputados votaram igual à sua própria opinião nessas matérias?"),
        h(
          "div",
          { style: "display:flex; gap:0.75rem; flex-wrap:wrap;" },
          h("a", { class: "btn-dark", href: "#/afinidade?nivel=medio" }, "Fazer Teste de Afinidade →"),
          h("button", { type: "button", class: "btn-outline", onclick: () => { i = 0; acertos = 0; render(); } }, "Jogar outra vez")
        )
      );
      return;
    }

    const p = pool[i];
    const [sim, nao] = p.placar;
    const tot = sim + nao;
    const pctSim = Math.round((100 * sim) / tot);
    // Faixas de aprovação para tornar o jogo desafiador (já que votações de texto principal costumam aprovar, perguntamos a divisão real da Câmara!)
    const faixaCorreta = pctSim >= 75 ? "ampla" : pctSim >= 50 ? "dividida" : "rejeitada";

    const areaResp = h("div", {});
    const opcoes = [
      ["ampla", "Aprovada por ampla maioria (75% ou mais de votos Sim)"],
      ["dividida", "Aprovada com Câmara dividida (entre 50% e 74% de votos Sim)"],
      ["rejeitada", "Maioria votou Não (menos de 50% de votos Sim)"],
    ];

    function escolher(cod) {
      const ok = cod === faixaCorreta;
      if (ok) acertos++;
      areaResp.replaceChildren(
        h(
          "div",
          { style: "margin-block-start:1.25rem; padding:1.15rem; background:var(--bg-cream); border:1px solid var(--line);" },
          h("p", { style: "margin:0 0 0.5rem; font-weight:600;" }, ok ? "✓ Na mosca!" : "✗ Quase! Veja o placar oficial:"),
          h("p", { style: "margin:0 0 0.75rem; color:var(--ink-soft);" }, `Placar no Plenário: ${fmtInt(sim)} votos Sim (${pctSim}%) contra ${fmtInt(nao)} votos Não. Orientação do Governo: ${p.gov || "Liberado"}.`),
          h("button", { type: "button", class: "btn-dark btn-sm", onclick: () => { i++; render(); } }, i + 1 < pool.length ? "Próxima pauta →" : "Ver meu resultado")
        )
      );
    }

    raiz.replaceChildren(
      h("p", { class: "quiz-meta" }, `Pauta ${i + 1} de ${pool.length} · ${p.cod} (${fmtData(p.data)})`),
      h("h3", { class: "quiz-title" }, p.titulo),
      h("p", { class: "quiz-desc" }, p.resumo),
      renderBlocoEducativoPauta(p, { aberto: false }),
      h("p", { class: "mono-kicker" }, "Qual foi o comportamento real do Plenário nesta votação?"),
      h(
        "div",
        { style: "display:grid; gap:0.65rem;" },
        opcoes.map(([cod, txt]) => h("button", { type: "button", class: "btn-outline", style: "justify-content:flex-start; text-align:start;", onclick: () => escolher(cod) }, txt))
      ),
      areaResp
    );
  }

  render();
  return raiz;
}

// --- Jogo 3: Escolha às Cegas ---
function jogoEscolhaAsCegas() {
  const raiz = h("div", {});

  function novaRodada() {
    const elegiveis = ativos.filter((d) => d.m.dias >= minDias(900) && d.m.alinhamento_governo != null);
    const virais = elegiveis.filter((d) => TOP_VIRAIS.has(d.id));
    const pool = virais.length >= 6 ? virais : elegiveis;
    const candidatos = pool
      .slice()
      .sort(() => Math.random() - 0.5)
      .slice(0, 3);

    const revelacao = h("div", { style: "margin-block-start:1.5rem;" });

    // Pool de métricas; sorteia 5 diferentes a cada rodada
    const POOL_CEGAS = [
      { rot: "Presença no Plenário", fn: (d) => fmtPct(d.m.presenca_plenario) },
      { rot: "Participação em votos nominais", fn: (d) => fmtPct(d.m.participacao_votos) },
      { rot: "Projetos de peso (PL/PLP/PEC)", fn: (d) => fmtInt(d.m.projetos_peso) },
      { rot: "Leis", fn: (d) => textoLeis(d) },
      { rot: "Votos com o Governo", fn: (d) => fmtPct(d.m.alinhamento_governo) },
      { rot: "Uso da cota parlamentar", fn: (d) => textoCota(d.m) },
      { rot: "Alinhamento com o partido", fn: (d) => fmtPct(d.m.alinhamento_partido) },
      { rot: "Projetos por ano de mandato", fn: (d) => fmtDec(d.m.projetos_peso_por_ano) },
    ];
    const metricasCegas = POOL_CEGAS.slice().sort(() => Math.random() - 0.5).slice(0, 5);

    const cards = candidatos.map((d, idx) => {
      const letra = ["A", "B", "C"][idx];
      const box = h(
        "div",
        { class: "editorial-box", style: "padding:1.35rem; background:var(--bg-cream);" },
        h(
          "div",
          {},
          h("p", { class: "mono-kicker" }, `Currículo Anônimo ${letra}`),
          h(
            "ul",
            { style: "list-style:none; padding:0; margin:0.75rem 0 0; display:grid; gap:0.5rem; font-size:0.9rem;" },
            ...metricasCegas.map((m) => h("li", {}, `${m.rot}: `, h("strong", {}, m.fn(d))))
          )
        ),
        h(
          "button",
          {
            type: "button",
            class: "btn-dark btn-sm",
            onclick: () => revelar(d, letra),
          },
          `Escolher Perfil ${letra}`
        )
      );
      return box;
    });

    function revelar(escolhido, letra) {
      revelacao.replaceChildren(
        h(
          "div",
          { style: "padding:1.35rem; background:var(--bg-sage); border:1px solid var(--green);" },
          h("p", { class: "mono-kicker" }, `Você escolheu o Perfil ${letra}`),
          h("h4", { class: "serif-md", style: "margin-block-end:1rem;" }, `Seu escolhido às cegas foi ${escolhido.nome} (${escolhido.siglaPartido}-${escolhido.siglaUf})!`),
          h(
            "div",
            { style: "display:grid; grid-template-columns:repeat(auto-fit, minmax(200px, 1fr)); gap:1rem;" },
            candidatos.map((c, j) =>
              h(
                "a",
                {
                  href: `#/deputado/${c.id}`,
                  style: "display:flex; align-items:center; gap:0.75rem; background:#fff; padding:0.65rem; border:1px solid var(--line);",
                },
                h("img", { src: c.urlFoto, alt: c.nome, style: "inline-size:44px; block-size:56px; object-fit:cover;" }),
                h(
                  "div",
                  {},
                  h("span", { class: "quiz-meta", style: "margin:0;" }, `Perfil ${["A", "B", "C"][j]}`),
                  h("strong", { style: "display:block;" }, c.nome),
                  h("span", { style: "font-size:0.8rem; color:var(--ink-muted);" }, `${c.siglaPartido} · ${c.siglaUf}`)
                )
              )
            )
          ),
          h(
            "div",
            { style: "margin-block-start:1.25rem;" },
            h("button", { type: "button", class: "btn-dark btn-sm", onclick: novaRodada }, "Sortear outros 3 perfis às cegas")
          )
        )
      );
    }

    raiz.replaceChildren(
      h("p", { class: "quiz-meta" }, "Sem foto, sem nome, sem partido"),
      h("h3", { class: "quiz-title" }, "Se você fosse contratar apenas pelos indicadores do mandato, qual destes três escolheria?"),
      h("div", { style: "display:grid; grid-template-columns:repeat(auto-fit, minmax(210px, 1fr)); gap:1rem; margin-block-start:1.25rem;" }, cards),
      revelacao
    );
  }

  novaRodada();
  return raiz;
}

// ============================================================================
// PÁGINA 7: METODOLOGIA E FONTES (#/metodologia)
// ============================================================================
async function paginaMetodologia() {
  await carregarBase();
  // Emendas e TSE só existem na legislatura atual; o teste, onde há pautas.
  const atual = !(await legislaturas()).arquivada;
  const custo = await getJSON("data/custo.json").catch(() => null);
  const presenca = await getJSON("data/presenca.json").catch(() => null);
  let n = 0;
  const titulo = (texto) => h("h2", {}, `${++n}. ${texto}`);
  return h(
    "div",
    { class: "container section-pad" },
    h(
      "div",
      { class: "prose" },
      h("p", { class: "mono-kicker" }, "Transparência & rigor"),
      h("h1", { class: "serif-lg" }, "Metodologia e fontes oficiais"),
      h(
        "p",
        {},
        "Todos os registros exibidos no Quadro Político são coletados automaticamente dos pacotes oficiais da API de Dados Abertos da Câmara dos Deputados (dadosabertos.camara.leg.br) e dos arquivos públicos da Cota para o Exercício da Atividade Parlamentar (camara.leg.br/cotas), cobrindo a " + `${legislatura()}ª Legislatura (iniciada em fevereiro de ${anoInicio()}).`
      ),
      titulo("Fatos com contexto, nunca uma nota opaca"),
      h(
        "p",
        {},
        "O trabalho parlamentar tem naturezas distintas: há deputados focados em relatoria de grandes textos, outros em fiscalização do Executivo, articulação de bancada ou atuação regional. Por isso este site não atribui um “índice único de melhor político”. Em vez disso, apresenta cada indicador ao lado da mediana dos deputados com pelo menos 1 ano em exercício."
      ),
      titulo("Definição de cada métrica"),
      h("ul", {}, METRICAS.map((m) => h("li", {}, h("strong", {}, `${m.rot}: `), m.dica))),
      ...(temTeste() ? [
        titulo("Teste de afinidade e bússola em dois eixos"),
        h(
          "p",
          {},
          "Selecionamos 25 votações nominais de texto principal em Plenário com ampla participação e dissenso real entre bancadas, distribuídas em três níveis de profundidade: Rápido (5 pautas), Médio (12 pautas) e Completo (25 pautas). Para cada parlamentar, a taxa de afinidade é a proporção de votos coincidentes (Sim com Sim, Não com Não) nas pautas em que tanto você quanto o deputado se posicionaram." + notaPautas()
        ),
        h(
          "p",
          {},
          "Na Bússola Política, cada pauta é classificada em dois eixos clássicos — Econômico (papel do Estado e tributação vs. mercado e desoneração) e Institucional/Costumes (pautas progressistas e direitos vs. pautas conservadoras e rigor penal). Nenhuma resposta do usuário é enviada a servidores externos: todo o cálculo roda localmente no seu navegador."
        )
      ] : []),
      titulo("Limitações conhecidas dos dados abertos"),
      h(
        "ul",
        {},
        h("li", {}, "Apenas votações nominais registram o voto individual de cada deputado; votações simbólicas não entram no cálculo."),
        h("li", {}, "Períodos de licença registrados no histórico da Câmara são descontados. Ausência pontual, justificada ou não (atestado, missão oficial), continua contando nas porcentagens de presença e de participação em votações."),
        ...(presenca?.legislatura === legislatura() ? [
          h("li", {}, "No perfil, os dias de presença, falta justificada e falta sem justificativa no Plenário vêm da página de cada deputado no site da Câmara, que decide quais justificativas aceita. Lá a conta é por dia, não por sessão, e por ano completo de calendário: os números podem diferir um pouco da porcentagem de presença, e o primeiro ano pode incluir dias de janeiro, ainda da legislatura anterior."),
        ] : [
          h("li", {}, "Para esta legislatura, não temos as faltas justificadas separadas das não justificadas."),
        ]),
        h("li", {}, "O limite mensal da Cota Parlamentar varia por Unidade da Federação em função do custo de passagens aéreas até Brasília. Por isso comparamos quanto cada um usou do limite do próprio estado, contando só os dias em exercício (anexo do Ato da Mesa 43/2009 e, desde março de 2026, o reajuste do Ato 244/2026). O limite não inclui o adicional de líderes e presidentes de comissão nem as passagens reembolsadas à parte: por isso alguns passam de 100%."),
        h("li", {}, "Uma lei pode ter muitos autores. Separamos quem assina primeiro de quem assinou junto; o relator, que escreve o texto final, não aparece.")
      ),
      ...(custo ? [
        titulo("Quanto custa cada deputado"),
        h(
          "p",
          {},
          `Somamos o salário bruto, a média mensal da verba de gabinete (que paga a equipe) e a média mensal da cota, contando o tempo em exercício. O salário e a verba vêm da página de cada deputado no site da Câmara (camara.leg.br), com pagamentos publicados até ${custo.ate}. Ficam de fora 13º, auxílio-moradia, apartamento funcional, plano de saúde e viagens oficiais: o custo real é maior. Para alguns deputados, quase todos com pouco tempo no cargo, a Câmara publica a verba zerada: aí mostramos só a cota.`
        ),
      ] : []),
      ...(atual ? [
        titulo("Emendas ao orçamento"),
        h(
          "p",
          {},
          "O destino das emendas vem do Portal da Transparência do governo federal (portaldatransparencia.gov.br). Somamos o que já foi pago das emendas individuais dos orçamentos desta legislatura, a partir do segundo ano: o primeiro foi emendado pela legislatura anterior. A cidade é a de quem recebeu o dinheiro, que nem sempre é onde ele foi usado. Quando um deputado assume emendas de um ex-parlamentar, elas entram no total dele, e o perfil mostra quanto é."
        ),
        titulo("Eleição, campanha e bens"),
        h(
          "p",
          {},
          "Resultado, votos, receitas de campanha e bens declarados vêm dos arquivos abertos do Tribunal Superior Eleitoral (dadosabertos.tse.jus.br). Os bens são informados pela própria pessoa e comparados sem correção pela inflação; um aumento não indica irregularidade. Os dados podem mudar enquanto a Justiça Eleitoral julga candidaturas e contas."
        ),
      ] : [])
    )
  );
}

// ============================================================================
// MENU MOBILE & ROTEADOR SPA
// ============================================================================
const $menuBtn = document.getElementById("menu-toggle");
const $siteNav = document.getElementById("site-nav");

function fecharMenuMobile() {
  if (!$siteNav || !$menuBtn) return;
  $siteNav.classList.remove("is-open");
  $menuBtn.setAttribute("aria-expanded", "false");
}

if ($menuBtn && $siteNav) {
  $menuBtn.addEventListener("click", (e) => {
    e.stopPropagation();
    const aberto = $siteNav.classList.toggle("is-open");
    $menuBtn.setAttribute("aria-expanded", String(aberto));
  });
  document.addEventListener("click", (e) => {
    if (!$siteNav.contains(e.target) && e.target !== $menuBtn) fecharMenuMobile();
  });
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") fecharMenuMobile();
  });
}

async function rotear() {
  fecharMenuMobile();
  const hashLimpo = location.hash.replace(/^#/, "") || "/";
  const [caminho, query = ""] = hashLimpo.split("?");
  const partes = caminho.split("/").filter(Boolean);
  const params = new URLSearchParams(query);

  const rotaRaiz = partes[0] || "home";
  const mapaNav = {
    home: "home",
    pautas: "pautas",
    proposta: "pautas",
    deputados: "deputados",
    deputado: "deputados",
    comparar: "comparar",
    afinidade: "afinidade",
    jogos: "jogos",
    metodologia: "metodologia",
  };
  const navAtiva = mapaNav[rotaRaiz] || "home";

  document.querySelectorAll("[data-nav]").forEach((a) => {
    if (a.dataset.nav === navAtiva) a.setAttribute("aria-current", "page");
    else a.removeAttribute("aria-current");
  });

  try {
    let view;
    if (partes[0] === "pautas") view = await paginaPautas();
    else if (partes[0] === "proposta" && partes[1]) view = await paginaProposta(partes[1]);
    else if (partes[0] === "deputados") view = await paginaDeputados(params);
    else if (partes[0] === "deputado" && partes[1]) view = await paginaDeputado(partes[1]);
    else if (partes[0] === "comparar") view = await paginaComparar(params);
    else if (partes[0] === "afinidade") view = await paginaAfinidade(params);
    else if (partes[0] === "jogos") view = await paginaJogos(params);
    else if (partes[0] === "metodologia") view = await paginaMetodologia();
    else view = await paginaHome();

    $app.replaceChildren(view);
    const h1 = view.querySelector("h1");
    document.title =
      partes[0] && h1 ? `${h1.textContent.replace(/\s+/g, " ").trim()} — Quadro Político` : "Quadro Político — Transparência e Produção Parlamentar";

    // Se houver âncora de seção interna na home (ex: #destaque)
    if (!partes.length && hashLimpo && !hashLimpo.startsWith("/")) {
      const alvo = document.getElementById(hashLimpo);
      if (alvo) {
        alvo.scrollIntoView({ behavior: "smooth" });
        return;
      }
    }
    document.documentElement.style.scrollBehavior = "auto";
    window.scrollTo(0, 0);
    requestAnimationFrame(() => {
      document.documentElement.style.scrollBehavior = "";
    });
  } catch (err) {
    $app.replaceChildren(
      h(
        "div",
        { class: "container section-pad" },
        h("p", { class: "notice-banner" }, `Não foi possível carregar esta página: ${err.message}`),
        h("a", { class: "btn-dark btn-sm", href: "#/" }, "Voltar ao início")
      )
    );
  }
}

window.addEventListener("hashchange", rotear);
rotear();
