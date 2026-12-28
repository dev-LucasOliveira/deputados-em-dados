import {
  TIPOS_MATERIA, chaveMateria, citacao, classificar, isDeliberativo, isPlenario,
  norm, proximoPasso, statusPauta, tituloSimples,
} from "./pautas-regras.js";
import { caminho, enderecoDe, legislaturas } from "./legislatura.js";
import { noEndereco, real } from "./rotas.js";
import { icone } from "./icones.js";

const CAMARA_API = "https://dadosabertos.camara.leg.br/api/v2";

export function h(tag, attrs = {}, ...kids) {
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

/** Abre o menu de envio do aparelho ou, onde não há, copia o link. A prévia de cada link sai de api/previa.mjs. */
export function botaoEnviar(tela, titulo, texto = "Compartilhar") {
  const botao = h("button", { type: "button", class: "btn-outline btn-sm" }, texto);
  botao.addEventListener("click", async () => {
    const url = `${location.origin}${real(tela)}`;
    try {
      if (navigator.share) await navigator.share({ title: titulo, url });
      else {
        await navigator.clipboard.writeText(url);
        botao.textContent = "Link copiado";
      }
    } catch (err) {
      if (err?.name !== "AbortError") window.prompt("Copie o link:", url);
    }
  });
  return botao;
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

export const get = (path, ttl = 600_000) => fetchCamara(path, { ttl }).then((r) => r.dados);

// A data "de hoje" é a de Brasília, não a UTC.
const diaIso = (offset = 0) =>
  new Date(Date.now() + offset * 86_400_000).toLocaleDateString("en-CA", { timeZone: "America/Sao_Paulo" });

export function diaLegivel(iso) {
  const dia = iso.slice(0, 10);
  const data = new Date(`${dia}T12:00:00`);
  const semana = data.toLocaleDateString("pt-BR", { weekday: "long" }).replace("-feira", "");
  const curta = `${dia.slice(8, 10)}/${dia.slice(5, 7)}`;
  if (dia === diaIso()) return `hoje, ${curta}`;
  if (dia === diaIso(1)) return `amanhã, ${curta}`;
  return `${semana}, ${curta}`;
}

const horaDe = (iso) => (iso && iso.length > 11 ? iso.slice(11, 16).replace(":", "h") : "");

const diaHora = (iso) => [diaLegivel(iso), horaDe(iso)].filter(Boolean).join(", às ");

/** Lista de acontecimentos com a data em coluna própria. */
export const linhaPasso = (quando, texto, title) => h("li", { title }, h("strong", null, quando), h("span", null, texto));

const situacaoEvento = (ev) => norm(ev.situacao);
const aoVivo = (ev) => situacaoEvento(ev).includes("andamento");
const terminou = (ev) => /encerrad|cancelad/.test(situacaoEvento(ev));

/** Link para fora do site, sempre com o mesmo ícone e em outra aba. */
export const linkFora = (href, texto) =>
  h("a", { href, target: "_blank", rel: "noopener", class: "pt-link" }, texto, icone("externo", 15));

export const linkOficial = (id) => linkFora(`https://www.camara.leg.br/propostas-legislativas/${id}`, "Texto oficial");

const linkProposta = (id, texto) => h("a", { href: `#/proposta/${id}` }, texto);

export const aviso = (texto, tentar) =>
  h(
    "div",
    { class: "pt-vazio" },
    h("p", null, texto),
    tentar ? h("button", { type: "button", class: "btn-outline btn-sm", onclick: tentar }, "Tentar de novo") : null
  );

// ---------- Meu deputado ----------
const CHAVE_DEP = "qp.meuDeputado";
export const lerDep = () => {
  try {
    return JSON.parse(localStorage.getItem(CHAVE_DEP));
  } catch {
    return null;
  }
};

let listaDeputados;
export const carregarDeputados = () => (listaDeputados ||= caminho("data/deputados.json").then((u) => fetch(u)).then((r) => r.json()));

export function seletorDeputado(aoMudar) {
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
    // Lista própria: o <datalist> do navegador quase não aparece em vários aparelhos.
    const lista = h("ul", { class: "pt-sugestoes", "aria-live": "polite" });
    const input = h("input", { type: "search", placeholder: "Digite o nome ou o estado", "aria-label": "Nome do seu deputado", autocomplete: "off" });
    caixa.replaceChildren(h("span", null, "Ver como votou o seu deputado"), input, lista);
    input.addEventListener("input", async () => {
      const termos = norm(input.value).split(/\s+/).filter(Boolean);
      if (norm(input.value).trim().length < 2) return lista.replaceChildren();
      let deps;
      try {
        deps = await carregarDeputados();
      } catch {
        listaDeputados = null;
        return lista.replaceChildren(h("li", null, "Não foi possível carregar os nomes."));
      }
      const achados = deps
        .filter((d) => {
          const texto = norm(`${d.nome} ${d.siglaPartido} ${d.siglaUf}`);
          return termos.every((t) => texto.includes(t));
        })
        .slice(0, 6);
      lista.replaceChildren(
        ...(achados.length
          ? achados.map((d) =>
              h("li", null, h("button", { type: "button", onclick: () => salvar({ id: d.id, nome: d.nome }) }, `${d.nome} (${d.siglaPartido}/${d.siglaUf})`)))
          : [h("li", null, "Nenhum deputado com esse nome.")])
      );
    });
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
    h("h3", { class: "pt-titulo" }, linkProposta(prop.id, titulo || codigo)),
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
      h("span", null, `${diaHora(ev.dataHoraInicio)}: ${quem}`),
      aoVivo(ev) && ev.urlRegistro
        ? linkFora(ev.urlRegistro, "Assistir")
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
    h("summary", null, h("strong", null, nome), h("span", null, diaHora(ev.dataHoraInicio))),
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

export function placar(votos) {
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
    h("p", null, h("strong", null, `${n.sim} a favor`), n.outros ? ", " : " e ", h("strong", null, `${n.nao} contra`), n.outros ? ` e ${n.outros} ${n.outros > 1 ? "outros" : "outro"}` : "")
  );
}

export function listaVotos(votos) {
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

export function linhaMeuVoto(votos) {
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
    h("h3", { class: "pt-titulo" }, a.prop ? linkProposta(a.prop.id, titulo || codigo) : titulo || codigo),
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
          h("ol", { class: "pt-passos" }, ...passos.map((v) => linhaPasso(quando(v.dataHoraRegistro), v.info.frase, v.descricao)))
        )
      : null,
    h("p", { class: "pt-rodape" }, h("span", null, `${codigo}, ${diaLegivel(a.data)}`), a.prop ? linkOficial(a.prop.id) : null)
  );
}

// ---------- Histórico de um deputado ----------
const NOME_VOTO = { S: "Sim", N: "Não", A: "Abstenção", O: "Obstrução", P: "Presidia a sessão" };
const POR_PAGINA = 10;
const idBaseDe = (id) => String(id).split("-")[0];

const MESES = ["Janeiro", "Fevereiro", "Março", "Abril", "Maio", "Junho", "Julho", "Agosto", "Setembro", "Outubro", "Novembro", "Dezembro"];
const classeVoto = (voto) => (voto === "Sim" ? "sim" : voto === "Não" ? "nao" : "outro");

/** Uma linha da lista: o voto em coluna fixa, para comparar de relance. */
function linhaVoto(a, simples = false) {
  const { principal } = a;
  const { titulo } = tituloSimples(a.prop?.ementa);
  const codigo = chaveMateria(a.ref);
  // Espaço fixo dentro do placar e do código: não se separam na quebra de linha.
  const placarTexto = principal.placar ? `, ${principal.placar[0]} a ${principal.placar[1]}`.replace(" a ", "\u00a0a\u00a0") : "";
  const detalhes = simples ? [principal.info.frase] : [
    codigo.replace(" ", "\u00a0"),
    `${principal.info.frase}${placarTexto}`,
    principal.gov ? `Governo orientou ${principal.gov}` : null,
    principal.antiga ? "Registro do serviço antigo da Câmara" : null,
  ].filter(Boolean);
  return h(
    a.prop ? "a" : "div",
    { class: "pt-linha", href: a.prop ? `#/proposta/${a.prop.id}` : null },
    h("span", { class: `pauta-voto-pill ${classeVoto(principal.meu)}` }, principal.meu || "Sem voto"),
    h("span", { class: "pt-linha-titulo" }, titulo || codigo),
    h("span", { class: "pt-linha-data" }, `${a.data.slice(8, 10)}/${a.data.slice(5, 7)}${Date.now() - Date.parse(a.data.slice(0, 10)) > 3e10 ? `/${a.data.slice(0, 4)}` : ""}`),
    h("span", { class: "pt-linha-meta" }, `${detalhes.join(". ")}.`)
  );
}

/**
 * Junta o histórico coletado (`votacoes.json` + votos do deputado) com as
 * votações ao vivo posteriores a ele. Um grupo por proposta, do mais recente
 * para o mais antigo, só onde o deputado votou ao menos uma vez.
 */
async function gruposDoDeputado(dep, meusVotos, votacoes) {
  const meus = new Map(meusVotos.map(([i, cod]) => [votacoes[i].id, NOME_VOTO[cod]]));
  const grupos = new Map();
  const juntar = (v) => {
    const idBase = idBaseDe(v.id);
    if (!grupos.has(idBase)) grupos.set(idBase, { idBase, votos: [] });
    const nums = (v.descricao || "").match(/Sim:\s*(\d+);\s*n[ãa]o:\s*(\d+)/i);
    grupos.get(idBase).votos.push({ placar: nums && [nums[1], nums[2]], ...v, info: classificar(v.descricao, v.aprovacao) });
  };
  for (const v of votacoes) juntar({ ...v, meu: meus.get(v.id) });

  let semAoVivo = false;
  // Legislatura encerrada: as votações de agora são de outros deputados.
  const { arquivada } = await legislaturas();
  if (!arquivada) try {
    const conhecidas = new Set(votacoes.map((v) => v.id));
    const corte = votacoes.reduce((m, v) => (v.data > m ? v.data : m), "");
    const recentes = ((await get("/votacoes?itens=100&ordem=DESC&ordenarPor=dataHoraRegistro", 60_000)) || []).filter(
      // Só as que trazem placar no texto: votação simbólica não tem voto individual.
      (v) => v.siglaOrgao === "PLEN" && !conhecidas.has(v.id) && v.dataHoraRegistro.slice(0, 10) >= corte && /Sim:\s*\d/i.test(v.descricao || "")
    );
    await Promise.all(
      recentes.map(async (v) => {
        const lista = await get(`/votacoes/${encodeURIComponent(v.id)}/votos`).catch(() => {
          semAoVivo = true;
          return null;
        });
        if (!lista?.length) return; // sem registro individual
        const conta = (voto) => lista.filter((x) => norm(x.tipoVoto) === voto).length;
        juntar({
          ...v,
          data: v.dataHoraRegistro,
          meu: lista.find((x) => x.deputado_?.id === dep.id)?.tipoVoto,
          placar: [conta("sim"), conta("nao")],
        });
      })
    );
  } catch {
    semAoVivo = true;
  }

  const lista = [...grupos.values()].filter((g) => g.votos.some((v) => v.meu));
  for (const g of lista) {
    g.data = g.votos.reduce((m, v) => (v.data > m ? v.data : m), "");
    g.principal = [...g.votos].sort((x, y) => y.info.peso - x.info.peso || y.data.localeCompare(x.data))[0];
  }
  lista.sort((a, b) => b.data.slice(0, 10).localeCompare(a.data.slice(0, 10)) || b.principal.info.peso - a.principal.info.peso);
  return { lista, semAoVivo };
}

/** De qual projeto trata cada grupo. Consulta as propostas em uma só chamada. */
async function assuntosDe(grupos, materias = {}) {
  // O que a coleta já resolveu não vai à API; o resto é consultado na hora.
  const faltam = grupos.filter((g) => !(g.idBase in materias));
  const bases = (faltam.length && (await get(`/proposicoes?id=${faltam.map((g) => g.idBase).join(",")}&itens=100`))) || [];
  const porId = new Map(bases.map((p) => [String(p.id), p]));
  return Promise.all(
    grupos.map(async (g) => {
      if (g.idBase in materias) return daColeta(g, materias[g.idBase]);
      const base = porId.get(g.idBase);
      let ref = g.votos.map((v) => citacao(v.descricao)).find(Boolean);
      if (!ref && base && TIPOS_MATERIA.includes(base.siglaTipo)) {
        ref = { sigla: base.siglaTipo, numero: base.numero, ano: base.ano };
      }
      ref ||= citacao(base?.ementa);
      if (!ref) return null;
      const siglas = ref.sigla === "PDL" ? ["PDL", "PDC"] : [ref.sigla];
      let prop = base && siglas.includes(base.siglaTipo) && base.numero === ref.numero && base.ano === ref.ano ? base : null;
      for (const sigla of siglas) {
        if (prop) break;
        prop = (await get(`/proposicoes?siglaTipo=${sigla}&numero=${ref.numero}&ano=${ref.ano}`))?.[0];
      }
      return { ...g, ref, prop };
    })
  );
}

/** Entrada de `materias.json` no formato de `assuntosDe`. */
function daColeta(g, m) {
  if (!m) return null;
  const [sigla, numero, ano, id, ementa] = m;
  return { ...g, ref: { sigla, numero, ano }, prop: id ? { id, ementa } : null };
}

/** Ementas salvas pela coleta; sem o arquivo, tudo vem da API. */
export const lerMaterias = () => caminho("data/materias.json").then((u) => fetch(u)).then((r) => (r.ok ? r.json() : {})).catch(() => ({}));

/** Texto em que a busca procura: título simples, ementa, número e termos de indexação da Câmara. */
function textoBusca(g, materias) {
  const a = daColeta(g, materias[g.idBase]);
  if (a) return norm(`${tituloSimples(a.prop?.ementa).titulo} ${a.prop?.ementa || ""} ${chaveMateria(a.ref)} ${materias[g.idBase][5] || ""}`);
  // Votação posterior à coleta: só dá para procurar pelo número citado.
  const ref = g.votos.map((v) => citacao(v.descricao)).find(Boolean);
  return ref ? norm(chaveMateria(ref)) : "";
}

/**
 * Votos de um deputado, uma linha por proposta, separados por mês.
 * Com `resumo`, mostra só as 3 últimas e um botão para ver todas.
 */
export function secaoVotosDe(dep, meusVotos, votacoes, { resumo = false, verTodas } = {}) {
  const porPagina = resumo ? 4 : 20;
  const lista = h("div", { class: "pt-linhas" });
  const estado = h("div", { "aria-live": "polite" });
  const alerta = h("p", { class: "pt-nota", hidden: true }, "A Câmara não respondeu agora: as votações mais novas podem estar faltando.");
  const mais = h("button", { type: "button", class: "btn-outline btn-sm pt-mais", hidden: true }, "Ver decisões anteriores");

  let voto = ""; // "", "sim", "nao" ou "outro"
  const botoes = [["", "Todos"], ["sim", "Sim"], ["nao", "Não"], ["outro", "Outros"]].map(([valor, rotulo]) =>
    h("button", { type: "button", class: "pt-chip", "aria-pressed": String(valor === voto), onclick: (e) => {
      voto = valor;
      for (const b of botoes) b.setAttribute("aria-pressed", String(b === e.currentTarget));
      reiniciar();
    } }, rotulo));
  const ano = h("select", { class: "pt-ano", "aria-label": "Ano" }, h("option", { value: "" }, "Todos os anos"));
  ano.addEventListener("change", () => reiniciar());
  const busca = h("input", { type: "search", class: "pt-busca", placeholder: "Buscar por assunto ou número", "aria-label": "Buscar votações por assunto ou número" });
  let espera;
  busca.addEventListener("input", () => {
    clearTimeout(espera);
    espera = setTimeout(reiniciar, 250);
  });

  let grupos;
  let materias;
  let filtrados;
  let proximo;
  let mostradas; // "PL 1/2026": a mesma proposta pode vir de mais de um grupo
  let mes;
  let rodada = 0; // descarta respostas de um filtro que já mudou

  function reiniciar() {
    rodada++;
    lista.replaceChildren();
    filtrados = null;
    carregar();
  }

  async function carregar() {
    const minha = rodada;
    mais.disabled = true;
    mais.hidden = !lista.childElementCount;
    estado.replaceChildren(h("p", { class: "pt-carregando" }, "Carregando as votações…"));
    try {
      if (!grupos) {
        const [r, salvas] = await Promise.all([gruposDoDeputado(dep, meusVotos, votacoes), lerMaterias()]);
        if (grupos) return; // outra chamada terminou antes
        grupos = r.lista;
        materias = salvas;
        alerta.hidden = !r.semAoVivo;
        const anos = [...new Set(grupos.map((g) => g.data.slice(0, 4)))];
        ano.append(...anos.map((a) => h("option", { value: a }, a)));
        return reiniciar();
      }
      if (!filtrados) {
        const termos = norm(busca.value).split(/\s+/).filter(Boolean);
        filtrados = grupos.filter((g) => {
          if ((voto && classeVoto(g.principal.meu) !== voto) || (ano.value && !g.data.startsWith(ano.value))) return false;
          const texto = termos.length ? textoBusca(g, materias) : "";
          return termos.every((t) => texto.includes(t));
        });
        proximo = 0;
        mostradas = new Set();
        mes = "";
      }
      let faltam = porPagina;
      while (faltam > 0 && proximo < filtrados.length) {
        const lote = filtrados.slice(proximo, proximo + faltam);
        const assuntos = await assuntosDe(lote, materias);
        if (minha !== rodada) return;
        proximo += lote.length; // só avança se a consulta deu certo
        for (const a of assuntos) {
          if (!a || mostradas.has(chaveMateria(a.ref))) continue;
          mostradas.add(chaveMateria(a.ref));
          const doItem = a.data.slice(0, 7);
          if (!resumo && doItem !== mes) {
            mes = doItem;
            lista.append(h("h3", { class: "pt-mes" }, `${MESES[Number(doItem.slice(5)) - 1]} ${doItem.slice(0, 4)}`));
          }
          lista.append(linhaVoto(a, resumo));
          faltam--;
        }
      }
      const fim = proximo >= filtrados.length;
      estado.replaceChildren(...(!mostradas.size && fim ? [aviso("Nenhuma votação encontrada.")] : []));
      mais.hidden = resumo || fim;
    } catch {
      if (minha !== rodada) return;
      estado.replaceChildren(aviso("A Câmara não respondeu.", carregar));
      mais.hidden = true;
    }
    mais.disabled = false;
  }

  mais.addEventListener("click", carregar);
  carregar();
  return h(
    "div",
    { class: "pt-votos" },
    resumo ? null : busca,
    resumo ? null : h("div", { class: "pt-filtros" }, ...botoes, ano),
    resumo ? null : h("p", { class: "pt-nota" }, "Uma linha por proposta, neste mandato. Só entram votações sobre projetos em que o voto de cada deputado fica registrado; votações internas ficam de fora."),
    alerta,
    lista,
    estado,
    mais,
    resumo ? h("button", { type: "button", class: "btn-outline btn-sm pt-mais", onclick: verTodas }, "Ver todos os votos") : null
  );
}

/** Últimas decisões do Plenário. */
export function secaoDecididos() {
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
  return { el: h("div", { class: "pt-decididos" }, lista, mais), redesenhar: () => assuntos.size && desenhar() };
}

// ---------- Página ----------
export async function paginaPautas() {
  const { atual, arquivada } = await legislaturas();
  const historico = arquivada || noEndereco("ver") === "historico";
  const troca = h("nav", { class: "pt-filtros pt-troca", "aria-label": "Pautas" },
    h("a", { class: "pt-chip", href: arquivada ? enderecoDe(atual, atual, "#/pautas") : "#/pautas", "aria-current": historico ? null : "page" }, "Agora na Câmara"),
    h("a", { class: "pt-chip", href: "#/pautas?ver=historico", "aria-current": historico ? "page" : null }, "Já votadas"));
  // Importa só aqui: acervo.js usa cargos.js, que usa este arquivo.
  if (historico) return (await import("./acervo.js")).paginaAcervo(troca);
  const resumo = h("p", { class: "pt-resumo" }, "Consultando a agenda da Câmara…");
  const proximas = h("div", null, h("p", { class: "pt-carregando" }, "Carregando…"));
  const comissoes = h("div", { class: "pt-lista" });
  const blocoComissoes = h(
    "div",
    null,
    h("h2", null, "Nas comissões"),
    h("p", { class: "pt-nota" }, "Grupos menores de deputados que analisam os projetos antes do Plenário."),
    comissoes
  );
  const blocoProximas = h("div", null, h("h2", null, "Vai ser votado"), proximas);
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
      // Sem nada marcado (recesso), a frase acima já diz tudo: os blocos vazios saem.
      blocoProximas.hidden = !primeira;
      blocoComissoes.hidden = !eventos.some((e) => !isPlenario(e));

      if (primeira) {
        const outras = plenario.filter((e) => e !== primeira);
        proximas.replaceChildren(
          blocoPlenario(primeira),
          ...outras.map((ev) => {
            const el = h("details", { class: "pt-dobra" }, h("summary", null, `Depois: ${diaHora(ev.dataHoraInicio)}`));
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
      blocoComissoes.hidden = true;
      proximas.replaceChildren(aviso("A Câmara não respondeu.", carregarAgenda));
    }
  }

  const decididos = secaoDecididos();
  carregarAgenda();

  const timer = window.setInterval(() => {
    if (document.visibilityState === "visible") carregarAgenda();
  }, 60_000);
  window.addEventListener("rota", () => window.clearInterval(timer), { once: true });

  return h(
    "section",
    { class: "container section-pad pt pt-pagina" },
    h("header", null, h("h1", { class: "titulo-lg" }, "O que a Câmara está decidindo"), resumo, troca),
    h("aside", { class: "pt-lado", "aria-label": "Seu deputado" }, seletorDeputado(decididos.redesenhar)),
    h("div", { class: "pt-principal" }, blocoProximas, h("h2", null, "Acabou de ser decidido"), decididos.el, blocoComissoes, rodape)
  );
}
