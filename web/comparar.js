// Comparação de duas pessoas do mesmo cargo, no mesmo período ou em períodos diferentes (#/comparar).
// A escolha pode começar na lista: os botões "Comparar" dos cartões enchem a barra do rodapé, guardada
// em sessionStorage porque trocar de período recarrega a página.
// app.js, politicos.js e este arquivo se importam: nada daqui pode usar os outros antes de uma página abrir.
import { h } from "./pautas.js";
import { campoBusca, filtrar } from "./busca.js";
import { CARGOS, cargoPadrao } from "./cargos.js";
import { cargosComDados, ehTse, eleicaoEmTela, jaComecou, nomePeriodo, periodosDe } from "./eleitos-dados.js";
import { enderecoDe, legislaturas, periodoPorExtenso } from "./legislatura.js";
import { compararCasas, lerCasa } from "./casas.js";
import { compararContas, lerContas } from "./contas.js";
import { compararGovernos, lerGovernos } from "./governo.js";
import { compararGastoFederal, compararResultados, lerResultados, tituloResultados } from "./resultados.js";
import { trocarEndereco } from "./rotas.js";
import { lerPessoas, linkDe, opcoesDeEstado, partidoDe, rolarAteMarcado, ufDe } from "./politicos.js";
import { avisoLicencas, criarTabela, fmtData, fmtInt, fmtPct, imgDeputado, norm } from "./app.js";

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
function confronto(cargo, lados, votacoes, atual, governos, contas, resultados, casas) {
  const info = CARGOS[cargo];
  const daEleicao = ehTse(cargo);
  const outroPeriodo = lados[0].n !== lados[1].n;
  const outroGrupo = outroPeriodo || (info.porEstado && ufDe(lados[0].p) !== ufDe(lados[1].p)); // cada um tem o seu comum
  const grupoDe = (l) => [info.porEstado && ufDe(l.p), outroPeriodo && nomePeriodo(cargo, l.n)].filter(Boolean).join(", ");
  const rotulos = lados.map((l) => (outroPeriodo ? `${l.d.nome}, ${nomePeriodo(cargo, l.n)}` : l.d.nome));
  const cartoes = lados.map((l, i) => h("div", { class: `comp-dep-box${i ? " side-b" : ""}` }, imgDeputado(l.p),
    h("div", null,
      h("strong", { class: "titulo-md", style: "display:block;" }, l.d.nome),
      h("span", { class: "quiz-meta" }, daEleicao ? `${[partidoDe(l.p), l.p.municipio, ufDe(l.p)].filter(Boolean).join(", ")}. Venceu a eleição de ${l.n}.`
        : `${partidoDe(l.p)}, ${ufDe(l.p)}. ${nomePeriodo(cargo, l.n)}${l.p.semDatas ? "" : `, ${fmtInt(diasDe(l.p))} dias no cargo`}.`),
      l.p.etiqueta && h("p", { class: "etiqueta" }, l.p.etiqueta),
      h("div", null, h("a", { class: "link", href: daEleicao ? linkDe(l.p) : enderecoDe(l.n, atual, linkDe(l.p)) }, "Ver perfil")))));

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
  const governo = governos ? compararGovernos(lados, rotulos, governos) : compararCasas(cargo, lados, casas) || compararContas(cargo, lados, rotulos, contas);
  // Vêm primeiro, em tabelas sem barras: o que não depende só de quem governa, e o gasto federal.
  const separadas = [
    ["A economia no período", governo?.economia],
    [tituloResultados(cargo), compararResultados(cargo, lados, rotulos, resultados, contas)],
    ["O gasto do governo federal", governos && compararGastoFederal(lados, rotulos, resultados)],
  ].filter(([, conteudo]) => conteudo);
  const comBarras = governo?.linhas.length > 0;
  const comTitulos = comBarras || separadas.length > 0;
  const barra = ([rot, fmt, pct, valores, comuns, nota]) => {
    const max = pct ? Math.max(100, ...valores.map((v) => v || 0)) : Math.max(...valores.map((v) => v || 0), ...comuns.map((v) => v || 0), 1) * 1.12;
    const parte = (v) => (100 * v) / max;
    const oComum = comuns.every((v) => v == null) ? "" : outroGrupo ? lados.map((l, i) => comuns[i] != null && `${fmt(comuns[i])} (${grupoDe(l)})`).filter(Boolean).join(", ") : fmt(comuns[0]);
    return h("div", { class: "comp-row" },
      h("div", { class: "comp-row-head" }, h(comTitulos ? "h3" : "h2", null, rot), nota && h("span", null, nota), oComum && h("span", null, `O comum: ${oComum}`)),
      valores.map((v, i) => h("div", { class: "comp-bar-line" },
        h("span", { class: "comp-bar-name" }, rotulos[i]),
        h("span", { class: "comp-bar-val" }, v == null ? "sem dado" : fmt(v)),
        h("div", { class: "track-line" },
          h("div", { class: i ? "track-fill-b" : "track-fill-a", style: `inline-size:${v == null || v < 0 ? 0 : Math.max(1, parte(v)).toFixed(1)}%` }),
          comuns[i] != null && h("div", { class: "track-median", style: `inset-inline-start:${Math.min(99.5, parte(comuns[i])).toFixed(1)}%` })))));
  };

  const tem = (re) => linhas.some(([rot]) => re.test(rot));

  return h("div", null, h("div", { class: "comp-headers" }, cartoes), avisos,
    governo?.avisos.length > 0 && h("div", { class: "notice-banner", role: "note" }, governo.avisos.map((t) => h("p", null, t))),
    separadas.map(([titulo, conteudo]) => h("section", { class: "comp-grupo" }, h("h2", { class: "titulo-md" }, titulo), conteudo)),
    comBarras && h("section", { class: "comp-grupo" }, h("h2", { class: "titulo-md" }, governo.titulo), governo.antes, governo.linhas.map(barra), governo.fonte),
    comTitulos && h("h2", { class: "titulo-md comp-grupo" }, "Na eleição"),
    daEleicao && h("div", { class: "notice-banner", role: "note" }, comTitulos ? "Dados do TSE. " : "A comparação é só da eleição, com dados do TSE. ", "O número de votos depende de quantos eleitores há em cada lugar, e os bens são os que a própria pessoa informou, sem corrigir a inflação."),
    outroPeriodo && !daEleicao && h("div", { class: "notice-banner", role: "note" }, h("strong", null, "São períodos diferentes. "),
      `Por isso não há votações em comum${tem(/por ano/i) ? ", e os projetos aparecem por ano no cargo" : ""}. O governo de cada período pode ser outro. ${tem(/cota|gast/i) ? "Os gastos estão em valores da época, sem corrigir a inflação. " : ""}Uma lei leva anos para sair: o período mais antigo teve mais tempo.`),
    resumo, linhas.map(barra), faltam.length > 0 && h("p", { class: "quiz-meta" }, `Sem dados suficientes na fonte oficial${outroPeriodo ? ", em pelo menos um dos períodos" : ""}: ${faltam.join("; ")}.`), tabela);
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

  // ---------- Quem governou cada lugar ----------
  const governa = () => CARGOS[cargo].executivo;
  const mesmaPessoa = (p, q) => p.id === q.id || norm(p.nome) === norm(q.nome) || p.tambem.some((l) => l[0] === q.ano && l[1] === q.cargo && `${l[2]}-${l[3]}` === q.id);
  /** Quem venceu cada eleição no país, no estado ou na cidade, da mais nova para a mais antiga. */
  const vencedoresDe = async (uf, cidade) => (await Promise.all(periodos.map((n) => lerPessoas(cargo, n, uf)))).flat()
    .filter((p) => (!uf || p.uf === uf) && (!cidade || norm(p.municipio) === norm(cidade)));
  /** O mandato mais recente já começado, de preferência de alguém que não está do outro lado. */
  function sugerido(vencedores, outro) {
    const comecou = vencedores.filter((p) => jaComecou(cargo, p.ano));
    return comecou.find((p) => !outro || !mesmaPessoa(p, outro)) || comecou[0] || vencedores[0];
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
    trocarEndereco(enderecoComparar(cargo, lados));
    const vazio = (...t) => saida.replaceChildren(h("div", null, ...t));
    const quem = lados.filter((l) => l.id);
    if (quem.length < 2) {
      const lista = h("a", { class: "btn-outline btn-sm", href: ehTse(cargo) ? `#/politicos?cargo=${cargo}` : enderecoDe(quem[0]?.n ?? emTela, atual, `#/politicos?cargo=${cargo}`) }, `Escolher na lista de ${CARGOS[cargo].varios}`);
      if (!quem.length) return vazio(h("p", { class: "lead-copy" }, "Escolha duas pessoas para ver a comparação. Não sabe os nomes? Veja quem estava no cargo."), lista);
      // Uma só escolhida: o par mais à mão é ela mesma em outro período.
      const [l] = quem;
      const outros = ehTse(cargo) ? [] : (await Promise.all(periodos.filter((n) => n !== l.n).map(async (n) => (await lerPessoas(cargo, n)).some((p) => p.id === l.id) && n))).filter(Boolean);
      const nome = (await pessoasDe(l)).find((p) => p.id === l.id)?.nome;
      if (minha !== vez) return;
      return vazio(h("p", { class: "lead-copy" }, "Falta escolher a segunda pessoa."), h("div", { class: "perfil-acoes" },
        outros.map((n) => h("button", { type: "button", class: "btn-dark btn-sm", onclick: () => { lados = [l, { id: l.id, n }]; montar(); } }, `Comparar com ${nome} de ${nomePeriodo(cargo, n)}`)), lista));
    }
    if (lados[0].id === lados[1].id && lados[0].n === lados[1].n) return vazio(h("p", { class: "lead-copy" }, "É a mesma pessoa no mesmo período. Troque um dos lados."));
    vazio(h("p", { class: "lista-status" }, "Carregando a comparação…"));
    try {
      const info = CARGOS[cargo];
      const [completos, votacoes, governos, contas, resultados] = await Promise.all([
        Promise.all(lados.map(async (l) => {
          const [lista, d, comum] = await Promise.all([pessoasDe(l), info.lerPerfil(l.id, l.n), info.lerComum(l.n, l.uf)]);
          return { n: l.n, lista, d, comum, p: lista.find((p) => p.id === l.id) };
        })),
        lados[0].n === lados[1].n && info.lerVotacoes ? info.lerVotacoes(lados[0].n) : null,
        cargo === "presidente" ? lerGovernos() : null,
        Promise.all(lados.map((l) => lerContas(cargo, String(l.id).split("-")[0]))),
        Promise.all(lados.map((l) => lerResultados(cargo, String(l.id).split("-")[0]))),
      ]);
      const casas = await Promise.all(completos.map((l) => lerCasa(cargo, l.p, l.n)));
      if (minha === vez) saida.replaceChildren(confronto(cargo, completos, votacoes, atual, governos, contas, resultados, casas));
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
      pessoa.replaceChildren(...vencedores.map((p) => h("option", { value: `${p.id}.${p.ano}`, selected: p.id === lado.id && p.ano === lado.n }, `${p.nome} (${p.ano})`)));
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
      h("label", { class: "filter-field" }, h("span", null, `${CARGOS[cargo].um.replace(/^./, (c) => c.toUpperCase())} e ano da eleição`), pessoa), nota];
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
        const todas = (await Promise.all((umaEleicao ? [lado.n] : periodos).map(opcoesDe))).flat(); // o mandato mais novo vem antes
        return filtrar(todas, termos);
      },
      aoEscolher: (v) => { nota.textContent = ""; Object.assign(lado, v || { id: null }); mostrar(); },
    });
    const daVez = lado.id && (await pessoasDe(lado)).find((p) => p.id === lado.id);
    if (!daVez) lado.id = null;
    else busca.mostrarEscolhido(rotulo(daVez, lado.n));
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
      eleicao && h("label", { class: "filter-field" }, h("span", null, "Eleição"), eleicao), busca.caixa, nota];
  }

  let montagem = 0; // trocar de cargo depressa: vale o último
  async function montar() {
    const minha = ++montagem;
    for (const b of chips) b.setAttribute("aria-pressed", String(b.dataset.cargo === cargo));
    const campos = await Promise.all(lados.map(governa() ? camposDeGoverno : camposDeNome));
    if (minha !== montagem) return;
    area.replaceChildren(...campos.map((c, i) => h("fieldset", { class: "comp-lado" }, h("legend", null, i ? "Segunda pessoa (barra cinza)" : "Primeira pessoa (barra preta)"), c)));
    mostrar();
  }
  await completarLados();
  await montar();

  return h("div", { class: "container section-pad" },
    h("h1", { class: "titulo-lg" }, "Compare dois políticos"),
    h("p", { class: "lead-copy" }, "Escolha o cargo e as duas pessoas, do mesmo mandato ou de épocas diferentes. O traço na barra marca o comum entre quem tinha o mesmo cargo no mesmo período."),
    rolarAteMarcado(h("div", { class: "pt-filtros em-linha", role: "group", "aria-label": "Cargo" }, chips)),
    area, saida);
}
