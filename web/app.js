// ============================================================================
// Quadro Político — Aplicativo Editorial Completo (Câmara · Legislatura 57)
// ============================================================================

const $app = document.getElementById("app");
const cache = new Map();

function getJSON(url) {
  if (!cache.has(url)) {
    cache.set(
      url,
      fetch(url).then((r) => {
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
  { k: "projetos_peso_por_ano", rot: "Projetos de peso por ano", dica: "Projetos normalizados pelo período de atividade do parlamentar.", fmt: fmtDec },
  { k: "leis", rot: "Proposições que viraram lei", dica: "Autoria ou coautoria em proposições legislativas transformadas em norma jurídica.", fmt: fmtInt },
  { k: "participacao_votos", rot: "Participação em votações nominais", dica: "% das votações nominais do Plenário em que registrou voto durante seu período ativo.", fmt: fmtPct, pct: true },
  { k: "presenca_plenario", rot: "Presença em sessões do Plenário", dica: "% das sessões deliberativas com presença registrada durante o período ativo.", fmt: fmtPct, pct: true },
  { k: "alinhamento_governo", rot: "Alinhamento com o Governo", dica: "% de votos Sim/Não iguais à orientação da liderança do Governo (mede posição, não qualidade).", fmt: fmtPct, pct: true },
  { k: "alinhamento_partido", rot: "Alinhamento com o partido", dica: "% de votos iguais à orientação da própria bancada partidária.", fmt: fmtPct, pct: true },
  { k: "cota_mensal", rot: "Cota parlamentar média mensal", dica: "Despesa líquida mensal com a CEAP. O teto varia conforme o estado de origem.", fmt: fmtBRL },
  { k: "cota_total", rot: "Cota parlamentar acumulada", dica: "Total líquido utilizado da cota parlamentar desde fev/2023.", fmt: fmtBRL },
  { k: "presencas_comissoes_outros", rot: "Presenças em comissões e eventos", dica: "Reuniões deliberativas de comissões, audiências públicas e outros eventos.", fmt: fmtInt },
];

const RANKINGS = {
  leis: {
    aba: "Leis aprovadas",
    titulo: "Quem mais aprovou leis?",
    sub: "Autoria ou coautoria de proposições legislativas que viraram norma jurídica.",
    chave: "leis",
    desc: true,
    val: (d) => fmtInt(d.m.leis),
    unid: (d) => (d.m.leis === 1 ? "lei" : "leis"),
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
    sub: "Menor taxa de registro em votações nominais do Plenário (entre deputados com ao menos 1 ano ativo).",
    chave: "participacao_votos",
    desc: false,
    val: (d) => fmtPct(d.m.participacao_votos),
    unid: () => "presença",
  },
  gastos: {
    aba: "Gastos da cota",
    titulo: "Quem mais utilizou a cota por mês?",
    sub: "Média mensal líquida da Cota para o Exercício da Atividade Parlamentar (tetos variam por UF).",
    chave: "cota_mensal",
    desc: true,
    val: (d) => fmtBRL(d.m.cota_mensal),
    unid: () => "/mês",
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
// IDs usados para priorizar nomes conhecidos em jogos e vitrines.
const DEPUTADOS_DESTAQUE = new Set([
  209787, // Nikolas Ferreira (PL-MG)
  220645, // Erika Hilton (PSOL-SP)
  160541, // Arthur Lira (PP-AL)
  160674, // Hugo Motta (REPUBLICANOS-PB)
  92346,  // Eduardo Bolsonaro (PL-SP)
  107283, // Gleisi Hoffmann (PT-PR)
  204534, // Tabata Amaral (PSB-SP)
  204507, // Carla Zambelli (PL-SP)
  204376, // Bia Kicis (PL-DF)
  160601, // Pr. Marco Feliciano (PL-SP)
  204536, // Kim Kataguiri (UNIÃO-SP)
  160976, // Tiririca (PL-SP)
  74646,  // Aécio Neves (PSDB-MG)
  178975, // Baleia Rossi (MDB-SP)
  220637, // Marina Silva (REDE-SP)
  220598, // Tarcísio Motta (PSOL-RJ)
  220564, // Yandra Moura (UNIÃO-SE)
  204376, // Bia Kicis já incluída
  220526, // Gilvan da Federal (PL-ES)
  225386, // Renan Ferreirinha (PSD-RJ)
]);

// ---------- Estado Base ----------
let indice, ativos, medianas, meta, afinidade, porId;

async function carregarBase() {
  if (!indice) {
    [indice, medianas, meta, afinidade] = await Promise.all([
      getJSON("data/deputados.json"),
      getJSON("data/medianas.json"),
      getJSON("data/meta.json"),
      getJSON("data/afinidade.json"),
    ]);
    ativos = indice.filter((d) => d.m.dias >= 365);
    porId = new Map(indice.map((d) => [d.id, d]));
    const elMeta = document.getElementById("rodape-meta");
    if (elMeta) {
      elMeta.textContent = `Legislatura ${meta.legislatura} (2023–2027) · ${indice.length} parlamentares com exercício · atualizado em ${fmtData(meta.gerado_em)}.`;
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
      h("div", {}, h("strong", {}, fmtInt(d.m.leis)), h("span", {}, d.m.leis === 1 ? "lei" : "leis"))
    )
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
          `Calculado contra todos os ${indice.length} deputados da Legislatura 57 nas pautas que você respondeu.`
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
    h("p", { class: "mono-kicker" }, "Câmara dos Deputados · Legislatura 57 · 2023–2027"),
    h("h1", { class: "serif-xl" }, "Conheça o que", h("br"), "seu deputado", h("br"), h("em", {}, "de fato"), " fez."),
    h("p", { class: "lead-copy" }, "Projetos, votações, presença e gastos, direto dos registros oficiais.", h("br"), "Sem opinião, sem ruído de rede social."),
    formBusca,
    h(
      "div",
      { class: "hero-explore" },
      h("span", {}, "Ou explore:"),
      h("a", { class: "link-green", href: "#destaque" }, "Rankings →"),
      h("a", { class: "link-green", href: "#/comparar" }, "Comparar dois deputados →"),
      h("a", { class: "link-green", href: "#/afinidade" }, "Teste de afinidade →"),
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
        ["1.147", "votações nominais de Plenário"],
        ["25", "pautas-chave no teste de afinidade"],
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
          "Números são fatos com contexto, não notas. Licenças, missões e suplências podem influenciar cada indicador. ",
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
  const quizHome = criarQuizWidget({ nivelInicial: "rapido", compacto: true });
  const secAfinidade = h(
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
            miniRow("Cota mensal média", depA.m.cota_mensal, depB.m.cota_mensal, medianas.cota_mensal, fmtBRL)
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
            h("li", {}, h("strong", { style: "color:#fff;" }, "Duelo de Trabalho: "), "quem aprovou mais leis, esteve mais presente ou gastou menos da cota?"),
            h("li", {}, h("strong", { style: "color:#fff;" }, "Como o Plenário votou? "), "tente acertar se pautas polêmicas foram aprovadas ou rejeitadas."),
            h("li", {}, h("strong", { style: "color:#fff;" }, "Perfil às Cegas: "), "escolha um currículo real sem ver nome nem partido e descubra quem é.")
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
        (!so1ano || d.m.dias >= 365) &&
        (!q || norm(d.nome).includes(q)) &&
        (!uf || d.siglaUf === uf) &&
        (!pt || d.siglaPartido === pt)
    );

    if (ord !== "nome") {
      const asc = ord === "participacao_votos" && params.get("dir") === "asc";
      lista = lista.slice().sort((a, b) => {
        const va = a.m[ord] ?? -Infinity;
        const vb = b.m[ord] ?? -Infinity;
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
    h("p", { class: "mono-kicker" }, "Diretório completo · Legislatura 57"),
    h("h1", { class: "serif-lg" }, "Deputados federais"),
    h("p", { class: "lead-copy" }, "Filtre por estado ou partido e ordene por qualquer indicador objetivo de produção, presença ou uso da cota parlamentar."),
    h(
      "div",
      { class: "filter-bar" },
      h("label", { class: "filter-field" }, h("span", {}, "Buscar nome"), inpNome),
      h("label", { class: "filter-field" }, h("span", {}, "Estado (UF)"), selUf),
      h("label", { class: "filter-field" }, h("span", {}, "Partido"), selPart),
      h("label", { class: "filter-field" }, h("span", {}, "Ordenar por"), selOrd),
      h("label", { class: "filter-check" }, chkAtivos, "Apenas com ≥ 1 ano de atividade")
    ),
    statusTxt,
    grade,
    maisWrap
  );
}

// ============================================================================
// PÁGINA 3: PERFIL DO DEPUTADO (#/deputado/:id)
// ============================================================================
async function paginaDeputado(id) {
  await carregarBase();
  const [d, vots] = await Promise.all([getJSON(`data/deputados/${id}.json`), getJSON("data/votacoes.json")]);

  const fraseResumo = [
    `Registrou presença em ${fmtPct(d.m.presenca_plenario)} das sessões deliberativas`,
    `participou de ${fmtPct(d.m.participacao_votos)} das votações nominais`,
    `apresentou ${fmtInt(d.m.projetos_peso)} projetos de peso (${fmtInt(d.m.leis)} ${d.m.leis === 1 ? "virou lei" : "viraram lei"})`,
    d.m.alinhamento_governo != null ? `e votou alinhado ao Governo em ${fmtPct(d.m.alinhamento_governo)} das vezes.` : ".",
  ].join(", ");

  const painel = h("div", { role: "tabpanel" });
  const barraAbas = h("div", { class: "tabs-bar", role: "tablist" });

  const secoes = {
    resumo: () =>
      h(
        "div",
        {},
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
      ),
    proposicoes: () => renderAbaProposicoes(d),
    votos: () => renderAbaVotos(d, vots),
    gastos: () => renderAbaGastos(d),
  };

  const abas = [
    ["resumo", "Visão geral"],
    ["proposicoes", `Proposições (${d.proposicoes.length})`],
    ["votos", `Votações nominais (${d.votos.length})`],
    ["gastos", "Cota parlamentar"],
  ];

  function ativarAba(k) {
    for (const b of barraAbas.children) b.setAttribute("aria-selected", String(b.dataset.k === k));
    painel.replaceChildren(secoes[k]());
  }

  for (const [k, rot] of abas) {
    barraAbas.append(h("button", { type: "button", role: "tab", class: "tab-btn", "data-k": k, onclick: () => ativarAba(k) }, rot));
  }
  ativarAba("resumo");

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
          h("p", { class: "quiz-meta", style: "margin:0.35rem 0 0;" }, `Atividade: ${fmtData(d.m.inicio)} a ${fmtData(d.m.fim)}`)
        )
      ),
      h(
        "div",
        {},
        h("p", { class: "profile-summary-sentence" }, fraseResumo),
        h(
          "div",
          { style: "display:flex; flex-wrap:wrap; gap:0.65rem;" },
          h("a", { class: "btn-dark btn-sm", href: `#/comparar?a=${d.id}` }, "Comparar deputado"),
          h("a", { class: "btn-outline btn-sm", href: d.pagina_camara, target: "_blank", rel: "noopener" }, "Ficha na Câmara ↗")
        )
      )
    ),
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

function renderAbaVotos(d, vots) {
  const inpBusca = h("input", { type: "search", placeholder: "Ex.: PEC 45, tributária, arcabouço…" });
  const selVoto = h(
    "select",
    {},
    h("option", { value: "" }, "Todos os votos"),
    Object.entries(VOTO_ROT).map(([k, r]) => h("option", { value: k }, r))
  );
  const area = h("div", {});
  let lim = 35;

  function atualizar(resetar = true) {
    if (resetar) lim = 35;
    const q = norm(inpBusca.value.trim());
    const res = d.votos
      .map(([i, c]) => [vots[i], c])
      .filter(([v, c]) => v && (!selVoto.value || c === selVoto.value) && (!q || norm(tituloVotacao(v)).includes(q)))
      .reverse();

    const visiveis = res.slice(0, lim);
    area.replaceChildren(
      h("p", { class: "mono-kicker" }, `${res.length} votação(ões) nominais (exibindo ${visiveis.length})`),
      criarTabela({
        legenda: "Histórico de votos nominais registrados no Plenário",
        colunas: [{ rot: "Data", num: true }, { rot: "Matéria / Deliberação" }, { rot: "Voto" }, { rot: "Orientação Governo" }],
        linhas: visiveis.map(([v, c]) => [
          fmtData(v.data),
          h("a", { class: "table-link", href: linkVotacao(v), target: "_blank", rel: "noopener" }, tituloVotacao(v).slice(0, 230)),
          h("span", { class: `voto-${c}` }, VOTO_ROT[c] || c),
          v.gov || "—",
        ]),
      }),
      ...(visiveis.length < res.length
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
                    lim += 50;
                    atualizar(false);
                  },
                },
                `Mostrar mais votações (${res.length - visiveis.length} restantes)`
              )
            ),
          ]
        : [])
    );
  }

  [inpBusca, selVoto].forEach((el) => el.addEventListener("input", () => atualizar(true)));
  atualizar(true);

  return h(
    "div",
    {},
    h(
      "div",
      { class: "filter-bar", style: "margin-block-start:0;" },
      h("label", { class: "filter-field" }, h("span", {}, "Filtrar pauta"), inpBusca),
      h("label", { class: "filter-field" }, h("span", {}, "Posição registrada"), selVoto)
    ),
    area
  );
}

function renderAbaGastos(d) {
  const total = d.m.cota_total;
  return h(
    "div",
    { style: "display:grid; gap:2rem;" },
    h(
      "p",
      { style: "margin:0; color:var(--ink-soft);" },
      "Total líquido acumulado na legislatura: ",
      h("strong", { style: "color:var(--ink);" }, fmtBRL(total)),
      ` · Média mensal: ${fmtBRL(d.m.cota_mensal)} (mediana da Câmara: ${fmtBRL(medianas.cota_mensal)}).`
    ),
    criarTabela({
      legenda: "Despesas da Cota Parlamentar por categoria",
      colunas: [{ rot: "Categoria de despesa" }, { rot: "Valor líquido", num: true }, { rot: "% do total", num: true }],
      linhas: d.cota_categorias.map(([cat, val]) => [cat, fmtBRL(val), fmtPct(total ? (100 * val) / total : 0)]),
    }),
    h(
      "div",
      { class: "results-grid", style: "margin-block-start:0;" },
      criarTabela({
        legenda: "Principais fornecedores contratados",
        colunas: [{ rot: "Fornecedor" }, { rot: "Total recebido", num: true }],
        linhas: d.cota_fornecedores.map(([f, val]) => [f, fmtBRL(val)]),
      }),
      criarTabela({
        legenda: "Série mensal de gastos",
        colunas: [{ rot: "Competência" }, { rot: "Valor líquido", num: true }],
        linhas: d.cota_mensal_serie
          .slice()
          .reverse()
          .map(([ym, val]) => [ym.split("-").reverse().join("/"), fmtBRL(val)]),
      })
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
      const max = m.pct ? 100 : Math.max(va || 0, vb || 0, md || 0, 1) * 1.12;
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
async function paginaJogos() {
  await carregarBase();
  const palco = h("div", { class: "game-stage", "aria-live": "polite" });
  const nav = h("div", { class: "games-nav", role: "tablist" });

  const jogos = [
    {
      id: "duelo",
      kicker: "Jogo 01 · Dados objetivos",
      titulo: "Duelo de Trabalho",
      desc: "Dois deputados reais frente a frente: adivinhe quem aprovou mais leis, teve maior presença ou menor gasto mensal.",
      render: () => jogoDueloTrabalho(),
    },
    {
      id: "plenario",
      kicker: "Jogo 02 · Pulsação da Câmara",
      titulo: "Como o Plenário votou?",
      desc: "Veja uma pauta importante da legislatura e tente acertar se foi aprovada com folga, dividida ou rejeitada.",
      render: () => jogoComoPlenarioVotou(),
    },
    {
      id: "cegas",
      kicker: "Jogo 03 · Sem viés de imagem",
      titulo: "Escolha às Cegas",
      desc: "Compare três currículos reais de mandato sem foto, nome nem partido. Escolha o que você prefere e revele quem é.",
      render: () => jogoEscolhaAsCegas(),
    },
  ];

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
  abrirJogo("duelo");

  return h(
    "div",
    { class: "container section-pad" },
    h("p", { class: "mono-kicker" }, "Desafios cívicos interativos"),
    h("h1", { class: "serif-lg" }, "Conheça os políticos pelo que fizeram"),
    h("p", { class: "lead-copy" }, "Três mini-jogos rápidos construídos 100% sobre os registros oficiais da Câmara para testar sua percepção além das redes sociais."),
    nav,
    palco
  );
}

// --- Jogo 1: Duelo de Trabalho ---
function jogoDueloTrabalho() {
  const POOL_PERGUNTAS = [
    { rot: "Quem teve mais proposições transformadas em LEI nesta legislatura?", k: "leis", maiorVence: true, fmt: (v) => `${fmtInt(v)} lei(s)` },
    { rot: "Quem registrou MAIOR presença em sessões deliberativas do Plenário?", k: "presenca_plenario", maiorVence: true, fmt: fmtPct },
    { rot: "Quem apresentou MAIS projetos de peso (PL, PLP e PEC)?", k: "projetos_peso", maiorVence: true, fmt: (v) => `${fmtInt(v)} projetos` },
    { rot: "Quem teve MENOR gasto médio mensal na cota parlamentar?", k: "cota_mensal", maiorVence: false, fmt: (v) => `${fmtBRL(v)}/mês` },
    { rot: "Quem participou de MAIS votações nominais no Plenário?", k: "participacao_votos", maiorVence: true, fmt: fmtPct },
    { rot: "Quem apresentou mais projetos de peso POR ANO de mandato?", k: "projetos_peso_por_ano", maiorVence: true, fmt: (v) => `${fmtDec(v)}/ano` },
    { rot: "Quem votou mais vezes ALINHADO ao Governo?", k: "alinhamento_governo", maiorVence: true, fmt: fmtPct },
    { rot: "Quem votou mais vezes ALINHADO ao próprio partido?", k: "alinhamento_partido", maiorVence: true, fmt: fmtPct },
    { rot: "Quem participou de mais reuniões de COMISSÕES e eventos?", k: "presencas_comissoes_outros", maiorVence: true, fmt: (v) => `${fmtInt(v)} eventos` },
  ];
  const sortearPerguntas = () => POOL_PERGUNTAS.slice().sort(() => Math.random() - 0.5).slice(0, 5);
  let perguntas = sortearPerguntas();

  let rodada = 0;
  let pontos = 0;
  const raiz = h("div", {});

  function sortearPar(cfg) {
    const elegiveis = ativos.filter((d) => d.m[cfg.k] != null && d.m.dias >= 700);
    const famosos = elegiveis.filter((d) => DEPUTADOS_DESTAQUE.has(d.id));
    // 70% das rodadas usam pelo menos um nome famoso como âncora
    const usarFamosos = famosos.length >= 2 && Math.random() < 0.7;
    const poolA = usarFamosos ? famosos : elegiveis;
    for (let tent = 0; tent < 40; tent++) {
      const a = poolA[Math.floor(Math.random() * poolA.length)];
      const b = elegiveis[Math.floor(Math.random() * elegiveis.length)];
      if (a.id !== b.id && Math.abs(a.m[cfg.k] - b.m[cfg.k]) > (cfg.k === "leis" ? 1 : 5)) {
        return [a, b];
      }
    }
    return [elegiveis[0], elegiveis[1]];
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
      const valSpan = h("span", { class: "mono-kicker", style: "margin:0; display:none; font-size:0.9rem;" }, cfg.fmt(dep.m[cfg.k]));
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
    const elegiveis = ativos.filter((d) => d.m.dias >= 900 && d.m.alinhamento_governo != null);
    const famosos = elegiveis.filter((d) => DEPUTADOS_DESTAQUE.has(d.id));
    const outros = elegiveis.filter((d) => !DEPUTADOS_DESTAQUE.has(d.id));
    // Garantir ao menos 1 nome famoso; os outros 2 são aleatórios para maximizar variedade
    const shuffleFamosos = famosos.sort(() => Math.random() - 0.5);
    const shuffleOutros = outros.sort(() => Math.random() - 0.5);
    const candidatos = [...shuffleFamosos.slice(0, 1), ...shuffleOutros.slice(0, 2)]
      .sort(() => Math.random() - 0.5)
      .slice(0, 3);

    const revelacao = h("div", { style: "margin-block-start:1.5rem;" });

    // Pool de métricas; sorteia 5 diferentes a cada rodada
    const POOL_CEGAS = [
      { rot: "Presença no Plenário", fn: (d) => fmtPct(d.m.presenca_plenario) },
      { rot: "Participação em votos nominais", fn: (d) => fmtPct(d.m.participacao_votos) },
      { rot: "Projetos de peso (PL/PLP/PEC)", fn: (d) => fmtInt(d.m.projetos_peso) },
      { rot: "Proposições viradas em lei", fn: (d) => fmtInt(d.m.leis) },
      { rot: "Votos com o Governo", fn: (d) => fmtPct(d.m.alinhamento_governo) },
      { rot: "Cota parlamentar mensal média", fn: (d) => fmtBRL(d.m.cota_mensal) },
      { rot: "Alinhamento com o partido", fn: (d) => fmtPct(d.m.alinhamento_partido) },
      { rot: "Projetos por ano de mandato", fn: (d) => fmtDec(d.m.projetos_peso_por_ano) },
      { rot: "Eventos em comissões", fn: (d) => fmtInt(d.m.presencas_comissoes_outros) },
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
        "Todos os registros exibidos no Quadro Político são coletados automaticamente dos pacotes oficiais da API de Dados Abertos da Câmara dos Deputados (dadosabertos.camara.leg.br) e dos arquivos públicos da Cota para o Exercício da Atividade Parlamentar (camara.leg.br/cotas), cobrindo a 57ª Legislatura (iniciada em fevereiro de 2023)."
      ),
      h("h2", {}, "1. Fatos com contexto, nunca uma nota opaca"),
      h(
        "p",
        {},
        "O trabalho parlamentar tem naturezas distintas: há deputados focados em relatoria de grandes textos, outros em fiscalização do Executivo, articulação de bancada ou atuação regional. Por isso este site não atribui um “índice único de melhor político”. Em vez disso, apresenta cada indicador ao lado da mediana dos deputados com pelo menos 1 ano de atividade registrada."
      ),
      h("h2", {}, "2. Definição de cada métrica"),
      h("ul", {}, METRICAS.map((m) => h("li", {}, h("strong", {}, `${m.rot}: `), m.dica))),
      h("h2", {}, "3. Teste de afinidade e bússola em dois eixos"),
      h(
        "p",
        {},
        "Selecionamos 25 votações nominais de texto principal em Plenário com ampla participação e dissenso real entre bancadas, distribuídas em três níveis de profundidade: Rápido (5 pautas), Médio (12 pautas) e Completo (25 pautas). Para cada parlamentar, a taxa de afinidade é a proporção de votos coincidentes (Sim com Sim, Não com Não) nas pautas em que tanto você quanto o deputado se posicionaram."
      ),
      h(
        "p",
        {},
        "Na Bússola Política, cada pauta é classificada em dois eixos clássicos — Econômico (papel do Estado e tributação vs. mercado e desoneração) e Institucional/Costumes (pautas progressistas e direitos vs. pautas conservadoras e rigor penal). Nenhuma resposta do usuário é enviada a servidores externos: todo o cálculo roda localmente no seu navegador."
      ),
      h("h2", {}, "4. Limitações conhecidas dos dados abertos"),
      h(
        "ul",
        {},
        h("li", {}, "Apenas votações nominais registram o voto individual de cada deputado; votações simbólicas não entram no cálculo."),
        h("li", {}, "Ausência em votação nominal não distingue falta injustificada de licença médica ou missão oficial."),
        h("li", {}, "O limite mensal da Cota Parlamentar varia por Unidade da Federação em função do custo de passagens aéreas até Brasília."),
        h("li", {}, "A situação “Transformado em Norma Jurídica” credita tanto o autor principal quanto coautores registrados na Câmara.")
      )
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
    if (partes[0] === "deputados") view = await paginaDeputados(params);
    else if (partes[0] === "deputado" && partes[1]) view = await paginaDeputado(partes[1]);
    else if (partes[0] === "comparar") view = await paginaComparar(params);
    else if (partes[0] === "afinidade") view = await paginaAfinidade(params);
    else if (partes[0] === "jogos") view = await paginaJogos();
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
