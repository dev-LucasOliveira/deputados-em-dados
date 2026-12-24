// Comparação de duas pessoas do mesmo cargo, no mesmo período ou em períodos diferentes (#/comparar).
// A escolha pode começar na lista: os botões "Comparar" dos cartões enchem a barra do rodapé, guardada
// em sessionStorage porque trocar de período recarrega a página.
// app.js, politicos.js e este arquivo se importam: nada daqui pode usar os outros antes de uma página abrir.
import { h } from "./pautas.js";
import { tituloSimples } from "./pautas-regras.js";
import { arquivoDe, enderecoDe, legislaturas, periodoPorExtenso } from "./legislatura.js";
import { CARGOS, lerPessoas, partidoDe, ufDe } from "./politicos.js";
import { VOTO } from "./senado.js";
import { avisoLicencas, baseCamara, criarTabela, destaquesNoCargo, fmtBRL, fmtData, fmtDec, fmtInt, fmtPct, getJSON, imgDeputado, METRICAS_TODAS, norm, VOTO_ROT } from "./app.js";

const enderecoComparar = (cargo, lados) =>
  `#/comparar?cargo=${cargo}${lados.map((l, i) => (l?.id ? `&${"ab"[i]}=${l.id}.${l.n}` : "")).join("")}`;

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
    h("span", null, h("strong", null, p.nome), h("small", null, periodoPorExtenso(p.n))),
    h("button", { type: "button", "aria-label": `Tirar ${p.nome}, ${periodoPorExtenso(p.n)}`, onclick: () => {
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
  rotaComBarra = ["politicos", "deputados", "senadores", "estado"].includes(rota);
  recado = "";
  pintarBarra();
}

// ---------- Números de cada cargo ----------
const MINIMO = 365; // o mesmo corte do comum de cada mandato
const diasDe = (p) => p.dias ?? p.m.dias;
const SENADO = [
  { k: "votou_pct", rot: "Votações em que votou", fmt: porcento, pct: true },
  { k: "governo_pct", rot: "Votou como o governo pediu", fmt: porcento, pct: true },
  { k: "projetos", rot: "Projetos de lei que assinou", fmt: inteiro, total: true },
  { k: "pecs", rot: "Mudanças na Constituição que assinou", fmt: inteiro, total: true },
  { k: "leis_principal", rot: "Leis em que é o primeiro autor", fmt: inteiro },
  { k: "leis", rot: "Leis que assinou, sozinho ou com colegas", fmt: inteiro },
  { k: "relatorias", rot: "Propostas que relatou", fmt: inteiro, total: true },
  { k: "cota_mensal", rot: "Gasto médio por mês com a cota", fmt: (v) => fmtBRL(v) },
];
// Funções, e não fmtPct direto: app.js ainda não carregou quando esta lista é montada.
function porcento(v) { return fmtPct(v); }
function inteiro(v) { return fmtInt(v); }

function comumDe(lista, valor) {
  const v = lista.filter((p) => diasDe(p) >= MINIMO).map(valor).filter((x) => x != null).sort((a, b) => a - b);
  return v.length ? (v[(v.length - 1) >> 1] + v[v.length >> 1]) / 2 : null;
}

/** Linhas de barras: [rótulo, formato, é porcentagem, valores dos dois, comuns dos dois]. */
function medidas(cargo, lados, periodosDiferentes) {
  if (cargo === "deputado") {
    return METRICAS_TODAS
      .filter((m) => !(periodosDiferentes && m.k === "projetos_peso")) // o total depende do tempo; fica o "por ano"
      .map((m) => [m.rot, m.fmt, m.pct, lados.map((l) => l.d.m[m.k]), lados.map((l) => l.comum[m.k])])
      .filter(([, , , , comuns]) => comuns.every((c) => c != null));
  }
  return SENADO.map((m) => {
    if (!(periodosDiferentes && m.total)) return [m.rot, m.fmt, m.pct, lados.map((l) => l.d.m[m.k]), lados.map((l) => l.comum[m.k])];
    const porAno = (p) => (diasDe(p) ? (p.m[m.k] * 365) / diasDe(p) : null);
    return [`${m.rot}, por ano`, fmtDec, false, lados.map((l) => porAno(l.p)), lados.map((l) => comumDe(l.lista, porAno))];
  });
}

// ---------- Votações em comum (só no mesmo mandato) ----------
const contou = (v) => ["S", "N", "A", "O"].includes(v);
function votosDe(cargo, d) {
  if (cargo === "deputado") return new Map(d.votos);
  return new Map([...d.votos].map((v, i) => [i, v]).filter(([, v]) => contou(v)));
}

async function lerVotacoes(cargo, n) {
  if (cargo === "senador") return { vots: await getJSON("data/senado/votacoes.json", n), materias: {} };
  const [vots, materias] = await Promise.all([getJSON("data/votacoes.json", n), arquivoDe("data/materias.json", n).then((u) => fetch(u)).then((r) => (r.ok ? r.json() : {})).catch(() => ({}))]);
  return { vots, materias };
}

// Título da proposta em linguagem simples, com link para a página dela.
function celulaVotacao(cargo, v, materias, endereco) {
  if (cargo === "senador") {
    const titulo = tituloSimples(v.ementa, 160).titulo || v.id;
    return [v.url ? h("a", { class: "table-link", href: v.url, target: "_blank", rel: "noopener" }, titulo) : titulo, h("small", { class: "celula-nota" }, `${v.id}. ${v.o_que.slice(0, 140)}`)];
  }
  const m = materias[v.id.split("-")[0]];
  if (!m?.[4]) return [v.prop && `${v.prop}: `, v.descricao.slice(0, 210)];
  const [sigla, numero, ano, id, ementa] = m;
  const titulo = tituloSimples(ementa).titulo;
  return [
    id ? h("a", { class: "table-link", href: endereco(`#/proposta/${id}`) }, titulo) : titulo,
    h("small", { class: "celula-nota" }, `${sigla} ${numero}/${ano}. ${v.descricao.slice(0, 140)}`),
  ];
}

function tabelaDivergencias(cargo, [a, b], divergencias, materias, endereco) {
  const rotulos = cargo === "deputado" ? VOTO_ROT : VOTO;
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
          fmtData(v.data), h("div", null, celulaVotacao(cargo, v, materias, endereco)), voto(ca), voto(cb),
          (cargo === "senador" ? VOTO[v.gov] : v.gov) || "Sem registro",
        ]),
      }));
    if (faltam > 0) wrap.append(h("div", { class: "load-more-wrap" }, h("button", { type: "button", class: "btn-outline", onclick: () => { lim += 40; pintar(); } }, `Mostrar mais (faltam ${fmtInt(faltam)})`)));
  }
  pintar();
  return wrap;
}

function votosEmComum(cargo, lados, { vots, materias }, endereco) {
  const [va, vb] = lados.map((l) => votosDe(cargo, l.d));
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
      celula(cargo === "senador" ? "Votações abertas em que os dois votaram" : "Votações em que os dois votaram", fmtInt(comuns)),
      celula("Votaram igual", fmtPct((100 * iguais) / comuns)), celula("Votaram diferente", fmtInt(divergencias.length))),
    divergencias.length > 0 && tabelaDivergencias(cargo, lados, divergencias, materias, endereco),
  ];
}

// ---------- Resultado ----------
function confronto(cargo, lados, votacoes, atual) {
  const outroPeriodo = lados[0].n !== lados[1].n;
  const rotulos = lados.map((l) => (outroPeriodo ? `${l.d.nome}, ${periodoPorExtenso(l.n)}` : l.d.nome));
  const cartoes = lados.map((l, i) => h("div", { class: `comp-dep-box${i ? " side-b" : ""}` }, imgDeputado(l.p),
    h("div", null,
      h("strong", { class: "titulo-md", style: "display:block;" }, l.d.nome),
      h("span", { class: "quiz-meta" }, `${partidoDe(l.p)}, ${ufDe(l.p)}. ${periodoPorExtenso(l.n)}, ${fmtInt(diasDe(l.p))} dias no cargo.`),
      l.p.etiqueta && h("p", { class: "etiqueta" }, l.p.etiqueta),
      h("div", null, h("a", { class: "link", href: enderecoDe(l.n, atual, `#/${CARGOS[cargo].rota}/${l.p.id}`) }, "Ver perfil")))));

  const avisos = lados.flatMap((l, i) => [
    avisoLicencas(l.d, `${rotulos[i]}: `),
    ...(l.d.m.avisos || []).map((t) => h("p", { class: "notice-banner" }, `${rotulos[i]}: ${t}`)),
  ]);
  const [resumo, tabela] = outroPeriodo ? [] : votosEmComum(cargo, lados, votacoes, (hash) => enderecoDe(lados[0].n, atual, hash));

  const barras = medidas(cargo, lados, outroPeriodo).filter(([, , , valores]) => valores.some((v) => v != null)).map(([rot, fmt, pct, valores, comuns]) => {
    const max = pct ? Math.max(100, ...valores.map((v) => v || 0)) : Math.max(...valores.map((v) => v || 0), ...comuns.map((v) => v || 0), 1) * 1.12;
    const parte = (v) => (100 * v) / max;
    const oComum = outroPeriodo ? lados.map((l, i) => `${fmt(comuns[i])} de ${periodoPorExtenso(l.n)}`).join(", ") : fmt(comuns[0]);
    return h("div", { class: "comp-row" },
      h("div", { class: "comp-row-head" }, h("h2", null, rot), h("span", null, `O comum: ${oComum}`)),
      valores.map((v, i) => h("div", { class: "comp-bar-line" },
        h("span", { class: "comp-bar-name" }, rotulos[i]),
        h("span", { class: "comp-bar-val" }, fmt(v)),
        h("div", { class: "track-line" },
          h("div", { class: i ? "track-fill-b" : "track-fill-a", style: `inline-size:${v == null ? 0 : Math.max(1, parte(v)).toFixed(1)}%` }),
          comuns[i] != null && h("div", { class: "track-median", style: `inset-inline-start:${Math.min(99.5, parte(comuns[i])).toFixed(1)}%` })))));
  });

  return h("div", null, h("div", { class: "comp-headers" }, cartoes), avisos,
    outroPeriodo && h("div", { class: "notice-banner", role: "note" }, h("strong", null, "São períodos diferentes. "),
      "Por isso não há votações em comum, e os projetos aparecem por ano no cargo. O governo de cada período pode ser outro. Os gastos estão em valores da época, sem corrigir a inflação. E uma lei leva anos para sair: o período mais antigo teve mais tempo."),
    resumo, barras, tabela);
}

// ---------- Página ----------
export async function paginaComparar(params) {
  const { atual, anteriores, arquivada } = await legislaturas();
  const emTela = arquivada || atual;
  const mandatos = [atual, ...[...anteriores].sort((a, b) => b - a)];

  const ler = (txt) => {
    const [id, n] = (txt || "").split(".").map(Number);
    return id ? { id, n: mandatos.includes(n) ? n : emTela } : { id: null, n: emTela };
  };
  let cargo = CARGOS[params.get("cargo")] ? params.get("cargo") : "deputado"; // links antigos só tinham deputados
  let lados = [ler(params.get("a")), ler(params.get("b"))];
  if (!params.get("a") && !params.get("b")) {
    if (escolha.length && (!params.get("cargo") || params.get("cargo") === escolha[0].cargo)) {
      cargo = escolha[0].cargo;
      lados = lados.map((l, i) => (escolha[i] ? { id: escolha[i].id, n: escolha[i].n } : l));
    } else if (cargo === "deputado") {
      await baseCamara();
      const [b, , , a] = destaquesNoCargo(4);
      lados = [a, b].map((d) => ({ id: d?.id ?? null, n: emTela }));
    }
  }

  const rotulo = (p) => `${p.nome} (${partidoDe(p)}-${ufDe(p)})`;
  const saida = h("div", { "aria-live": "polite" });
  const area = h("div", { class: "comp-pickers" });
  const chips = Object.entries(CARGOS).map(([c, info]) => h("button", { type: "button", class: "pt-chip", "data-cargo": c, onclick: () => {
    if (c === cargo) return;
    cargo = c;
    lados = lados.map((l) => ({ id: null, n: l.n }));
    montar();
  } }, info.titulo));

  let vez = 0; // descarta a comparação que termina de carregar depois de outra escolha
  async function mostrar() {
    const minha = ++vez;
    history.replaceState(null, "", enderecoComparar(cargo, lados));
    const vazio = (...t) => saida.replaceChildren(h("div", null, ...t));
    const quem = lados.filter((l) => l.id);
    if (quem.length < 2) {
      const lista = h("a", { class: "btn-outline btn-sm", href: enderecoDe(quem[0]?.n ?? emTela, atual, `#/politicos?cargo=${cargo}`) }, `Escolher na lista de ${CARGOS[cargo].varios}`);
      if (!quem.length) return vazio(h("p", { class: "lead-copy" }, "Escolha duas pessoas para ver a comparação. Não sabe os nomes? Veja quem estava no cargo."), lista);
      // Uma só escolhida: o par mais à mão é ela mesma em outro período.
      const [l] = quem;
      const outros = (await Promise.all(mandatos.filter((n) => n !== l.n).map(async (n) => (await lerPessoas(cargo, n)).some((p) => p.id === l.id) && n))).filter(Boolean);
      const nome = (await lerPessoas(cargo, l.n)).find((p) => p.id === l.id).nome;
      if (minha !== vez) return;
      return vazio(h("p", { class: "lead-copy" }, "Falta escolher a segunda pessoa."), h("div", { class: "perfil-acoes" },
        outros.map((n) => h("button", { type: "button", class: "btn-dark btn-sm", onclick: () => { lados = [l, { id: l.id, n }]; montar(); } }, `Comparar com ${nome} de ${periodoPorExtenso(n)}`)), lista));
    }
    if (lados[0].id === lados[1].id && lados[0].n === lados[1].n) return vazio(h("p", { class: "lead-copy" }, "É a mesma pessoa no mesmo período. Troque o período ou a pessoa de um dos lados."));
    vazio(h("p", { class: "lista-status" }, "Carregando a comparação…"));
    try {
      const pasta = cargo === "deputado" ? "data/deputados" : "data/senado/senadores";
      const [completos, votacoes] = await Promise.all([
        Promise.all(lados.map(async (l) => {
          const [lista, d, comum] = await Promise.all([lerPessoas(cargo, l.n), getJSON(`${pasta}/${l.id}.json`, l.n),
            cargo === "deputado" ? getJSON("data/medianas.json", l.n) : getJSON("data/senado/meta.json", l.n).then((m) => m.comum)]);
          return { n: l.n, lista, d, comum, p: lista.find((p) => p.id === l.id) };
        })),
        lados[0].n === lados[1].n ? lerVotacoes(cargo, lados[0].n) : null,
      ]);
      if (minha === vez) saida.replaceChildren(confronto(cargo, completos, votacoes, atual));
    } catch (e) {
      if (minha === vez) vazio(h("p", { class: "notice-banner" }, `Não foi possível carregar a comparação: ${e.message}`));
    }
  }

  async function montar() {
    for (const b of chips) b.setAttribute("aria-pressed", String(b.dataset.cargo === cargo));
    const listas = new Map(await Promise.all(mandatos.map(async (n) => [n, await lerPessoas(cargo, n)])));
    const comDados = mandatos.filter((n) => listas.get(n).length);
    area.replaceChildren(...lados.map((lado, i) => {
      if (!comDados.includes(lado.n)) lado.n = comDados[0];
      const opcoes = h("datalist", { id: `dl-pessoas-${i}` });
      const pessoa = h("input", { type: "search", list: `dl-pessoas-${i}`, autocomplete: "off", placeholder: "Digite um nome" });
      const nota = h("p", { class: "quiz-meta", role: "status" });
      const periodo = h("select", null, comDados.map((n) => h("option", { value: n, selected: n === lado.n }, periodoPorExtenso(n))));
      function preencher() {
        const lista = listas.get(lado.n);
        opcoes.replaceChildren(...lista.map((p) => h("option", { value: rotulo(p) })));
        const atualLado = lista.find((p) => p.id === lado.id);
        if (!atualLado) lado.id = null;
        pessoa.value = atualLado ? rotulo(atualLado) : "";
      }
      periodo.addEventListener("input", () => {
        const antes = listas.get(lado.n).find((p) => p.id === lado.id);
        lado.n = Number(periodo.value);
        preencher();
        nota.textContent = antes && !lado.id ? `${antes.nome} não estava no cargo de ${periodoPorExtenso(lado.n)}. Escolha outra pessoa.` : "";
        mostrar();
      });
      pessoa.addEventListener("change", () => {
        const t = norm(pessoa.value.trim());
        const lista = listas.get(lado.n);
        const achou = t && (lista.find((p) => norm(rotulo(p)) === t) || lista.find((p) => norm(p.nome) === t) || lista.find((p) => norm(p.nome).includes(t)));
        nota.textContent = t && !achou ? `Ninguém com esse nome de ${periodoPorExtenso(lado.n)}.` : "";
        lado.id = achou ? achou.id : null;
        if (achou) pessoa.value = rotulo(achou);
        mostrar();
      });
      preencher();
      return h("fieldset", { class: "comp-lado" }, h("legend", null, i ? "Segunda pessoa (barra cinza)" : "Primeira pessoa (barra preta)"),
        h("label", { class: "filter-field" }, h("span", null, "Período"), periodo),
        h("label", { class: "filter-field" }, h("span", null, "Nome"), pessoa), opcoes, nota);
    }));
    mostrar();
  }
  await montar();

  return h("div", { class: "container section-pad" },
    h("h1", { class: "titulo-lg" }, "Compare dois políticos"),
    h("p", { class: "lead-copy" }, "Escolha o cargo, o período e as pessoas. Dá para comparar gente de épocas diferentes, ou a mesma pessoa em dois mandatos. O traço em cada barra marca o comum entre quem tinha o mesmo cargo no mesmo período."),
    h("div", { class: "pt-filtros", role: "group", "aria-label": "Cargo" }, chips),
    area, saida);
}
