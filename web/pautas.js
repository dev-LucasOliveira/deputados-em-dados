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
  const orgaos = (ev.orgaos || []).map((o) => norm(o.sigla || o.nome)).join(" ");
  if (tipo.includes("deliberativa") || tipo.includes("votac") || orgaos.includes("plen")) {
    return true;
  }
  if (
    tipo.includes("audiencia") ||
    tipo.includes("mesa redonda") ||
    tipo.includes("seminario") ||
    tipo.includes("solene") ||
    tipo.includes("homenagem")
  ) {
    return false;
  }
  return true;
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

async function fetchCamara(path) {
  const res = await fetch(`${CAMARA_API}${path}`, {
    headers: { Accept: "application/json" },
    cache: "no-store",
  });
  if (!res.ok) throw new Error(`Câmara API HTTP ${res.status}`);
  return res.json();
}

function badgeSituacao(situacao) {
  const s = (situacao || "").toLowerCase();
  if (s.includes("andamento")) return h("span", { class: "pauta-badge live" }, "● Em andamento");
  if (s.includes("convocada")) return h("span", { class: "pauta-badge upcoming" }, "Agendada");
  if (s.includes("encerrada")) return h("span", { class: "pauta-badge done" }, "Encerrada");
  return h("span", { class: "pauta-badge" }, situacao || "—");
}

function renderPautaItens(itens) {
  if (!itens || itens.length === 0) {
    return h("p", { class: "pauta-empty" }, "Nenhum item de pauta publicado pela Câmara para este evento até o momento.");
  }
  return h(
    "div",
    { class: "pauta-items-list" },
    itens.map((item) => {
      const prop = item.proposicao_ || item.proposicao || {};
      const sigla = prop.siglaTipo ? `${prop.siglaTipo} ${prop.numero}/${prop.ano}` : item.titulo || "Item de pauta";
      const ementa = prop.ementa || item.regime || "";
      const relator = item.relator?.nome ? `Relator: ${item.relator.nome} (${item.relator.siglaPartido || ""}/${item.relator.siglaUf || ""})` : null;
      const sit = item.situacaoItem ? `Situação: ${item.situacaoItem}` : null;

      return h(
        "div",
        { class: "pauta-item-card" },
        h(
          "div",
          { class: "pauta-item-head" },
          h("strong", null, sigla),
          item.regime ? h("span", { class: "badge" }, item.regime) : null
        ),
        ementa ? h("p", { class: "pauta-item-ementa" }, ementa) : null,
        relator || sit
          ? h("p", { class: "pauta-item-meta" }, [relator, sit].filter(Boolean).join(" · "))
          : null
      );
    })
  );
}

function renderEventoCard(ev, autoExpand = false) {
  const orgaos = (ev.orgaos || []).map((o) => o.sigla || o.nome).filter(Boolean).join(", ");
  const body = h("div", { class: "pauta-expand-body" });
  let loaded = false;
  let open = false;

  const btn = h("button", { type: "button", class: "btn-outline btn-sm" }, "Ver pauta (PECs / PLs)");

  async function togglePauta() {
    open = !open;
    btn.textContent = open ? "Ocultar pauta" : "Ver pauta (PECs / PLs)";
    body.style.display = open ? "block" : "none";
    if (open && !loaded) {
      loaded = true;
      body.replaceChildren(h("p", { class: "mono-kicker" }, "Carregando pauta oficial…"));
      try {
        const res = await fetchCamara(`/eventos/${ev.id}/pauta`);
        body.replaceChildren(renderPautaItens(res.dados || []));
      } catch (err) {
        body.replaceChildren(h("p", { class: "notice-banner" }, `Erro ao carregar pauta: ${err.message}`));
      }
    }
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
        badgeSituacao(ev.situacao),
        orgaos ? h("span", { class: "badge" }, orgaos) : null,
        ev.descricaoTipo ? h("span", { class: "badge" }, ev.descricaoTipo) : null
      ),
      h("span", { class: "pauta-time" }, fmtDataHora(ev.dataHoraInicio))
    ),
    h("h3", { class: "pauta-card-title" }, summarizeDesc(ev.descricao || ev.descricaoTipo || "Sessão / Evento", 220)),
    h(
      "div",
      { class: "pauta-card-actions" },
      btn,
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
          fetchCamara(`/votacoes/${encodeURIComponent(v.id)}`).catch(() => ({ dados: {} })),
          fetchCamara(`/votacoes/${encodeURIComponent(v.id)}/votos`).catch(() => ({ dados: [] })),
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
        v.siglaOrgao ? h("span", { class: "badge" }, v.siglaOrgao) : null
      ),
      h("span", { class: "pauta-time" }, fmtDataHora(v.dataHoraRegistro))
    ),
    h("h3", { class: "pauta-card-title" }, summarizeDesc(v.descricao || "Votação registrada", 240)),
    h("div", { class: "pauta-card-actions" }, btn),
    body
  );
}

export async function paginaPautas() {
  let activeTab = "agora";
  let autoLive = true;
  let onlyDeliberative = true;
  let timer = null;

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
              ? "Nenhuma sessão deliberativa ou reunião de votação hoje. Clique em 'Mostrar audiências' ou confira Próximas pautas / Votações recentes."
              : "Nenhum evento em andamento hoje."
          )
        );
        return;
      }
      contentWrap.replaceChildren(
        ...list.map((ev, i) => renderEventoCard(ev, i === 0))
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
        ...list.map((ev) => renderEventoCard(ev, false))
      );
    } else {
      if (!cachedData.votacoes.length) {
        contentWrap.replaceChildren(
          h("p", { class: "pauta-empty" }, "Nenhuma votação recente encontrada.")
        );
        return;
      }
      contentWrap.replaceChildren(
        ...cachedData.votacoes.map((v) => renderVotacaoCard(v))
      );
    }
  }

  async function loadAll() {
    refreshBtn.disabled = true;
    try {
      const today = dateOffsetIso(0);
      const next14 = dateOffsetIso(14);
      const [evHoje, evFuturos, votRes] = await Promise.all([
        fetchCamara(`/eventos?dataInicio=${today}&dataFim=${today}&itens=40&ordem=ASC&ordenarPor=dataHoraInicio`),
        fetchCamara(`/eventos?dataInicio=${dateOffsetIso(1)}&dataFim=${next14}&itens=40&ordem=ASC&ordenarPor=dataHoraInicio`),
        fetchCamara(`/votacoes?itens=30&ordem=DESC&ordenarPor=dataHoraRegistro`),
      ]);

      const hojeList = evHoje.dados || [];
      const emAndamento = hojeList.filter((e) => (e.situacao || "").toLowerCase().includes("andamento"));
      const outrosHoje = hojeList.filter((e) => !(e.situacao || "").toLowerCase().includes("andamento"));

      cachedData = {
        agora: [...emAndamento, ...outrosHoje],
        proximas: evFuturos.dados || [],
        votacoes: votRes.dados || [],
      };

      const nowStr = new Date().toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit", second: "2-digit" });
      if (emAndamento.length > 0) {
        statusLine.textContent = `● ${emAndamento.length} sessão(ões) em andamento · atualizado às ${nowStr}`;
      } else {
        statusLine.textContent = `Sincronizado com dadosabertos.camara.leg.br às ${nowStr}`;
      }
      renderContent();
    } catch (err) {
      statusLine.textContent = `Erro ao consultar a Câmara: ${err.message}`;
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
        "Acompanhe o que está sendo votado hoje, as próximas pautas (PECs, PLs e requerimentos) e o resultado das votações recentes com lista de votos nominais."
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
