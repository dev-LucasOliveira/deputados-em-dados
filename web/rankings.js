// Página de rankings: quem está nas pontas de cada lista, um cargo por vez.
// As listas moram em rankings-listas.js; aqui, a leitura dos dados e a tela.
// app.js importa este arquivo: nada daqui roda antes de a página abrir.
import { h } from "./pautas.js";
import { baseCamara, dadoNaoPublicado, imgDeputado } from "./app.js";
import { CARGOS, cargoPadrao, comRecursos, fmtInt } from "./cargos.js";
import { contasDoMandato, lerContas } from "./contas.js";
import { casasDe, lerCasa } from "./casas.js";
import { cargosComDados, eleicoesDe, jaComecou, lerCampanha, mesmaCidade } from "./eleitos-dados.js";
import { MUNICIPAIS } from "./eleitos-regras.js";
import { NOME_UF } from "./formato.js";
import { lerGovernos } from "./governo.js";
import { avisoGastoRecente, legislaturas, periodoPorExtenso } from "./legislatura.js";
import { lerPessoas, linkDe, opcoesDeEstado, partidoDe, ufDe } from "./politicos.js";
import { doMandato as receitasDoMandato, lerReceitas } from "./receitas.js";
import { lerResultados } from "./resultados.js";
import { comListas, governoDe, GRUPOS, LISTAS, NAO_SO_DELE, notaDosRankings, ordenar, serve } from "./rankings-listas.js";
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

  const titulo = h("h2");
  const sub = h("p", { class: "rank-panel-sub" });
  const resposta = h("div", { class: "rank-primeiro", role: "status" });
  const seguinte = h("button", { type: "button", class: "btn-outline" });
  const frente = h("section", { class: "no-tempo ano-a-ano rank-frente", tabindex: "-1" }, titulo, sub, resposta, h("div", { class: "load-more-wrap" }, seguinte));
  const lista = h("div", { class: "rank-listas" });
  const mais = h("button", { type: "button", class: "btn-outline" });
  const painel = h("div", { class: "rank-grade" }, frente, h("section", { class: "no-tempo ano-a-ano", "aria-label": "Lista" }, lista));
  const assunto = h("select", { onchange: () => { ativa = assunto.value; mostrar(); } });
  const nota = h("span");
  const troca = h("select", { onchange: () => abrir(troca.value) }, cargos.map((c) => h("option", { value: c }, CARGOS[c].titulo)));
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

  const quemE = (d) => [partidoDe(d), d.mandato, d.municipio, d.tse && !d.municipio ? NOME_UF[d.uf] : ufDe(d)].filter(Boolean).join(", ");
  /** A barra sai do zero, para a esquerda se o número é negativo. */
  const barra = (valor, [menor, maior], classe = "") => {
    const parte = (v) => `${((100 * v) / (maior - menor || 1)).toFixed(1)}%`;
    return h("div", { class: "rank-bar-track" }, h("div", { class: `rank-bar-fill${classe}`, style: `margin-inline-start:${parte(Math.min(valor, 0) - menor)};inline-size:${parte(Math.abs(valor))}` }));
  };
  const linhas = (cfg, itens, escala) => itens.map(({ d, pos }) => {
    const par = d.pares?.[cfg.chave];
    return h("li", { class: "rank-row" },
      h("a", { href: linkDe(d) },
        h("span", { class: "rank-num" }, `${pos}º`),
        imgDeputado(d),
        h("div", null, h("span", { class: "rank-name" }, d.nome), h("span", { class: "rank-party" }, quemE(d)), d.etiqueta && h("span", { class: "etiqueta" }, d.etiqueta)),
        h("div", { class: "rank-val" }, h("strong", null, cfg.val(d)), !par && [" ", h("small", null, cfg.unid(d))]),
        par ? h("div", { class: "rank-par" }, par.map((x, i) => [h("span", null, x.quando), barra(x.valor, escala, i ? "" : " antes"), h("b", null, x.texto)])) : barra(d.m[cfg.chave], escala)));
  });
  /** A resposta da pergunta, escrita: quem está em primeiro e com que número. */
  function primeiro(cfg, itens) {
    const juntos = itens.filter((x) => x.pos === 1).map((x) => x.d);
    const [d] = juntos;
    return [juntos.length === 1 && imgDeputado(d), h("p", { class: "ano-resposta" },
      h("span", null, juntos.length > 1 ? "Empate em 1º lugar" : "Em 1º lugar"),
      h("strong", null, juntos.length > 2 ? `${fmtInt(juntos.length)} pessoas` : juntos.map((x) => x.nome).join(" e ")),
      juntos.length === 1 && h("span", null, quemE(d)),
      h("span", { class: "rank-porque" }, h("b", null, cfg.val(d)), d.pares?.[cfg.chave] ? `, ${d.pares[cfg.chave].map((x, i) => `${i ? "para" : "de"} ${x.texto}`).join(" ")}${cfg.conta ? ` ${cfg.conta}` : ""}` : new Set(juntos.map(cfg.unid)).size === 1 ? ` ${cfg.unid(d)}` : ""))].filter(Boolean);
  }

  function mostrar() {
    const { listas, quando } = dados;
    const pessoas = campoCidade.hidden ? dados.pessoas : dados.pessoas.filter((p) => p.municipio === cidade.value);
    const servem = Object.keys(listas).filter((k) => serve(listas[k], pessoas));
    if (!servem.includes(ativa)) ativa = servem[0];
    const cfg = listas[ativa];
    const opcao = (k) => h("option", { value: k }, listas[k].aba);
    const grupos = Object.entries(GRUPOS[cargo] || {}).map(([nome, quais]) => [nome, servem.filter((k) => quais.includes(k))]).filter(([, quais]) => quais.length);
    const soltos = servem.filter((k) => !grupos.some(([, quais]) => quais.includes(k)));
    assunto.replaceChildren(...grupos.map(([nome, quais]) => h("optgroup", { label: nome }, quais.map(opcao))), ...soltos.map(opcao));
    assunto.value = ativa;
    const proxima = servem[(servem.indexOf(ativa) + 1) % servem.length];
    seguinte.hidden = servem.length < 2;
    seguinte.textContent = cfg ? `Próximo assunto: ${listas[proxima].aba}` : "";
    seguinte.onclick = () => { ativa = proxima; mostrar(); frente.focus({ preventScroll: true }); frente.scrollIntoView({ block: "start" }); };
    troca.value = cargo;
    if (!cfg) {
      titulo.textContent = CARGOS[cargo].titulo;
      sub.textContent = "";
      resposta.replaceChildren();
      lista.replaceChildren(dadoNaoPublicado());
      return;
    }
    const noEstado = !campoUf.hidden && uf.value;
    const lugar = !campoCidade.hidden ? `${cidade.value} (${uf.value})` : noEstado ? NOME_UF[uf.value] : cargo === "prefeito" ? "capitais" : "";
    const { itens, periodo, fora } = ordenar(cfg, noEstado && CARGOS[cargo].temAfinidade ? pessoas.filter((p) => ufDe(p) === uf.value) : pessoas);
    titulo.textContent = cfg.titulo;
    sub.replaceChildren(h("strong", null, `${CARGOS[cargo].titulo}${lugar && `, ${lugar}`}. ${periodo ? `Dados de ${periodo}` : quando}.`), ` ${cfg.sub.replace(NAO_SO_DELE, "")}${ativa === "gastos" && dados.avisoGasto ? ` ${dados.avisoGasto}` : ""}`);
    resposta.replaceChildren(...(itens.length ? primeiro(cfg, itens) : []));
    const comPar = itens.some(({ d }) => d.pares?.[cfg.chave]);
    const valores = itens.flatMap(({ d }) => d.pares?.[cfg.chave]?.map((x) => x.valor) ?? d.m[cfg.chave]);
    const escala = [Math.min(0, ...valores), Math.max(0, ...valores)];
    const ol = (quais, rotulo) => h("ol", { class: "rank-list", "aria-label": rotulo || cfg.titulo }, linhas(cfg, quais, escala));
    const legenda = comPar && h("p", { class: "rank-legenda" }, h("i", { class: "antes" }), "Antes da posse", h("i"), "No mandato", cfg.conta && h("span", null, `Número de ${cfg.conta}`));
    const faltou = fora > 0 && !(noEstado && CARGOS[cargo].temAfinidade) && h("p", { class: "rank-nota" }, `${cargo === "presidente" ? (fora === 1 ? "Um mandato ficou" : `${fmtInt(fora)} mandatos ficaram`) : fora === 1 ? "Uma pessoa ficou" : `${fmtInt(fora)} ficaram`} de fora, sem dado que dê para comparar.`);
    let visiveis = DE_CARA;
    const inteira = () => {
      lista.replaceChildren(...[h("h3", { class: "rank-ponta" }, visiveis >= itens.length ? "Lista completa" : `Os ${fmtInt(visiveis)} primeiros de ${fmtInt(itens.length)}`), legenda, ol(itens.slice(0, visiveis)), visiveis >= itens.length && faltou, visiveis < itens.length && mais].filter(Boolean));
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
      lista.replaceChildren(...[h("h3", { class: "rank-ponta" }, cfg.pontas[0]), legenda, ol(itens.slice(0, 5), cfg.pontas[0]), h("h3", { class: "rank-ponta" }, cfg.pontas[1]), ol(itens.slice(-5), cfg.pontas[1]), mais].filter(Boolean));
      mais.textContent = `Ver a lista inteira (${fmtInt(itens.length)})`;
    } else inteira();

    nota.textContent = `${cfg.sub.startsWith(NAO_SO_DELE) ? NAO_SO_DELE : ""}${notaDosRankings(cargo, { tempo: camara.rotuloMinimo(), semDatas: camara.semDatas })} `;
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
  uf.addEventListener("input", () => (CARGOS[cargo].porEstado ? abrir(cargo, { estado: uf.value }) : mostrar()));
  cidade.addEventListener("input", mostrar);
  await abrir(cargo, { estado: params.get("uf"), municipio: params.get("cidade") });

  return h("div", { class: "container pagina-lista" },
    h("div", { class: "pagina-topo" },
      h("h1", { class: "titulo-lg" }, "Rankings dos políticos"),
      h("p", { class: "lead-copy" }, "Escolha um cargo e um assunto. Cada cargo é comparado só com ele mesmo."),
      h("div", { class: "rank-escolha" },
        cargos.length > 1 && h("label", { class: "filter-field" }, h("span", null, "Cargo"), troca), h("label", { class: "filter-field" }, h("span", null, "Assunto"), assunto), campoUf, campoCidade)),
    painel, h("p", { class: "rank-nota" }, nota, h("a", { href: "#/metodologia" }, "Entenda as contas")));
}
