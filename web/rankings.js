// Página de rankings: quem está nas pontas de cada lista, um cargo por vez.
// As listas moram em rankings-listas.js; aqui, a leitura dos dados e a tela.
// app.js importa este arquivo: nada daqui roda antes de a página abrir.
import { h } from "./pautas.js";
import { baseCamara, dadoNaoPublicado, imgDeputado, marcarAba, teclasDeAbas } from "./app.js";
import { CARGOS, cargoPadrao, comRecursos, fmtInt } from "./cargos.js";
import { contasDoMandato, lerContas } from "./contas.js";
import { casasDe, lerCasa } from "./casas.js";
import { cargosComDados, eleicoesDe, jaComecou, lerCampanha, mesmaCidade } from "./eleitos-dados.js";
import { MUNICIPAIS } from "./eleitos-regras.js";
import { NOME_UF } from "./formato.js";
import { lerGovernos } from "./governo.js";
import { avisoGastoRecente, legislaturas, periodoPorExtenso } from "./legislatura.js";
import { lerPessoas, linkDe, opcoesDeEstado, partidoDe, rolarAteMarcado, ufDe } from "./politicos.js";
import { doMandato as receitasDoMandato, lerReceitas } from "./receitas.js";
import { lerResultados } from "./resultados.js";
import { comListas, governoDe, LISTAS, ordenar, serve } from "./rankings-listas.js";
import { telaAgora, trocarEndereco } from "./rotas.js";

const DE_CARA = 10;
const PASSO = 30;

/** Junta a cada pessoa o que as listas do cargo precisam: { valor, periodo, detalhe } de cada uma. */
async function comNumeros(cargo, pessoas) {
  const ufs = [...new Set(pessoas.map((p) => p.uf))];
  const [porUf, receitas, governos] = await Promise.all([
    Promise.all(ufs.map(async (uf) => [uf, await Promise.all([lerContas(cargo, uf), lerResultados(cargo, uf)])])).then((x) => new Map(x)),
    lerReceitas(cargo), cargo === "presidente" ? lerGovernos() : {}, ...pessoas.map(lerCampanha)]);
  const casas = await Promise.all(pessoas.map((p) => (LISTAS[cargo].projetos ? lerCasa(cargo, p, p.ano) : null)));
  return pessoas.map((p, i) => {
    const [contas, resultados] = porUf.get(p.uf);
    return comListas(cargo, p, { contas, resultados }, {
      contas: contasDoMandato(p, contas), receitas: contas && receitas && receitasDoMandato(p, p.ano, contas, receitas), casa: casas[i], governo: governoDe(governos[p.ano], p.ano),
    });
  });
}

// ---------- Leitura de um cargo ----------
const guardados = new Map();
function lerCargo(cargo, camara, uf = "") {
  const chave = `${cargo}-${uf}`;
  if (!guardados.has(chave)) guardados.set(chave, ler(cargo, camara, uf).catch((e) => { guardados.delete(chave); throw e; }));
  return guardados.get(chave);
}
async function ler(cargo, camara, uf) {
  if (cargo === "presidente") {
    const anos = (await eleicoesDe(cargo)).filter((ano) => jaComecou(cargo, ano));
    const lista = (await Promise.all(anos.map((ano) => lerPessoas(cargo, ano)))).flat();
    return { pessoas: await comNumeros(cargo, lista), listas: LISTAS[cargo], quando: "Cada mandato em separado" };
  }
  const { atual, arquivada } = await legislaturas();
  const lista = await lerPessoas(cargo, undefined, uf || undefined);
  if (CARGOS[cargo].tse) return { pessoas: await comNumeros(cargo, lista), listas: LISTAS[cargo], quando: lista[0] && `Eleição de ${lista[0].ano}` };
  const pessoas = await comRecursos(cargo, lista.filter((p) => p.dias >= camara.minDias(365)), arquivada || atual);
  return { pessoas, listas: CARGOS[cargo].rankings(pessoas), avisoGasto: cargo === "deputado" && avisoGastoRecente(arquivada || atual), quando: `Mandato de ${periodoPorExtenso(arquivada || atual)}` };
}

// ---------- Tela ----------
export async function paginaRankings(params) {
  const camara = await baseCamara();
  const cargos = (await cargosComDados(Object.keys(CARGOS))).filter((c) => LISTAS[c] || CARGOS[c].rankings);
  let cargo = cargos.includes(params.get("cargo")) ? params.get("cargo") : cargos.includes(cargoPadrao()) ? cargoPadrao() : cargos[0];
  let ativa = params.get("lista");
  let dados;

  const titulo = h("h2", { class: "rank-panel-title" });
  const sub = h("p", { class: "rank-panel-sub" });
  const lista = h("div", { class: "rank-listas" });
  const mais = h("button", { type: "button", class: "btn-outline" });
  const painel = h("div", { role: "tabpanel", id: "painel-rank", tabindex: "0" }, titulo, sub, lista);
  const menu = h("div", { class: "rank-menu", role: "tablist", "aria-label": "Tipos de lista" });
  const nota = h("span");
  const uf = h("select");
  const campoUf = h("label", { class: "filter-field rank-estado" }, h("span", null, "Estado"), uf);
  const cidade = h("select");
  const campoCidade = h("label", { class: "filter-field rank-estado" }, h("span", null, "Cidade"), cidade);
  /** As opções de lugar do cargo: há cargos com gente demais para o país inteiro, e listas que só valem dentro de uma casa. */
  function prepararLugar(c, pedida) {
    campoUf.hidden = !CARGOS[c].temAfinidade && !CARGOS[c].porEstado;
    if (campoUf.hidden) return;
    const todos = CARGOS[c].temAfinidade ? "Brasil inteiro" : c === "prefeito" ? "Capitais do Brasil" : null;
    const opcoes = opcoesDeEstado("").filter((o) => !MUNICIPAIS.includes(c) || o.value !== "DF"); // Brasília não tem prefeito nem vereador
    uf.replaceChildren(...(todos ? [h("option", { value: "" }, todos)] : []), ...opcoes);
    uf.value = opcoes.some((o) => o.value === pedida) ? pedida : todos ? "" : casasDe(c)[0] || opcoes[0].value;
  }
  /** Vereador só se compara com quem é da mesma cidade; de início, a que mais votou no estado. */
  function prepararCidades(pessoas, pedida) {
    campoCidade.hidden = cargo !== "vereador";
    if (campoCidade.hidden) return;
    const votos = new Map();
    for (const p of pessoas) votos.set(p.municipio, (votos.get(p.municipio) || 0) + (p.m.votos || 0));
    const nomes = [...votos.keys()].sort((a, b) => a.localeCompare(b, "pt-BR"));
    cidade.replaceChildren(...nomes.map((n) => h("option", { value: n }, n)));
    cidade.value = (pedida && nomes.find((n) => mesmaCidade(n, pedida))) || nomes.reduce((a, b) => (votos.get(b) > votos.get(a) ? b : a), nomes[0]);
  }

  const linhas = (cfg, itens, maior) => itens.map(({ d, pos }) => h("li", { class: "rank-row" },
    h("a", { href: linkDe(d) },
      h("span", { class: "rank-num" }, `${pos}º`),
      imgDeputado(d),
      h("div", null, h("span", { class: "rank-name" }, d.nome),
        h("span", { class: "rank-party" }, [partidoDe(d), d.mandato, d.municipio, d.tse && !d.municipio ? NOME_UF[d.uf] : ufDe(d)].filter(Boolean).join(", ")),
        d.etiqueta && h("span", { class: "etiqueta" }, d.etiqueta)),
      h("div", { class: "rank-val" }, h("strong", null, cfg.val(d)), " ", h("small", null, cfg.unid(d))),
      !cfg.semBarra && h("div", { class: "rank-bar-track" }, h("div", { class: "rank-bar-fill", style: `inline-size:${Math.max(4, (100 * d.m[cfg.chave]) / maior).toFixed(1)}%` })))));

  function mostrar() {
    const { listas, quando } = dados;
    const pessoas = campoCidade.hidden ? dados.pessoas : dados.pessoas.filter((p) => p.municipio === cidade.value);
    const servem = Object.keys(listas).filter((k) => serve(listas[k], pessoas));
    if (!servem.includes(ativa)) ativa = servem[0];
    const cfg = listas[ativa];
    menu.replaceChildren(...servem.map((k) => h("button", { type: "button", role: "tab", class: "rank-tab", id: `aba-rank-${k}`, "aria-controls": "painel-rank", "data-k": k, onclick: () => { ativa = k; mostrar(); document.getElementById(`aba-rank-${k}`)?.focus({ preventScroll: true }); } }, listas[k].aba)));
    for (const b of troca.children) b.setAttribute("aria-pressed", String(b.dataset.cargo === cargo));
    if (!cfg) {
      titulo.textContent = CARGOS[cargo].titulo;
      sub.textContent = "";
      lista.replaceChildren(dadoNaoPublicado());
      return;
    }
    const noEstado = !campoUf.hidden && uf.value;
    const lugar = !campoCidade.hidden ? `${cidade.value} (${uf.value})` : noEstado ? NOME_UF[uf.value] : cargo === "prefeito" ? "capitais" : "";
    const { itens, periodo, fora } = ordenar(cfg, noEstado && CARGOS[cargo].temAfinidade ? pessoas.filter((p) => ufDe(p) === uf.value) : pessoas);
    titulo.textContent = cfg.titulo;
    sub.replaceChildren(h("strong", null, `${CARGOS[cargo].titulo}${lugar && `, ${lugar}`}. ${periodo ? `Dados de ${periodo}` : quando}.`), ` ${cfg.sub}${ativa === "gastos" && dados.avisoGasto ? ` ${dados.avisoGasto}` : ""}`);
    const maior = Math.max(...itens.map(({ d }) => d.m[cfg.chave]), 0) || 1;
    const ol = (quais, rotulo) => h("ol", { class: "rank-list", "aria-label": rotulo || cfg.titulo }, linhas(cfg, quais, maior));
    const faltou = fora > 0 && !(noEstado && CARGOS[cargo].temAfinidade) && h("p", { class: "rank-nota" }, `${cargo === "presidente" ? (fora === 1 ? "Um mandato ficou" : `${fmtInt(fora)} mandatos ficaram`) : fora === 1 ? "Uma pessoa ficou" : `${fmtInt(fora)} ficaram`} de fora, sem dado que dê para comparar.`);
    let visiveis = DE_CARA;
    const inteira = () => {
      lista.replaceChildren(...[ol(itens.slice(0, visiveis)), visiveis >= itens.length && faltou, visiveis < itens.length && mais].filter(Boolean));
      mais.textContent = `Mostrar mais (faltam ${fmtInt(itens.length - visiveis)})`;
    };
    mais.onclick = () => {
      const antes = lista.querySelector(".rank-ponta") ? 0 : visiveis;
      visiveis = antes ? visiveis + PASSO : Math.max(DE_CARA, PASSO);
      inteira();
      lista.querySelectorAll(".rank-row a")[antes]?.focus();
    };
    if (!itens.length) lista.replaceChildren(dadoNaoPublicado());
    else if (cfg.pontas && itens.length > DE_CARA) {
      lista.replaceChildren(h("p", { class: "rank-ponta" }, cfg.pontas[0]), ol(itens.slice(0, 5), cfg.pontas[0]), h("p", { class: "rank-ponta" }, cfg.pontas[1]), ol(itens.slice(-5), cfg.pontas[1]), mais);
      mais.textContent = `Ver a lista inteira (${fmtInt(itens.length)})`;
    } else inteira();

    nota.textContent = cargo === "presidente" ? "Os números não são notas: crises, pandemia, Congresso e o governo anterior também pesam. Quando um governo foi interrompido, ele fica fora das listas que misturariam os anos de quem assumiu. "
      : CARGOS[cargo].esfera === "legislativo" && CARGOS[cargo].tse ? "Os números não são notas. Quem passou parte do mandato fora do cargo tende a ter menos projetos. "
      : CARGOS[cargo].tse
      ? "Os números não são notas. Cada um aparece pelo mandato para o qual foi eleito: se saiu antes do fim, os anos de quem ficou no lugar também entram. "
      : `Só entra quem ficou pelo menos ${camara.rotuloMinimo()} ${camara.semDatas && cargo === "deputado" ? "entre a primeira e a última votação, porque a Câmara não publica as datas deste mandato" : "no cargo"}. Os números não são notas: viagens oficiais, por exemplo, também reduzem a participação. `;
    const aba = document.getElementById(`aba-rank-${ativa}`) || menu.querySelector(`[data-k="${ativa}"]`);
    marcarAba(menu, aba);
    painel.setAttribute("aria-labelledby", aba.id);
    const mostrarAba = () => { menu.scrollLeft = aba.offsetLeft - menu.offsetLeft - 16; };
    if (menu.isConnected) mostrarAba();
    else new ResizeObserver((_, obs) => { if (menu.clientWidth) { mostrarAba(); obs.disconnect(); } }).observe(menu); // link direto para uma aba do fim
    // O endereço guarda a lista: link copiado e "voltar" caem no mesmo lugar.
    if (/^#\/rankings/.test(telaAgora())) trocarEndereco(`#/rankings?${new URLSearchParams({ cargo, lista: ativa, ...(noEstado && { uf: uf.value }), ...(!campoCidade.hidden && { cidade: cidade.value }) })}`);
  }

  let pedido = 0;
  async function abrir(c, { estado, municipio } = {}) {
    const meu = ++pedido;
    painel.setAttribute("aria-busy", "true");
    prepararLugar(c, estado);
    const lidos = await lerCargo(c, camara, CARGOS[c].porEstado ? uf.value : "");
    if (meu !== pedido) return; // já tocou em outro cargo
    cargo = c;
    dados = lidos;
    prepararCidades(lidos.pessoas, municipio);
    mostrar();
    painel.removeAttribute("aria-busy");
  }
  const troca = h("div", { class: "pt-filtros em-linha rank-cargos", role: "group", "aria-label": "Cargo" }, cargos.map((c) =>
    h("button", { type: "button", class: "pt-chip", "data-cargo": c, "aria-pressed": String(c === cargo), onclick: () => abrir(c) }, CARGOS[c].titulo)));
  uf.addEventListener("input", () => (CARGOS[cargo].porEstado ? abrir(cargo, { estado: uf.value }) : mostrar()));
  cidade.addEventListener("input", mostrar);
  teclasDeAbas(menu);
  await abrir(cargo, { estado: params.get("uf"), municipio: params.get("cidade") });

  return h("section", { class: "container section-pad" },
    h("h1", { class: "titulo-lg" }, "O que os números mostram"),
    h("p", { class: "lead-copy" }, "Quem está nas pontas de cada lista. Cada cargo é comparado só com ele mesmo."),
    h("div", { class: "rank-grade" },
      h("div", { class: "rank-lado" },
        cargos.length > 1 && rolarAteMarcado(troca),
        menu),
      h("div", null, h("div", { class: "rank-lugar" }, campoUf, campoCidade), painel, h("p", { class: "rank-nota" }, nota, h("a", { href: "#/metodologia" }, "Entenda as contas")))));
}
