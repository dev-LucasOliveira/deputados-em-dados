const CAMARA_API = "https://dadosabertos.camara.leg.br/api/v2";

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

const norm = (s) => (s || "").normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase();

function stripHtml(raw) {
  if (!raw) return "";
  return raw
    .replace(/<br\s*\/?>/gi, " ")
    .replace(/<\/(p|div|li|h[1-6])>/gi, " ")
    .replace(/<[^>]+>/g, "")
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/\s+/g, " ")
    .trim();
}

function summarizeDesc(raw, maxLen = 220) {
  const clean = stripHtml(raw);
  if (clean.length <= maxLen) return clean;
  return `${clean.slice(0, maxLen).trim()}…`;
}

function isDeliberativeEvent(ev) {
  const tipo = norm(ev.descricaoTipo || "");
  if (
    tipo.includes("nao deliberativa") ||
    tipo.includes("solene") ||
    tipo.includes("audiencia") ||
    tipo.includes("mesa redonda") ||
    tipo.includes("seminario") ||
    tipo.includes("simposio") ||
    tipo.includes("reuniao tecnica") ||
    tipo.includes("homenagem") ||
    tipo.includes("cerimonia")
  ) {
    return false;
  }
  return tipo.includes("deliberativa") || tipo.includes("votac");
}

function fmtDataHora(iso) {
  if (!iso) return "—";
  const [datePart, timePart = ""] = iso.split("T");
  const brDate = datePart.split("-").reverse().join("/");
  return timePart ? `${brDate} · ${timePart.slice(0, 5)}` : brDate;
}

function dateOffsetIso(days) {
  const d = new Date();
  d.setDate(d.getDate() + days);
  return d.toISOString().slice(0, 10);
}

// ---------------------------------------------------------------------------
// Cliente resiliente da API da Câmara
// - Requisições "simples" (sem headers customizados / sem cache:"no-store"):
//   a Câmara responde 403 ao preflight CORS de qualquer header fora da lista
//   segura, o que aparece no navegador como "Failed to fetch".
// - Fila com no máximo 2 requisições simultâneas.
// - Cache em memória com TTL + deduplicação de requisições em andamento.
// - Retry com backoff e respeito ao header Retry-After (429/503).
// ---------------------------------------------------------------------------
const MAX_CONCURRENT = 2;
let inFlight = 0;
const waitQueue = [];
const memCache = new Map(); // path -> { ts, data }
const pending = new Map(); // path -> Promise

function acquireSlot() {
  if (inFlight < MAX_CONCURRENT) {
    inFlight++;
    return Promise.resolve();
  }
  return new Promise((resolve) => waitQueue.push(resolve));
}

function releaseSlot() {
  const next = waitQueue.shift();
  if (next) next();
  else inFlight--;
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function fetchCamara(path, { retries = 3, ttl = 20_000 } = {}) {
  const cached = memCache.get(path);
  if (cached && Date.now() - cached.ts < ttl) return cached.data;
  if (pending.has(path)) return pending.get(path);

  const task = (async () => {
    let lastErr;
    for (let attempt = 0; attempt <= retries; attempt++) {
      let waitMs = 600 * (attempt + 1);
      await acquireSlot();
      try {
        const res = await fetch(`${CAMARA_API}${path}`);
        if (res.status === 429 || res.status === 503) {
          const ra = Number(res.headers.get("retry-after"));
          waitMs = (Number.isFinite(ra) && ra > 0 ? Math.min(ra, 10) : 1.5 * (attempt + 1)) * 1000;
          throw new Error(`Câmara API HTTP ${res.status}`);
        }
        if (!res.ok) throw new Error(`Câmara API HTTP ${res.status}`);
        const data = await res.json();
        memCache.set(path, { ts: Date.now(), data });
        return data;
      } catch (err) {
        lastErr = err;
      } finally {
        releaseSlot();
      }
      if (attempt < retries) await sleep(waitMs);
    }
    // Fallback: dado em cache antigo é melhor que erro (modo ao vivo continua útil)
    if (cached) return cached.data;
    throw lastErr || new Error("Falha ao consultar a Câmara");
  })();

  pending.set(path, task);
  try {
    return await task;
  } finally {
    pending.delete(path);
  }
}

function badgeSituacao(ev) {
  const s = (ev.situacao || "").toLowerCase();
  if (s.includes("andamento")) return h("span", { class: "pauta-badge live" }, "● Em andamento");
  if (s.includes("encerrada")) return h("span", { class: "pauta-badge done" }, "Encerrada");
  if (s.includes("convocada")) {
    const startMs = ev.dataHoraInicio ? Date.parse(ev.dataHoraInicio) : NaN;
    if (!Number.isNaN(startMs) && startMs < Date.now()) {
      const hora = ev.dataHoraInicio.slice(11, 16);
      return h("span", { class: "pauta-badge upcoming" }, `Aguardando abertura (prev. ${hora})`);
    }
    return h("span", { class: "pauta-badge upcoming" }, "Agendada");
  }
  return h("span", { class: "pauta-badge" }, ev.situacao || "—");
}

function isSubstantiveProp(item) {
  const prop = item.proposicao_ || item.proposicao || {};
  const sigla = (prop.siglaTipo || "").toUpperCase();
  return ["PEC", "PL", "PLP", "MPV", "PDL", "PRC"].includes(sigla);
}

function renderPautaItens(itens) {
  if (!itens || itens.length === 0) {
    return h("p", { class: "pauta-empty" }, "Nenhum item de pauta publicado pela Câmara para este evento até o momento.");
  }

  let onlySubstantive = false;
  const substantiveCount = itens.filter(isSubstantiveProp).length;
  const wrap = h("div", { class: "pauta-items-wrap" });
  const listEl = h("div", { class: "pauta-items-list" });

  function draw() {
    const shown = onlySubstantive ? itens.filter(isSubstantiveProp) : itens;
    listEl.replaceChildren(
      ...shown.map((item) => {
        const prop = item.proposicao_ || item.proposicao || {};
        const sigla = prop.siglaTipo
          ? `${prop.siglaTipo} ${prop.numero}/${prop.ano}`
          : item.titulo || "Item de pauta";
        const ementa = prop.ementa || "";
        const relator = item.relator?.nome
          ? `Relator: ${item.relator.nome} (${item.relator.siglaPartido || ""}/${item.relator.siglaUf || ""})`
          : null;
        const sit = item.situacaoItem ? `Situação: ${item.situacaoItem}` : null;
        const propUrl = prop.id
          ? `https://www.camara.leg.br/propostas-legislativas/${prop.id}`
          : null;

        return h(
          "div",
          { class: "pauta-item-card" },
          h(
            "div",
            { class: "pauta-item-head" },
            h(
              "div",
              { class: "pauta-card-badges" },
              item.ordem ? h("span", { class: "badge" }, `#${item.ordem}`) : null,
              propUrl
                ? h(
                    "a",
                    { href: propUrl, target: "_blank", rel: "noopener", class: "table-link" },
                    h("strong", null, sigla)
                  )
                : h("strong", null, sigla),
              item.regime ? h("span", { class: "badge lei" }, item.regime) : null
            ),
            propUrl
              ? h("a", { href: propUrl, target: "_blank", rel: "noopener", class: "pauta-item-meta" }, "Texto na Câmara ↗")
              : null
          ),
          ementa ? h("p", { class: "pauta-item-ementa" }, ementa) : null,
          relator || sit
            ? h("p", { class: "pauta-item-meta" }, [relator, sit].filter(Boolean).join(" · "))
            : null
        );
      })
    );
  }

  if (substantiveCount > 0 && substantiveCount < itens.length) {
    const filterBtn = h(
      "button",
      {
        type: "button",
        class: "btn-outline btn-sm",
        style: "margin-bottom:0.6rem",
        onclick: () => {
          onlySubstantive = !onlySubstantive;
          filterBtn.textContent = onlySubstantive
            ? `Mostrar todos (${itens.length})`
            : `Só PECs / PLs / MPVs (${substantiveCount})`;
          draw();
        },
      },
      `Só PECs / PLs / MPVs (${substantiveCount})`
    );
    wrap.append(filterBtn);
  }

  draw();
  wrap.append(listEl);
  return wrap;
}

function renderEventoCard(ev, autoExpand = false) {
  const orgaos = (ev.orgaos || []).map((o) => o.sigla || o.nome).filter(Boolean).join(", ");
  const body = h("div", { class: "pauta-expand-body" });
  const countBadge = h("span", { class: "badge", style: "display:none" });
  let loaded = false;
  let open = false;

  const btn = h("button", { type: "button", class: "btn-outline btn-sm" }, "Ver pauta (PECs / PLs)");

  async function loadPautaIfNeeded() {
    if (loaded) return;
    loaded = true;
    body.replaceChildren(h("p", { class: "mono-kicker" }, "Carregando pauta oficial…"));
    try {
      const res = await fetchCamara(`/eventos/${ev.id}/pauta`, { ttl: 120_000 });
      const itens = res.dados || [];
      if (itens.length > 0) {
        countBadge.textContent = `${itens.length} itens na pauta`;
        countBadge.style.display = "inline-flex";
      }
      body.replaceChildren(renderPautaItens(itens));
    } catch (err) {
      loaded = false;
      body.replaceChildren(
        h("p", { class: "notice-banner" }, `Erro ao carregar pauta: ${err.message}`),
        h(
          "button",
          {
            type: "button",
            class: "btn-outline btn-sm",
            onclick: () => loadPautaIfNeeded(),
          },
          "Tentar novamente"
        )
      );
    }
  }

  async function togglePauta() {
    open = !open;
    btn.textContent = open ? "Ocultar pauta" : "Ver pauta (PECs / PLs)";
    body.style.display = open ? "block" : "none";
    if (open) await loadPautaIfNeeded();
  }

  btn.addEventListener("click", togglePauta);

  const card = h(
    "article",
    { class: "pauta-card" },
    h(
      "div",
      { class: "pauta-card-top" },
      h(
        "div",
        { class: "pauta-card-badges" },
        badgeSituacao(ev),
        orgaos ? h("span", { class: "badge" }, orgaos) : null,
        ev.descricaoTipo ? h("span", { class: "badge" }, ev.descricaoTipo) : null,
        countBadge
      ),
      h("span", { class: "pauta-time" }, fmtDataHora(ev.dataHoraInicio))
    ),
    h("h3", { class: "pauta-card-title" }, summarizeDesc(ev.descricao || ev.descricaoTipo || "Sessão / Evento", 220)),
    h(
      "div",
      { class: "pauta-card-actions" },
      btn,
      ev.urlRegistro
        ? h("a", { href: ev.urlRegistro, target: "_blank", rel: "noopener", class: "btn-outline btn-sm" }, "▶ Vídeo da sessão ↗")
        : null,
      ev.localCamara?.nome ? h("span", { class: "pauta-local" }, ev.localCamara.nome) : null
    ),
    body
  );

  if (autoExpand) {
    togglePauta();
  }
  return card;
}

function renderVotacaoCard(v) {
  const body = h("div", { class: "pauta-expand-body" });
  let loaded = false;
  let open = false;

  const apLabel =
    v.aprovacao === 1
      ? h("span", { class: "pauta-badge live" }, "Aprovado")
      : v.aprovacao === 0
        ? h("span", { class: "pauta-badge rejected" }, "Rejeitado")
        : h("span", { class: "pauta-badge" }, "Registro");

  const nominalBadge =
    v._votosCount > 0
      ? h("span", { class: "pauta-badge live" }, `Nominal (${v._votosCount} votos)`)
      : v._votosChecked
        ? h("span", { class: "pauta-badge upcoming" }, "Simbólica")
        : null;

  const btn = h("button", { type: "button", class: "btn-outline btn-sm" }, "Ver tipo e votos");

  async function toggleVotos() {
    open = !open;
    btn.textContent = open ? "Ocultar votos" : "Ver tipo e votos";
    body.style.display = open ? "block" : "none";
    if (open && !loaded) {
      loaded = true;
      body.replaceChildren(h("p", { class: "mono-kicker" }, "Consultando votos nominais na Câmara…"));
      try {
        const [detRes, votosRes] = await Promise.all([
          fetchCamara(`/votacoes/${encodeURIComponent(v.id)}`, { ttl: 600_000 }).catch(() => ({ dados: {} })),
          v._votosCache
            ? Promise.resolve({ dados: v._votosCache })
            : fetchCamara(`/votacoes/${encodeURIComponent(v.id)}/votos`, { ttl: 600_000 }).catch(() => ({ dados: [] })),
        ]);
        const votos = votosRes.dados || [];
        const det = detRes.dados || {};
        const objs = (det.objetosPossiveis || [])
          .map((o) => (o.siglaTipo ? `${o.siglaTipo} ${o.numero}/${o.ano}` : null))
          .filter(Boolean);

        if (votos.length === 0) {
          body.replaceChildren(
            h(
              "div",
              { class: "pauta-votos-box" },
              h("span", { class: "pauta-badge upcoming" }, "Votação Simbólica / Despacho"),
              objs.length ? h("p", { class: "pauta-item-meta" }, `Matéria: ${objs.join(", ")}`) : null,
              h(
                "p",
                { class: "pauta-item-meta" },
                "Não há lista nominal individual registrada para esta votação na API oficial da Câmara."
              )
            )
          );
          return;
        }

        const counts = {};
        for (const item of votos) {
          const tipo = item.tipoVoto || "Outro";
          counts[tipo] = (counts[tipo] || 0) + 1;
        }

        const searchInput = h("input", {
          type: "search",
          placeholder: "Filtrar deputado, partido ou UF…",
          class: "pauta-votos-search",
        });
        const listWrap = h("div", { class: "pauta-votos-grid" });

        function renderList(q) {
          const nq = norm(q);
          const filtered = nq
            ? votos.filter((vt) => {
                const dep = vt.deputado_ || {};
                return norm(`${dep.nome} ${dep.siglaPartido} ${dep.siglaUf} ${vt.tipoVoto}`).includes(nq);
              })
            : votos;

          listWrap.replaceChildren(
            ...filtered.slice(0, 120).map((vt) => {
              const dep = vt.deputado_ || {};
              const tv = (vt.tipoVoto || "").toLowerCase();
              const cls = tv.includes("sim")
                ? "sim"
                : tv.includes("não") || tv.includes("nao")
                  ? "nao"
                  : "outro";
              return h(
                "div",
                { class: "pauta-voto-row" },
                h(
                  "a",
                  { href: dep.id ? `#/deputado/${dep.id}` : "#/", class: "table-link" },
                  `${dep.nome || "Deputado"} (${dep.siglaPartido || "—"}/${dep.siglaUf || "—"})`
                ),
                h("span", { class: `pauta-voto-pill ${cls}` }, vt.tipoVoto || "—")
              );
            })
          );
        }

        searchInput.addEventListener("input", () => renderList(searchInput.value));
        renderList("");

        body.replaceChildren(
          h(
            "div",
            { class: "pauta-votos-box" },
            h(
              "div",
              { class: "pauta-card-badges" },
              h("span", { class: "pauta-badge live" }, `Votação Nominal (${votos.length} votos)`),
              ...Object.entries(counts).map(([k, val]) =>
                h("span", { class: "badge" }, `${k}: ${val}`)
              )
            ),
            objs.length ? h("p", { class: "pauta-item-meta" }, `Matéria: ${objs.join(", ")}`) : null,
            searchInput,
            listWrap
          )
        );
      } catch (err) {
        body.replaceChildren(h("p", { class: "notice-banner" }, `Erro ao carregar votos: ${err.message}`));
      }
    }
  }

  btn.addEventListener("click", toggleVotos);

  const headline = v.proposicaoObjeto
    ? `${v.proposicaoObjeto} — ${summarizeDesc(v.descricao || "Votação registrada", 200)}`
    : summarizeDesc(v.descricao || "Votação registrada", 240);

  return h(
    "article",
    { class: "pauta-card" },
    h(
      "div",
      { class: "pauta-card-top" },
      h(
        "div",
        { class: "pauta-card-badges" },
        apLabel,
        nominalBadge,
        v.siglaOrgao ? h("span", { class: "badge" }, v.siglaOrgao) : null
      ),
      h("span", { class: "pauta-time" }, fmtDataHora(v.dataHoraRegistro))
    ),
    h("h3", { class: "pauta-card-title" }, headline),
    h("div", { class: "pauta-card-actions" }, btn),
    body
  );
}

export async function paginaPautas() {
  let activeTab = "agora";
  let autoLive = true;
  let onlyDeliberative = true;
  let votFilter = "all"; // all | plen | nominal
  let timer = null;
  let lastSignature = "";

  const statusLine = h("span", { class: "pauta-live-status" }, "Conectando à Câmara dos Deputados…");
  const refreshBtn = h("button", { type: "button", class: "btn-outline btn-sm" }, "Atualizar agora");
  const toggleLiveBtn = h("button", { type: "button", class: "btn-outline btn-sm" }, "Pausar ao vivo");
  const toggleDelibBtn = h("button", { type: "button", class: "btn-outline btn-sm" }, "Mostrar audiências");
  const contentWrap = h("div", { class: "pauta-content" });
  const tabsBar = h("div", { class: "tabs-bar", role: "tablist" });

  const tabs = [
    { id: "agora", label: "Em andamento & Hoje" },
    { id: "proximas", label: "Próximas pautas" },
    { id: "votacoes", label: "Votações recentes (Nominal / Simbólica)" },
  ];

  let cachedData = { agora: [], proximas: [], votacoes: [] };

  function renderTabs() {
    tabsBar.replaceChildren(
      ...tabs.map((t) =>
        h(
          "button",
          {
            type: "button",
            class: "tab-btn",
            role: "tab",
            "aria-selected": activeTab === t.id ? "true" : "false",
            onclick: () => {
              activeTab = t.id;
              renderTabs();
              renderContent();
              if (t.id === "votacoes") enrichVotacoesNominal();
            },
          },
          t.label
        )
      )
    );
  }

  function renderContent() {
    if (activeTab === "agora") {
      const list = onlyDeliberative
        ? cachedData.agora.filter(isDeliberativeEvent)
        : cachedData.agora;
      if (!list.length) {
        contentWrap.replaceChildren(
          h(
            "p",
            { class: "pauta-empty" },
            onlyDeliberative
              ? "Nenhuma sessão deliberativa agendada ou em andamento hoje. Clique em 'Mostrar audiências' ou confira Próximas pautas / Votações recentes."
              : "Nenhum evento hoje."
          )
        );
        return;
      }
      // Auto-expand Plenary / first deliberative session so PECs/PLs show immediately
      contentWrap.replaceChildren(
        ...list.map((ev, i) =>
          renderEventoCard(ev, i === 0 || (ev.orgaos || []).some((o) => o.sigla === "PLEN"))
        )
      );
    } else if (activeTab === "proximas") {
      const list = onlyDeliberative
        ? cachedData.proximas.filter(isDeliberativeEvent)
        : cachedData.proximas;
      if (!list.length) {
        contentWrap.replaceChildren(
          h(
            "p",
            { class: "pauta-empty" },
            onlyDeliberative
              ? "Nenhuma sessão deliberativa convocada nos próximos 14 dias. Clique em 'Mostrar audiências' para ver outros eventos."
              : "Nenhuma pauta futura convocada nos próximos 14 dias."
          )
        );
        return;
      }
      contentWrap.replaceChildren(
        ...list.map((ev, i) => renderEventoCard(ev, i === 0))
      );
    } else {
      const filterBar = h(
        "div",
        { class: "pauta-card-badges", style: "margin-bottom:0.25rem" },
        ...[
          ["all", "Todas"],
          ["plen", "Só Plenário (PLEN)"],
          ["nominal", "Só Nominais"],
        ].map(([id, label]) =>
          h(
            "button",
            {
              type: "button",
              class: votFilter === id ? "btn-dark btn-sm" : "btn-outline btn-sm",
              onclick: () => {
                votFilter = id;
                renderContent();
              },
            },
            label
          )
        )
      );

      let list = cachedData.votacoes;
      if (votFilter === "plen") list = list.filter((v) => v.siglaOrgao === "PLEN");
      if (votFilter === "nominal") list = list.filter((v) => v._votosCount > 0);

      if (!list.length) {
        contentWrap.replaceChildren(
          filterBar,
          h("p", { class: "pauta-empty" }, "Nenhuma votação encontrada nesse filtro.")
        );
        return;
      }
      contentWrap.replaceChildren(filterBar, ...list.map((v) => renderVotacaoCard(v)));
    }
  }

  let enrichingVotacoes = false;
  async function enrichVotacoesNominal() {
    if (enrichingVotacoes) return;
    const pending = cachedData.votacoes.slice(0, 12).filter((v) => !v._votosChecked);
    if (!pending.length) return;
    enrichingVotacoes = true;
    try {
      // Fetch 3 at a time to avoid Câmara API rate limiting
      for (let i = 0; i < pending.length; i += 3) {
        await Promise.all(
          pending.slice(i, i + 3).map(async (v) => {
            try {
              const vr = await fetchCamara(`/votacoes/${encodeURIComponent(v.id)}/votos`, { retries: 1, ttl: 600_000 });
              const arr = vr.dados || [];
              v._votosChecked = true;
              v._votosCount = arr.length;
              if (arr.length > 0) v._votosCache = arr;
            } catch {
              v._votosChecked = false;
            }
          })
        );
      }
      if (activeTab === "votacoes") renderContent();
    } finally {
      enrichingVotacoes = false;
    }
  }

  async function loadAll() {
    refreshBtn.disabled = true;
    try {
      const today = dateOffsetIso(0);
      const next14 = dateOffsetIso(14);
      const [evHoje, evFuturos, votRes] = await Promise.all([
        fetchCamara(`/eventos?dataInicio=${today}&dataFim=${today}&itens=50&ordem=ASC&ordenarPor=dataHoraInicio`),
        fetchCamara(`/eventos?dataInicio=${dateOffsetIso(1)}&dataFim=${next14}&itens=50&ordem=ASC&ordenarPor=dataHoraInicio`),
        fetchCamara(`/votacoes?itens=30&ordem=DESC&ordenarPor=dataHoraRegistro`),
      ]);

      const hojeList = evHoje.dados || [];
      const emAndamento = hojeList.filter((e) => (e.situacao || "").toLowerCase().includes("andamento"));
      const convocadas = hojeList.filter((e) => (e.situacao || "").toLowerCase().includes("convocada"));
      const encerradas = hojeList.filter(
        (e) =>
          !(e.situacao || "").toLowerCase().includes("andamento") &&
          !(e.situacao || "").toLowerCase().includes("convocada")
      );

      // Check nominal vs symbolic lazily in small batches only when viewing Votações tab
      const votList = votRes.dados || [];

      const nextData = {
        agora: [...emAndamento, ...convocadas, ...encerradas],
        proximas: evFuturos.dados || [],
        votacoes: votList,
      };
      const signature = JSON.stringify([
        nextData.agora.map((e) => [e.id, e.situacao, e.dataHoraInicio]),
        nextData.proximas.map((e) => [e.id, e.situacao, e.dataHoraInicio]),
        nextData.votacoes.map((v) => v.id),
      ]);
      const changed = signature !== lastSignature;
      lastSignature = signature;
      if (changed) {
        // preserva flags de votos nominais já checados
        const old = new Map(cachedData.votacoes.map((v) => [v.id, v]));
        nextData.votacoes.forEach((v) => {
          const o = old.get(v.id);
          if (o) {
            v._votosChecked = o._votosChecked;
            v._votosCount = o._votosCount;
            v._votosCache = o._votosCache;
          }
        });
        cachedData = nextData;
      }

      const delibLive = emAndamento.filter(isDeliberativeEvent).length;
      const allLive = emAndamento.length;
      const nowStr = new Date().toLocaleTimeString("pt-BR", {
        hour: "2-digit",
        minute: "2-digit",
        second: "2-digit",
      });

      if (delibLive > 0) {
        statusLine.textContent = `● ${delibLive} sessão(ões) deliberativa(s) ao vivo · atualizado às ${nowStr}`;
      } else if (allLive > 0) {
        statusLine.textContent = `● ${allLive} audiência(s)/evento(s) ao vivo (nenhuma votação aberta agora) · ${nowStr}`;
      } else {
        statusLine.textContent = `Sincronizado com dadosabertos.camara.leg.br às ${nowStr}`;
      }
      if (changed) renderContent();
    } catch (err) {
      statusLine.textContent = `Instabilidade na API da Câmara (${err.message}) — mantendo dados já carregados.`;
    } finally {
      refreshBtn.disabled = false;
    }
  }

  refreshBtn.addEventListener("click", loadAll);
  toggleLiveBtn.addEventListener("click", () => {
    autoLive = !autoLive;
    toggleLiveBtn.textContent = autoLive ? "Pausar ao vivo" : "Retomar ao vivo";
  });
  toggleDelibBtn.addEventListener("click", () => {
    onlyDeliberative = !onlyDeliberative;
    toggleDelibBtn.textContent = onlyDeliberative ? "Mostrar audiências" : "Só deliberativas";
    renderContent();
  });

  timer = window.setInterval(() => {
    if (autoLive && document.visibilityState === "visible") {
      loadAll();
    }
  }, 30000);
  window.addEventListener("hashchange", () => window.clearInterval(timer), { once: true });

  renderTabs();
  await loadAll();

  return h(
    "section",
    { class: "container section-pad" },
    h(
      "div",
      { class: "pauta-page-head" },
      h("p", { class: "mono-kicker" }, "TEMPO REAL · DADOS ABERTOS DA CÂMARA"),
      h("h1", null, "Pautas & Votações"),
      h(
        "p",
        { class: "pauta-lead" },
        "Acompanhe o que está na pauta de hoje (PECs, PLs e requerimentos), as próximas sessões e o resultado das votações recentes com lista de votos nominais."
      ),
      h(
        "div",
        { class: "pauta-toolbar" },
        statusLine,
        h("div", { class: "pauta-toolbar-btns" }, toggleDelibBtn, toggleLiveBtn, refreshBtn)
      )
    ),
    tabsBar,
    contentWrap
  );
}
