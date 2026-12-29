// Página de rankings: quem está nas pontas de cada lista, um cargo por vez.
// As listas do Congresso moram em cargos.js; as de quem governa, aqui, porque dependem das contas e dos resultados do lugar.
// app.js importa este arquivo: nada daqui roda antes de a página abrir.
import { h } from "./pautas.js";
import { baseCamara, dadoNaoPublicado, imgDeputado, marcarAba, teclasDeAbas } from "./app.js";
import { CARGOS, cargoPadrao, comRecursos, fmtBRL, fmtDec, fmtInt, fmtPct } from "./cargos.js";
import { contasDoMandato, lerContas } from "./contas.js";
import { casasDe, lerCasa } from "./casas.js";
import { cargosComDados, eleicoesDe, jaComecou, lerCampanha, mesmaCidade, nBens } from "./eleitos-dados.js";
import { MUNICIPAIS } from "./eleitos-regras.js";
import { NOME_UF } from "./formato.js";
import { lerGovernos } from "./governo.js";
import { avisoGastoRecente, legislaturas, periodoPorExtenso } from "./legislatura.js";
import { lerPessoas, linkDe, opcoesDeEstado, partidoDe, rolarAteMarcado, ufDe } from "./politicos.js";
import { doMandato as receitasDoMandato, lerReceitas } from "./receitas.js";
import { lerResultados } from "./resultados.js";
import { AGUA, BEBES, DESMATAMENTO, doLugar, EMPREGOS, ESGOTO, faixa, HOMICIDIOS, MEDIDAS } from "./resultados-conta.js";
import { telaAgora, trocarEndereco } from "./rotas.js";

const DE_CARA = 10;
const PASSO = 30;

// ---------- Listas de quem governa ----------
const NAO_SO_DELE = "O resultado não depende só de quem governa. ";
const fmtReais = (v) => v.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
const emPontos = (n) => `${fmtDec(n)} ${n >= 2 ? "pontos" : "ponto"}`;
/** "caiu 12,3%" */
const variou = (v, fmt) => (fmt(Math.abs(v)) === fmt(0) ? "ficou igual" : `${v < 0 ? "caiu" : "subiu"} ${fmt(Math.abs(v))}`);

/** Lista do que mudou no lugar. `emParte`: a mudança sai em porcentagem do que era; sem ele, na própria unidade.
 *  `melhorCaindo`: a lista começa por quem mais caiu. */
function mudanca(medida, chave, { aba, titulo, sub, pontas, emParte, melhorCaindo }) {
  const [, conta, fmt] = medida;
  return {
    aba, titulo, sub: NAO_SO_DELE + sub, chave, pontas, crescente: melhorCaindo, semBarra: true,
    ler: ({ resultados, contas }, p, { governo }) => {
      if (governo?.interrompido) return null; // os anos de quem assumiu no lugar entrariam na conta
      const v = resultados && doLugar(p, resultados, contas);
      const x = v && conta(v, p.ano);
      if (x?.antes == null || x.depois == null || (emParte && !x.antes)) return null;
      return { valor: emParte ? (100 * (x.depois - x.antes)) / x.antes : x.depois - x.antes, periodo: x.quando, detalhe: `de ${fmt(x.antes)} para ${fmt(x.depois)}` };
    },
    val: (p) => variou(p.m[chave], emParte ? fmtPct : emPontos),
    unid: (p) => p.detalhes[chave],
  };
}
const anosTxt = (anos) => (anos.length ? faixa(anos[0], anos.at(-1)) : null);
const FUNDO_DF = "No Distrito Federal, uma parte é paga direto pelo governo federal e pode não aparecer.";
const parteDoGasto = (area, aba, nome, ressalva = "") => ({
  aba, titulo: `Quem gastou a maior parte do dinheiro com ${nome}?`, chave: `gasto_${area}`,
  sub: `De cada R$ 100 que o governo gastou no mandato, quanto foi para ${nome}. Gastar mais não diz se o serviço foi bom. ${ressalva}`,
  ler: (_, p, { contas: r }) => (r?.partes[area]?.parte != null && !r.partes[area].so ? { valor: r.partes[area].parte, periodo: anosTxt(r.anos) } : null),
  val: (p) => fmtPct(p.m[`gasto_${area}`]), unid: () => "do gasto",
});

const parteDosVotos = (extra = "") => ({ aba: "Votos", titulo: "Quem venceu com a maior parte dos votos?", sub: `Parte dos votos válidos no turno que decidiu a eleição.${extra}`, chave: "pct", entra: (p) => p.m.pct < 100, val: (p) => fmtPct(p.m.pct), unid: (p) => `dos votos, no ${p.turno}º turno` });
const porVoto = (extra = "") => ({ aba: "Campanha", titulo: "Quem gastou menos e quem gastou mais para cada voto?", sub: `Todo o dinheiro que a campanha recebeu, dividido pelos votos. ${extra}`, chave: "porVoto", pontas: ["Menos por voto", "Mais por voto"], crescente: true,
  val: (p) => fmtReais(p.m.porVoto), unid: (p) => `por voto; a campanha recebeu ${fmtBRL(p.m.campanha)}` });
const OBRAS = { aba: "Obras", titulo: "Quem mais investiu por morador?", sub: "Obras, equipamentos e compra de imóveis, em média por ano do mandato, já corrigido pela inflação. Depende do dinheiro que há, e uma obra pode ter sido contratada antes.", chave: "obras",
      ler: (_, p, { receitas: r }) => (r?.anos.length ? { valor: r.porMorador, periodo: anosTxt(r.anos), detalhe: `por morador ao ano, ${fmtPct(r.investimento)} do gasto` } : null), val: (p) => fmtBRL(p.m.obras), unid: (p) => p.detalhes.obras };

// ---------- Listas de deputado estadual e vereador ----------
/** Projetos e leis só valem dentro da mesma casa; aqui a lista já é de um estado ou de uma cidade só. */
const daCasa = (chave, resto) => ({
  chave, ...resto,
  ler: (_, p, { casa }) => (casa?.pessoa?.[chave] != null ? { valor: casa.pessoa[chave], periodo: faixa(p.ano + 1, Math.min(p.ano + 4, Number(casa.ate.slice(0, 4)))),
    detalhe: chave === "leis" && casa.pessoa.homenagens ? `${casa.pessoa.leis === 1 ? "lei" : "leis"}, ${fmtInt(casa.pessoa.homenagens)} de nomes, datas e homenagens` : null } : null),
  val: (p) => fmtInt(p.m[chave]),
});
const doLegislativo = (onde) => ({
  votos: { aba: "Votos", titulo: "Quem recebeu mais votos?", sub: "Votos na própria pessoa, sem os do partido.", chave: "votos", val: (p) => fmtInt(p.m.votos), unid: () => "votos" },
  projetos: daCasa("projetos", { aba: "Projetos", titulo: "Quem assinou mais projetos de lei?", sub: `Projetos que a pessoa assinou ${onde}, sozinha ou com outros. Quantidade não mede qualidade.`, unid: (p) => (p.m.projetos === 1 ? "projeto" : "projetos") }),
  leis: daCasa("leis", { aba: "Leis", titulo: "Quem teve mais projetos que viraram lei?", sub: "Conta projetos que a pessoa assinou, sozinha ou com outros. Um projeto pode levar anos para virar lei.", unid: (p) => p.detalhes.leis || (p.m.leis === 1 ? "lei" : "leis") }),
  campanha: porVoto(),
  bens: { aba: "Bens", titulo: "Quem declarou mais bens?", sub: "Valor que a própria pessoa informou à Justiça Eleitoral antes da eleição.", chave: "bens", val: (p) => nBens(p.m.bens), unid: () => "" },
});

// ---------- Listas de presidente: mandato por mandato ----------
const pct1 = (v) => `${fmtDec(v)}%`;
const daEconomia = (chave, aba, titulo, sub, { crescente, unid }) => ({
  aba, titulo, sub: `${NAO_SO_DELE}${sub}`, chave, crescente, semBarra: true,
  ler: (_, p, { governo }) => {
    const x = governo?.economia?.[chave];
    if (!x) return null;
    return Array.isArray(x) ? { valor: x[1][0] - x[0][0], detalhe: `de ${pct1(x[0][0])} para ${pct1(x[1][0])}` } : { valor: x.ano };
  },
  val: (p) => (unid ? pct1(p.m[chave]) : variou(p.m[chave], emPontos)), unid: (p) => unid || p.detalhes[chave],
});
const doGoverno = (chave, aba, titulo, sub, contar, nome) => ({
  aba, titulo, sub, chave,
  ler: (_, p, { governo }) => {
    const [feitos, total] = (governo && contar(governo)) || [];
    return total ? { valor: (100 * feitos) / total, detalhe: `${fmtInt(feitos)} de ${fmtInt(total)} ${nome}` } : null;
  },
  val: (p) => fmtPct(p.m[chave]), unid: (p) => p.detalhes[chave],
});

const LISTAS = {
  governador: {
    votos: parteDosVotos(),
    homicidios: mudanca(HOMICIDIOS, "homicidios", { aba: "Homicídios", titulo: "Onde os homicídios mais caíram?", sub: "Média por ano a cada 100 mil moradores, nos quatro anos antes da posse e no mandato.", pontas: ["Caíram mais", "Caíram menos ou subiram"], emParte: true, melhorCaindo: true }),
    ensino: mudanca(MEDIDAS.governador.find(([rot]) => /ensino médio/.test(rot)), "ensino", { aba: "Ensino médio", titulo: "Onde a nota do ensino médio mais subiu?", sub: "Ideb das escolas estaduais, de 0 a 10: junta a nota das provas com a parte dos alunos que passa de ano.", pontas: ["Subiram mais", "Subiram menos ou caíram"] }),
    bebes: mudanca(BEBES, "bebes", { aba: "Mortes de bebês", titulo: "Onde as mortes de bebês mais caíram?", sub: "Bebês com menos de 1 ano, a cada mil nascidos, nos quatro anos antes da posse e no mandato.", pontas: ["Caíram mais", "Caíram menos ou subiram"], emParte: true, melhorCaindo: true }),
    desemprego: mudanca(MEDIDAS.governador.find(([rot]) => rot === "Desemprego"), "desemprego", { aba: "Desemprego", titulo: "Onde o desemprego mais caiu?", sub: "Parte de quem procura trabalho e não acha, antes da posse e no último ano publicado do mandato.", pontas: ["Caiu mais", "Caiu menos ou subiu"], melhorCaindo: true }),
    agua: mudanca(AGUA, "agua", { aba: "Água", titulo: "Onde a água da rede chegou a mais gente?", sub: "Parte dos moradores com água da rede, antes da posse e no último ano publicado. Quem já tinha quase todos ligados tem pouco a subir.", pontas: ["Subiram mais", "Subiram menos ou caíram"] }),
    esgoto: mudanca(ESGOTO, "esgoto", { aba: "Esgoto", titulo: "Onde o esgoto chegou a mais gente?", sub: "Parte dos moradores com esgoto na rede ou em fossa ligada a ela, antes da posse e no último ano publicado.", pontas: ["Subiram mais", "Subiram menos ou caíram"] }),
    obras: OBRAS,
    educacao: parteDoGasto("educacao", "Educação", "educação", FUNDO_DF),
    saude: parteDoGasto("saude", "Saúde", "saúde", FUNDO_DF),
    seguranca: parteDoGasto("seguranca", "Segurança", "segurança", FUNDO_DF),
    campanha: porVoto("Em estado com menos eleitores, cada voto costuma sair mais caro."),
  },
  prefeito: {
    votos: parteDosVotos(" Quem concorreu sozinho não entra."),
    ensino: mudanca(MEDIDAS.prefeito.find(([rot]) => /1º ao 5º/.test(rot)), "ensino", { aba: "Escolas", titulo: "Onde a nota das escolas da prefeitura mais subiu?", sub: "Ideb do 1º ao 5º ano, de 0 a 10: junta a nota das provas com a parte dos alunos que passa de ano.", pontas: ["Subiram mais", "Subiram menos ou caíram"] }),
    empregos: { aba: "Empregos", titulo: "Onde surgiram mais vagas com carteira?", chave: "empregos", semBarra: true, pontas: ["Mais vagas", "Menos vagas"],
      sub: `${NAO_SO_DELE}Contratações menos demissões por ano do mandato, a cada mil moradores. Em cidade pequena, uma só empresa muda o número.`,
      ler: ({ resultados, contas }, p) => {
        const v = resultados && doLugar(p, resultados, contas);
        const x = v && EMPREGOS[1](v, p.ano);
        return x ? { valor: x.depois, periodo: x.quando } : null;
      },
      val: (p) => EMPREGOS[2](p.m.empregos), unid: () => "por mil moradores, ao ano" },
    homicidios: mudanca(HOMICIDIOS, "homicidios", { aba: "Homicídios", titulo: "Onde os homicídios mais caíram?", sub: "Média por ano a cada 100 mil moradores, nos quatro anos antes da posse e no mandato. Cidade pequena não entra: poucos casos mudam a conta.", pontas: ["Caíram mais", "Caíram menos ou subiram"], emParte: true, melhorCaindo: true }),
    bebes: mudanca(BEBES, "bebes", { aba: "Mortes de bebês", titulo: "Onde as mortes de bebês mais caíram?", sub: "Bebês com menos de 1 ano, a cada mil nascidos, nos quatro anos antes da posse e no mandato. Cidade pequena não entra: poucos casos mudam a conta.", pontas: ["Caíram mais", "Caíram menos ou subiram"], emParte: true, melhorCaindo: true }),
    obras: OBRAS,
    educacao: parteDoGasto("educacao", "Educação", "educação"),
    saude: parteDoGasto("saude", "Saúde", "saúde"),
    ruas: parteDoGasto("urbanismo", "Ruas e limpeza", "ruas, praças, limpeza e iluminação"),
    transporte: parteDoGasto("transporte", "Transporte", "transporte"),
    assistencia: parteDoGasto("assistencia", "Assistência social", "assistência social"),
    campanha: porVoto("Em cidade com menos eleitores, cada voto costuma sair mais caro."),
  },
  estadual: doLegislativo("na Assembleia"),
  vereador: doLegislativo("na Câmara Municipal"),
  presidente: {
    votos: parteDosVotos(),
    inflacao: daEconomia("inflacao", "Inflação", "Em que mandato os preços subiram menos?", "Quanto os preços subiram por ano, em média.", { crescente: true, unid: "ao ano" }),
    pib: daEconomia("pib", "Economia", "Em que mandato a economia mais cresceu?", "Quanto a produção do país (PIB) cresceu por ano, em média.", { unid: "ao ano" }),
    desemprego: daEconomia("desemprego", "Desemprego", "Em que mandato o desemprego mais caiu?", "Do mês antes da posse ao último mês publicado no cargo. Esta medida existe desde 2012.", { crescente: true }),
    divida: daEconomia("divida", "Dívida pública", "Em que mandato a dívida menos cresceu?", "Dívida do governo em relação ao que o país produz em um ano, do mês antes da posse ao último mês publicado no cargo.", { crescente: true }),
    homicidios: mudanca(HOMICIDIOS, "homicidios", { aba: "Homicídios", titulo: "Em que mandato os homicídios mais caíram?", sub: "Média por ano a cada 100 mil moradores, nos quatro anos antes da posse e no mandato.", emParte: true, melhorCaindo: true }),
    bebes: mudanca(BEBES, "bebes", { aba: "Mortes de bebês", titulo: "Em que mandato as mortes de bebês mais caíram?", sub: "Bebês com menos de 1 ano, a cada mil nascidos, nos quatro anos antes da posse e no mandato.", emParte: true, melhorCaindo: true }),
    desmatamento: mudanca(DESMATAMENTO, "desmatamento", { aba: "Desmatamento", titulo: "Em que mandato o desmatamento na Amazônia mais caiu?", sub: "Área derrubada em um ano, antes da posse e no último ano publicado do mandato.", emParte: true, melhorCaindo: true }),
    leis: doGoverno("leis", "Projetos", "Quem viu a maior parte dos seus projetos virar lei?", "De cada 100 projetos que o governo enviou à Câmara, quantos viraram lei. Projetos levam anos: os mandatos mais antigos tiveram mais tempo.", (g) => [g.projetos.leis, g.projetos.enviados], "projetos"),
    mps: doGoverno("mps", "Medidas provisórias", "Quem teve a maior parte das medidas provisórias aprovada?", "Medida provisória vale assim que o presidente assina, mas perde a validade se o Congresso não aprovar. Só contamos as que já tiveram desfecho, da eleição de 2002 em diante.", (g) => g.mps && [g.mps.aprovadas, g.mps.editadas - g.mps.analise], "medidas"),
  },
};

/** Junta a cada pessoa o que as listas do cargo precisam: { valor, periodo, detalhe } de cada uma. */
async function comNumeros(cargo, pessoas) {
  const ufs = [...new Set(pessoas.map((p) => p.uf))];
  const [porUf, receitas, governos] = await Promise.all([
    Promise.all(ufs.map(async (uf) => [uf, await Promise.all([lerContas(cargo, uf), lerResultados(cargo, uf)])])).then((x) => new Map(x)),
    lerReceitas(cargo), cargo === "presidente" ? lerGovernos() : {}, ...pessoas.map(lerCampanha)]);
  const casas = await Promise.all(pessoas.map((p) => (LISTAS[cargo].projetos ? lerCasa(cargo, p, p.ano) : null)));
  return pessoas.map((p, i) => {
    const [contas, resultados] = porUf.get(p.uf);
    const g = governos[p.ano];
    const doMandato = {
      contas: contasDoMandato(p, contas), receitas: contas && receitas && receitasDoMandato(p, p.ano, contas, receitas), casa: casas[i],
      governo: g && { ...g, interrompido: g.fim.slice(0, 4) < p.ano + 4 },
    };
    const q = { ...p, m: { ...p.m }, detalhes: {}, periodos: {} };
    if (g) q.mandato = g.ate < g.fim ? `desde ${g.inicio.slice(0, 4)}` : `${g.inicio.slice(0, 4)} a ${g.fim.slice(0, 4)}`;
    for (const { chave, ler } of Object.values(LISTAS[cargo])) {
      const x = ler?.({ contas, resultados }, p, doMandato);
      if (!x) continue;
      q.m[chave] = x.valor;
      q.detalhes[chave] = x.detalhe;
      // Presidente há um por mandato: cada um tem os seus anos, e é isso que se compara.
      if (cargo !== "presidente") q.periodos[chave] = x.periodo;
      else if (x.periodo) q.detalhes[chave] += ` (${x.periodo})`;
    }
    return q;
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

/** Quem entra na lista, na ordem e com a posição; só do mesmo período, o que mais gente tem. Empate divide a posição. */
function ordenar(cfg, pessoas) {
  const com = pessoas.filter((p) => p.m[cfg.chave] != null && (!cfg.entra || cfg.entra(p)));
  const periodos = com.reduce((m, p) => m.set(p.periodos?.[cfg.chave], (m.get(p.periodos?.[cfg.chave]) || 0) + 1), new Map());
  const [periodo] = [...periodos].sort((a, b) => b[1] - a[1])[0] || [];
  const itens = com.filter((p) => p.periodos?.[cfg.chave] === periodo)
    .sort((a, b) => (cfg.crescente ? 1 : -1) * (a.m[cfg.chave] - b.m[cfg.chave]))
    .map((d, i, l) => ({ d, pos: l.findIndex((x) => x.m[cfg.chave] === d.m[cfg.chave]) + 1 }));
  return { itens, periodo, fora: pessoas.length - itens.length };
}

/** Sai do menu a lista sem dado e a que tem gente demais empatada na ponta: os primeiros seriam só ordem alfabética. */
function serve(cfg, pessoas) {
  const v = ordenar(cfg, pessoas).itens.map(({ d }) => d.m[cfg.chave]);
  const empate = (x) => v.filter((y) => y === x).length > Math.max(10, v.length / 10);
  return v.length > 0 && v[0] !== v.at(-1) && !empate(v[0]) && !(cfg.pontas && empate(v.at(-1)));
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
