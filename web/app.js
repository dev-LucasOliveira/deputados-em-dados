// ============================================================================
// Quadro Político — início, perfil do deputado, comparador, teste, jogos e rotas
// ============================================================================

import { botaoEnviar, lerMaterias, linkFora, paginaPautas, secaoVotosDe } from "./pautas.js";
import { paginaProposta } from "./proposta.js";
import { NOME_UF } from "./formato.js";
import { ir, marcarNoEndereco, noEndereco, real, telaAgora, trocarEndereco } from "./rotas.js";
import { arquivoDe, caminho, enderecoDe, legislaturas, mandatoAcabou, outrosMandatos, periodoDe, compararMandatos } from "./legislatura.js";
import { CARGOS, cargoPadrao, cargoPorRota, cargoPorRotaAntiga, fmtBRL, fmtDec, fmtInt, fmtPct, fmtPct0, getJSON, juntarLista, lerTotais, METRICAS_CAMARA, textoCoautor, textoLeis, VOTO_CAMARA } from "./cargos.js";
import { paginaSenador } from "./senado.js";
import { blocoLigacoes, paginaEleito } from "./eleitos.js";
import { cargosComDados, eleicaoDoMandato, eleicoesDe, iniciais, lerEleitos, lerLigacoes } from "./eleitos-dados.js";
import "./estado.js";
import { barraNaRota, paginaComparar } from "./comparar.js";
import { ligarMovimento, trocarPagina } from "./movimento.js";
import { avisoSituacao, cartao, contar, lerPoliticos, linkDe, numerosDe, paginaEstado, paginaPoliticos, partidoDe, ufDe, voltarAoEstado } from "./politicos.js";
import { tituloSimples } from "./pautas-regras.js";
import { conhecidosPrimeiro } from "./conhecidos.js";
import { icone } from "./icones.js";
import { embaralhar, escolhaDosJogos, lerVotos, montarMesas, perguntaDaMesa, sortear } from "./jogos.js";
import { mapaVotos, painelVotacao, sequenciaDeVotos } from "./marcas.js";

export { fmtBRL, fmtDec, fmtInt, fmtPct, fmtPct0, getJSON, textoLeis };
export const METRICAS_TODAS = METRICAS_CAMARA;
export const VOTO_ROT = VOTO_CAMARA;

const $app = document.getElementById("app");
const abaAberta = new Map(); // id -> aba, para o "voltar" cair no mesmo lugar

// ---------- Helpers DOM & Formatação ----------
function h(tag, attrs = {}, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v == null || v === false) continue;
    if (k === "class") el.className = v;
    else if (k === "html") el.innerHTML = v;
    else if (k.startsWith("on") && typeof v === "function") el.addEventListener(k.slice(2), v);
    else el.setAttribute(k, v === true ? "" : k === "href" && String(v).startsWith("#/") ? real(v) : String(v));
  }
  for (const child of kids.flat(Infinity)) {
    if (child != null && child !== false) {
      el.append(child.nodeType ? child : document.createTextNode(String(child)));
    }
  }
  return el;
}

// O <br> separa palavras na tela, mas não no textContent.
const textoCorrido = (el) => [...el.childNodes].map((n) => (n.nodeName === "BR" ? " " : n.textContent)).join("").replace(/\s+/g, " ").trim();

// Abas: só a escolhida entra na ordem do Tab; setas, Home e End andam entre elas.
export function marcarAba(lista, escolhida) {
  for (const b of lista.querySelectorAll('[role="tab"]')) {
    b.setAttribute("aria-selected", String(b === escolhida));
    b.tabIndex = b === escolhida ? 0 : -1;
  }
}
export function teclasDeAbas(lista) {
  lista.addEventListener("keydown", (e) => {
    const abas = [...lista.querySelectorAll('[role="tab"]')];
    const i = abas.indexOf(document.activeElement);
    const n = { ArrowRight: i + 1, ArrowLeft: i - 1, Home: 0, End: abas.length - 1 }[e.key];
    if (i < 0 || n == null) return;
    e.preventDefault();
    const alvo = abas[(n + abas.length) % abas.length];
    alvo.focus();
    alvo.click();
  });
}

export const fmtData = (s) => (s ? s.slice(0, 10).split("-").reverse().join("/") : "—");
export const norm = (s) => (s || "").normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase();
const fichaProp = (id) => `https://www.camara.leg.br/proposicoesWeb/fichadetramitacao?idProposicao=${id}`;

// `carregarBase` tira de METRICAS o que o mandato em tela não tem.
const METRICAS = [...METRICAS_CAMARA];

// Comparações usam o % do limite do estado; sem ele, o valor em reais.
const chaveCota = () => (medianas.cota_teto_pct != null ? "cota_teto_pct" : "cota_mensal");
const fraseCota = (qual) => (chaveCota() === "cota_teto_pct" ? `usou a ${qual} parte do limite da cota do seu estado` : `teve a ${qual} média mensal de gasto da cota`);
const textoCota = (m) => (m.cota_teto_pct != null ? `${fmtPct(m.cota_teto_pct)} do limite (${fmtBRL(m.cota_mensal)}/mês)` : `${fmtBRL(m.cota_mensal)}/mês`);

export const UFS = [
  "AC", "AL", "AM", "AP", "BA", "CE", "DF", "ES", "GO", "MA", "MG",
  "MS", "MT", "PA", "PB", "PE", "PI", "PR", "RJ", "RN", "RO", "RR",
  "RS", "SC", "SE", "SP", "TO",
];

export { NOME_UF };

// [linha, coluna] de cada estado no mapa em blocos do início. A posição segue os vizinhos reais:
// a costa do Nordeste desce de RN a AL na última coluna e o Sul fica em fila abaixo de SP.
const LUGAR_UF = {
  RR: [1, 2], AP: [1, 3],
  AM: [2, 2], PA: [2, 3], MA: [2, 4], PI: [2, 5], CE: [2, 6], RN: [2, 7],
  AC: [3, 1], RO: [3, 2], MT: [3, 3], TO: [3, 4], BA: [3, 5], PE: [3, 6], PB: [3, 7],
  MS: [4, 3], GO: [4, 4], DF: [4, 5], SE: [4, 6], AL: [4, 7],
  SP: [5, 4], MG: [5, 5], ES: [5, 6],
  PR: [6, 4], RJ: [6, 5],
  SC: [7, 4],
  RS: [8, 4],
};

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
const notaPautas = () => (legislatura() === 57 ? "" : " As pautas são do mandato 2023–2027: a comparação vale só para quem já era deputado.");

// Quem está em exercício é quem chega à data mais recente dos dados. Os conhecidos vêm na ordem
// da lista; o sorteio, com a data dos dados como semente, só completa quando faltam.
function ativosAgora() {
  const ultimo = indice.reduce((max, d) => (d.m.fim > max ? d.m.fim : max), "");
  return new Set(indice.filter((d) => !ultimo || d.m.fim === ultimo).map((d) => d.id)); // mandato sem datas publicadas: todos
}

export function destaquesNoCargo(n) {
  const noCargo = ativosAgora();
  const rng = mulberry32(Number(meta.gerado_em.replace(/-/g, "")) + legislatura());
  const resto = ativos.filter((d) => noCargo.has(d.id));
  const ordem = Array.from({ length: resto.length }, () => resto.splice(Math.floor(rng() * resto.length), 1)[0]);
  return conhecidosPrimeiro(ordem).slice(0, n);
}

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
      const idx = METRICAS.findIndex((m) => m.k === "cota_teto_pct");
      if (idx >= 0) METRICAS.splice(idx, 1);
    }
    if (!temTeste()) for (const a of document.querySelectorAll('[data-nav="afinidade"]')) a.remove();
    ativos = indice.filter((d) => d.m.dias >= minDias(365));
    porId = new Map(indice.map((d) => [d.id, d]));
    document.getElementById("rodape-ano").textContent = new Date().getFullYear();
    const elMeta = document.getElementById("rodape-meta");
    if (elMeta) {
      elMeta.textContent = `Mandato ${periodo()}. Dados atualizados em ${fmtData(meta.gerado_em)}.`;
    }
  }
}

/** O que politicos.js precisa da base da Câmara. */
export async function baseCamara() {
  await carregarBase();
  return { indice, metricas: METRICAS, minDias, rotuloMinimo, noCargo: ativosAgora };
}

// ---------- Componentes Reutilizáveis ----------
export function imgDeputado(d) {
  const img = h("img", { src: d.urlFoto, alt: d.semFoto ? "" : `${d.origemFoto?.tipo === "commons" ? "Foto" : "Foto oficial"} de ${d.nome}`, loading: "lazy" });
  // Enquanto a foto não chega, ou se ela falhar, ficam as iniciais: nunca um quadro vazio.
  if (!d.semFoto) {
    img.style.background = `url("${iniciais(d.nome)}") center / cover`;
    img.addEventListener("load", () => { img.style.background = ""; }, { once: true });
    const falhas = [d.urlFotoReserva, iniciais(d.nome)].filter(Boolean);
    img.addEventListener("error", () => {
      if (falhas.length === 1) img.alt = "";
      if (falhas.length) img.src = falhas.shift();
    });
  }
  return img;
}

function fraseLeis(m) {
  const n = m.leis_principal;
  if (!n) return m.leis_coautor
    ? `Não é primeiro autor de nenhuma lei, mas ${textoCoautor(m)}.`
    : "Não assinou nenhuma lei, nem como primeiro autor nem junto.";
  return `É primeiro autor de ${fmtInt(n)} ${n === 1 ? "lei" : "leis"} e ${textoCoautor(m)}.`;
}

const textoLicenca = (l) =>
  `${l.motivo.startsWith("por ") ? "Afastamento" : "Licença"} ${l.fim ? `de ${fmtData(l.inicio)} a ${fmtData(l.fim)}` : `desde ${fmtData(l.inicio)}`}, ${l.motivo}`;

export function avisoLicencas(d, prefixo = "") {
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

// `compacta`: poucas colunas curtas; no celular continuam lado a lado, sem virar ficha.
export function criarTabela({ legenda, colunas, linhas, compacta }) {
  const id = "tbl-" + Math.random().toString(36).slice(2, 8);
  return h(
    "div",
    { class: `table-wrap${compacta ? " compacta" : ""}`, tabindex: "0", role: "region", "aria-labelledby": id },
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

// Destaca no nome o trecho que a pessoa digitou.
export function realce(nome, q) {
  const i = norm(nome).length === nome.length ? norm(nome).indexOf(q) : -1;
  return i < 0 ? [nome] : [nome.slice(0, i), h("mark", {}, nome.slice(i, i + q.length)), nome.slice(i + q.length)];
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
  const pautas = pautasSel;
  // A sequência de votos segue a ordem de afinidade.pautas. O campo .idx é a posição em
  // votacoes.json e não serve aqui.
  const posicao = pautas.map((p) => afinidade.pautas.indexOf(p));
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
      const votoDep = seq[posicao[k]];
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
        `Votada em ${fmtData(p.data)}. `,
        h("a", { href: linkFonte, target: "_blank", rel: "noopener" }, `Ver a ${p.cod} no site da Câmara`)
      )
    )
  );
}

// ---------- Widget de Quiz (embutido na Home ou completo em #/afinidade) ----------
function criarQuizWidget({ nivelInicial = "rapido", compacto = false } = {}) {
  const nivelTitulo = compacto ? "h3" : "h2"; // na home o quiz fica dentro de uma seção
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
        h("p", { class: "quiz-meta" }, `Votação ${passo + 1} de ${total}: ${p.tema} (${p.cod})`),
        h(nivelTitulo, { class: "quiz-title" }, p.titulo),
        h("p", { class: "quiz-desc" }, p.resumo),
        renderBlocoEducativoPauta(p, { aberto: !compacto && window.innerWidth >= 768 }),
        h(
          "div",
          { class: "quiz-btns" },
          h(
            "button",
            {
              type: "button",
              class: "btn-outline btn-voto sim",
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
              class: "btn-outline btn-voto nao",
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
                "Voltar à anterior"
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
        h(nivelTitulo, { class: "quiz-title" }, respondidas < 2 ? "Responda pelo menos 2 votações para ver o resultado." : "Faltou resposta para comparar. Pule menos votações."),
        h("button", { type: "button", class: "btn-dark", onclick: () => reiniciar(nivel) }, "Recomeçar teste")
      );
      return;
    }

    if (compacto) {
      const top4 = res.matches.slice(0, 4);
      card.replaceChildren(
        h("p", { class: "quiz-meta" }, `Seus votos ficaram no campo: ${res.perfilRotulo}`),
        h(nivelTitulo, { class: "quiz-title" }, "Deputados que mais votaram como você"),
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
                  h("span", { class: "quiz-meta", style: "margin:0;" }, `${m.dep.siglaPartido}, ${m.dep.siglaUf}. ${m.iguais} de ${m.comuns} votos iguais`)
                ),
                h("span", { class: "match-pct" }, fmtPct0(m.pct))
              )
            )
          )
        ),
        h(
          "div",
          { style: "display:flex; flex-wrap:wrap; gap:0.75rem; margin-block-start:1.25rem;" },
          h("a", { class: "btn-dark btn-sm", href: "#/afinidade?nivel=medio" }, "Responder 12 votações"),
          h("a", { class: "btn-outline btn-sm", href: "#/afinidade?nivel=completo" }, "Responder 25 votações"),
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
      <rect x="70" y="45" width="220" height="220" fill="var(--bg-suave)" stroke="#141414" stroke-width="1"/>
      <line x1="180" y1="45" x2="180" y2="265" stroke="#85898B" stroke-dasharray="3 3"/>
      <line x1="70" y1="155" x2="290" y2="155" stroke="#85898B" stroke-dasharray="3 3"/>
      <text x="180" y="30" text-anchor="middle" font-family="inherit" font-size="13" fill="#141414">Conservador</text>
      <text x="180" y="288" text-anchor="middle" font-family="inherit" font-size="13" fill="#141414">Progressista</text>
      <text x="62" y="158" text-anchor="end" font-family="inherit" font-size="13" fill="#141414">Estado</text>
      <text x="298" y="158" text-anchor="start" font-family="inherit" font-size="13" fill="#141414">Mercado</text>
      <circle cx="${cx.toFixed(1)}" cy="${cy.toFixed(1)}" r="14" fill="rgba(20,20,20,0.12)"/>
      <circle cx="${cx.toFixed(1)}" cy="${cy.toFixed(1)}" r="6.5" fill="var(--cor)" stroke="#FFFFFF" stroke-width="2"/>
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
        h("p", { class: "quiz-meta" }, "Pelas suas respostas, você está em:"),
        h("h2", { class: "titulo-lg" }, res.perfilRotulo),
        h(
          "p",
          { style: "color:var(--ink-soft); margin:0.4rem 0 0;" },
          `Calculado contra todos os ${indice.length} deputados deste mandato nas pautas que você respondeu.${notaPautas()}`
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
              nivel === "rapido" ? "Responder 12 votações" : "Responder 25 votações"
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
        h("h3", { class: "titulo-md", style: "margin-block-end:0.85rem;" }, "Deputados que votaram mais parecido com você"),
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
                  h("span", { class: "quiz-meta", style: "margin:0;" }, `${m.dep.siglaPartido}, ${m.dep.siglaUf}, ${m.iguais} de ${m.comuns} votos iguais`)
                ),
                h("span", { class: "match-pct" }, fmtPct0(m.pct))
              )
            )
          )
        ),

        h("h3", { class: "titulo-md", style: "margin-block:2rem 0.85rem;" }, "Quem votou mais diferente de você"),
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
                  h("span", { class: "quiz-meta", style: "margin:0;" }, `${m.dep.siglaPartido}, ${m.dep.siglaUf}, ${m.iguais} de ${m.comuns} votos iguais`)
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
          h("h3", { class: "titulo-md" }, "Sua posição na bússola"),
          renderBussolaSVG(res.eixoEcon, res.eixoCost),
          h(
            "div",
            { style: "display:grid; gap:0.4rem; font-size:0.85rem; color:var(--ink-soft);" },
            h("div", {}, h("strong", {}, "Economia: "), res.eixoEcon < -15 ? "Mais favorável ao Estado e tributação progressiva" : res.eixoEcon > 15 ? "Mais favorável ao mercado e desoneração" : "Equilibrado entre Estado e mercado"),
            h("div", {}, h("strong", {}, "Costumes e instituições: "), res.eixoCost < -15 ? "Mais alinhado a pautas progressistas e direitos" : res.eixoCost > 15 ? "Mais alinhado a pautas conservadoras e rigor penal" : "Posição intermediária"),
            res.govPct != null
              ? h("div", {}, h("strong", {}, "Governo federal: "), `você concordou com o que o governo pediu em ${res.govPct}% das votações.`)
              : null
          )
        ),

        h(
          "div",
          { class: "spectrum-card" },
          h("h3", { class: "titulo-md" }, "Partidos mais próximos de você"),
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
        legenda: "Suas respostas e o resultado na Câmara",
        colunas: [{ rot: "Proposta" }, { rot: "Tema" }, { rot: "Seu voto" }, { rot: "Câmara (Sim × Não)", num: true }, { rot: "Governo pediu" }],
        linhas: res.pautas.map((p, i) => [
          `${p.cod}: ${p.titulo}`,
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
  const votacao = await getJSON("data/painel.json").catch(() => null);
  const politicos = await lerPoliticos();
  const noCargo = politicos.filter((p) => p.noCargo || semHistorico()); // sem as datas da Câmara, conta quem passou pelo cargo
  const temGovernador = await eleicaoDoMandato("governador");
  // Números, rankings e contagem por estado são de quem tem mandato acompanhado voto a voto; os outros cargos têm só a eleição.
  const cargos = Object.keys(CARGOS).filter((c) => !CARGOS[c].tse && politicos.some((p) => p.cargo === c));
  const cargosBusca = Object.keys(CARGOS).filter((c) => politicos.some((p) => p.cargo === c)).sort((a, b) => Number(Boolean(CARGOS[b].tse)) - Number(Boolean(CARGOS[a].tse)));
  const outrosCargos = await cargosComDados(Object.keys(CARGOS).filter((c) => CARGOS[c].tse));
  const nomesCargos = juntarLista(cargos.map((c) => CARGOS[c].varios));

  // --- 1. HERO ---
  const inputBusca = h("input", {
    type: "search",
    placeholder: "Nome do político",
    autocomplete: "off",
    "aria-label": "Buscar político pelo nome",
  });
  const dropdown = h("ul", { class: "search-dropdown", hidden: true });

  function atualizarSugestoes() {
    const q = norm(inputBusca.value.trim());
    dropdown.replaceChildren();
    if (q.length < 2) {
      dropdown.hidden = true;
      return;
    }
    // Reserva lugares para cargos com menos gente, para não sumirem no meio dos maiores.
    const todos = politicos.filter((p) => norm(p.nome).includes(q));
    const porCargo = cargosBusca.map((c) => todos.filter((p) => p.cargo === c)).filter((l) => l.length);
    const achados = [];
    if (porCargo.length <= 1) {
      achados.push(...todos.slice(0, 7));
    } else {
      const menores = porCargo.slice(0, -1).flatMap((l) => l.slice(0, Math.max(2, Math.floor(3 / (porCargo.length - 1)))));
      achados.push(...porCargo.at(-1).slice(0, Math.max(1, 7 - menores.length)), ...menores);
    }
    dropdown.hidden = false;
    if (!achados.length) {
      dropdown.append(h("li", { style: "padding:0.75rem; color:var(--ink-soft); font-size:0.9rem;" }, `Ninguém com esse nome entre os ${juntarLista([...cargos, ...cargosBusca.filter((c) => CARGOS[c].tse)].map((c) => CARGOS[c].varios))}.`));
      return;
    }
    for (const d of achados) {
      dropdown.append(
        h(
          "li",
          {},
          h(
            "a",
            { href: linkDe(d) },
            imgDeputado(d),
            h("div", {}, h("strong", {}, realce(d.nome, q)), h("span", { class: "dep-meta" }, [CARGOS[d.cargo].casa, partidoDe(d), ufDe(d)].filter(Boolean).join(", ")), d.etiqueta && h("span", { class: "etiqueta" }, d.etiqueta))
          )
        )
      );
    }
  }
  inputBusca.addEventListener("input", atualizarSugestoes);
  inputBusca.addEventListener("focus", atualizarSugestoes);
  const formBusca = h(
    "form",
    {
      class: "search-wrap",
      onsubmit: (e) => {
        e.preventDefault();
        const q = inputBusca.value.trim();
        const primeiro = dropdown.querySelector("a");
        if (primeiro && !dropdown.hidden) primeiro.click();
        else ir(q ? `#/politicos?q=${encodeURIComponent(q)}` : "#/politicos");
      },
    },
    h("div", { class: "search-box" }, iconeLupa(), inputBusca, h("button", { type: "submit", class: "btn-dark btn-sm" }, "Buscar")),
    dropdown
  );
  // Setas andam pelas sugestões; Esc fecha e volta para o campo.
  formBusca.addEventListener("keydown", (e) => {
    if (dropdown.hidden) return;
    if (e.key === "Escape") {
      inputBusca.focus();
      dropdown.hidden = true;
      return;
    }
    if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return;
    const paradas = [inputBusca, ...dropdown.querySelectorAll("a")];
    const i = paradas.indexOf(document.activeElement);
    if (i < 0) return;
    e.preventDefault();
    paradas[(i + (e.key === "ArrowDown" ? 1 : -1) + paradas.length) % paradas.length].focus();
  });
  formBusca.addEventListener("focusout", (e) => {
    if (e.relatedTarget && !formBusca.contains(e.relatedTarget)) dropdown.hidden = true;
  });
  document.addEventListener("click", (e) => {
    if (!formBusca.contains(e.target)) dropdown.hidden = true;
  });

  const { atual, arquivada } = await legislaturas();
  const encerrado = arquivada || mandatoAcabou(atual);

  const [depB, , , depA] = destaquesNoCargo(4);

  const rostos = cargos.flatMap((c) => CARGOS[c].vitrine?.(noCargo.filter((p) => p.cargo === c), meta).pessoas.slice(0, 4) || []);
  const secHero = h(
    "section",
    { class: "container hero-section" },
    h(
      "div",
      {},
      h("h1", { class: "titulo-xl" }, "O que os seus políticos fizeram?"),
      h("p", { class: "lead-copy" }, `Veja como ${cargos.length > 1 ? nomesCargos : `os ${nomesCargos}`} ${juntarLista(["votaram", !semHistorico() && "se apareceram para trabalhar", "o que propuseram", meta.cobertura?.gastos !== "nao_publicado" && "quanto gastaram"].filter(Boolean))}.${outrosCargos.length ? " Veja também quem venceu as eleições, de presidente a vereador." : ""} Tudo vem de registros oficiais, sem opinião.`)
    ),
    h(
      "div",
      {},
      formBusca,
      h(
        "div",
        { class: "hero-explore" },
        h("span", {}, "Não sabe quem são?"),
        h("a", { class: "chip", href: "#estados" }, "Procure pelo seu estado"),
        temTeste() && h("a", { class: "chip", href: "#/afinidade" }, "Veja quem vota como você")
      )
    ),
    rostos.length > 0 && h("ul", { class: "hero-rostos", "aria-label": "Alguns políticos do site" }, rostos.map((p) =>
      h("li", {}, h("a", { href: linkDe(p) }, h("span", { class: "rosto" }, imgDeputado(p)), h("strong", {}, p.nome), h("small", {}, `${partidoDe(p)}, ${ufDe(p)}`)))))
  );
  const secPainel = votacao && painelVotacao(votacao, new Map(indice.map((d) => [Number(d.id), d])));

  const base = await lerTotais();

  // --- 2. FAIXA DE NÚMEROS ---
  // Tamanho da base inteira, igual em qualquer mandato. Sem o arquivo, a faixa não aparece.
  const secStats = base && h(
    "section",
    { class: "container", "aria-label": "Tamanho da base de dados" },
    h(
      "div",
      { class: "stats-strip" },
      ...[
        [fmtInt(base.pessoas), "políticos que passaram pelo cargo, de presidente a vereador"],
        [fmtInt(base.votacoes.deputado + base.votacoes.senador), `votações da Câmara e do Senado desde ${base.votacoes_desde}`],
        [fmtInt(base.eleicoes), `eleições desde ${base.eleicoes_desde}`],
        ["100%", "dados de fontes oficiais"],
      ].map(([val, rot]) => h("div", { class: "stat-cell" }, h("strong", {}, val), h("span", {}, rot)))
    )
  );

  // --- 3. RANKING: "EM DESTAQUE — O que os números mostram" ---
  const cargosRank = cargos.filter((c) => CARGOS[c].rankings);
  const pessoasDoRank = Object.fromEntries(cargosRank.map((c) => [c, politicos.filter((p) => p.cargo === c && p.dias >= minDias(365))]));
  const rankingsDe = Object.fromEntries(cargosRank.map((c) => [c, CARGOS[c].rankings(pessoasDoRank[c])]));
  // Ranking que a fonte não permite em nenhum cargo deste mandato sai do menu.
  // Também sai aquele em que gente demais empata na ponta: os três primeiros seriam só ordem alfabética.
  const rankServe = (c, k) => {
    const cfg = rankingsDe[c][k];
    const v = cfg ? pessoasDoRank[c].map((p) => p.m[cfg.chave]).filter((x) => x != null).sort((a, b) => b - a) : [];
    const empate = (x) => v.filter((y) => y === x).length > Math.max(10, v.length / 10);
    return v.length > 0 && v[0] !== v.at(-1) && !empate(v[0]) && !(cfg.pontas && empate(v.at(-1)));
  };
  const temNoRank = (k) => cargosRank.some((c) => rankServe(c, k));
  let rankCargo = cargosRank.includes(cargoPadrao()) ? cargoPadrao() : cargosRank[0];
  const rankTemDado = (k) => rankServe(rankCargo, k);
  let rankAtivo = Object.keys(rankingsDe[rankCargo]).find(rankTemDado) || Object.keys(rankingsDe[rankCargo])[0];
  const tituloRank = h("h3", { class: "rank-panel-title" });
  const subRank = h("p", { class: "rank-panel-sub" });
  const listaRank = h("div", { class: "rank-listas" });
  const painelRank = h("div", { role: "tabpanel", id: "painel-rank", tabindex: "0" }, tituloRank, subRank, listaRank);
  const menuRank = h("div", { class: "rank-menu", role: "tablist", "aria-label": "Categorias de ranking" });

  const notaRank = h("span");

  function renderRanking() {
    const mapa = rankingsDe[rankCargo];
    if (!mapa[rankAtivo] || !rankTemDado(rankAtivo)) rankAtivo = Object.keys(mapa).find(rankTemDado) || Object.keys(mapa)[0];
    for (const b of menuRank.children) b.hidden = !mapa[b.dataset.k] || !rankTemDado(b.dataset.k);
    notaRank.textContent = semHistorico() && rankCargo === "deputado"
      ? `A Câmara não publica as datas deste mandato: só entra quem tem pelo menos ${rotuloMinimo()} entre a primeira e a última votação. Os números não são notas. `
      : `Só entra quem ficou pelo menos ${rotuloMinimo()} no cargo. Os números não são notas: viagens oficiais, por exemplo, também reduzem a participação. `;
    const cfg = mapa[rankAtivo];
    tituloRank.textContent = cfg.titulo;
    subRank.textContent = cfg.sub;

    const ordenados = pessoasDoRank[rankCargo]
      .filter((d) => d.m[cfg.chave] != null)
      .sort((a, b) => b.m[cfg.chave] - a.m[cfg.chave])
      .map((d, i, l) => ({ d, pos: l.findIndex((x) => x.m[cfg.chave] === d.m[cfg.chave]) + 1 })); // empate divide a posição

    const maxVal = Math.max(ordenados[0]?.d.m[cfg.chave] ?? 0, 1);
    const linhas = (itens) =>
      itens.map(({ d, pos }) =>
        h(
          "li",
          { class: "rank-row" },
          h(
            "a",
            { href: linkDe(d) },
            h("span", { class: "rank-num" }, `${pos}º`),
            imgDeputado(d),
            h("div", {}, h("span", { class: "rank-name" }, d.nome), h("span", { class: "rank-party" }, `${partidoDe(d)}, ${ufDe(d)}`), d.etiqueta && h("span", { class: "etiqueta" }, d.etiqueta)),
            h("div", { class: "rank-val" }, h("strong", {}, cfg.val(d)), h("small", {}, cfg.unid(d))),
            h("div", { class: "rank-bar-track" }, h("div", { class: "rank-bar-fill", style: `inline-size:${Math.max(4, (100 * d.m[cfg.chave]) / maxVal).toFixed(1)}%` }))
          )
        )
      );
    const lista = (itens, rotulo) => [rotulo && h("p", { class: "rank-ponta" }, rotulo), h("ol", { class: "rank-list", "aria-label": rotulo || cfg.titulo }, linhas(itens))];

    if (!ordenados.length) {
      listaRank.replaceChildren(dadoNaoPublicado());
    } else {
      listaRank.replaceChildren(
        ...(cfg.pontas
          ? [...lista(ordenados.slice(0, 3), cfg.pontas[0]), ...lista(ordenados.slice(-3), cfg.pontas[1])]
          : lista(ordenados.slice(0, 6))
        ).filter(Boolean)
      );
    }

    const aba = menuRank.querySelector(`[data-k="${rankAtivo}"]`);
    if (aba) {
      marcarAba(menuRank, aba);
      painelRank.setAttribute("aria-labelledby", aba.id);
    }
    linkRank.href = real(`#/politicos?cargo=${rankCargo}&ord=${cfg.chave}`);
    linkRank.textContent = `Ver a lista completa de ${CARGOS[rankCargo].varios}`;
    for (const b of trocaRank.children) b.setAttribute("aria-pressed", String(b.dataset.cargo === rankCargo));
  }
  const linkRank = h("a", { class: "link" });
  const trocaRank = h("div", { class: "pt-filtros rank-cargos", role: "group", "aria-label": "Cargo" }, cargosRank.map((c) =>
    h("button", { type: "button", class: "pt-chip", "data-cargo": c, onclick: () => { rankCargo = c; renderRanking(); } }, CARGOS[c].titulo)));

  for (const [k, cfg] of Object.entries(rankingsDe[rankCargo]).filter(([k]) => temNoRank(k))) {
    menuRank.append(
      h(
        "button",
        {
          type: "button",
          role: "tab",
          class: "rank-tab",
          id: `aba-rank-${k}`,
          "aria-controls": "painel-rank",
          "data-k": k,
          onclick: () => {
            rankAtivo = k;
            renderRanking();
          },
        },
        cfg.aba
      )
    );
  }
  teclasDeAbas(menuRank);
  renderRanking();

  const secDark = h(
    "section",
    { class: "rank-faixa", id: "destaque" },
    h(
      "div",
      { class: "container rank-grade" },
      h(
        "div",
        { class: "rank-lado" },
        h("h2", { class: "titulo-lg" }, "O que os números mostram"),
        cargosRank.length > 1 && trocaRank,
        menuRank,
        h(
          "p",
          { class: "rank-nota" },
          notaRank,
          h("a", { href: "#/metodologia" }, "Entenda as contas")
        )
      ),
      h(
        "div",
        {},
        painelRank,
        h(
          "div",
          { style: "margin-block-start:1.25rem;" },
          linkRank
        )
      )
    )
  );

  // --- 4. EXPLORAR: "Conheça quem está lá" (4 cartões por cargo) ---
  const linhaVitrine = (cargo, nota, pessoas) => [
    h("div", { class: "vitrine-topo" },
      h("div", {}, h("h3", { class: "titulo-md" }, CARGOS[cargo].titulo), h("p", { class: "quiz-meta" }, nota)),
      h("a", { class: "link", href: `#/politicos?cargo=${cargo}` }, `Ver todos os ${contar(noCargo.filter((p) => p.cargo === cargo).length, cargo)}`)),
    h("div", { class: "dep-grid-4" }, pessoas.map((p) => cartao(p, { nivel: "h4" }))),
  ];

  // Ordem da vitrine: cargo padrão primeiro, depois os demais com dados.
  const ordemVitrine = [...cargos].sort((a, b) => Number(Boolean(CARGOS[b].padrao)) - Number(Boolean(CARGOS[a].padrao)));
  const eleitosPorCargo = (await lerEleitos())?.cargos || {};
  const totaisOutros = await Promise.all(outrosCargos.map(async (c) => {
    const anos = await eleicoesDe(c);
    return [c, anos, anos.reduce((soma, a) => soma + eleitosPorCargo[c][a], 0)];
  }));
  const linksOutrosCargos = totaisOutros.length > 0 && [
    h("div", { class: "vitrine-topo" },
      h("div", {}, h("h3", { class: "titulo-md" }, "Quem venceu as eleições para os outros cargos"), h("p", { class: "quiz-meta" }, "Votos, partido e bens declarados à Justiça Eleitoral. Quem venceu mais de uma vez conta em cada eleição."))),
    h("ul", { class: "cargos-grade" }, totaisOutros.map(([c, anos, total]) => h("li", {},
      h("a", { href: `#/politicos?cargo=${c}` },
        h("span", {}, CARGOS[c].titulo),
        h("strong", {}, fmtInt(total)),
        h("small", {}, `em ${fmtInt(anos.length)} ${anos.length === 1 ? "eleição" : "eleições"}, de ${anos.at(-1)} a ${anos[0]}`))))),
  ];
  const secExplorar = h(
    "section",
    { class: "container section-pad" },
    h("h2", { class: "titulo-lg" }, encerrado ? "Conheça quem esteve lá" : "Conheça quem está lá"),
    ordemVitrine.flatMap((c) => {
      const listaCargo = noCargo.filter((p) => p.cargo === c);
      if (!listaCargo.length || !CARGOS[c].vitrine) return [];
      const { pessoas, nota } = CARGOS[c].vitrine(listaCargo, meta);
      return pessoas.length ? linhaVitrine(c, nota, pessoas) : [];
    }),
    linksOutrosCargos
  );

  // --- 5. FAIXA DO TESTE: "TESTE DE AFINIDADE — Quem votou mais parecido com você?" ---
  const quizHome = temTeste() && criarQuizWidget({ nivelInicial: "rapido", compacto: true });
  const secAfinidade = quizHome && h(
    "section",
    { class: "teste-faixa", id: "teste-rapido" },
    h(
      "div",
      { class: "container affinity-split" },
      h(
        "div",
        {},
        h("h2", { class: "titulo-lg" }, "Quem vota mais parecido com você?"),
        h(
          "p",
          { class: "lead-copy", style: "max-inline-size:42ch;" },
          "Diga como você votaria em cinco votações reais da Câmara e veja quais deputados votaram igual. Suas respostas não são salvas."
        ),
        h(
          "p",
          { class: "quiz-meta", style: "margin-block-start:1.5rem;" },
          "Quer um resultado mais preciso? Escolha quantas votações responder:"
        ),
        h(
          "div",
          { style: "display:flex; flex-wrap:wrap; gap:0.65rem; margin-block-start:0.85rem;" },
          h("a", { class: "btn-outline btn-sm", href: "#/afinidade?nivel=rapido" }, "5 votações"),
          h("a", { class: "btn-outline btn-sm", href: "#/afinidade?nivel=medio" }, "12 votações"),
          h("a", { class: "btn-dark btn-sm", href: "#/afinidade?nivel=completo" }, "25 votações e bússola")
        )
      ),
      quizHome.el
    )
  );

  // --- 6. COMPARADOR + MINI-JOGOS INTERATIVOS ---
  function miniRow(rot, va, vb, md, fmt) {
    const max = Math.max(va || 0, vb || 0, md || 0, 1) * 1.12;
    return h(
      "div",
      { class: "mini-bar-row" },
      h("div", { class: "mini-bar-head" }, h("span", {}, rot), h("span", {}, `o comum: ${fmt(md)}`)),
      h(
        "div",
        { class: "mini-bar-pair" },
        h("span", {}, fmt(va)),
        h("div", { class: "track-line" }, h("div", { class: "track-fill-a", style: `inline-size:${((100 * (va || 0)) / max).toFixed(1)}%` }), h("div", { class: "track-median", style: `inset-inline-start:${((100 * md) / max).toFixed(1)}%` })),
        h("span", {}, fmt(vb)),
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
          h("h2", { class: "titulo-md" }, "Compare dois políticos do mesmo cargo"),
          h("p", { style: "color:var(--ink-soft); font-size:0.95rem; margin:0.5rem 0 1.25rem;" }, `De presidente a vereador, em qualquer período. Exemplo: ${depA.nome} (${depA.siglaPartido}-${depA.siglaUf}), em preto, e ${depB.nome} (${depB.siglaPartido}-${depB.siglaUf}), em cinza. O traço marca o comum entre os deputados federais.`),
          h(
            "div",
            { class: "mini-bars" },
            depA.m.participacao_votos != null && depB.m.participacao_votos != null && miniRow("Votações em que votou", depA.m.participacao_votos, depB.m.participacao_votos, medianas.participacao_votos, fmtPct0),
            miniRow("Projetos que apresentou", depA.m.projetos_peso, depB.m.projetos_peso, medianas.projetos_peso, fmtInt),
            medianas.cota_teto_pct != null
              ? miniRow("Limite da cota usado", depA.m.cota_teto_pct, depB.m.cota_teto_pct, medianas.cota_teto_pct, fmtPct0)
              : medianas.cota_mensal != null && miniRow("Gasto da cota por mês", depA.m.cota_mensal, depB.m.cota_mensal, medianas.cota_mensal, fmtBRL)
          )
        ),
        h(
          "div",
          { style: "display:flex; flex-wrap:wrap; gap:0.75rem;" },
          h("a", { class: "btn-dark btn-sm", href: `#/comparar?a=${depA.id}&b=${depB.id}` }, "Ver comparação completa"),
          h("a", { class: "btn-outline btn-sm", href: "#/comparar" }, "Escolher outros dois")
        )
      ),

      // Caixa Mini-Jogos / Desafios
      h(
        "div",
        { class: "editorial-box suave" },
        h(
          "div",
          {},
          h("h2", { class: "titulo-md" }, "Aprenda política jogando"),
          h(
            "ul",
            { class: "jogos-lista" },
            [
              ["painel10", "Painel 10", "Adivinhe os números e os votos de dez políticos."],
              ["trivia", "Perguntas e respostas", "Teste o que você sabe sobre quem está ou esteve no cargo."],
              ["cegas", "Escolha às cegas", "Escolha entre três políticos sem ver o nome nem o partido."],
            ].map(([id, nome, desc]) =>
              h("li", {}, h("a", { href: `#/jogos?modo=${id}` }, icone(id, 22), h("span", {}, h("strong", {}, nome), h("span", {}, desc)))))
          )
        ),
        h(
          "div",
          {},
          h("a", { class: "btn-dark btn-sm", href: "#/jogos" }, "Ver todos os jogos")
        )
      )
    )
  );

  // --- 7. POR ESTADO: "Encontre a bancada do seu estado" (grade 11 colunas) ---
  const contagemUF = {};
  for (const p of noCargo) contagemUF[ufDe(p)] = (contagemUF[ufDe(p)] || 0) + 1;
  const quemUF = (uf) => cargos.map((c) => contar(noCargo.filter((p) => p.cargo === c && ufDe(p) === uf).length, c)).join(" e ");

  const maiorUF = Math.max(1, ...Object.values(contagemUF));
  const leituraUF = h("p", { class: "uf-leitura", "aria-hidden": "true" });
  function lerUF(e) {
    const uf = e.target.closest?.("[data-uf]")?.dataset.uf;
    if (uf) leituraUF.replaceChildren(h("strong", {}, NOME_UF[uf]), ` ${quemUF(uf)}`);
  }

  const secEstados = h(
    "section",
    { class: "container section-pad uf-secao", id: "estados" },
    h(
      "div",
      { class: "uf-texto" },
      h("h2", { class: "titulo-lg" }, encerrado ? "Quem representou o seu estado?" : "Quem representa o seu estado?"),
      h("p", { class: "lead-copy" }, `Toque no estado para ver ${juntarLista([...(temGovernador ? ["o governador"] : []), ...cargos.map((c) => `os ${CARGOS[c].varios}`)])} dele. O número é de quantos ${nomesCargos} ${semHistorico() ? "passaram pelo cargo no período" : encerrado ? "estavam no cargo no fim do mandato" : "estão no cargo"}.`),
      leituraUF
    ),
    h(
      "div",
      { class: "uf-mapa", onmouseover: lerUF, onfocusin: lerUF },
      ...UFS.map((uf) =>
        h(
          "a",
          {
            class: "uf-cell",
            href: `#/estado/${uf}`,
            "data-uf": uf,
            "aria-label": `${NOME_UF[uf]}: ${quemUF(uf)}`,
            // Raiz quadrada: sem ela, São Paulo deixa os outros estados todos iguais.
            style: `grid-area:${LUGAR_UF[uf].join("/")}; --tom:${Math.round(100 * Math.sqrt((contagemUF[uf] || 0) / maiorUF))}%`,
          },
          h("span", { class: "uf-sigla" }, uf),
          h("span", { class: "uf-count" }, fmtInt(contagemUF[uf] || 0))
        )
      )
    )
  );

  return h("div", {}, secHero, secPainel, secStats, secEstados, secDark, secExplorar, secAfinidade, secDual);
}

// Link de quem não está na legislatura em tela (não se reelegeu, ou é novo).
async function deputadoAusente(id) {
  const { atual, anteriores, arquivada } = await legislaturas();
  const outras = [atual, ...anteriores].filter((n) => n !== (arquivada || atual));
  return h(
    "div",
    { class: "container section-pad" },
    h("h1", { class: "titulo-lg" }, "Deputado não encontrado"),
    h("p", { class: "lead-copy" }, `Esta pessoa não foi deputada entre ${anoInicio()} e ${anoInicio() + 4}.`),
    outras.map((n) => h("p", {}, h("a", { class: "btn-outline btn-sm", href: enderecoDe(n, atual, `#/deputado/${id}`) }, `Procurar no mandato ${periodoDe(n)}`)))
  );
}

// ---------- Resumo do perfil em perguntas ----------
// "Perto do comum" = até `folga` de distância da mediana da Câmara.
export function faixa(valor, comum, folga) {
  if (valor == null || comum == null) return null;
  return valor > comum + folga ? "Acima do comum" : valor < comum - folga ? "Abaixo do comum" : "Perto do comum";
}

export const de100 = (n) => `${Math.round(n)} de cada 100`;

export function ladoDoGoverno(a) {
  if (a >= 80) return "Quase sempre com o governo.";
  if (a >= 60) return "Mais com o governo do que contra.";
  if (a > 40) return "Dividido: ora com o governo, ora contra.";
  if (a > 20) return "Mais contra o governo do que a favor.";
  return "Quase sempre contra o governo.";
}

export const SEM_DADO_OFICIAL = "Não encontramos este dado na fonte oficial.";
export const dadoNaoPublicado = (extra) => h("p", { class: "quiz-meta" }, SEM_DADO_OFICIAL, extra ? ` ${extra}` : "");

export function blocoPergunta(pergunta, resposta, ...detalhes) {
  return h("section", { class: "pergunta" }, h("h2", {}, pergunta), h("p", { class: "pergunta-resposta" }, resposta), ...detalhes);
}

export const milhar = (n) => n.toLocaleString("pt-BR", { style: "currency", currency: "BRL", notation: "compact", maximumFractionDigits: 1 });
/** Antes de 2003 a Câmara não publica quando cada um entrou e saiu: sem isso não dá para calcular porcentagens. */
const semHistorico = () => meta.cobertura?.exercicio === "nao_publicado";
const cargoTse = (c) => (c.endsWith("SUPLENTE") ? `${c.toLowerCase()} no Senado` : c.toLowerCase());

// Frases sem gênero; "ELEITO POR QP" e "ELEITO POR MÉDIA" são a mesma notícia para o leitor.
export function resultadoDaEleicao(t, ano) {
  if (!t.cargo) return `Não aparece entre os candidatos de ${ano}.`;
  const cargo = cargoTse(t.cargo);
  const r = t.resultado || "";
  if (r.startsWith("#")) return `O TSE ainda não publicou o resultado para ${cargo}.`;
  const venceu = r.startsWith("ELEITO");
  if (/SUPLENTE|VICE/.test(t.cargo)) return `Concorreu como ${cargo} em uma chapa que ${venceu ? "venceu" : "não venceu"}.`;
  if (venceu) return `Ganhou a eleição para ${cargo}.`;
  return r === "SUPLENTE" ? `Não se elegeu ${cargo}: ficou na suplência.` : `Não se elegeu ${cargo}.`;
}

export function barrasDeBens(pares) {
  const maior = Math.max(...pares.map(([, v]) => v), 1);
  return h("div", { class: "bens" }, pares.map(([ano, v]) =>
    h("div", { class: "bens-linha" },
      h("span", {}, String(ano)),
      h("span", { class: "bens-trilho" }, h("span", { class: "bens-barra", style: `inline-size:${(100 * v) / maior}%` })),
      h("strong", {}, v ? milhar(v) : "nenhum")
    )
  ));
}

export function origemDaCampanha(receitas, ano) {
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
    t.cidades?.length > 0 && h("h3", {}, t.n_cidades > t.cidades.length ? `Cidades onde teve mais votos, entre ${fmtInt(t.n_cidades)}` : "Cidades onde teve votos"),
    t.cidades?.length > 0 && h("ul", {}, t.cidades.map(([cidade, v]) => h("li", {}, `${nomeDeCidade(cidade)}: ${fmtInt(v)} votos, ${parteDosVotos(v, t.votos)} do total`))),
    t.receitas && h("p", {}, origemDaCampanha(t.receitas, tse.ano)),
    bens.length > 0 && h("h3", {}, "Bens que declarou à Justiça Eleitoral"),
    bens.length > 0 && barrasDeBens(bens),
    h("p", { class: "pergunta-fonte" }, "Fonte: TSE. Os bens são informados pela própria pessoa, sem correção pela inflação; um aumento não indica irregularidade.")
  );
}

export const parteDosVotos = (v, total) => ((100 * v) / total < 1 ? "menos de 1%" : `${Math.round((100 * v) / total)}%`);

// Telefones do Congresso são todos de Brasília. Serve para deputado e para senador.
export function blocoContato({ telefone, email, endereco, redes = [], fonte }) {
  const so = (telefone || "").replace(/\D/g, "");
  const itens = [
    so.length === 8 && ["Telefone", h("a", { href: `tel:+5561${so}` }, `(61) ${so.slice(0, 4)}-${so.slice(4)}`)],
    email && ["E-mail", h("a", { href: `mailto:${email}` }, email.toLowerCase())],
    endereco && ["Endereço", endereco],
    ...redes.map(([nome, link]) => [nome, linkFora(link, "abrir perfil")]),
  ].filter(Boolean);
  if (!itens.length) return null;
  return h(
    "section",
    { class: "pergunta" },
    h("h2", {}, "Como falar com o gabinete?"),
    h("ul", { class: "contatos" }, itens.map(([rot, valor]) => h("li", {}, h("strong", {}, `${rot}: `), valor))),
    h("p", { class: "pergunta-fonte" }, fonte)
  );
}

function contatoDoDeputado(c) {
  return c && blocoContato({
    ...c,
    endereco: /^\d+$/.test(c.predio || "") && c.sala ? `Câmara dos Deputados, Anexo ${c.predio}, gabinete ${c.sala}, Brasília` : null,
    fonte: "Fonte: Câmara dos Deputados. As redes são as que o gabinete informou.",
  });
}

function linhasDeRelatoria(r, comum) {
  if (!r) return [h("p", {}, "Não aparece como relator de nenhuma proposta deste mandato.")];
  return [
    h("p", {}, `É o relator mais recente de ${fmtInt(r.total)} ${r.total === 1 ? "proposta" : "propostas"} deste mandato (o comum: ${fmtInt(comum)}). O relator analisa a proposta de outra pessoa e escreve o texto que vai a voto.`),
    h("ul", {}, r.itens.map(([sigla, numero, ano, idProp, ementa, lei]) =>
      h("li", {}, h("a", { class: "table-link", href: fichaProp(idProp), target: "_blank", rel: "noopener" }, `${sigla} ${numero}/${ano}`), `${lei ? ", que virou lei" : ""}: ${tituloSimples(ementa, 110).titulo}`))),
  ];
}

function barrasDePct(pares) {
  return h("div", { class: "bens cota-barras" }, pares.map(([rot, p]) =>
    h("div", { class: "bens-linha" },
      h("span", {}, rot),
      h("span", { class: "bens-trilho", "aria-hidden": "true" }, h("span", { class: "bens-barra", style: `inline-size:${Math.min(p, 100)}%` })),
      h("strong", {}, `${p}%`)
    )
  ));
}

// Régua de 0 a 100: onde o deputado está e onde fica o comum. O texto ao lado já diz os números.
export function regua(valor, comum, [esq, dir]) {
  return h(
    "div",
    { class: "regua", "aria-hidden": "true" },
    h("div", { class: "regua-trilho" }, h("span", { class: "regua-cheio", style: `inline-size:${valor}%` }), h("span", { class: "regua-comum", style: `inset-inline-start:${comum}%` })),
    h("div", { class: "regua-pontas" }, h("span", {}, esq), h("span", { class: "regua-legenda" }, "traço: o comum"), h("span", {}, dir))
  );
}

// Emenda só vale na legislatura que a apresentou: arquivo de outra não aparece.
export function blocoEmendas(e, emendas, d, cargo = "deputado") {
  if (!e || emendas.anos[0] <= anoInicio()) return null;
  const parte = (v) => Math.round((100 * v) / e.total);
  const [primeiro, ultimo] = [emendas.anos[0], emendas.anos[emendas.anos.length - 1]];
  return h(
    "section",
    { class: "pergunta pergunta-larga", id: "emendas" },
    h("h2", {}, "Para onde mandou dinheiro?"),
    h("p", { class: "pergunta-resposta" }, `${milhar(e.total)} em emendas pagas${primeiro === ultimo ? ` em ${primeiro}` : `, de ${primeiro} a ${ultimo}`}.`),
    h("p", {}, `Emenda é a parte do orçamento federal que cada ${cargo} escolhe onde aplicar.`),
    e.herdado > 0 && h("p", {}, `${e.herdado >= e.total ? "Todo esse valor é" : `Desse total, ${milhar(e.herdado)} são`} de emendas que eram de um ex-parlamentar e passaram para o nome de quem assumiu.`),
    e.areas?.length > 0 && h("h3", {}, "Para que áreas foi"),
    e.areas?.length > 0 && barrasDePct([...e.areas, ...(parte(e.especial) >= 1 ? [["Emenda Pix, sem área definida", parte(e.especial)]] : [])].sort((a, b) => b[1] - a[1])),
    e.cidades.length > 0 && h("h3", {}, e.n_cidades > e.cidades.length ? `Cidades que mais receberam, entre ${fmtInt(e.n_cidades)}` : "Cidades que receberam"),
    e.cidades.length > 0 && h("ul", {}, e.cidades.map(([cidade, uf, v]) => h("li", {}, `${nomeDeCidade(cidade)} (${uf}): ${milhar(v)}`))),
    e.cidades.length > 0 && h("p", {}, "Conta a cidade de quem recebeu: prefeituras, órgãos, entidades e empresas."),
    parte(e.especial) >= 1 && h("p", {}, `${parte(e.especial)}% foi por “emenda Pix”: cai direto no caixa da prefeitura ou do estado, sem obra ou serviço definido na emenda.`),
    parte(e.sem_destino) >= 1 && h("p", {}, `De ${parte(e.sem_destino)}% não dá para saber o destino: a base só registra o repasse pelo Banco do Brasil.`),
    h("p", { class: "pergunta-fonte" }, `Fonte: Portal da Transparência, pagamentos até ${emendas.ate}. Só emendas individuais; as de comissão e de bancada não são de uma pessoa só.`),
    botaoEnviar(`#/${cargo}/${d.id}?aba=emendas`, `Emendas de ${d.nome}`, "Enviar estas emendas")
  );
}

// O Portal grava as cidades em maiúsculas.
export const nomeDeCidade = (c) => c.toLocaleLowerCase("pt-BR").replace(/(^|[\s'-])(\p{L})/gu, (_, a, b) => a + b.toLocaleUpperCase("pt-BR")).replace(/ (D[aeo]s?|E) /g, (t) => t.toLowerCase()).replace(/ D'/g, " d'");

// Sem os dados de gabinete (ou com pouco tempo em exercício), fica só a cota.
function blocoCusto(m, c, custo, verGastos) {
  const linha = (...t) => h("p", {}, ...t);
  const cobGastos = meta.cobertura?.gastos;
  if (cobGastos === "nao_publicado" || m.cota_total == null) {
    return blocoPergunta("Quanto gasta?", SEM_DADO_OFICIAL, linha("A Câmara dos Deputados só publica os gastos da cota a partir de 2008."));
  }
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
    : cobGastos === "parcial"
      ? (m.cota_total > 0 ? `${fmtBRL(m.cota_total)} de cota nos anos publicados.` : SEM_DADO_OFICIAL)
      : m.cota_mensal == null ? "Ficou pouco tempo no cargo para calcular a média." : `${fmtBRL(m.cota_mensal)} por mês de cota parlamentar.`;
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
      : cobGastos === "parcial"
        ? linha("A Câmara só publica os gastos da cota a partir de 2008. Sem todos os anos do mandato, não calculamos a média mensal.")
        : linha("A cota paga despesas do mandato. Salário e equipe não entram nessa conta.", m.cota_mensal != null ? usoDaCota() : ""),
    completo && c.moradia && linha(c.moradia === "imovel" ? "Mora em apartamento funcional da Câmara." : "Recebe auxílio-moradia."),
    completo && h("p", { class: "pergunta-fonte" }, "Fonte: Câmara dos Deputados. Não entram 13º, auxílio-moradia (só o complemento pago pela cota), saúde nem viagens oficiais."),
    m.cota_total > 0 && h("button", { type: "button", class: "btn-outline btn-sm", onclick: verGastos }, "Ver em que gastou")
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
    h("p", {}, `Dias com sessão no Plenário durante o mandato: ${fmtInt(dias.total)}.`),
    h("ul", {}, item("Presente", dias.presente), item("Faltou com justificativa", dias.justificadas), item("Faltou sem justificativa", dias.sem)),
    h("p", {}, `O comum, a cada 100 dias: ${comum.presente} presente e ${comum.sem_justificativa} de falta sem justificativa.`),
    h("p", { class: "pergunta-fonte" }, "Fonte: Câmara dos Deputados, que decide quais justificativas aceita (doença e missão oficial, por exemplo)."),
  ];
}

const fonteCamara = (deVotos = true) => h("p", { class: "pergunta-fonte" }, deVotos && meta.cobertura?.votacoes_antigas ? "Fonte: Câmara dos Deputados, dados abertos e serviço antigo de votações." : "Fonte: Câmara dos Deputados.");

function perguntasDoPerfil(d, verGastos, { tse, emendas, custo, presenca, relatorias, contato, ligacoes }) {
  const m = d.m;
  const linha = (...t) => h("p", {}, ...t);

  const semVotos = meta.cobertura?.votos === "nao_publicado";
  const comparecimento = faixa(m.participacao_votos, medianas.participacao_votos, 5);
  const dias = diasNoPlenario(presenca, d.id);
  const aparece = blocoPergunta(
    "Aparece para votar?",
    semVotos ? SEM_DADO_OFICIAL : semHistorico() ? (d.votos?.length ? `Votou em ${fmtInt(d.votos.length)} das ${fmtInt(m.votacoes_janela)} votações que encontramos.` : "Não encontramos nenhum voto desta pessoa.") : m.participacao_votos == null ? "Ficou pouco tempo no cargo para medir." : `Votou em ${de100(m.participacao_votos)} votações.`,
    m.participacao_votos != null && medianas.participacao_votos != null && regua(m.participacao_votos, medianas.participacao_votos, ["nenhuma", "todas"]),
    semHistorico() && linha("Não calculamos a porcentagem, porque a Câmara não publica as datas em que cada um estava no cargo."),
    comparecimento && linha(`${comparecimento}, que é ${Math.round(medianas.participacao_votos)}.`),
    // Sem os dias separados, fica a porcentagem de sessões.
    ...(dias
      ? linhasDoPlenario(dias, presenca.comum)
      : [m.presenca_plenario != null && linha(`Registrou presença em ${de100(m.presenca_plenario)} sessões do Plenário (o comum: ${Math.round(medianas.presenca_plenario)}).`), fonteCamara()])
  );

  const lado = blocoPergunta(
    "De que lado vota?",
    semVotos ? SEM_DADO_OFICIAL : m.alinhamento_governo == null ? (meta.cobertura?.orientacoes === "nao_publicado" ? "Não encontramos o que o governo pediu em cada votação." : "Há poucos votos para dizer.") : ladoDoGoverno(m.alinhamento_governo),
    m.alinhamento_governo != null && regua(m.alinhamento_governo, medianas.alinhamento_governo, ["contra", "com o governo"]),
    m.alinhamento_governo != null && linha(`Votou como o líder do governo pediu em ${de100(m.alinhamento_governo)} vezes. O comum é ${Math.round(medianas.alinhamento_governo)}.`),
    m.n_alinhamento_governo > 0 && m.n_alinhamento_governo < 50 && linha(`A conta usa só ${fmtInt(m.n_alinhamento_governo)} votações, as que têm o pedido do governo registrado.`),
    m.alinhamento_partido != null && linha(`Votou como o próprio partido pediu em ${de100(m.alinhamento_partido)} vezes.`),
    fonteCamara()
  );

  const temas = d.temas.slice(0, 3).map(([t]) => t);
  const leis = d.proposicoes.filter((p) => p.lei && p.principal).slice(0, 2);
  const trabalho = blocoPergunta(
    "Pelo que trabalha?",
    temas.length ? `${temas.join("; ")}.` : "Os projetos não têm tema registrado.",
    linha(`Assinou ${fmtInt(m.projetos_peso)} projetos de lei ou de mudança na Constituição, sozinho ou com colegas (o comum: ${fmtInt(medianas.projetos_peso)}).`),
    linha(fraseLeis(m)),
    leis.length > 0 &&
      h("ul", {}, leis.map((p) => h("li", {}, h("a", { class: "table-link", href: p.url || fichaProp(p.id), target: "_blank", rel: "noopener" }, `${p.tipo} ${p.numero}/${p.ano}`), `: ${tituloSimples(p.ementa, 110).titulo}`))),
    ...(relatorias?.legislatura === legislatura() ? linhasDeRelatoria(relatorias.deputados[d.id], relatorias.comum) : []),
    fonteCamara(false)
  );

  const quanto = blocoCusto(m, custo?.deputados[d.id], custo, verGastos);

  return h("div", { class: "perguntas" }, aparece, lado, trabalho, quanto, emendas && blocoEmendas(emendas.deputados[d.id], emendas, d), tse && blocoEleicao(tse.deputados[d.id], tse), ligacoes, contatoDoDeputado(contato));
}

// ============================================================================
// PÁGINA 3: PERFIL DO DEPUTADO (#/deputado/:id)
// ============================================================================
async function paginaDeputado(id, cargo = cargoPadrao()) {
  await carregarBase();
  if (!porId.has(Number(id))) return deputadoAusente(id);
  const [d, vots, tse, emendas, custo, presenca, relatorias, gabinete, todasLigacoes] = await Promise.all([
    getJSON(`data/deputados/${id}.json`),
    getJSON("data/votacoes.json"),
    getJSON("data/tse.json").catch(() => null), // sem o arquivo, o perfil fica sem o bloco
    getJSON("data/emendas.json").catch(() => null),
    getJSON("data/custo.json").catch(() => null),
    getJSON("data/presenca.json").catch(() => null),
    getJSON("data/relatorias.json").catch(() => null),
    getJSON("data/gabinete.json").catch(() => null), // só tem quem está no cargo hoje
    lerLigacoes(),
  ]);
  const ligacoes = await blocoLigacoes(todasLigacoes[`deputado/${d.id}`], "deputado");
  const contato = gabinete?.deputados[d.id];

  const painel = h("div", { role: "tabpanel", id: "painel-perfil" });
  const barraAbas = h("div", { class: "tabs-bar", role: "tablist", "aria-label": "Informações do deputado" });

  const dep = { id: Number(d.id), nome: d.nome };
  let abaVotos;

  const secoes = {
    resumo: () =>
      h(
        "div",
        {},
        perguntasDoPerfil(d, () => ativarAba("gastos"), { tse, emendas, custo, presenca, relatorias, contato, ligacoes }),
        d.fora && d.m.votacoes_janela ? mapaVotos(sequenciaDeVotos(d.votos, d.fora, vots.length)) : null,
        h("h2", { class: "pt-sub" }, "Últimos votos"),
        secaoVotosDe(dep, d.votos, vots, { resumo: true, verTodas: () => ativarAba("votos") }),
        h(
          "details",
          { class: "todos-numeros" },
          h("summary", {}, "Ver todos os números"),
          h(
          "div",
          { class: "kpi-grid" },
          METRICAS.filter((m) => medianas[m.k] != null || d.m[m.k] != null).map((m) =>
            h(
              "div",
              { class: "kpi-cell" },
              h("div", { class: "kpi-label" }, m.rot),
              h("div", { class: "kpi-value" }, m.fmt(d.m[m.k])),
              h("div", { class: "kpi-median" }, `O comum: ${m.fmt(medianas[m.k])}`),
              h("p", { class: "kpi-dica" }, m.dica)
            )
          )
        ),
          d.temas.length > 0 &&
            h("div", { style: "margin-block-start:2rem;" }, criarTabela({
              compacta: true,
              legenda: "Assuntos dos projetos que assinou",
              colunas: [{ rot: "Assunto" }, { rot: "Projetos", num: true }],
              linhas: d.temas.map(([t, n]) => [t, fmtInt(n)]),
            }))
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
    ["proposicoes", "Propostas"],
    ["gastos", "Gastos"],
  ];

  function ativarAba(k) {
    abaAberta.set(id, k);
    const aba = barraAbas.querySelector(`[data-k="${k}"]`);
    marcarAba(barraAbas, aba);
    requestAnimationFrame(() => (barraAbas.scrollLeft = aba.offsetLeft - barraAbas.offsetLeft - (barraAbas.clientWidth - aba.offsetWidth) / 2));
    painel.setAttribute("aria-labelledby", `aba-${k}`);
    painel.replaceChildren(secoes[k]());
  }

  for (const [k, rot] of abas) {
    barraAbas.append(h("button", { type: "button", role: "tab", id: `aba-${k}`, "aria-controls": "painel-perfil", class: "tab-btn", "data-k": k, onclick: () => { ativarAba(k); marcarNoEndereco("aba", k === "resumo" ? "" : k); } }, rot));
  }
  teclasDeAbas(barraAbas);
  const pedida = noEndereco("aba") === "emendas" ? "resumo" : noEndereco("aba"); // as emendas ficam na visão geral
  ativarAba(secoes[pedida] ? pedida : abaAberta.get(id) || "resumo");
  const encerrado = (await legislaturas()).arquivada || mandatoAcabou(legislatura());
  const ateOFim = ativosAgora().has(Number(d.id)); // no cargo hoje ou, em mandato encerrado, no último dia
  const noCargo = !encerrado && ateOFim;
  const outros = await outrosMandatos(d.id, CARGOS[cargo].rota, CARGOS[cargo].pasta);
  const email = contato?.email || (noCargo && d.email);

  return h(
    "div",
    { class: "container section-pad perfil" },
    h(
      "div",
      { class: "profile-hero" },
      voltarAoEstado(d.siglaUf),
      h(
        "div",
        { class: "profile-top-mobile" },
        h("div", { class: "profile-portrait" }, imgDeputado(d)),
        h(
          "div",
          { style: "min-inline-size:0;" },
          h("h1", { class: "titulo-lg" }, d.nome),
          h("p", { class: "perfil-partido" }, `Câmara dos Deputados, ${partidoDe(d)}, ${d.siglaUf}`),
          h("p", { class: "quiz-meta", style: "margin:0.35rem 0 0;" }, !d.m.inicio && semHistorico() ? "A Câmara não publica as datas de entrada e saída deste mandato." : d.m.dias ? `${noCargo ? `No cargo desde ${fmtData(d.m.inicio)}` : `No cargo entre ${fmtData(d.m.inicio)} e ${fmtData(d.m.fim)}`}. Ao todo, ${fmtInt(d.m.dias)} dias.` : "Sem período no cargo registrado")
        )
      ),
      numerosDe({ ...d, cargo }, "numeros-topo", { comum: medianas }),
      avisoSituacao({ ...d, cargo, noCargo: ateOFim }, { encerrado }),
      h("p", { class: "foto-credito" }, "Foto: Câmara dos Deputados. Pode ser de outra época."),
      h(
        "div",
        { class: "perfil-acoes" },
        h("a", { class: "btn-dark btn-sm", href: `#/comparar?a=${d.id}` }, "Comparar com outro"),
        email && h("a", { class: "btn-outline btn-sm", href: `mailto:${email}` }, "Escrever para o gabinete"),
        h("a", { class: "btn-outline btn-sm", href: d.pagina_camara, target: "_blank", rel: "noopener" }, "Página na Câmara")
      )
    ),
    outros.length > 0 && h("p", { class: "quiz-meta" }, "Outro mandato: ", outros.map((o, i) => [i > 0 && ", ", h("a", { class: "link", href: o.href }, o.periodo)]), ". ", h("a", { class: "link", href: compararMandatos(cargo, d.id, legislatura(), outros[0].n) }, "Comparar os dois mandatos")),
    avisoLicencas(d),
    d.m.avisos.map((av) => h("p", { class: "notice-banner", role: "note" }, "Atenção: ", av)),
    barraAbas,
    painel
  );
}

function renderAbaProposicoes(d) {
  const tipos = [...new Set(d.proposicoes.map((p) => p.tipo))].sort();
  const selTipo = h("select", {}, h("option", { value: "" }, "Todos os tipos"), tipos.map((t) => h("option", { value: t }, t)));
  const inpBusca = h("input", { type: "search", placeholder: "Ex.: escola, imposto, saúde" });
  const chkLei = h("input", { type: "checkbox" });
  const area = h("div", {});
  let lim = 10;

  function atualizar(resetar = true) {
    if (resetar) lim = 30;
    const q = norm(inpBusca.value.trim());
    const filtradas = d.proposicoes.filter(
      (p) => (!selTipo.value || p.tipo === selTipo.value) && (!chkLei.checked || p.lei) && (!q || norm(p.ementa).includes(q))
    );
    const visiveis = filtradas.slice(0, lim);
    area.replaceChildren(
      h("p", { class: "lista-status", role: "status" }, filtradas.length ? `${fmtInt(filtradas.length)} ${filtradas.length === 1 ? "proposta encontrada" : "propostas encontradas"}` : "Nenhuma proposta encontrada. Tente outra palavra ou retire um filtro."),
      visiveis.length > 0 && criarTabela({
        legenda: "Propostas que assinou. O número abre a página da Câmara com o texto completo.",
        colunas: [{ rot: "Proposta" }, { rot: "Data", num: true }, { rot: "O que diz" }, { rot: "Situação" }],
        linhas: visiveis.map((p) => [
          h(
            "a",
            { class: "table-link", href: p.url || fichaProp(p.id), target: "_blank", rel: "noopener" },
            `${p.tipo} ${p.numero}/${p.ano}`,
            p.principal ? "" : " (assinou junto)"
          ),
          fmtData(p.data),
          tituloSimples(p.ementa, 220).titulo,
          !p.lei && /^não informad/i.test(p.situacao || "") ? "" : h("span", { class: "badge" + (p.lei ? " lei" : "") }, p.lei ? "Virou lei" : p.situacao || "Em tramitação"),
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
                `Mostrar mais (faltam ${fmtInt(filtradas.length - visiveis.length)})`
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
      h("label", { class: "filter-field" }, h("span", {}, "Buscar por palavra"), inpBusca),
      h("label", { class: "filter-check" }, chkLei, "Só as que viraram lei")
    ),
    area
  );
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

export function barras(linhas, maior) {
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
  if (meta.cobertura?.gastos === "nao_publicado" || total == null) {
    return dadoNaoPublicado("A Câmara dos Deputados só publica os gastos da cota a partir de 2008.");
  }
  return h(
    "div",
    { style: "display:grid; gap:2rem;" },
    h(
      "p",
      { style: "margin:0; color:var(--ink-soft);" },
      "Total gasto com a cota no mandato: ",
      h("strong", { style: "color:var(--ink);" }, fmtBRL(total)),
      `, já com os descontos.${d.m.cota_mensal != null ? ` Média de ${fmtBRL(d.m.cota_mensal)} por mês (o comum: ${fmtBRL(medianas.cota_mensal)}).` : ""}`,
      d.m.cota_teto_pct != null ? ` Usou ${fmtPct(d.m.cota_teto_pct)} do limite do seu estado (o comum: ${fmtPct(medianas.cota_teto_pct)}).` : null
    ),
    c?.total > 0 &&
      criarTabela({
        compacta: true,
        legenda: "Gasto com a equipe do gabinete, por ano",
        colunas: [{ rot: "Ano" }, { rot: "Valor gasto", num: true }, { rot: "Meses publicados", num: true }],
        // Mesmos meses da média: os anteriores à legislatura são de outro mandato.
        linhas: Object.entries(c.anos)
          .map(([ano, lista]) => [ano, lista.filter((v, i) => v > 0 && !(Number(ano) === anoInicio() && i === 0))])
          .filter(([, lista]) => lista.length)
          .reverse()
          .map(([ano, lista]) => [ano, fmtBRL(lista.reduce((s, v) => s + v, 0)), fmtInt(lista.length)]),
      }),
    criarTabela({
      compacta: true,
      legenda: "Em que gastou a cota",
      colunas: [{ rot: "Tipo de gasto" }, { rot: "Valor", num: true }, { rot: "Parte do total", num: true }],
      // Percentual de valor negativo (ou sobre total zerado) não diz nada: fica o traço.
      linhas: d.cota_categorias.map(([cat, val]) => [nomeCategoria(cat), fmtBRL(val), val > 0 && val / total < 0.0005 ? "menos de 0,1%" : fmtPct(total > 0 && val >= 0 ? (100 * val) / total : null)]),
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
        compacta: true,
        legenda: "Empresas e pessoas que mais receberam",
        colunas: [{ rot: "Quem recebeu" }, { rot: "Total recebido", num: true }],
        linhas: juntarFornecedores(d.cota_fornecedores).map(([f, val]) => [f, fmtBRL(val)]),
      }),
      graficoCota(d.cota_mensal_serie)
    )
  );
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
      h("h1", { class: "titulo-lg" }, "Teste de afinidade"),
      h("p", { class: "lead-copy" }, `Não há teste para o mandato ${periodo()}.`)
    );
  }
  const nivelParam = params.get("nivel");
  let nivel = ["rapido", "medio", "completo"].includes(nivelParam) ? nivelParam : "medio";

  const widget = criarQuizWidget({ nivelInicial: nivel, compacto: false });
  const seletor = h("div", { class: "tier-selector", role: "group", "aria-label": "Quantas votações responder" });

  const opcoes = [
    ["rapido", "5 votações (1 min)"],
    ["medio", "12 votações (3 min)"],
    ["completo", "25 votações e bússola (6 min)"],
  ];

  function trocarNivel(novo) {
    nivel = novo;
    trocarEndereco(`#/afinidade?nivel=${novo}`);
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
      { class: "teste-faixa", style: "border-block-start:0;" },
      h(
        "div",
        { class: "container" },
        h("h1", { class: "titulo-lg" }, "Quem vota mais parecido com você?"),
        h(
          "p",
          { class: "lead-copy" },
          `Diga como você votaria em votações reais da Câmara. Comparamos suas respostas com os votos de ${fmtInt(indice.length)} deputados federais; os senadores ficam de fora, porque votam em outras sessões. Nada do que você responde é salvo ou enviado.`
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
  const { atual, arquivada } = await legislaturas();
  // Link de rodada do Painel sem cargo é de quando os jogos só tinham deputados.
  const escolha = { cargo: CARGOS[params.get("cargo")] ? params.get("cargo") : params.get("seed") && !params.has("cargo") ? cargoPadrao() : "", todosPeriodos: params.get("periodo") === "todos" };
  let mesas = await montarMesas(escolha);
  let modo;
  const palco = h("div", { class: "game-stage", id: "palco-jogo", role: "tabpanel" });
  const nav = h("div", { class: "games-nav", role: "tablist", "aria-label": "Jogos" });

  const jogos = [
    {
      id: "trivia",
      titulo: "Perguntas e respostas",
      desc: "Votos, gastos, partidos e como a política funciona. A próxima pergunta aparece sozinha depois de 7 segundos.",
      render: () => jogoTriviaInfinita(mesas),
    },
    {
      id: "painel10",
      titulo: "Painel 10",
      desc: "Adivinhe os números ou os votos de dez políticos e revele um por um. O modo estúdio serve para gravar vídeos.",
      render: () => jogoPainel10(mesas, params, endereco),
    },
    {
      id: "duelo",
      titulo: "Duelo",
      desc: "Dois políticos do mesmo cargo frente a frente: quem votou mais, assinou mais leis ou gastou menos da cota?",
      render: () => jogoDueloTrabalho(mesas),
    },
    {
      id: "plenario",
      titulo: "Como o Plenário votou?",
      desc: "Veja uma proposta importante e tente acertar quantos votaram Sim.",
      render: () => jogoComoPlenarioVotou(mesas),
    },
    {
      id: "cegas",
      titulo: "Escolha às cegas",
      desc: "Veja os números de três políticos do mesmo cargo sem foto, nome nem partido. Escolha um e descubra quem é.",
      render: () => jogoEscolhaAsCegas(mesas),
    },
  ];

  // O endereço guarda o jogo e a escolha: o link enviado a um amigo abre igual.
  function endereco(extra = {}) {
    return `#/jogos?${new URLSearchParams({ modo, cargo: escolha.cargo || "todos", ...(escolha.todosPeriodos && { periodo: "todos" }), ...extra })}`;
  }
  const nota = h("p", { class: "quiz-meta jogos-nota" }, "Para ficar mais fácil de reconhecer, os jogos com deputados usam alguns dos nomes mais conhecidos da Câmara. A lista é uma escolha do site, não uma avaliação. No Painel 10 você pode jogar com todos.");

  function abrirJogo(id, primeira = false) {
    const j = jogos.find((x) => x.id === id) || jogos[0];
    modo = j.id;
    marcarAba(nav, nav.querySelector(`[data-id="${j.id}"]`));
    palco.setAttribute("aria-labelledby", `aba-jogo-${j.id}`);
    palco.replaceChildren(h("p", { class: "game-desc" }, j.desc), mesas.length ? j.render() : h("p", {}, "Não temos dados desse cargo neste período. Escolha outro cargo ou outro período."));
    nota.hidden = !mesas.some((m) => m.conhecidos);
    if (!primeira) trocarEndereco(endereco());
    mostrarAba();
  }
  // No celular a fila de jogos rola de lado: traz o escolhido para a vista.
  function mostrarAba() {
    const ativo = nav.querySelector('[aria-selected="true"]');
    if (ativo) nav.scrollLeft = ativo.offsetLeft - nav.offsetLeft - (nav.clientWidth - ativo.offsetWidth) / 2;
  }

  for (const j of jogos) {
    nav.append(
      h(
        "button",
        { type: "button", role: "tab", id: `aba-jogo-${j.id}`, "aria-controls": "palco-jogo", class: "game-tab-card", "data-id": j.id, onclick: () => abrirJogo(j.id) },
        icone(j.id, 22),
        j.titulo
      )
    );
  }
  teclasDeAbas(nav);

  let pedido = 0;
  const seletor = await escolhaDosJogos(escolha, async () => {
    const meu = ++pedido;
    const novas = await montarMesas(escolha);
    if (meu !== pedido || !palco.isConnected) return; // trocou de novo, ou saiu da página, antes de chegar
    mesas = novas;
    params = new URLSearchParams(); // a rodada do link era da escolha anterior
    abrirJogo(modo);
  }, endereco);
  abrirJogo(params.get("modo"), true);
  requestAnimationFrame(mostrarAba);

  return h(
    "div",
    { class: "container section-pad" },
    h("h1", { class: "titulo-lg" }, "Aprenda política jogando"),
    h("p", { class: "lead-copy" }, "Escolha sobre quem quer jogar e teste o que você sabe, só ou com amigos. Sem conta e sem cadastro."),
    seletor,
    nav,
    palco,
    nota
  );
}

// Ao trocar de pergunta o botão clicado some: o foco e a vista vão para o novo título.
function irParaPergunta(area, sempre = false) {
  const titulo = area.querySelector("h2");
  if (!titulo?.isConnected || !(sempre || document.activeElement === document.body)) return;
  titulo.tabIndex = -1;
  titulo.focus({ preventScroll: true });
  titulo.scrollIntoView({ block: sempre ? "start" : "nearest" });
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
function jogoPainel10(mesas, params, endereco) {
  const mapaVotosAfinidade = new Map(afinidade.votos);

  const temasDe = (mesa) => [
    ...mesa.medidas.filter((m) => m.tema).map((m) => ({ ...m.tema, tipo: "metrica", val: (d) => d.m[m.k], fmt: (_v, d) => (m.tema.fmt || m.txt)(d) })),
    ...(mesa.temAfinidade && mesa.emTela ? TEMAS_DE_VOTO : []),
  ];
  const TEMAS_DE_VOTO = [
    ...afinidade.pautas.map((p, idxPauta) => ({
      id: `pauta_${idxPauta}`,
      tipo: "voto",
      idxPauta,
      rot: `Voto: ${p.cod} (${p.titulo.slice(0, 28)}…)`,
      titulo: `Como votaram: ${p.titulo}`,
      sub: `${p.cod}: ${p.resumo}`,
      val: (d) => {
        const seq = mapaVotosAfinidade.get(d.id);
        if (!seq) return null;
        const c = seq[idxPauta];
        return c === "S" ? 2 : c === "N" ? 0 : 1;
      },
      fmt: (_v, d) => {
        const seq = mapaVotosAfinidade.get(d.id);
        const c = seq ? seq[idxPauta] : ".";
        return c === "S" ? "Sim" : c === "N" ? "Não" : "Ausente";
      },
      cls: (_v, d) => {
        const seq = mapaVotosAfinidade.get(d.id);
        const c = seq ? seq[idxPauta] : ".";
        return c === "S" ? "is-sim" : c === "N" ? "is-nao" : "is-ausente";
      },
    })),
  ];

  let seed = Number(params.get("seed")) || Math.floor(Math.random() * 900000) + 100000;
  let temaId = params.get("tema") || "aleatorio";
  // Link de rodada sem "elenco" é de quando o sorteio era entre todos: mantém a mesma rodada.
  let filtroElenco = params.get("elenco") || (params.get("seed") ? "todos" : "destaques");
  let filtroUf = params.get("uf") || "";
  let filtroPart = params.get("partido") || "";
  let modoEstudio = false;

  const partidos = [...new Set(mesas.flatMap((m) => m.lista.map((d) => d.siglaPartido)))].sort((a, b) => a.localeCompare(b, "pt-BR"));
  const comConhecidos = mesas.some((m) => m.conhecidos);
  const temas = [...new Map(mesas.flatMap(temasDe).map((t) => [t.id, t])).values()];
  const selElenco = h(
    "select",
    {},
    h("option", { value: "destaques", selected: filtroElenco === "destaques" }, "Mais conhecidos"),
    h("option", { value: "todos", selected: filtroElenco === "todos" }, "Todos")
  );
  const selTema = h(
    "select",
    {},
    h("option", { value: "aleatorio" }, "Tema aleatório (toda rodada muda)"),
    temas.map((t) => h("option", { value: t.id, selected: temaId === t.id }, t.rot))
  );
  const selUf = h(
    "select",
    {},
    h("option", { value: "" }, "Todo o Brasil"),
    UFS.map((u) => h("option", { value: u, selected: filtroUf === u }, NOME_UF[u]))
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
    const cabe = (d) => (!filtroUf || d.siglaUf === filtroUf) && (!filtroPart || d.siglaPartido === filtroPart);
    // Com mais de um cargo ou período, a rodada sorteia um deles; os filtros tiram quem não teria ninguém.
    const comTema = mesas.filter((m) => temaId === "aleatorio" || temasDe(m).some((t) => t.id === temaId));
    const servem = (comTema.length ? comTema : mesas).filter((m) => m.com(700).some(cabe));
    const mesa = servem.length > 1 ? servem[Math.floor(rng() * servem.length)] : servem[0] || mesas[0];
    const temasDaqui = temasDe(mesa);
    const tema =
      temaId === "aleatorio"
        ? temasDaqui[Math.floor(rng() * temasDaqui.length)]
        : temasDaqui.find((t) => t.id === temaId) || temasDaqui[0];
    const base = mesa.com(700).filter((d) => cabe(d) && tema.val(d) != null);

    const sorteio = base
      .map((d) => ({ d, r: rng() }))
      .sort((a, b) => a.r - b.r)
      .map((x) => x.d);
    const embaralhados = (mesa.conhecidos && filtroElenco === "destaques"
      ? [...sorteio.filter(ehConhecido), ...sorteio.filter((d) => !ehConhecido(d))]
      : sorteio
    ).slice(0, 10);
    const n = embaralhados.length;
    if (!n) {
      palco.classList.remove("is-studio");
      modoEstudio = false;
      palco.replaceChildren(h("p", { style: "margin:0; text-align:center;" }, "Ninguém com este filtro. Escolha outro estado, partido ou pergunta."));
      return;
    }

    let maxVal = -Infinity;
    if (tema.tipo === "metrica") {
      maxVal = Math.max(...embaralhados.map((d) => tema.val(d)));
    }

    const revelados = new Array(n).fill(false);
    let proximoIdx = 0;
    const btnProx = h("button", { type: "button", class: "btn-palco-forte" });
    const btnCopia = h("button", { type: "button", class: "btn-palco" }, "Copiar link desta rodada");
    const btnEstudio = h("button", { type: "button", class: "btn-palco" }, "Modo estúdio");

    const grid = h("div", { class: "board10-grid" });
    const nota = h("p", { class: "board10-nota", role: "status" });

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
          h("span", { class: "board10-party" }, `${d.siglaPartido}, ${d.siglaUf}`)
        ),
        ansEl
      );
      return { cardBtn, ansEl, ansTxt, isTop: tema.tipo === "metrica" && v === maxVal };
    });

    function atualizarToolbar() {
      const faltam = revelados.filter((x) => !x).length;
      btnProx.textContent = faltam ? `Revelar próximo (${n - faltam + 1}/${n})` : `Todos os ${n} revelados`;
      btnProx.disabled = faltam === 0;
      btnEstudio.textContent = modoEstudio ? "Sair do modo estúdio" : "Modo estúdio";
    }

    function revelarCard(idx) {
      if (revelados[idx]) return;
      revelados[idx] = true;
      const item = cards[idx];
      item.cardBtn.classList.add("is-revealed");
      item.ansEl.textContent = item.ansTxt;
      item.cardBtn.setAttribute("aria-label", `${embaralhados[idx].nome}: ${item.ansTxt}`);
      // O maior número só ganha moldura no fim: antes disso ninguém sabe quem é.
      if (revelados.every(Boolean) && tema.tipo === "metrica") {
        for (const c of cards) c.cardBtn.classList.toggle("is-winner", c.isTop);
        nota.textContent = "A moldura marca o maior número.";
      }
      while (proximoIdx < n && revelados[proximoIdx]) proximoIdx++;
      atualizarToolbar();
    }

    btnProx.onclick = () => {
      if (proximoIdx < n) revelarCard(proximoIdx);
    };

    const btnTudo = h(
      "button",
      {
        type: "button",
        class: "btn-palco",
        onclick: () => cards.forEach((_, idx) => revelarCard(idx)),
      },
      "Revelar todos"
    );

    const btnReset = h(
      "button",
      {
        type: "button",
        class: "btn-palco",
        onclick: () => {
          revelados.fill(false);
          proximoIdx = 0;
          cards.forEach((item) => {
            item.cardBtn.classList.remove("is-revealed", "is-winner");
            item.ansEl.textContent = "??";
          });
          embaralhados.forEach((d, i) => cards[i].cardBtn.setAttribute("aria-label", `Revelar resposta de ${d.nome}`));
          nota.textContent = "";
          atualizarToolbar();
        },
      },
      "Esconder todos"
    );

    const btnNova = h(
      "button",
      {
        type: "button",
        class: "btn-palco",
        onclick: () => {
          seed = Math.floor(Math.random() * 900000) + 100000;
          gerarTabuleiro();
        },
      },
      "Nova rodada"
    );

    btnEstudio.onclick = () => {
      modoEstudio = !modoEstudio;
      palco.classList.toggle("is-studio", modoEstudio);
      atualizarToolbar();
    };

    btnCopia.onclick = async () => {
      const { atual } = await legislaturas();
      const rodada = endereco({ seed, elenco: filtroElenco, tema: temaId, uf: filtroUf, partido: filtroPart });
      try {
        await navigator.clipboard.writeText(`${location.origin}${enderecoDe(legislatura(), atual, rodada)}`);
        btnCopia.textContent = "Link copiado";
        setTimeout(() => (btnCopia.textContent = "Copiar link desta rodada"), 2000);
      } catch {
        trocarEndereco(rodada);
        btnCopia.textContent = "Copie o endereço da página";
      }
    };

    grid.replaceChildren(...cards.map((c) => c.cardBtn));
    atualizarToolbar();

    palco.replaceChildren(
      h(
        "div",
        { class: "board10-header" },
        h("p", { class: "rotulo", style: "margin-bottom:0.35rem;" }, `Quadro Político, rodada ${seed}`),
        h("p", { class: "board10-mesa" }, mesa.rotulo),
        h("h2", { class: "board10-question" }, tema.titulo),
        h("p", { style: "margin:0; font-size:0.84rem; color:var(--ink-soft);" }, tema.sub),
        n < 10 && h("p", { style: "margin:0.35rem 0 0; font-size:0.84rem; color:var(--ink-soft);" }, `Só ${contar(n, mesa.cargo)} com este filtro.`)
      ),
      grid,
      nota,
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
      comConhecidos && h("label", { class: "filter-field" }, h("span", {}, mesas.some((m) => !m.temConhecidos) ? "Quais nomes" : "Elenco"), selElenco),
      h("label", { class: "filter-field" }, h("span", {}, "Pergunta"), selTema),
      h("label", { class: "filter-field" }, h("span", {}, "Estado"), selUf),
      h("label", { class: "filter-field" }, h("span", {}, "Partido"), selPart)
    ),
    palco
  );
  return raiz;
}

// --- Jogo 02: Trivia Política Infinita (+15.000 perguntas dinâmicas + banco cívico) ---
function jogoTriviaInfinita(mesas) {
  const BANCO_CIVICO = [
    { cat: "Política geral", p: "Quantos deputados federais compõem a Câmara dos Deputados no Brasil?", op: ["513 deputados", "450 deputados", "594 deputados", "81 deputados"], c: 0, exp: "A Câmara possui 513 deputados eleitos pelo sistema proporcional por 4 anos. Somando os 81 senadores, o Congresso Nacional tem 594 parlamentares." },
    { cat: "Política geral", p: "Qual é o tempo de mandato de um Senador da República no Brasil?", op: ["4 anos", "6 anos", "8 anos", "10 anos"], c: 2, exp: "Senadores têm mandato de 8 anos (o dobro do de um deputado), com renovação alternada de 1/3 e 2/3 das cadeiras a cada 4 anos." },
    { cat: "Política geral", p: "Para aprovar uma Proposta de Emenda à Constituição (PEC) na Câmara, quantos votos favoráveis são necessários?", op: ["Maioria simples dos presentes", "257 votos (maioria absoluta)", "308 votos (3/5) em dois turnos", "410 votos (4/5) em turno único"], c: 2, exp: "Uma PEC exige quórum qualificado de 3/5 da Casa (308 dos 513 deputados) em dois turnos de votação na Câmara e mais dois turnos no Senado." },
    { cat: "Política geral", p: "Qual é a principal responsabilidade constitucional das prefeituras (Prefeito)?", op: ["Forças Armadas e política externa", "Saúde básica, educação infantil e transporte local", "Segurança pública estadual e ensino médio", "Emissão de moeda e juros"], c: 1, exp: "Municípios cuidam da atenção básica de saúde (UBS), creches/ensino fundamental, transporte municipal, limpeza urbana e zoneamento." },
    { cat: "Política geral", p: "Quem tem o poder exclusivo de julgar o Presidente da República por crimes de responsabilidade (impeachment)?", op: ["O Supremo Tribunal Federal", "A Câmara dos Deputados", "O Senado Federal", "O Tribunal Superior Eleitoral"], c: 2, exp: "A Câmara autoriza a abertura do processo (por 2/3 dos votos, 342), mas quem julga o Presidente é o Senado Federal, presidido pelo presidente do STF." },
    { cat: "Política geral", p: "Para que serve a Lei Orçamentária Anual (LOA)?", op: ["Definir a taxa Selic do ano seguinte", "Detalhar todas as receitas previstas e despesas autorizadas do governo no ano", "Criar novos partidos políticos", "Alterar as alíquotas do código penal"], c: 1, exp: "A LOA é o orçamento efetivo da União (ou estado/município) para o ano seguinte: nenhum recurso público pode ser gasto sem previsão orçamentária." },
    { cat: "Política geral", p: "Quantos senadores representam cada estado e o Distrito Federal?", op: ["Proporcional à população (entre 1 e 10)", "Sempre 3 senadores por unidade federativa", "Sempre 2 senadores por estado", "Depende do PIB estadual"], c: 1, exp: "Ao contrário da Câmara (que varia de 8 a 70 deputados por estado conforme a população), o Senado garante equilíbrio federativo com exatos 3 senadores por estado e DF." },
    { cat: "Política geral", p: "O que é uma Medida Provisória (MPV)?", op: ["Uma lei que só vale após 2 anos de aprovação", "Norma com força de lei editada pelo Presidente em caso de relevância e urgência", "Decreto de um vereador sobre trânsito", "Decisão judicial que não cabe recurso"], c: 1, exp: "A MP tem efeito imediato, mas perde a validade se não for convertida em lei pelo Congresso Nacional em até 120 dias (60 + 60)." },
    { cat: "Política geral", p: "Qual órgão do Congresso Nacional é responsável por aprovar ou rejeitar indicações ao STF e embaixadas?", op: ["A Câmara dos Deputados", "O Senado Federal", "O Tribunal de Contas da União", "A Casa Civil"], c: 1, exp: "Cabe privativamente ao Senado sabatinar e aprovar por voto secreto autoridades como ministros do STF, procurador-geral da República, diretor do BC e embaixadores." },
    { cat: "Política geral", p: "O que é a Cota para o Exercício da Atividade Parlamentar (CEAP)?", op: ["O salário líquido mensal do deputado", "Verba de reembolso de despesas ligadas ao mandato (passagens, escritório, combustível)", "Dinheiro de emendas para obras em prefeituras", "Fundo eleitoral de campanha"], c: 1, exp: "A CEAP não é salário: reembolsa gastos operacionais comprovados do mandato, com teto que varia conforme o estado de origem (entre ~R$ 42 mil e ~R$ 58 mil/mês, em 2026)." },
    { cat: "Política geral", p: "Em eleições para Deputado Federal, Estadual e Vereador, qual sistema de votação é usado no Brasil?", op: ["Sistema majoritário de dois turnos", "Sistema proporcional de lista aberta", "Voto distrital puro", "Colégio eleitoral indireto"], c: 1, exp: "Os votos nos candidatos e legendas definem quantas cadeiras cada partido/federação conquista (quociente eleitoral), elegendo os mais votados dentro daquela lista." },
    { cat: "Política geral", p: "O que significa quando uma proposição está marcada como 'Transformada em Norma Jurídica'?", op: ["Foi rejeitada e arquivada", "Está parada na comissão esperando relator", "Foi aprovada, sancionada/promulgada e virou lei em vigor", "Virou requerimento de audiência pública"], c: 2, exp: "Apenas uma pequena fração dos projetos apresentados conclui todo o rito Câmara + Senado + Sanção e se torna efetivamente lei." },
    { cat: "Política geral", p: "Quem fiscaliza diretamente o trabalho do Prefeito e vota o orçamento municipal?", op: ["O Governador do Estado", "Os Vereadores da Câmara Municipal", "Os Deputados Federais", "A Polícia Federal"], c: 1, exp: "O Poder Legislativo municipal (Câmara de Vereadores) tem como funções centrais legislar sobre temas locais e fiscalizar as contas e atos da Prefeitura." },
    { cat: "Política geral", p: "O que é o 'Voto de Artigo 17' que aparece nas votações da Câmara?", op: ["Abstenção por motivo de viagem", "O registro do Presidente da Câmara, que em regra não vota salvo empate ou votação secreta/PEC", "Voto em bloco partidário", "Voto anulado por erro no painel"], c: 1, exp: "Pelo art. 17 do Regimento Interno, o presidente da sessão só desempata votações com voto registrado ou vota quando exigido quórum especial/secreto." },
    { cat: "Política geral", p: "O que são 'Emendas Parlamentares'?", op: ["Correções ortográficas no texto da Constituição", "Recursos do orçamento público indicados por deputados e senadores para obras e serviços", "Projetos que mudam o Código Penal", "Multas aplicadas a partidos"], c: 1, exp: "Deputados e senadores destinam parte do orçamento federal para saúde, educação e infraestrutura em municípios e estados via emendas." },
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
  window.addEventListener("rota", limparTimer, { once: true });

  const raiz = h("div", {});
  const selCat = h(
    "select",
    { style: "inline-size:100%; max-inline-size:360px;" },
    h("option", { value: "polemicas", selected: true }, "Votações polêmicas e contrastes"),
    h("option", { value: "tudo" }, "Tudo misturado"),
    h("option", { value: "deputados" }, "Só perguntas sobre políticos"),
    h("option", { value: "geral" }, "Só como a política funciona")
  );
  const hudStats = h("div", { class: "rotulo", style: "margin:0;" });
  const palco = h("div", {});

  // O cargo com teste de afinidade no mandato em tela usa os formatos daqui; as outras mesas usam perguntaDaMesa.
  const daCamara = mesas.find((m) => m.temAfinidade && m.emTela && temTeste());
  for (const m of mesas) if (m !== daCamara && !m.votos) lerVotos(m).catch(() => {});
  const todosAtivos = daCamara ? daCamara.com(700) : [];
  const elenco = daCamara ? daCamara.elenco() : []; // quem aparece nas perguntas
  // Pré-computa todos os "votos inesperados" reais (quando um deputado votou CONTRA a maioria da sua própria bancada/campo!)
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
    for (const d of todosAtivos) {
      const c = (mapaVotosAfinidade.get(d.id) || "")[idxP];
      if (c !== "S" && c !== "N") continue;
      const st = porPartido.get(d.siglaPartido);
      if (!st || st.S + st.N < 5) continue;
      const maioral = st.S >= st.N ? "S" : "N";
      const pctMaioria = Math.round((100 * Math.max(st.S, st.N)) / (st.S + st.N));
      if (c !== maioral && pctMaioria >= 68 && elenco.includes(d)) {
        votosInesperados.push({ dep: d, idxP, pauta, votoDep: c, maioral, pctMaioria });
      }
    }
  }

  // Carrega em background o detalhe de até 30 do elenco (categorias de gasto e acordos entre duplas).
  const detalhes = new Map();
  Promise.all(embaralhar(elenco).slice(0, 30).map((d) => getJSON(`data/deputados/${d.id}.json`).then((det) => detalhes.set(d.id, det)).catch(() => {})));

  function gastoCat(did, padraoRegex) {
    const det = detalhes.get(did);
    if (!det || !det.cota_categorias) return null;
    let soma = 0;
    for (const [cat, val] of det.cota_categorias) {
      if (padraoRegex.test(cat)) soma += val;
    }
    return soma;
  }

  function concordanciaDupla(idA, idB) {
    const da = detalhes.get(idA);
    const db = detalhes.get(idB);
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
      const outros = embaralhar(elenco.filter((d) => d.id !== caso.dep.id && (mapaVotosAfinidade.get(d.id) || "")[caso.idxP] === caso.maioral)).slice(0, 3);
      if (outros.length === 3) {
        const grupo = embaralhar([caso.dep, ...outros]);
        const acaoTxt = caso.votoDep === "S" ? "votou Sim (a favor)" : "votou Não (contra)";
        const maioriaTxt = caso.maioral === "S" ? "Sim" : "Não";
        return {
          cat: "Diferente do próprio partido",
          p: `Em "${caso.pauta.titulo}" (${caso.pauta.cod}), qual destes 4 ${acaoTxt}, diferente da maioria do próprio partido?`,
          op: formatar4Nomes(grupo),
          c: grupo.indexOf(caso.dep),
          exp: `${caso.dep.nome} (${caso.dep.siglaPartido}) ${acaoTxt}, enquanto ${caso.pctMaioria}% do próprio partido votou ${maioriaTxt}.`,
        };
      }
    }

    // 1: Quem votou SIM/NÃO em pauta quente
    if (fmt === 1 && PAUTAS_QUENTES.length) {
      const idxP = PAUTAS_QUENTES[Math.floor(Math.random() * PAUTAS_QUENTES.length)];
      const pauta = afinidade.pautas[idxP];
      const sim = elenco.filter((d) => (mapaVotosAfinidade.get(d.id) || "")[idxP] === "S");
      const nao = elenco.filter((d) => (mapaVotosAfinidade.get(d.id) || "")[idxP] === "N");
      const alvoSim = nao.length >= 3 && sim.length >= 1 && Math.random() < 0.5;
      if (alvoSim || (sim.length >= 3 && nao.length >= 1)) {
        const minoria = alvoSim ? sim : nao;
        const maioria = alvoSim ? nao : sim;
        const alvo = minoria[Math.floor(Math.random() * minoria.length)];
        const dist = embaralhar(maioria).slice(0, 3);
        const grupo = embaralhar([alvo, ...dist]);
        const pos = alvoSim ? "Sim (a favor)" : "Não (contra)";
        return {
          cat: "Votação polêmica",
          p: `Na votação de "${pauta.titulo}" (${pauta.cod}), qual destes 4 deputados votou ${pos}?`,
          op: formatar4Nomes(grupo),
          c: grupo.indexOf(alvo),
          exp: `${alvo.nome} (${alvo.siglaPartido}) votou ${pos} em ${fmtData(pauta.data)}. Os outros três (${dist.map((x) => x.nome).join(", ")}) votaram ${alvoSim ? "Não" : "Sim"}.`,
        };
      }
    }

    // 2: Inimigos no mesmo lado (1 esquerda + 1 direita que votaram IGUAL em apenas 1 das 4 pautas!)
    if (fmt === 2) {
      const esq = embaralhar(elenco.filter((d) => ESQUERDA_PART.has(d.siglaPartido)))[0];
      const dir = embaralhar(elenco.filter((d) => DIREITA_PART.has(d.siglaPartido)))[0];
      if (esq && dir) {
        const sE = mapaVotosAfinidade.get(esq.id) || "";
        const sD = mapaVotosAfinidade.get(dir.id) || "";
        const iguais = [];
        const difs = [];
        afinidade.pautas.forEach((p, idx) => {
          if ((sE[idx] === "S" || sE[idx] === "N") && (sD[idx] === "S" || sD[idx] === "N")) {
            if (sE[idx] === sD[idx]) iguais.push({ p, voto: sE[idx] === "S" ? "Sim" : "Não" });
            else difs.push(p);
          }
        });
        if (iguais.length >= 1 && difs.length >= 3) {
          const alvo = iguais[Math.floor(Math.random() * iguais.length)];
          const opPautas = embaralhar([alvo.p, ...embaralhar(difs).slice(0, 3)]);
          return {
            cat: "Mesmo voto",
            p: `Em qual destas 4 pautas ${esq.nome} (${esq.siglaPartido}) e ${dir.nome} (${dir.siglaPartido}) votaram do mesmo lado?`,
            op: opPautas.map((p) => `${p.titulo} (${p.cod})`),
            c: opPautas.indexOf(alvo.p),
            exp: `Ambos votaram ${alvo.voto} em "${alvo.p.titulo}" (${alvo.p.cod}). Nas outras três votações, eles ficaram em lados opostos.`,
          };
        }
      }
    }

    // 3: Falso consenso (2 do mesmo campo político que DIVERGIRAM numa votação!)
    if (fmt === 3) {
      const mesmoCampo = Math.random() < 0.5 ? elenco.filter((d) => ESQUERDA_PART.has(d.siglaPartido)) : elenco.filter((d) => DIREITA_PART.has(d.siglaPartido));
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
            cat: "Votos diferentes",
            p: `${a.nome} (${a.siglaPartido}) e ${b.nome} (${b.siglaPartido}) votaram diferente em qual destas pautas?`,
            op: opPautas.map((p) => `${p.titulo} (${p.cod})`),
            c: opPautas.indexOf(alvo.p),
            exp: `Em "${alvo.p.titulo}", ${a.nome} votou ${alvo.vA} e ${b.nome} votou ${alvo.vB}. Nas outras três, votaram igual.`,
          };
        }
      }
    }

    // 4: Fidelidade partidária (quem mais divergiu do próprio partido)
    if (fmt === 4) {
      const grupo = embaralhar(elenco.filter((d) => d.m.alinhamento_partido != null && d.m.n_alinhamento_partido >= 15)).slice(0, 4);
      if (grupo.length === 4) {
        const ord = grupo.slice().sort((a, b) => a.m.alinhamento_partido - b.m.alinhamento_partido);
        if (ord[0].m.alinhamento_partido < ord[1].m.alinhamento_partido - 2) {
          return {
            cat: "Fidelidade ao partido",
            p: `Qual destes 4 deputados mais divergiu das orientações do seu próprio partido nas votações?`,
            op: formatar4Nomes(grupo),
            c: grupo.indexOf(ord[0]),
            exp: `${ord[0].nome} seguiu o partido em ${fmtPct(ord[0].m.alinhamento_partido)} das vezes. Demais: ${ord.slice(1).map((x) => `${x.nome}: ${fmtPct(x.m.alinhamento_partido)}`).join("; ")}.`,
          };
        }
      }
    }

    // 5: Oposição votando junto com o Governo Lula
    if (fmt === 5) {
      const grupo = embaralhar(elenco.filter((d) => DIREITA_PART.has(d.siglaPartido) && d.m.alinhamento_governo != null)).slice(0, 4);
      const [maisGov, segundo] = grupo.slice().sort((a, b) => b.m.alinhamento_governo - a.m.alinhamento_governo);
      if (grupo.length === 4 && fmtPct(maisGov.m.alinhamento_governo) !== fmtPct(segundo.m.alinhamento_governo)) {
        return {
          cat: "Votos com o governo",
          p: `Entre estes 4 deputados, qual votou mais vezes junto com a orientação do Governo Lula?`,
          op: formatar4Nomes(grupo),
          c: grupo.indexOf(maisGov),
          exp: `${maisGov.nome} (${maisGov.siglaPartido}) votou com o Governo em ${fmtPct(maisGov.m.alinhamento_governo)} das vezes. Comparativo: ${grupo.map((x) => `${x.nome}: ${fmtPct(x.m.alinhamento_governo)}`).join("; ")}.`,
        };
      }
    }

    // 6: Base/Esquerda divergindo do Governo Lula
    if (fmt === 6) {
      const grupo = embaralhar(elenco.filter((d) => ESQUERDA_PART.has(d.siglaPartido) && d.m.alinhamento_governo != null)).slice(0, 4);
      const [menosGov, segundo] = grupo.slice().sort((a, b) => a.m.alinhamento_governo - b.m.alinhamento_governo);
      if (grupo.length === 4 && fmtPct(menosGov.m.alinhamento_governo) !== fmtPct(segundo.m.alinhamento_governo)) {
        return {
          cat: "Votos diferentes do governo",
          p: `Entre estes 4 deputados, qual mais divergiu das orientações do Governo no Plenário?`,
          op: formatar4Nomes(grupo),
          c: grupo.indexOf(menosGov),
          exp: `${menosGov.nome} (${menosGov.siglaPartido}) seguiu o Governo em ${fmtPct(menosGov.m.alinhamento_governo)} das vezes, a menor taxa do grupo (${grupo.map((x) => `${x.nome}: ${fmtPct(x.m.alinhamento_governo)}`).join("; ")}).`,
        };
      }
    }

    // 7..14 (sem o 11): Métricas gerais comparadas entre 4 deputados (Maior gasto, Menor gasto, Mais faltas votação, Mais faltas sessão, Mais projetos/ano, Mais leis, Zero leis)
    if (fmt === 7 || fmt === 8 || fmt === 9 || fmt === 10 || fmt === 12 || fmt === 13 || fmt === 14) {
      const specs = {
        7: { cat: "Cota", k: chaveCota(), maior: true, p: `Entre estes 4 deputados, quem ${fraseCota("maior")}?`, fmt: (d) => textoCota(d.m) },
        8: { cat: "Cota", k: chaveCota(), maior: false, p: `Entre estes 4 deputados, quem ${fraseCota("menor")}?`, fmt: (d) => textoCota(d.m) },
        9: { cat: "Participação em votações", k: "participacao_votos", maior: false, p: "Entre estes 4 deputados, quem participou de menos votações com voto registrado enquanto estava em exercício?", fmt: (d) => `${fmtPct(d.m.participacao_votos)} de participação` },
        10: { cat: "Presença no Plenário", k: "presenca_plenario", maior: false, p: "Qual destes 4 deputados teve a menor presença nas sessões de votação do Plenário?", fmt: (d) => `${fmtPct(d.m.presenca_plenario)} de presença` },
        12: { cat: "Projetos por ano", k: "projetos_peso_por_ano", maior: true, p: "Qual destes 4 deputados apresentou mais projetos de lei ou de mudança na Constituição por ano de mandato?", fmt: (d) => `${fmtDec(d.m.projetos_peso_por_ano)} por ano` },
        13: { cat: "Leis", k: "leis_principal", maior: true, p: "Entre estes 4 deputados, quem é primeiro autor de mais leis?", fmt: (d) => textoLeis(d) },
        14: { cat: "Leis", k: "leis_principal", maior: false, p: "Qual destes 4 deputados é primeiro autor de menos leis neste mandato?", fmt: (d) => `${textoLeis(d)} (${fmtInt(d.m.projetos_peso)} projetos)` },
      }[fmt];

      const grupo = embaralhar(elenco.filter((d) => d.m[specs.k] != null)).slice(0, 4);
      const ord = grupo.slice().sort((a, b) => (specs.maior ? b.m[specs.k] - a.m[specs.k] : a.m[specs.k] - b.m[specs.k]));
      // Compara com o arredondamento da tela: 80,02% e 80,04% aparecem iguais.
      if (fmtDec(ord[0].m[specs.k]) !== fmtDec(ord[1].m[specs.k])) {
        return {
          cat: specs.cat,
          p: specs.p,
          op: formatar4Nomes(grupo),
          c: grupo.indexOf(ord[0]),
          exp: `${ord[0].nome} (${specs.fmt(ord[0])}). Comparativo completo: ${grupo.map((d) => `${d.nome}: ${specs.fmt(d)}`).join("; ")}.`,
        };
      }
    }

    // 15..18: Raio-X por CATEGORIA REAL DE GASTO da Cota Parlamentar (usa detalhes carregados em background!)
    if (fmt >= 15 && fmt <= 18 && detalhes.size >= 12) {
      const catSpecs = {
        15: { cat: "Cota: divulgação", rx: /divulga/i, p: "Qual destes 4 deputados gastou mais da cota com divulgação do mandato?" },
        16: { cat: "Cota: passagens aéreas", rx: /passagem|a[eé]rea/i, p: "Entre estes 4 deputados, quem gastou mais com passagens aéreas neste mandato?" },
        17: { cat: "Cota: carros e combustível", rx: /loca[çc][ãa]o|ve[ií]culo|combust/i, p: "Qual destes 4 deputados gastou mais com aluguel de veículos e combustível?" },
        18: { cat: "Cota: consultorias", rx: /consultoria|pesquisa|t[eé]cnico/i, p: "Qual destes 4 deputados gastou mais com consultorias e trabalhos técnicos pagos pela cota?" },
      }[fmt];

      const comDet = elenco.filter((d) => detalhes.has(d.id));
      const grupo = embaralhar(comDet).slice(0, 4);
      const vals = grupo.map((d) => ({ d, v: gastoCat(d.id, catSpecs.rx) || 0 })).sort((a, b) => b.v - a.v);
      if (vals[0].v > vals[1].v + 500) {
        return {
          cat: catSpecs.cat,
          p: catSpecs.p,
          op: formatar4Nomes(grupo),
          c: grupo.indexOf(vals[0].d),
          exp: `${vals[0].d.nome} gastou ${fmtBRL(vals[0].v)} nesse tipo de gasto. Demais: ${vals.slice(1).map((x) => `${x.d.nome}: ${fmtBRL(x.v)}`).join("; ")}.`,
        };
      }
    }

    // 19: Verdadeiro ou Falso — Voto polêmico surpreendente
    if (fmt === 19) {
      const idxP = PAUTAS_QUENTES[Math.floor(Math.random() * PAUTAS_QUENTES.length)];
      const pauta = afinidade.pautas[idxP];
      const votantes = elenco.filter((d) => {
        const c = (mapaVotosAfinidade.get(d.id) || "")[idxP];
        return c === "S" || c === "N";
      });
      if (votantes.length) {
        const alvo = votantes[Math.floor(Math.random() * votantes.length)];
        const votoReal = (mapaVotosAfinidade.get(alvo.id) || "")[idxP]; // S ou N
        const mostrarVerdade = Math.random() < 0.5;
        const votoAfirmado = mostrarVerdade ? votoReal : votoReal === "S" ? "N" : "S";
        const textoAfirmado = votoAfirmado === "S" ? "votou a favor (Sim)" : "votou contra (Não)";
        return {
          cat: "Verdadeiro ou falso: voto",
          p: `Verdadeiro ou falso? ${alvo.nome} (${alvo.siglaPartido}-${alvo.siglaUf}) ${textoAfirmado} em "${pauta.titulo}" (${pauta.cod}).`,
          op: ["Verdadeiro", "Falso"],
          c: mostrarVerdade ? 0 : 1,
          dep: alvo,
          exp: `${mostrarVerdade ? "Verdadeiro" : "Falso"}: o voto oficial registrado por ${alvo.nome} foi ${votoReal === "S" ? "Sim" : "Não"} em ${fmtData(pauta.data)}.`,
        };
      }
    }

    // 20: Verdadeiro ou Falso — Fato numérico de impacto (gasto > R$ 1,5M ou 0 leis)
    if (fmt === 20) {
      const alvo = elenco[Math.floor(Math.random() * elenco.length)];
      const ehGasto = Math.random() < 0.5;
      if (ehGasto) {
        const limite = 1500000;
        const real = alvo.m.cota_total >= limite;
        const afirmaMaior = Math.random() < 0.65;
        const verdade = afirmaMaior ? real : !real;
        return {
          cat: "Verdadeiro ou falso: cota",
          p: `Verdadeiro ou falso? ${alvo.nome} (${alvo.siglaPartido}) já gastou ${afirmaMaior ? "mais" : "menos"} de R$ 1,5 milhão na Cota Parlamentar neste mandato.`,
          op: ["Verdadeiro", "Falso"],
          c: verdade ? 0 : 1,
          dep: alvo,
          exp: `${verdade ? "Verdadeiro" : "Falso"}: ${alvo.nome} gastou no mandato, já com os descontos, ${fmtBRL(alvo.m.cota_total)} (média de ${fmtBRL(alvo.m.cota_mensal)}/mês).`,
        };
      }
      const zeroLei = alvo.m.leis_principal === 0;
      const afirmaZero = Math.random() < 0.65;
      const verdade = afirmaZero ? zeroLei : !zeroLei;
      return {
        cat: "Verdadeiro ou falso: leis",
        p: `Verdadeiro ou falso? ${alvo.nome} (${alvo.siglaPartido}) ${afirmaZero ? "não é primeiro autor de nenhuma lei" : "é primeiro autor de pelo menos 1 lei"} neste mandato.`,
        op: ["Verdadeiro", "Falso"],
        c: verdade ? 0 : 1,
        dep: alvo,
        exp: `${verdade ? "Verdadeiro" : "Falso"}: ${alvo.nome} apresentou ${fmtInt(alvo.m.projetos_peso)} projetos. Leis: ${textoLeis(alvo)}.`,
      };
    }

    // 21: % de concordância real entre dois rivais ou aliados (usa detalhes)
    if (fmt === 21 && detalhes.size >= 12) {
      const comDet = elenco.filter((d) => detalhes.has(d.id));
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
          cat: "Votos em comum",
          p: `Considerando todas as votações com voto registrado em comum (${fmtInt(stat.tot)}), ${a.nome} (${a.siglaPartido}) e ${b.nome} (${b.siglaPartido}) votaram igual em que parte das vezes?`,
          op: faixas.map((f) => f.rot),
          c: faixas.findIndex((f) => f.ok),
          exp: `Os dois concordaram em ${stat.pct}% (${fmtInt(stat.ig)} de ${fmtInt(stat.tot)} votações com voto registrado em comum).`,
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
    const pool = elenco;

    if (tipo === 0) {
      const alvo = pool[Math.floor(Math.random() * pool.length)];
      const outrosPartidos = embaralhar([...new Set(todosAtivos.map((d) => d.siglaPartido))].filter((p) => p !== alvo.siglaPartido)).slice(0, 3);
      const ops = embaralhar([alvo.siglaPartido, ...outrosPartidos]);
      return {
        cat: "Deputados reais",
        p: `Qual é o partido de ${alvo.nome} (${alvo.siglaUf}) nos registros da Câmara?`,
        op: ops,
        c: ops.indexOf(alvo.siglaPartido),
        dep: alvo,
        exp: `Nos registros da Câmara, ${alvo.nome} aparece no ${alvo.siglaPartido} (${alvo.siglaUf}), com ${fmtPct(alvo.m.presenca_plenario)} de presença em Plenário e ${fmtInt(alvo.m.projetos_peso)} projetos.`,
      };
    }

    if (tipo === 1) {
      const criterios = [
        { k: "leis_principal", maior: true, txt: "é primeiro autor de mais leis", fmt: (d) => textoLeis(d) },
        { k: "presenca_plenario", maior: true, txt: "registrou a maior presença no Plenário", fmt: (d) => fmtPct(d.m.presenca_plenario) },
        { k: chaveCota(), maior: false, txt: fraseCota("menor"), fmt: (d) => textoCota(d.m) },
        { k: "projetos_peso", maior: true, txt: "apresentou mais projetos de lei ou de mudança na Constituição", fmt: (d) => `${fmtInt(d.m.projetos_peso)} projetos` },
      ];
      const crit = criterios[Math.floor(Math.random() * criterios.length)];
      const grupo = embaralhar(pool.filter((d) => d.m[crit.k] != null)).slice(0, 4);
      const [vencedor, segundo] = grupo.slice().sort((a, b) => (crit.maior ? b.m[crit.k] - a.m[crit.k] : a.m[crit.k] - b.m[crit.k]));
      // Empate (comum em leis: muitos têm zero) não tem uma resposta certa.
      if (fmtDec(vencedor.m[crit.k]) === fmtDec(segundo.m[crit.k])) return gerarPerguntaDeputado();
      return {
        cat: "Deputados reais",
        p: `Entre estes quatro deputados, quem ${crit.txt}?`,
        op: grupo.map((d) => `${d.nome} (${d.siglaPartido}-${d.siglaUf})`),
        c: grupo.indexOf(vencedor),
        exp: `Resposta: ${vencedor.nome} (${crit.fmt(vencedor)}). Comparativo: ${grupo.map((d) => `${d.nome}: ${crit.fmt(d)}`).join("; ")}.`,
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
        cat: "Votações registradas",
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
      cat: "Deputados reais",
      p: `Por qual estado ${alvo.nome} (${alvo.siglaPartido}) se elegeu para a Câmara?`,
      op: ops,
      c: ops.indexOf(alvo.siglaUf),
      dep: alvo,
      exp: `${alvo.nome}: ${alvo.siglaUf}, ${alvo.siglaPartido}. Participou de ${fmtPct(alvo.m.participacao_votos)} das votações com voto registrado enquanto em exercício.`,
    };
  }

  const repetida = (p) => ultimasPerguntas.has(p);
  function sortearPergunta() {
    if (categoria === "geral" || (categoria === "tudo" && Math.random() < 0.28)) return sortear(BANCO_CIVICO);
    const mesa = sortear(mesas);
    // Com mais de um período, os deputados daqui também entram no "quem estava lá".
    if (mesa !== daCamara || (mesas.some((m) => m.temAfinidade && m !== mesa) && Math.random() < 0.2)) {
      const q = perguntaDaMesa(mesa, mesas, { votos: categoria === "polemicas" && mesa !== daCamara, repetida });
      ultimasPerguntas.add(q.p);
      if (ultimasPerguntas.size > 40) ultimasPerguntas.delete(ultimasPerguntas.values().next().value);
      return q;
    }
    return { ...perguntaDaCamara(), mesa };
  }

  function perguntaDaCamara() {
    if (categoria === "polemicas") return gerarPerguntaPolemica();
    return Math.random() < 0.6 ? gerarPerguntaPolemica() : gerarPerguntaDeputado();
  }

  function proxima() {
    limparTimer();
    hudStats.textContent = `Acertos: ${acertos}/${respondidas}, em sequência: ${streak}`;
    const q = sortearPergunta();
    const feedback = h("div", { "aria-live": "polite" });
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
            hudStats.textContent = `Acertos: ${acertos}/${respondidas}, em sequência: ${streak}`;

            botoes.forEach((b, j) => {
              b.disabled = true;
              if (j === q.c) b.classList.add("is-right");
              else if (j === idx) b.classList.add("is-wrong");
            });

            let seg = 7;
            const btnProx = h("button", { type: "button", class: "btn-dark btn-sm", "aria-live": "off", onclick: proxima }, `Próxima pergunta (${seg}s)`);
            const btnPausa = h("button", { type: "button", class: "btn-outline btn-sm" }, "Pausar");
            const barraFill = h("div", {
              style: "block-size:3px; background:var(--dourado); inline-size:100%; transition:inline-size 1s linear;",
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
              btnProx.textContent = `Próxima pergunta (${seg}s)`;
              barraFill.style.inlineSize = `${(seg / 7) * 100}%`;
            }, 1000);

            requestAnimationFrame(() => {
              barraFill.style.inlineSize = `${(6 / 7) * 100}%`;
            });

            btnPausa.onclick = () => {
              if (timerAuto) {
                limparTimer();
                btnPausa.remove();
                btnProx.textContent = "Próxima pergunta";
                btnProx.focus();
              }
            };

            feedback.replaceChildren(
              h(
                "div",
                { class: "jogo-retorno com-tempo" },
                h("div", { style: "block-size:3px; background:var(--line);" }, barraFill),
                h(
                  "div",
                  { style: "padding:1.05rem;" },
                  h("p", { style: "margin:0 0 0.45rem; font-weight:600;" }, acertou ? "Resposta certa!" : "Não foi dessa vez."),
                  h("p", { style: "margin:0 0 0.9rem; font-size:0.92rem; color:var(--ink-soft);" }, q.exp),
                  h(
                    "div",
                    { style: "display:flex; flex-wrap:wrap; gap:0.65rem; align-items:center;" },
                    btnProx,
                    btnPausa,
                    q.dep ? h("a", { class: "link", href: q.mesa.perfil(q.dep) }, `Ver perfil de ${q.dep.nome}`) : null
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
      h("p", { class: "quiz-meta" }, q.mesa && mesas.length > 1 && !q.semMesa ? `${q.mesa.rotulo}. ${q.cat}` : q.cat),
      q.dep
        ? h(
            "div",
            { style: "display:flex; align-items:center; gap:0.85rem; margin-block-end:0.85rem;" },
            h("span", { class: "foto-jogo" }, imgDeputado(q.dep)),
            h("h2", { class: "quiz-title", style: "margin:0;" }, q.p)
          )
        : h("h2", { class: "quiz-title" }, q.p),
      h("div", { class: "trivia-options" }, botoes),
      feedback
    );
    irParaPergunta(palco);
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
function jogoDueloTrabalho(mesas) {
  if (!mesas.some((x) => x.medidas.some((m) => !m.soTema))) return h("p", { class: "lead-copy" }, "Não encontramos números suficientes na fonte oficial para este jogo. Escolha outro cargo ou período.");
  // Cada rodada sorteia um cargo e período; a pergunta não se repete enquanto houver outra.
  function sortearPerguntas() {
    const usadas = new Set();
    return Array.from({ length: 5 }, () => {
      const comNumeros = mesas.filter((x) => x.medidas.some((m) => !m.soTema));
      const mesa = sortear(comNumeros.length ? comNumeros : mesas);
      const medidas = mesa.medidas.filter((m) => !m.soTema);
      const novas = medidas.filter((m) => !usadas.has(m.quem));
      const m = sortear(novas.length ? novas : medidas);
      usadas.add(m.quem);
      return { ...m, mesa };
    });
  }
  let perguntas = sortearPerguntas();

  let rodada = 0;
  let pontos = 0;
  const raiz = h("div", {});

  function sortearPar(cfg) {
    const elegiveis = cfg.mesa.elenco(700, (d) => d.m[cfg.k] != null);
    for (let tent = 0; tent < 400; tent++) {
      const a = elegiveis[Math.floor(Math.random() * elegiveis.length)];
      const b = elegiveis[Math.floor(Math.random() * elegiveis.length)];
      if (a.id !== b.id && Math.abs(a.m[cfg.k] - b.m[cfg.k]) > cfg.dif) {
        return [a, b];
      }
    }
    return [elegiveis[0], elegiveis[1]];
  }

  function proxima() {
    if (rodada >= perguntas.length) {
      raiz.replaceChildren(
        h("p", { class: "rotulo" }, "Fim do desafio"),
        h("h2", { class: "titulo-lg" }, `Você acertou ${pontos} de ${perguntas.length} rodadas`),
        h("p", { style: "color:var(--ink-soft); margin-block:0.75rem 1.5rem;" }, "Os números vêm da Câmara, do Senado e da Justiça Eleitoral. No perfil de cada um há mais detalhes."),
        h("button", { type: "button", class: "btn-dark", onclick: () => { perguntas = sortearPerguntas(); rodada = 0; pontos = 0; proxima(); } }, "Jogar de novo")
      );
      return;
    }

    const cfg = perguntas[rodada];
    const [a, b] = sortearPar(cfg);
    const va = a.m[cfg.k];
    const vb = b.m[cfg.k];
    const vencedorId = (cfg.menor ? va < vb : va > vb) ? a.id : b.id;

    const feedback = h("div", { style: "margin-block-start:1.5rem;", "aria-live": "polite" });
    const btnA = criarBotaoDuelo(a);
    const btnB = criarBotaoDuelo(b);

    function criarBotaoDuelo(dep) {
      const valSpan = h("span", { class: "rotulo", style: "margin:0; display:none; font-size:0.9rem;" }, cfg.txt(dep));
      const btn = h(
        "button",
        {
          type: "button",
          class: "duel-choice",
          onclick: () => responder(dep.id),
        },
        imgDeputado(dep),
        h("strong", { class: "titulo-md" }, dep.nome),
        h("span", { class: "quiz-meta", style: "margin:0;" }, `${dep.siglaPartido}, ${dep.siglaUf}`),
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
          h("p", { style: "margin:0; font-weight:600;" }, acertou ? "Você acertou!" : "Não foi dessa vez."),
          h(
            "div",
            { style: "display:flex; gap:0.75rem; align-items:center;" },
            h("a", { class: "link", href: cfg.mesa.comparar(a, b) }, "Comparar os dois"),
            h("button", { type: "button", class: "btn-dark btn-sm", onclick: () => { rodada++; proxima(); } }, rodada + 1 < perguntas.length ? "Próxima rodada" : "Ver pontuação")
          )
        )
      );
    }

    raiz.replaceChildren(
      h("p", { class: "quiz-meta" }, `${mesas.length > 1 ? `${cfg.mesa.rotulo}. ` : ""}Rodada ${rodada + 1} de ${perguntas.length}, pontos: ${pontos}`),
      h("h2", { class: "quiz-title" }, `Quem ${cfg.quem}?`),
      h("div", { class: "duel-grid" }, btnA, h("span", { class: "vs-pill" }, "ou"), btnB),
      feedback
    );
    irParaPergunta(raiz);
  }

  proxima();
  return raiz;
}

// --- Jogo 2: Como o Plenário Votou? ---
function jogoComoPlenarioVotou(mesas) {
  // As pautas do teste têm explicação e quase nunca são unânimes: por isso as faixas são outras.
  const FAIXAS_TESTE = [["78% ou mais de votos Sim", 78], ["De 70% a 77% de votos Sim", 70], ["Menos de 70% de votos Sim", 0]];
  const FAIXAS = [["95% ou mais de votos Sim", 95], ["De 75% a 94% de votos Sim", 75], ["Menos de 75% de votos Sim", 0]];
  const doTeste = (mesa) => mesa.temAfinidade && mesa.emTela && temTeste();
  const pctDe = ([sim, nao]) => Math.round((100 * sim) / (sim + nao));
  const faixaDe = (faixas, placar) => faixas.findIndex(([, minimo]) => pctDe(placar) >= minimo);
  let pilhas = []; // por mesa, votações já embaralhadas

  function sortearPautas() {
    const restam = pilhas.map(({ mesa, votacoes }) => {
      if (doTeste(mesa)) return { mesa, fila: embaralhar(votacoes) };
      // Quase tudo passa com folga: alterna as faixas para a resposta não ser sempre a mesma.
      const porFaixa = FAIXAS.map((_, f) => embaralhar(votacoes.filter((v) => faixaDe(FAIXAS, v.placar) === f)));
      const fila = [];
      while (porFaixa.some((l) => l.length) && fila.length < 6) for (const l of embaralhar(porFaixa)) if (l.length) fila.push(l.pop());
      return { mesa, fila };
    });
    const escolhidas = [];
    while (escolhidas.length < 6 && restam.some((r) => r.fila.length)) {
      for (const r of embaralhar(restam)) if (r.fila.length && escolhidas.length < 6) escolhidas.push({ ...r.fila.pop(), mesa: r.mesa });
    }
    return embaralhar(escolhidas);
  }
  let pool = [];
  let i = 0;
  let acertos = 0;
  const raiz = h("div", {});

  function render() {
    if (i >= pool.length) {
      raiz.replaceChildren(
        h("p", { class: "rotulo" }, "Resultado final"),
        h("h2", { class: "titulo-lg" }, `Você acertou ${acertos} de ${pool.length} resultados do Plenário`),
        h("p", { style: "color:var(--ink-soft); margin-block:0.75rem 1.5rem;" }, mesas.some(doTeste) ? "Quer descobrir quais deputados votam como você?" : "Os placares vêm dos registros oficiais do Plenário."),
        h(
          "div",
          { style: "display:flex; gap:0.75rem; flex-wrap:wrap;" },
          mesas.some(doTeste) && h("a", { class: "btn-dark", href: "#/afinidade?nivel=medio" }, "Fazer o teste de afinidade"),
          h("button", { type: "button", class: mesas.some(doTeste) ? "btn-outline" : "btn-dark", onclick: () => { pool = sortearPautas(); i = 0; acertos = 0; render(); } }, "Jogar outra vez")
        )
      );
      return;
    }

    const p = pool[i];
    const [sim, nao] = p.placar;
    const pctSim = pctDe(p.placar);
    const opcoes = doTeste(p.mesa) ? FAIXAS_TESTE : FAIXAS;
    const correta = faixaDe(opcoes, p.placar);

    const areaResp = h("div", { "aria-live": "polite" });
    function escolher(escolhida) {
      const ok = escolhida === correta;
      // Só a primeira resposta vale.
      botoes.forEach((b, k) => {
        b.disabled = true;
        if (k === correta) b.classList.add("is-right");
        else if (k === escolhida) b.classList.add("is-wrong");
      });
      if (ok) acertos++;
      areaResp.replaceChildren(
        h(
          "div",
          { class: "jogo-retorno" },
          h("p", { style: "margin:0 0 0.5rem; font-weight:600;" }, ok ? "Você acertou!" : "Não foi dessa vez."),
          h("p", { style: "margin:0 0 0.75rem; color:var(--ink-soft);" }, `O placar foi de ${fmtInt(sim)} votos Sim (${pctSim}%) e ${fmtInt(nao)} votos Não. ${p.gov ? `O governo orientou o voto ${p.gov}.` : "Não há registro de pedido do governo."}`),
          h("button", { type: "button", class: "btn-dark btn-sm", onclick: () => { i++; render(); } }, i + 1 < pool.length ? "Próxima pauta" : "Ver meu resultado")
        )
      );
    }

    const botoes = opcoes.map(([txt], k) => h("button", { type: "button", class: "trivia-opt", onclick: () => escolher(k) }, txt));

    raiz.replaceChildren(
      h("p", { class: "quiz-meta" }, `${p.mesa.casa}, votação ${i + 1} de ${pool.length}: ${p.cod}, em ${fmtData(p.data)}`),
      h("h2", { class: "quiz-title" }, p.titulo),
      ...(doTeste(p.mesa) ? [h("p", { class: "quiz-desc" }, p.resumo), renderBlocoEducativoPauta(p, { aberto: false })] : []),
      h("p", { class: "rotulo" }, "Qual foi a parcela de votos Sim nesta votação?"),
      h(
        "div",
        { style: "display:grid; gap:0.65rem;" },
        botoes
      ),
      areaResp
    );
    irParaPergunta(raiz);
  }

  raiz.append(h("p", { class: "quiz-meta" }, "Carregando votações…"));
  Promise.all(mesas.map(async (mesa) => ({ mesa, votacoes: doTeste(mesa) ? afinidade.pautas : await mesa.votacoes() }))).then((lidas) => {
    pilhas = lidas.filter((x) => x.votacoes.length);
    pool = sortearPautas();
    if (pool.length) render();
    else raiz.replaceChildren(h("p", {}, "Não há votações com placar para esta escolha. Tente outro cargo ou outro período."));
  });
  return raiz;
}

// --- Jogo 3: Escolha às Cegas ---
function jogoEscolhaAsCegas(mesas) {
  mesas = mesas.filter((x) => x.medidas.filter((m) => !m.soTema).length && x.lista.length > 2);
  if (!mesas.length) return h("p", { class: "lead-copy" }, "Não encontramos números suficientes na fonte oficial para este jogo. Escolha outro cargo ou período.");
  const raiz = h("div", {});

  function novaRodada() {
    // Perfis com os mesmos números não dão escolha: sorteia de novo e, se não houver três diferentes, troca de cargo ou período.
    let mesa;
    let candidatos;
    for (const x of embaralhar(mesas)) {
      const elegiveis = x.elenco(900, (d) => x.medidas.some((m) => !m.soTema && d.m[m.k] != null));
      for (let i = 0; i < 60 && !candidatos && elegiveis.length > 2; i++) {
        const tres = [...new Set([sortear(elegiveis), sortear(elegiveis), sortear(elegiveis)])];
        const visiveis = x.medidas.filter((m) => !m.soTema && tres.every((d) => d.m[m.k] != null));
        if (new Set(tres.map((d) => visiveis.map((m) => m.txt(d)).join())).size === 3) candidatos = tres;
      }
      if (candidatos) { mesa = x; break; }
    }
    if (!candidatos) return raiz.replaceChildren(h("p", { class: "lead-copy" }, "Não encontramos números suficientes na fonte oficial para este jogo. Escolha outro cargo ou período."));

    const revelacao = h("div", { style: "margin-block-start:1.5rem;" });

    // Sorteia 5 medidas diferentes a cada rodada.
    const metricasCegas = embaralhar(mesa.medidas.filter((m) => !m.soTema && candidatos.every((d) => d.m[m.k] != null))).slice(0, 5);

    const cards = candidatos.map((d, idx) => {
      const letra = ["A", "B", "C"][idx];
      const box = h(
        "div",
        { class: "editorial-box", style: "padding:1.35rem; background:var(--bg-suave);" },
        h(
          "div",
          {},
          h("h3", { class: "titulo-md" }, `Perfil ${letra}`),
          h(
            "ul",
            { style: "list-style:none; padding:0; margin:0.75rem 0 0; display:grid; gap:0.5rem; font-size:0.9rem;" },
            ...metricasCegas.map((m) => h("li", {}, `${m.rot}: `, h("strong", {}, m.txt(d))))
          )
        ),
        h(
          "button",
          {
            type: "button",
            class: "btn-dark btn-sm",
            onclick: () => revelar(d, letra),
          },
          `Escolher o perfil ${letra}`
        )
      );
      return box;
    });

    function revelar(escolhido, letra) {
      for (const b of cards.flatMap((c) => [...c.querySelectorAll("button")])) b.disabled = true;
      revelacao.replaceChildren(
        h(
          "div",
          { class: "jogo-retorno" },
          h("h2", { class: "titulo-md", tabindex: "-1", style: "margin-block-end:1rem;" }, `Você escolheu o perfil\u00a0${letra}: ${escolhido.nome} (${escolhido.siglaPartido}-${escolhido.siglaUf})`),
          h(
            "div",
            { style: "display:grid; grid-template-columns:repeat(auto-fit, minmax(200px, 1fr)); gap:1rem;" },
            candidatos.map((c, j) =>
              h(
                "a",
                {
                  href: mesa.perfil(c),
                  style: "display:flex; align-items:center; gap:0.75rem; background:var(--bg); padding:0.65rem; border:1px solid var(--line); border-radius:var(--raio);",
                },
                h("span", { class: "foto-jogo" }, imgDeputado(c)),
                h(
                  "div",
                  {},
                  h("span", { class: "quiz-meta", style: "margin:0;" }, `Perfil ${["A", "B", "C"][j]}`),
                  h("strong", { style: "display:block;" }, c.nome),
                  h("span", { style: "font-size:0.8125rem; color:var(--ink-soft);" }, `${c.siglaPartido}, ${c.siglaUf}`)
                )
              )
            )
          ),
          h(
            "div",
            { style: "margin-block-start:1.25rem;" },
            h("button", { type: "button", class: "btn-dark btn-sm", onclick: novaRodada }, "Sortear outros três perfis")
          )
        )
      );
      irParaPergunta(revelacao, true);
    }

    raiz.replaceChildren(
      h("p", { class: "quiz-meta" }, mesa.rotulo),
      h("h2", { class: "quiz-title" }, "Olhando só os números, qual destes três você escolheria?"),
      h("div", { style: "display:grid; grid-template-columns:repeat(auto-fit, minmax(190px, 1fr)); gap:1rem; margin-block-start:1.25rem;" }, cards),
      revelacao
    );
    irParaPergunta(raiz);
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
  const relatorias = await getJSON("data/relatorias.json").catch(() => null);
  const senado = await getJSON("data/senado/meta.json").catch(() => null);
  const base = await lerTotais();
  let n = 0;
  const titulo = (texto) => h("h2", {}, `${++n}. ${texto}`);
  return h(
    "div",
    { class: "container section-pad" },
    h(
      "div",
      { class: "prose" },
      h("h1", { class: "titulo-lg" }, "De onde vêm os números"),
      h(
        "p",
        {},
        `Tudo aqui é coletado automaticamente de fontes oficiais: ${atual ? "a Câmara dos Deputados (votos, presença, propostas e gastos), o Senado Federal (senadores), o Portal da Transparência (emendas), o Tesouro Nacional (contas do governo federal, de estados e de prefeituras), o Ministério da Saúde, o Inep, o IBGE, o Inpe e o Ministério do Trabalho (o que mudou em cada lugar), a Assembleia de Minas Gerais e a Câmara Municipal de São Paulo (projetos e leis) e o Tribunal Superior Eleitoral (eleição, campanha e bens)" : "a Câmara dos Deputados, o Senado Federal e o Tribunal Superior Eleitoral (eleições)"}. ${base ? `A base tem ${fmtInt(base.pessoas)} políticos, de presidente a vereador, ${fmtInt(base.votacoes.deputado + base.votacoes.senador)} votações da Câmara e do Senado desde ${base.votacoes_desde} e ${fmtInt(base.eleicoes)} eleições desde ${base.eleicoes_desde}. ` : ""}Os números desta página cobrem o mandato ${periodo()}, que começou em fevereiro de ${anoInicio()}. A Câmara chama esse período de quatro anos de ${legislatura()}ª Legislatura.`
      ),
      titulo("Por que não damos nota"),
      h(
        "p",
        {},
        "Políticos trabalham de jeitos diferentes: uns escrevem projetos, outros fiscalizam o governo, negociam acordos ou cuidam da sua região. Nenhuma nota única mostraria isso. Por isso cada número aparece ao lado do “comum”."
      ),
      h("p", {}, h("strong", {}, "O que é “o comum”: "), `colocamos em fila todos os que têm o mesmo cargo, com pelo menos ${rotuloMinimo()} nele, do menor para o maior número. O comum é o de quem está no meio da fila: metade tem mais, metade tem menos. Os estatísticos chamam de mediana.`),
      titulo("O que cada número dos deputados quer dizer"),
      h("ul", {}, METRICAS.filter((m) => medianas[m.k] != null).map((m) => h("li", {}, h("strong", {}, `${m.rot}: `), m.dica))),
      ...(temTeste() ? [
        titulo("Como funciona o teste de afinidade"),
        h(
          "p",
          {},
          `Escolhemos ${afinidade.pautas.length} votações do Plenário com muita participação e em que os partidos discordaram de verdade. Você pode responder 5, 12 ou todas. A afinidade é a parte dos votos iguais (Sim com Sim, Não com Não) nas votações em que você e o deputado se posicionaram.` + notaPautas()
        ),
        h(
          "p",
          {},
          "Na bússola, cada votação conta em um de dois eixos: economia (mais Estado e impostos, ou mais mercado e menos impostos) e costumes e instituições (posições progressistas ou conservadoras). A conta é feita no seu aparelho: suas respostas não são enviadas a ninguém."
        )
      ] : []),
      titulo("O que os números não mostram"),
      h(
        "ul",
        {},
        h("li", {}, "Só entram votações em que o voto de cada um fica registrado (as “nominais”). Muita coisa é aprovada sem esse registro, por acordo, e não aparece aqui."),
        semHistorico() ? h("li", {}, "A Câmara não publica quando cada deputado deste mandato entrou, saiu ou tirou licença. Sem isso não calculamos porcentagens de presença nem de participação, e a lista inclui os suplentes que passaram pelo cargo.") : h("li", {}, "Períodos de licença registrados no histórico da Câmara são descontados. Ausência pontual, justificada ou não (atestado, missão oficial), continua contando nas porcentagens de presença e de participação em votações."),
        ...(presenca?.legislatura === legislatura() ? [
          h("li", {}, "No perfil, os dias de presença, falta justificada e falta sem justificativa no Plenário vêm da página de cada deputado no site da Câmara, que decide quais justificativas aceita. Lá a conta é por dia, não por sessão, e por ano completo de calendário: os números podem diferir um pouco da porcentagem de presença, e o primeiro ano pode incluir dias de janeiro, ainda do mandato anterior."),
        ] : [
          h("li", {}, "Para este mandato, não temos as faltas justificadas separadas das não justificadas."),
        ]),
        medianas.cota_teto_pct != null && h("li", {}, "O limite mensal da Cota Parlamentar varia de estado para estado, conforme o custo das passagens aéreas até Brasília. Por isso comparamos quanto cada um usou do limite do próprio estado, contando só os dias em exercício (anexo do Ato da Mesa 43/2009 e, desde março de 2026, o reajuste do Ato 244/2026). O limite não inclui o adicional de líderes e presidentes de comissão nem as passagens reembolsadas à parte: por isso alguns passam de 100%."),
        h("li", {}, "Alguns deputados aparecem mais por escolha nossa: os cartões da página inicial, o exemplo do comparador e os jogos usam uma lista de 30 nomes conhecidos no país, de partidos diferentes. Estar na lista não é elogio nem crítica, e ela não muda nenhum número nem a ordem dos rankings. Na página inicial só entra quem está no cargo (num mandato encerrado, quem estava no fim dele ou, sem essa data, quem passou pelo cargo); quando alguém sai, entra o próximo da lista. Os senadores da página inicial são sorteados."),
        h("li", {}, "Uma lei pode ter muitos autores. Separamos quem assina primeiro de quem assinou junto."),
        relatorias && h("li", {}, "O relator analisa uma proposta de outra pessoa e escreve o texto que vai a voto. A Câmara publica só o relator mais recente de cada proposta: quem relatou antes e passou adiante não aparece. Contamos as propostas numeradas neste mandato, e quantidade não mede qualidade.")
      ),
      ...(custo ? [
        titulo("Quanto custa cada deputado"),
        h(
          "p",
          {},
          `Somamos o salário bruto, a média mensal da verba de gabinete (que paga a equipe) e a média mensal da cota, contando o tempo em exercício. O salário e a verba vêm da página de cada deputado no site da Câmara (camara.leg.br), com pagamentos publicados até ${custo.ate}. Ficam de fora 13º, auxílio-moradia (menos o complemento pago pela cota), apartamento funcional, plano de saúde e viagens oficiais: o custo real é maior. Para alguns deputados, quase todos com pouco tempo no cargo, a Câmara publica a verba zerada: aí mostramos só a cota.`
        ),
      ] : []),
      ...(atual ? [
        titulo("Emendas ao orçamento"),
        h(
          "p",
          {},
          "O destino das emendas vem do Portal da Transparência do governo federal (portaldatransparencia.gov.br). Somamos o que já foi pago das emendas individuais dos orçamentos deste mandato, a partir do segundo ano: o primeiro foi emendado por quem estava no Congresso antes. Vale para deputados e senadores. A cidade é a de quem recebeu o dinheiro, que nem sempre é onde ele foi usado. Quando um deputado ou senador assume emendas de um ex-parlamentar, elas entram no total dele, e o perfil mostra quanto é. A área (saúde, educação e outras) é a que o governo registra para cada emenda; a “emenda Pix” não tem área definida."
        ),
        titulo("Telefone, e-mail e redes dos gabinetes"),
        h("p", {}, "Vêm do cadastro da Câmara e do Senado e aparecem só para quem está no cargo. As redes são as que o próprio gabinete informou."),
        titulo("Eleição, campanha e bens"),
        h(
          "p",
          {},
          "Resultado, votos, receitas de campanha e bens declarados vêm dos arquivos abertos do Tribunal Superior Eleitoral (dadosabertos.tse.jus.br). Os bens são informados pela própria pessoa e comparados sem correção pela inflação; um aumento não indica irregularidade. Os dados podem mudar enquanto a Justiça Eleitoral julga candidaturas e contas."
        ),
      ] : []),
      ...(senado ? [
        titulo("Os números do Senado"),
        h("p", {}, `Vêm dos dados abertos do Senado Federal e cobrem as votações do Plenário desde fevereiro de ${anoInicio()}, mesmo quando o senador já estava no cargo antes. O mandato de senador dura oito anos.`),
        h(
          "ul",
          {},
          h("li", {}, `Das ${fmtInt(senado.votacoes)} votações, ${fmtInt(senado.votacoes - senado.abertas)} foram secretas, quase sempre para aprovar nomes indicados a cargos públicos. Nelas só dá para saber quem votou, não o voto.`),
          h("li", {}, "“Votações em que votou” inclui as secretas. Licenças e as votações em que a pessoa presidia a sessão saem da conta. Quem estava presente e não votou, ou estava em atividade do Senado fora do Plenário, continua na conta; o perfil mostra cada caso separado."),
          h("li", {}, "“Votou com o governo” usa só votações abertas em que o líder do governo pediu Sim ou Não. Aparece a partir de 20 votos."),
          h("li", {}, "As relatorias incluem as das comissões, com a data em que a pessoa foi escolhida. Por isso o número é bem maior que o da Câmara, e os dois não devem ser comparados."),
          h("li", {}, "Os suplentes, quem substituiu quem e o motivo da saída vêm da lista de mandatos do Senado. Para os deputados, vêm do histórico da Câmara, que não informa qual deputado cada suplente substituiu."),
          h("li", {}, "A cota do Senado tem regras e limites próprios. Salário e equipe ainda não entram.")
        ),
      ] : []),
      titulo("Presidente, governadores, deputados estaduais, prefeitos e vereadores"),
      h("p", {}, "Destes cargos o site mostra a eleição, os bens declarados e, da eleição de 2018 em diante, de onde veio o dinheiro da campanha, dos arquivos abertos do Tribunal Superior Eleitoral. Dos presidentes, mostra também o que fizeram no cargo. Dos governadores e prefeitos, as contas do governo e o que mudou no lugar em cada mandato. Cada lista tem quem venceu a eleição, e não quem está no cargo hoje: o TSE não informa quem saiu depois. O que os deputados estaduais e vereadores fazem fica em sites separados de cada estado e cidade: por enquanto entram os projetos e as leis dos deputados de Minas Gerais e dos vereadores da cidade de São Paulo."),
      h("p", {}, "O que cada presidente fez vem do Senado (medidas provisórias e vetos) e da Câmara (projetos do Poder Executivo)."),
      h("ul", {},
        h("li", {}, "Cada ato conta para quem estava no cargo quando ele foi assinado. O que chegou ao Congresso no começo de um mandato, com mensagem do ano anterior, é de quem saiu."),
        h("li", {}, "Michel Temer não venceu eleição para presidente, por isso não está na lista. O que o governo dele fez, de maio de 2016 a 2018, não conta para ninguém."),
        h("li", {}, "A parte das medidas provisórias aprovadas não conta as que ainda estão em análise. A parte dos vetos derrubados só conta os que o Congresso já decidiu, e inclui os que caíram em parte."),
        h("li", {}, "Um projeto do governo que entrou em outro projeto, e virou lei por ele, não aparece como lei."),
        h("li", {}, "A economia vem das séries do Banco Central, com dados do IBGE: inflação (IPCA), PIB, desemprego e dívida bruta do governo. Fica separada porque não depende só do presidente.")),
      h("p", {}, "As contas dos estados (desde 2015) e das prefeituras (desde 2017) vêm do Siconfi, o sistema do Tesouro Nacional em que cada governo declara o que gastou."),
      h("ul", {},
        h("li", {}, "Usamos a despesa liquidada: o serviço foi prestado ou o produto foi entregue. Fica de fora o que um órgão paga a outro do mesmo governo."),
        h("li", {}, "O valor de cada ano é dividido pela população que o Tesouro usa e corrigido pela inflação (IPCA). O site mostra a média dos anos do mandato."),
        h("li", {}, "As contas são do governo inteiro. Se quem venceu a eleição saiu antes do fim, os anos de quem ficou no lugar também entram."),
        h("li", {}, "Quando a soma das áreas não bate com o total declarado, o ano fica de fora e a tela avisa."),
        h("li", {}, "O Tesouro responde um lugar e um ano por vez. Por isso as cidades entram aos poucos, das maiores para as menores, e a tela avisa quando ainda falta algum ano.")),
      h("p", {}, "O que mudou em cada lugar compara o antes e o depois da posse. Não é nota de quem governou: outros governos, a pandemia e o que já vinha de antes também pesam."),
      h("ul", {},
        h("li", {}, "Mortes de bebês, homicídios, nascimentos e população vêm do Ministério da Saúde. Somamos os quatro anos antes da posse e os do mandato, porque um ano só oscila demais. Cada caso conta no lugar em que a pessoa morava."),
        h("li", {}, "O Ideb, do Inep, junta as notas das provas com a aprovação dos alunos e sai a cada dois anos."),
        h("li", {}, "Água, esgoto e desemprego vêm do IBGE, só para os estados e o país. Desmatamento na Amazônia vem do Inpe, medido de agosto a julho."),
        h("li", {}, "Vagas com carteira por cidade vêm do Ministério do Trabalho, pelo Ipea: contratações menos demissões por mil moradores, só em anos completos, desde 2021."),
        h("li", {}, "O gasto do governo federal por área vem do Tesouro Nacional, desde 2015, corrigido pela inflação. Só entram anos inteiros no cargo."),
        h("li", {}, "Vacinação ficou de fora porque o Ministério da Saúde mudou o jeito de contar em 2023, e água e esgoto por cidade porque a pesquisa foi trocada no mesmo ano: o antes e o depois não se comparam.")),
      h("p", {}, "Projetos e leis dos deputados de Minas Gerais (desde a eleição de 2014) e dos vereadores de São Paulo (desde a de 2016) vêm das próprias casas. Ligamos pelo nome e, quando ele não basta, o perfil avisa. Contam os projetos apresentados no mandato, com todos os autores, e só se comparam pessoas da mesma casa. Separamos as leis que dão nome a lugares, criam datas ou reconhecem entidades por palavras do resumo oficial: pode haver engano."),
      h("p", {}, "A mesma pessoa em cargos diferentes é ligada pelo cadastro da Justiça Eleitoral, nunca só pelo nome."),
      base && h("p", {}, `Os ${fmtInt(base.pessoas)} políticos da base são contados uma vez cada, mesmo com vários cargos e mandatos. Entram os deputados federais e senadores que passaram pelo cargo desde ${base.votacoes_desde}, inclusive suplentes, e quem venceu as eleições para os outros cargos cujo mandato já começou. Alguém que venceu e não assumiu pode estar na conta, porque o TSE não informa. Quando a fonte não permite ligar dois registros, a mesma pessoa pode contar mais de uma vez.`),
      titulo("Dados antigos: o que encontramos e o que falta"),
      h("ul", {},
        h("li", {}, h("strong", {}, "Votações da Câmara antes de 2003: "), "os dados abertos quase não têm. Buscamos no serviço antigo de votações, também da Câmara (camara.leg.br/SitCamaraWS), que guarda o voto de cada deputado desde 1991. Ele quase nunca diz se a proposta passou nem o que o governo pediu: mostramos o placar e deixamos o resto sem resposta. Podem existir votações que a Câmara não publicou."),
        h("li", {}, h("strong", {}, "Presença e datas na Câmara antes de 2003: "), "não encontramos publicação confiável de quem entrou, saiu ou faltou."),
        h("li", {}, h("strong", {}, "Senado nos anos 1990: "), "há votações e projetos, mas o registro de faltas é incompleto, e em parte dos casos não há relatores, partido nem datas."),
        h("li", {}, h("strong", {}, "Gastos com a cota: "), "a Câmara e o Senado só publicam a partir de 2008."),
        h("li", {}, h("strong", {}, "Eleições: "), "o Tribunal Superior Eleitoral publica os eleitos desde 1994. Os arquivos de 1990 e 1992 não estão disponíveis."),
        h("li", {}, h("strong", {}, "Bens declarados: "), "só existem publicados de 2006 em diante. Antes disso não encontramos fonte pública e confiável."),
        h("li", {}, h("strong", {}, "Vices: "), "vêm do Tribunal Superior Eleitoral. A exceção é a eleição presidencial de 1994, em que o tribunal lista dois nomes: usamos a biografia oficial da Presidência da República, que confirma Marco Maciel."),
        h("li", {}, h("strong", {}, "Fotos: "), "vêm da Câmara, do Senado e, de 2006 em diante, do Tribunal Superior Eleitoral. Para eleições mais antigas, usamos a foto de uma eleição posterior da mesma pessoa ou da Wikimedia Commons. O tribunal publicou em preto e branco as fotos até 2016 e parte das de 2018: quando há uma colorida da mesma pessoa em outra fonte oficial ou na Wikimedia Commons, usamos essa. O perfil diz de onde veio cada foto."))
    )
  );
}

// ============================================================================
// ROTEADOR SPA
// ============================================================================
// O alvo do link é a própria página: seguir o "#app" trocaria de tela.
document.querySelector(".skip-link")?.addEventListener("click", (e) => {
  e.preventDefault();
  $app.focus();
  $app.scrollIntoView();
});

let rotaAtual = 0; // descarta a página que termina de carregar depois de outra navegação

async function rotear() {
  const rota = ++rotaAtual;
  const hashLimpo = telaAgora().slice(1);
  const [caminho, query = ""] = hashLimpo.split("?");
  const partes = caminho.split("/").filter(Boolean);
  const params = new URLSearchParams(query);

  const rotaRaiz = partes[0] || "home";
  const mapaNav = {
    home: "home",
    pautas: "pautas",
    proposta: "pautas",
    politicos: "politicos",
    estado: "politicos",
    deputados: "politicos",
    deputado: "politicos",
    senadores: "politicos",
    senador: "politicos",
    eleito: "politicos",
    comparar: "comparar",
    afinidade: "afinidade",
    jogos: "jogos",
    metodologia: "metodologia",
  };
  const navAtiva = mapaNav[rotaRaiz] || (cargoPorRota(rotaRaiz) || cargoPorRotaAntiga(rotaRaiz) ? "politicos" : "home");

  document.querySelectorAll("[data-nav]").forEach((a) => {
    if (a.dataset.nav === navAtiva) a.setAttribute("aria-current", "page");
    else a.removeAttribute("aria-current");
  });

  barraNaRota(partes[0]);
  $app.setAttribute("aria-busy", "true"); // a linha dourada no topo aparece se demorar
  try {
    let view;
    if (partes[0] === "pautas") view = await paginaPautas();
    else if (partes[0] === "proposta" && partes[1]) view = await paginaProposta(partes[1]);
    else if (partes[0] === "politicos") view = await paginaPoliticos(params);
    else if (partes[0] === "estado" && partes[1]) view = await paginaEstado(partes[1]);
    else if (partes[0] === "eleito" && partes[4]) view = await carregarBase().then(() => paginaEleito(...partes.slice(1, 5)));
    // Endereços antigos, já espalhados em links: a mesma lista, com o cargo escolhido.
    else if (cargoPorRotaAntiga(partes[0])) {
      params.set("cargo", cargoPorRotaAntiga(partes[0]));
      view = await paginaPoliticos(params);
    }
    else if (cargoPorRota(partes[0]) && partes[1]) {
      const c = cargoPorRota(partes[0]);
      view = c === cargoPadrao() ? await paginaDeputado(partes[1], c) : await carregarBase().then(() => paginaSenador(partes[1]));
    }
    else if (partes[0] === "comparar") view = await paginaComparar(params);
    else if (partes[0] === "afinidade") view = await paginaAfinidade(params);
    else if (partes[0] === "jogos") view = await paginaJogos(params);
    else if (partes[0] === "metodologia") view = await paginaMetodologia();
    else view = await paginaHome();

    if (rota !== rotaAtual) return;
    $app.removeAttribute("aria-busy");
    const h1 = view.querySelector("h1");
    const temAncora = !hashLimpo.startsWith("/");
    await trocarPagina(() => {
      $app.replaceChildren(view);
      if (temAncora) return;
      document.documentElement.style.scrollBehavior = "auto";
      window.scrollTo(0, 0);
    });
    if (rota !== rotaAtual) return;
    document.title =
      mapaNav[rotaRaiz] && partes[0] && h1 ? `${textoCorrido(h1)} | Quadro Político` : "Quadro Político: o que fazem os seus políticos";

    // Se houver âncora de seção interna na home (ex: #destaque)
    if (!hashLimpo.startsWith("/")) {
      const alvo = document.getElementById(hashLimpo);
      if (alvo) {
        alvo.scrollIntoView({ behavior: "smooth" });
        return;
      }
    }
    document.documentElement.style.scrollBehavior = "auto";
    window.scrollTo(0, 0);
    if (params.get("aba") === "emendas") document.getElementById("emendas")?.scrollIntoView();
    // Leitor de tela e teclado começam pela página nova, não pelo menu.
    if (rota > 1 && h1) {
      h1.tabIndex = -1;
      h1.focus({ preventScroll: true });
    }
    requestAnimationFrame(() => {
      document.documentElement.style.scrollBehavior = "";
    });
  } catch (err) {
    if (rota !== rotaAtual) return;
    $app.removeAttribute("aria-busy");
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

ligarMovimento($app);
window.addEventListener("rota", rotear);
rotear();
