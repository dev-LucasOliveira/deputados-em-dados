import {
  TIPOS_MATERIA, chaveMateria, citacao, classificar, isDeliberativo, isPlenario,
  norm, proximoPasso, statusPauta, tituloSimples,
} from "./pautas-regras.js";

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

const get = (path, ttl = 600_000) => fetchCamara(path, { ttl }).then((r) => r.dados);

// A data "de hoje" é a de Brasília, não a UTC.
const diaIso = (offset = 0) =>
  new Date(Date.now() + offset * 86_400_000).toLocaleDateString("en-CA", { timeZone: "America/Sao_Paulo" });

function diaLegivel(iso) {
  const dia = iso.slice(0, 10);
  const data = new Date(`${dia}T12:00:00`);
  const semana = data.toLocaleDateString("pt-BR", { weekday: "long" }).replace("-feira", "");
  const curta = `${dia.slice(8, 10)}/${dia.slice(5, 7)}`;
  if (dia === diaIso()) return `hoje, ${curta}`;
  if (dia === diaIso(1)) return `amanhã, ${curta}`;
  return `${semana}, ${curta}`;
}

const horaDe = (iso) => (iso && iso.length > 11 ? iso.slice(11, 16).replace(":", "h") : "");

const situacaoEvento = (ev) => norm(ev.situacao);
const aoVivo = (ev) => situacaoEvento(ev).includes("andamento");
const terminou = (ev) => /encerrad|cancelad/.test(situacaoEvento(ev));

const linkOficial = (id) =>
  h("a", { href: `https://www.camara.leg.br/propostas-legislativas/${id}`, target: "_blank", rel: "noopener", class: "pt-link" }, "Texto oficial ↗");

const aviso = (texto, tentar) =>
  h(
    "div",
    { class: "pt-vazio" },
    h("p", null, texto),
    tentar ? h("button", { type: "button", class: "btn-outline btn-sm", onclick: tentar }, "Tentar de novo") : null
  );

// ---------- Meu deputado ----------
const CHAVE_DEP = "qp.meuDeputado";
const lerDep = () => {
  try {
    return JSON.parse(localStorage.getItem(CHAVE_DEP));
  } catch {
    return null;
  }
};

let listaDeputados;
const carregarDeputados = () => (listaDeputados ||= fetch("data/deputados.json").then((r) => r.json()));

function seletorDeputado(aoMudar) {
  const caixa = h("div", { class: "pt-meudep" });

  function desenhar() {
    const dep = lerDep();
    if (dep) {
      caixa.replaceChildren(
        h("span", null, "Mostrando o voto de ", h("a", { href: `#/deputado/${dep.id}` }, dep.nome)),
        h("button", { type: "button", class: "btn-outline btn-sm", onclick: () => salvar(null) }, "Trocar")
      );
      return;
    }
    const lista = h("datalist", { id: "pt-deps" });
    const input = h("input", { id: "pt-dep", type: "search", list: "pt-deps", placeholder: "Nome do deputado", autocomplete: "off" });
    caixa.replaceChildren(h("label", { for: "pt-dep" }, "Ver como votou o seu deputado"), input, lista);
    carregarDeputados()
      .then((deps) => {
        const rotulo = (d) => `${d.nome} (${d.siglaPartido}/${d.siglaUf})`;
        lista.replaceChildren(...deps.map((d) => h("option", { value: rotulo(d) })));
        input.addEventListener("change", () => {
          const d = deps.find((x) => rotulo(x) === input.value);
          if (d) salvar({ id: d.id, nome: d.nome });
        });
      })
      .catch(() => caixa.replaceChildren());
  }

  function salvar(dep) {
    try {
      if (dep) localStorage.setItem(CHAVE_DEP, JSON.stringify(dep));
      else localStorage.removeItem(CHAVE_DEP);
    } catch {
      /* sem armazenamento local: a escolha não é lembrada */
    }
    desenhar();
    aoMudar();
  }

  desenhar();
  return caixa;
}

// ---------- O que vai ser votado ----------
function assuntosDaPauta(itens) {
  const porId = new Map();
  for (const item of itens) {
    const rel = item.proposicaoRelacionada_;
    const prop = rel?.ementa ? rel : item.proposicao_;
    if (!prop?.id) continue;
    const status = statusPauta(item.topico);
    const atual = porId.get(prop.id);
    if (!atual || status.ordem < atual.status.ordem) porId.set(prop.id, { prop, status });
  }
  return [...porId.values()].sort((a, b) => a.status.ordem - b.status.ordem);
}

function cartaoPauta({ prop, status }) {
  const { titulo, altera } = tituloSimples(prop.ementa);
  const codigo = `${prop.siglaTipo} ${prop.numero}/${prop.ano}`;
  return h(
    "article",
    { class: "pt-card" },
    h("span", { class: "pt-selo espera" }, status.rotulo),
    h("h3", { class: "pt-titulo" }, titulo || codigo),
    altera ? h("p", { class: "pt-texto" }, `Altera: ${altera}`) : null,
    h("p", { class: "pt-rodape" }, h("span", null, codigo), linkOficial(prop.id))
  );
}

/** Lista de assuntos de uma reunião, carregada sob demanda. */
function pautaDoEvento(ev, limite = 6) {
  const caixa = h("div", { class: "pt-lista" });
  async function carregar() {
    caixa.replaceChildren(h("p", { class: "pt-carregando" }, "Carregando a pauta…"));
    try {
      const assuntos = assuntosDaPauta((await get(`/eventos/${ev.id}/pauta`, 120_000)) || []);
      if (!assuntos.length) {
        caixa.replaceChildren(aviso("A Câmara ainda não publicou os assuntos desta reunião."));
        return;
      }
      const cartoes = assuntos.map(cartaoPauta);
      const resto = cartoes.splice(limite);
      caixa.replaceChildren(...cartoes);
      if (resto.length) {
        const mais = h(
          "button",
          {
            type: "button",
            class: "btn-outline btn-sm pt-mais",
            onclick: () => {
              mais.replaceWith(...resto);
            },
          },
          `Ver mais ${resto.length} assuntos`
        );
        caixa.append(mais);
      }
    } catch {
      caixa.replaceChildren(aviso("A Câmara não respondeu.", carregar));
    }
  }
  return { caixa, carregar };
}

function blocoPlenario(ev) {
  const { caixa, carregar } = pautaDoEvento(ev);
  carregar();
  const quem = (ev.orgaos || []).some((o) => o.sigla === "CN") ? "Congresso (deputados e senadores)" : "Plenário (todos os deputados)";
  return h(
    "div",
    { class: "pt-reuniao" },
    h(
      "p",
      { class: "pt-quando" },
      `${diaLegivel(ev.dataHoraInicio)} · ${horaDe(ev.dataHoraInicio)} · ${quem}`,
      aoVivo(ev) && ev.urlRegistro
        ? h("a", { href: ev.urlRegistro, target: "_blank", rel: "noopener", class: "pt-link" }, "Assistir ↗")
        : null
    ),
    caixa
  );
}

function reuniaoComissao(ev) {
  const { caixa, carregar } = pautaDoEvento(ev, 4);
  let carregou = false;
  const nome = (ev.orgaos || []).map((o) => o.nome || o.apelido || o.sigla).join(", ");
  const el = h(
    "details",
    { class: "pt-dobra" },
    h("summary", null, h("strong", null, nome), h("span", null, `${diaLegivel(ev.dataHoraInicio)} · ${horaDe(ev.dataHoraInicio)}`)),
    caixa
  );
  el.addEventListener("toggle", () => {
    if (el.open && !carregou) {
      carregou = true;
      carregar();
    }
  });
  return el;
}

// ---------- O que acabou de ser decidido ----------
async function buscarMateria(ref, afetadas) {
  // Antes de 2019, o projeto de decreto legislativo tinha a sigla PDC.
  const siglas = ref.sigla === "PDL" ? ["PDL", "PDC"] : [ref.sigla];
  const igual = (p) => siglas.includes(p.siglaTipo) && Number(p.numero) === ref.numero && Number(p.ano) === ref.ano;
  let achada = (afetadas || []).find(igual);
  for (const sigla of siglas) {
    if (achada) break;
    achada = (await get(`/proposicoes?siglaTipo=${sigla}&numero=${ref.numero}&ano=${ref.ano}`))?.[0];
  }
  return achada ? get(`/proposicoes/${achada.id}`) : null;
}

/**
 * Descobre de qual projeto trata um grupo de votações.
 * O número citado no texto da votação manda: o vínculo `proposicoesAfetadas`
 * da API às vezes aponta para outra proposta.
 */
async function resolverAssunto(grupo) {
  const citada = grupo.votos.map((v) => citacao(v.descricao)).find(Boolean);
  const alvo = [...grupo.votos].sort((a, b) => b.info.peso - a.info.peso)[0];
  const det = await get(`/votacoes/${encodeURIComponent(alvo.id)}`);

  let ref = citada;
  if (!ref) {
    const base = await get(`/proposicoes/${grupo.idBase}`).catch(() => null);
    if (base && TIPOS_MATERIA.includes(base.siglaTipo)) {
      return { ref: { sigla: base.siglaTipo, numero: base.numero, ano: base.ano }, prop: base };
    }
    ref = citacao(base?.ementa);
  }
  if (!ref) return null;
  return { ref, prop: await buscarMateria(ref, det?.proposicoesAfetadas) };
}

function agrupar(votacoes) {
  const grupos = new Map();
  for (const v of votacoes) {
    if (v.siglaOrgao !== "PLEN") continue;
    const idBase = String(v.id).split("-")[0];
    if (!grupos.has(idBase)) grupos.set(idBase, { idBase, votos: [] });
    grupos.get(idBase).votos.push({ ...v, info: classificar(v.descricao, v.aprovacao) });
  }
  return [...grupos.values()];
}

function placar(votos) {
  const n = { sim: 0, nao: 0, outros: 0 };
  for (const v of votos) {
    const t = norm(v.tipoVoto);
    n[t === "sim" ? "sim" : t === "nao" ? "nao" : "outros"]++;
  }
  const total = n.sim + n.nao + n.outros;
  return h(
    "div",
    { class: "pt-placar" },
    h(
      "div",
      { class: "pt-barra", "aria-hidden": "true" },
      h("span", { class: "sim", style: `width:${(100 * n.sim) / total}%` }),
      h("span", { class: "nao", style: `width:${(100 * n.nao) / total}%` })
    ),
    h("p", null, h("strong", null, `${n.sim} a favor`), " · ", h("strong", null, `${n.nao} contra`), n.outros ? ` · ${n.outros} outros` : "")
  );
}

function listaVotos(votos) {
  const grade = h("div", { class: "pauta-votos-grid" });
  const busca = h("input", { type: "search", class: "pauta-votos-search", placeholder: "Nome, partido ou estado", "aria-label": "Filtrar votos" });
  function desenhar() {
    const q = norm(busca.value);
    grade.replaceChildren(
      ...votos
        .filter((vt) => {
          const d = vt.deputado_ || {};
          return norm(`${d.nome} ${d.siglaPartido} ${d.siglaUf} ${vt.tipoVoto}`).includes(q);
        })
        .map((vt) => {
          const d = vt.deputado_ || {};
          const t = norm(vt.tipoVoto);
          return h(
            "div",
            { class: "pauta-voto-row" },
            h("a", { href: `#/deputado/${d.id}` }, `${d.nome} (${d.siglaPartido}/${d.siglaUf})`),
            h("span", { class: `pauta-voto-pill ${t === "sim" ? "sim" : t === "nao" ? "nao" : "outro"}` }, vt.tipoVoto)
          );
        })
    );
  }
  busca.addEventListener("input", desenhar);
  desenhar();
  return h("div", { class: "pauta-votos-box" }, busca, grade);
}

function linhaMeuVoto(votos) {
  const dep = lerDep();
  if (!dep || !votos?.length) return null;
  const meu = votos.find((v) => v.deputado_?.id === dep.id);
  return h("p", { class: "pt-meuvoto" }, meu ? `${dep.nome} votou: ${meu.tipoVoto}` : `${dep.nome} não registrou voto`);
}

function cartaoDecisao(a) {
  const { info } = a.principal;
  const { titulo, altera } = tituloSimples(a.prop?.ementa);
  const codigo = chaveMateria(a.ref);
  const depois = proximoPasso(a.ref.sigla, info.tipo, a.prop?.statusProposicao?.descricaoSituacao);
  const nominal = a.lista?.length > 0;
  const passos = [...a.votos].sort((x, y) => x.dataHoraRegistro.localeCompare(y.dataHoraRegistro));
  // Se as votações atravessam mais de um dia, só a hora embaralha a ordem.
  const variosDias = new Set(passos.map((v) => v.dataHoraRegistro.slice(0, 10))).size > 1;
  const quando = (iso) => (variosDias ? `${iso.slice(8, 10)}/${iso.slice(5, 7)}, ${horaDe(iso)}` : horaDe(iso));

  return h(
    "article",
    { class: "pt-card" },
    h("span", { class: `pt-selo ${info.tom}` }, info.rotulo || "Em discussão"),
    h("h3", { class: "pt-titulo" }, titulo || codigo),
    altera ? h("p", { class: "pt-texto" }, `Altera: ${altera}`) : null,
    nominal ? placar(a.lista) : null,
    nominal ? linhaMeuVoto(a.lista) : null,
    a.lista && !nominal
      ? h("p", { class: "pt-nota" }, "Votação sem registro individual: não dá para saber como cada deputado votou.")
      : null,
    depois ? h("p", { class: "pt-texto" }, h("strong", null, "E agora? "), depois) : null,
    nominal
      ? h("details", { class: "pt-dobra" }, h("summary", null, "Como cada deputado votou"), listaVotos(a.lista))
      : null,
    passos.length > 1
      ? h(
          "details",
          { class: "pt-dobra" },
          h("summary", null, `Passo a passo (${passos.length} votações)`),
          h("ol", { class: "pt-passos" }, ...passos.map((v) => h("li", { title: v.descricao }, `${quando(v.dataHoraRegistro)} · ${v.info.frase}`)))
        )
      : null,
    h("p", { class: "pt-rodape" }, h("span", null, `${codigo} · ${diaLegivel(a.data)}`), a.prop ? linkOficial(a.prop.id) : null)
  );
}

function secaoDecididos() {
  const lista = h("div", { class: "pt-lista" });
  const mais = h("button", { type: "button", class: "btn-outline btn-sm pt-mais", hidden: true }, "Ver decisões anteriores");
  const assuntos = new Map(); // "PL 1/2026" -> assunto
  let fila = [];
  let semAssunto = 0;

  function desenhar() {
    const ordenados = [...assuntos.values()].sort(
      (a, b) => b.data.slice(0, 10).localeCompare(a.data.slice(0, 10)) || b.principal.info.peso - a.principal.info.peso
    );
    lista.replaceChildren(
      ...ordenados.map(cartaoDecisao),
      ...(semAssunto
        ? [h("p", { class: "pt-nota" }, semAssunto > 1
              ? `Fora da lista: ${semAssunto} votações internas ou sem projeto identificado.`
              : "Fora da lista: 1 votação interna ou sem projeto identificado.")]
        : [])
    );
  }

  async function carregarLote() {
    mais.disabled = true;
    const lote = fila.splice(0, 8);
    await Promise.all(
      lote.map(async (grupo) => {
        try {
          const r = await resolverAssunto(grupo);
          if (!r) {
            semAssunto += grupo.votos.length;
            return;
          }
          const chave = chaveMateria(r.ref);
          const a = assuntos.get(chave) || { ...r, votos: [] };
          a.prop ||= r.prop;
          a.votos.push(...grupo.votos);
          assuntos.set(chave, a);
        } catch {
          fila.push(grupo); // fica para a próxima tentativa
        }
      })
    );

    await Promise.all(
      [...assuntos.values()].map(async (a) => {
        const principal = [...a.votos].sort(
          (x, y) => y.info.peso - x.info.peso || y.dataHoraRegistro.localeCompare(x.dataHoraRegistro)
        )[0];
        if (principal.id === a.principal?.id && a.lista) return;
        a.principal = principal;
        a.data = a.votos.map((v) => v.dataHoraRegistro).sort().at(-1);
        a.lista = await get(`/votacoes/${encodeURIComponent(principal.id)}/votos`).catch(() => null);
      })
    );

    desenhar();
    mais.disabled = false;
    mais.hidden = !fila.length;
  }

  async function carregar() {
    lista.replaceChildren(h("p", { class: "pt-carregando" }, "Organizando as últimas votações…"));
    try {
      fila = agrupar((await get("/votacoes?itens=100&ordem=DESC&ordenarPor=dataHoraRegistro", 60_000)) || []);
      await carregarLote();
      if (!assuntos.size) lista.replaceChildren(aviso("Não foi possível montar as últimas decisões.", carregar));
    } catch {
      lista.replaceChildren(aviso("A Câmara não respondeu.", carregar));
    }
  }

  mais.addEventListener("click", carregarLote);
  carregar();
  return { el: h("div", null, lista, mais), redesenhar: () => assuntos.size && desenhar() };
}

// ---------- Página ----------
export async function paginaPautas() {
  const resumo = h("p", { class: "pt-resumo" }, "Consultando a agenda da Câmara…");
  const proximas = h("div", null, h("p", { class: "pt-carregando" }, "Carregando…"));
  const comissoes = h("div", { class: "pt-lista" });
  const rodape = h("p", { class: "pt-nota" });
  let assinatura = "";

  async function carregarAgenda() {
    try {
      const eventos = (
        await get(`/eventos?dataInicio=${diaIso()}&dataFim=${diaIso(14)}&itens=100&ordem=ASC&ordenarPor=dataHoraInicio`, 30_000)
      )
        .filter((e) => isDeliberativo(e) && !terminou(e))
        .sort((a, b) => a.dataHoraInicio.localeCompare(b.dataHoraInicio));

      rodape.textContent = `Dados oficiais da Câmara, consultados às ${new Date().toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" })}. Um assunto na pauta pode ser adiado.`;

      const nova = JSON.stringify(eventos.map((e) => [e.id, e.situacao, e.dataHoraInicio]));
      if (nova === assinatura) return;
      assinatura = nova;

      const plenario = eventos.filter(isPlenario);
      const vivo = plenario.find(aoVivo);
      const primeira = vivo || plenario[0];

      resumo.textContent = vivo
        ? "Os deputados estão votando agora."
        : primeira
          ? `Próxima votação de todos os deputados: ${diaLegivel(primeira.dataHoraInicio)}, às ${horaDe(primeira.dataHoraInicio)}.`
          : "Não há votação de todos os deputados marcada para os próximos 14 dias.";

      if (primeira) {
        const outras = plenario.filter((e) => e !== primeira);
        proximas.replaceChildren(
          blocoPlenario(primeira),
          ...outras.map((ev) => {
            const el = h("details", { class: "pt-dobra" }, h("summary", null, `Depois: ${diaLegivel(ev.dataHoraInicio)} · ${horaDe(ev.dataHoraInicio)}`));
            el.addEventListener("toggle", () => el.open && el.children.length === 1 && el.append(blocoPlenario(ev)));
            return el;
          })
        );
      } else {
        proximas.replaceChildren(aviso("Nada marcado por enquanto."));
      }

      const demais = eventos.filter((e) => !isPlenario(e));
      const reunioes = demais.map(reuniaoComissao);
      const resto = reunioes.splice(5);
      comissoes.replaceChildren(...(reunioes.length ? reunioes : [aviso("Nenhuma reunião marcada.")]));
      if (resto.length) {
        const mais = h(
          "button",
          { type: "button", class: "btn-outline btn-sm pt-mais", onclick: () => mais.replaceWith(...resto) },
          `Ver mais ${resto.length} reuniões`
        );
        comissoes.append(mais);
      }
    } catch {
      if (assinatura) return; // mantém o que já está na tela
      resumo.textContent = "Não conseguimos consultar a agenda agora.";
      proximas.replaceChildren(aviso("A Câmara não respondeu.", carregarAgenda));
    }
  }

  const decididos = secaoDecididos();
  carregarAgenda();

  const timer = window.setInterval(() => {
    if (document.visibilityState === "visible") carregarAgenda();
  }, 60_000);
  window.addEventListener("hashchange", () => window.clearInterval(timer), { once: true });

  return h(
    "section",
    { class: "container section-pad pt" },
    h("h1", null, "O que a Câmara está decidindo"),
    resumo,
    seletorDeputado(decididos.redesenhar),
    h("h2", null, "Vai ser votado"),
    proximas,
    h("h2", null, "Acabou de ser decidido"),
    decididos.el,
    h("h2", null, "Nas comissões"),
    h("p", { class: "pt-nota" }, "Grupos menores de deputados que analisam os projetos antes do Plenário."),
    comissoes,
    rodape
  );
}
