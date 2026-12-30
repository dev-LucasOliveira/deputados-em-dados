// As listas dos rankings, sem nada de tela: o que cada uma pergunta, de onde sai o número e quem entra.
// Usado por rankings.js, cargos.js e pela prévia dos links (api/_telas.mjs).
import { fmtBRL, fmtDec, fmtInt, fmtPct, nBens } from "./formato.js";
import { AGUA, BEBES, DESMATAMENTO, doLugar, EMPREGOS, ESGOTO, faixa, HOMICIDIOS, MEDIDAS } from "./resultados-conta.js";

// ---------- Rankings iguais nas duas Casas ----------
const RANK_RELATORIAS = { aba: "Relatorias", titulo: "Quem foi relator de mais propostas?", sub: "O relator estuda a proposta e recomenda aprovar, mudar ou rejeitar. Quem escolhe o relator é o presidente da comissão ou da Casa.", chave: "relatorias", val: (p) => fmtInt(p.m.relatorias), unid: (p) => (p.m.relatorias === 1 ? "proposta" : "propostas") };
const RANKS_EMENDAS = {
  emendas: { aba: "Emendas", titulo: "Quem teve mais dinheiro de emendas pago?", sub: "Dinheiro do orçamento federal que a pessoa escolheu onde aplicar e que já foi pago. O limite por ano é igual para todos da mesma Casa, por isso os primeiros ficam quase empatados.", chave: "emendas_total", val: (p) => fmtBRL(p.m.emendas_total), unid: () => "pagos" },
  cidades: { aba: "Cidades", titulo: "Quem mandou emendas para mais cidades?", sub: "Cidades que receberam dinheiro de emendas da pessoa. Atender mais cidades espalha o dinheiro; atender menos concentra. Nenhum dos dois é melhor.", chave: "emendas_cidades", val: (p) => fmtInt(p.m.emendas_cidades), unid: (p) => (p.m.emendas_cidades === 1 ? "cidade" : "cidades") },
};
export function textoCoautor(m) {
  const n = m.leis_coautor;
  if (!n) return m.leis_principal ? "não assinou junto nenhuma outra" : "não assinou junto nenhuma";
  const outras = m.leis_principal ? (n === 1 ? "outra " : "outras ") : "";
  return `assinou junto ${outras}${fmtInt(n)}`;
}

export const RANKINGS_CONGRESSO = {
  senador: () => ({
    participacao: { aba: "Votações", titulo: "Quem mais e quem menos vota?", sub: "Em quantas votações do Plenário cada um votou, contando as secretas. Licenças não contam como falta.", chave: "votou_pct", pontas: ["Votaram mais", "Votaram menos"], val: (s) => fmtPct(s.m.votou_pct), unid: () => "das votações" },
    governo: { aba: "Governo", titulo: "Quem mais e quem menos vota com o governo?", sub: "Quantos votos foram iguais ao que o líder do governo pediu. Mostra posição, não qualidade.", chave: "governo_pct", pontas: ["Mais votos iguais", "Menos votos iguais"], val: (s) => fmtPct(s.m.governo_pct), unid: () => "dos votos iguais" },
    projetos: { aba: "Projetos", titulo: "Quem mais apresentou projetos?", sub: "Projetos de lei em que o senador é o primeiro a assinar. Quantidade não mede qualidade.", chave: "projetos_principal", val: (s) => fmtInt(s.m.projetos_principal), unid: (s) => `como primeiro autor; assinou ${fmtInt(s.m.projetos)} ao todo` },
    gastos: { aba: "Gastos", titulo: "Quem mais gastou da cota por mês?", sub: "Média por mês. A cota paga passagens, escritório e divulgação, e o limite muda conforme o estado.", chave: "cota_mensal", val: (s) => fmtBRL(s.m.cota_mensal), unid: () => "por mês" },
    leis: { aba: "Leis", titulo: "Quem é o primeiro autor de mais leis?", sub: "Leis em que o senador é o primeiro a assinar. Aprovar uma lei costuma levar anos.", chave: "leis_principal", val: (s) => fmtInt(s.m.leis_principal), unid: () => "como primeiro autor" },
    relatorias: { ...RANK_RELATORIAS, sub: `${RANK_RELATORIAS.sub} Entram as das comissões.` },
    ...RANKS_EMENDAS,
  }),
  deputado(pessoas) {
    const temTeto = pessoas.some((d) => d.m.cota_teto_pct != null);
    const ano = pessoas.find((d) => d.m.cota_ano != null)?.m.cota_ano_de; // só o mandato em andamento tem
    return {
      participacao: { aba: "Votações", titulo: "Quem mais e quem menos vota?", sub: "Em quantas das votações com nome registrado cada um votou. Licenças não contam como falta.", chave: "participacao_votos", pontas: ["Votaram mais", "Votaram menos"], val: (d) => fmtPct(d.m.participacao_votos), unid: () => "das votações" },
      governo: { aba: "Governo", titulo: "Quem mais e quem menos vota com o governo?", sub: "Quantos votos foram iguais ao que o líder do governo pediu. Mostra posição, não qualidade.", chave: "alinhamento_governo", pontas: ["Mais votos iguais", "Menos votos iguais"], val: (d) => fmtPct(d.m.alinhamento_governo), unid: () => "dos votos iguais" },
      projetos: { aba: "Projetos", titulo: "Quem mais apresentou projetos?", sub: "Projetos de lei e de mudança na Constituição em que o deputado é o primeiro a assinar. Quantidade não mede qualidade.", chave: "projetos_peso_autor_principal", val: (d) => fmtInt(d.m.projetos_peso_autor_principal), unid: (d) => `como primeiro autor; assinou ${fmtInt(d.m.projetos_peso)} ao todo` },
      gastos: temTeto
        ? { aba: "Gastos", titulo: "Quem mais usou do limite da cota?", sub: "A cota paga passagens, combustível, escritório e divulgação. O limite é maior para quem mora longe de Brasília.", chave: "cota_teto_pct", val: (d) => fmtPct(d.m.cota_teto_pct), unid: () => "do limite" }
        : { aba: "Gastos", titulo: "Quem mais gastou da cota por mês?", sub: "Média por mês. A cota paga passagens, combustível, escritório e divulgação, e o limite muda conforme o estado.", chave: "cota_mensal", val: (d) => fmtBRL(d.m.cota_mensal), unid: () => "por mês" },
      ...(ano && { gastos_ano: { aba: `Gastos em ${ano}`, titulo: `Quem mais gastou da cota em ${ano}?`, sub: `Soma em reais do que cada um usou da cota em ${ano}, já com os descontos. A cota paga passagens, combustível, escritório e divulgação. O limite muda conforme o estado, então a comparação justa é a da lista “Gastos”, que mostra quanto do limite cada um usou no mandato. Os gastos dos últimos meses ainda podem subir: o deputado tem até 90 dias para entregar as notas.`, chave: "cota_ano", val: (d) => fmtBRL(d.m.cota_ano), unid: () => `em ${ano}` } }),
      leis: { aba: "Leis", titulo: "Quem é o primeiro autor de mais leis?", sub: "Leis em que o deputado é o primeiro a assinar. A maioria não tem nenhuma: aprovar uma lei costuma levar anos.", chave: "leis_principal", val: (d) => fmtInt(d.m.leis_principal), unid: (d) => `como primeiro autor; ${textoCoautor(d.m)}` },
      presenca: { aba: "Presença", titulo: "Quem mais e quem menos vai às sessões?", sub: "Em quantas das sessões de votação do Plenário cada um registrou presença. Licenças não contam como falta.", chave: "presenca_plenario", pontas: ["Foram a mais sessões", "Foram a menos sessões"], val: (d) => fmtPct(d.m.presenca_plenario), unid: () => "das sessões" },
      partido: { aba: "Partido", titulo: "Quem mais e quem menos vota com o próprio partido?", sub: "Quantos votos foram iguais ao que o líder do partido pediu. Mostra posição, não qualidade.", chave: "alinhamento_partido", pontas: ["Mais votos iguais", "Menos votos iguais"], val: (d) => fmtPct(d.m.alinhamento_partido), unid: () => "dos votos iguais" },
      relatorias: { ...RANK_RELATORIAS, sub: `${RANK_RELATORIAS.sub} Só contam propostas deste mandato, para o relator mais recente.` },
      ...RANKS_EMENDAS,
      equipe: { aba: "Equipe", titulo: "Quem tem a equipe que custa mais e a que custa menos?", sub: "Salários de quem trabalha no gabinete, em média por mês. O limite é igual para todos os deputados.", chave: "equipe_mensal", pontas: ["Custam mais", "Custam menos"], val: (d) => fmtBRL(d.m.equipe_mensal), unid: () => "por mês" },
    };
  },
};

// ---------- Listas de quem governa ----------
export const NAO_SO_DELE = "O resultado não depende só de quem governa. ";
const fmtReais = (v) => v.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
const emPontos = (n) => `${fmtDec(n)} ${n >= 2 ? "pontos" : "ponto"}`;
/** "caiu 12,3%" */
const variou = (v, fmt) => (fmt(Math.abs(v)) === fmt(0) ? "ficou igual" : `${v < 0 ? "caiu" : "subiu"} ${fmt(Math.abs(v))}`);

/** Lista do que mudou no lugar. `emParte`: a mudança sai em porcentagem do que era; sem ele, na própria unidade.
 *  `melhorCaindo`: a lista começa por quem mais caiu. */
function mudanca(medida, chave, { aba, titulo, sub, pontas, conta: unidade, emParte, melhorCaindo }) {
  const [, conta, fmt] = medida;
  return {
    aba, titulo, sub: NAO_SO_DELE + sub, chave, pontas, conta: unidade, crescente: melhorCaindo,
    ler: ({ resultados, contas }, p, { governo }) => {
      if (governo?.interrompido) return null; // os anos de quem assumiu no lugar entrariam na conta
      const v = resultados && doLugar(p, resultados, contas);
      const x = v && conta(v, p.ano);
      if (x?.antes == null || x.depois == null || (emParte && !x.antes)) return null;
      return { valor: emParte ? (100 * (x.depois - x.antes)) / x.antes : x.depois - x.antes, periodo: x.quando, detalhe: `de ${fmt(x.antes)} para ${fmt(x.depois)}`, par: [[x.antes, fmt(x.antes)], [x.depois, fmt(x.depois)]] };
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
  aba, titulo, sub: `${NAO_SO_DELE}${sub}`, chave, crescente,
  ler: (_, p, { governo }) => {
    const x = governo?.economia?.[chave];
    if (!x) return null;
    return Array.isArray(x) ? { valor: x[1][0] - x[0][0], detalhe: `de ${pct1(x[0][0])} para ${pct1(x[1][0])}`, par: x.map(([v]) => [v, pct1(v)]) } : { valor: x.ano };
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

export const LISTAS = {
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
    empregos: { aba: "Empregos", titulo: "Onde surgiram mais vagas com carteira?", chave: "empregos", pontas: ["Mais vagas", "Menos vagas"],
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
    bebes: mudanca(BEBES, "bebes", { aba: "Mortes de bebês", titulo: "Em que mandato as mortes de bebês mais caíram?", conta: "mortes a cada mil nascidos", sub: "Bebês com menos de 1 ano, a cada mil nascidos, nos quatro anos antes da posse e no mandato.", emParte: true, melhorCaindo: true }),
    desmatamento: mudanca(DESMATAMENTO, "desmatamento", { aba: "Desmatamento", titulo: "Em que mandato o desmatamento na Amazônia mais caiu?", sub: "Área derrubada em um ano, antes da posse e no último ano publicado do mandato.", emParte: true, melhorCaindo: true }),
    leis: doGoverno("leis", "Projetos", "Quem viu a maior parte dos seus projetos virar lei?", "De cada 100 projetos que o governo enviou à Câmara, quantos viraram lei. Projetos levam anos: os mandatos mais antigos tiveram mais tempo.", (g) => [g.projetos.leis, g.projetos.enviados], "projetos"),
    mps: doGoverno("mps", "Medidas provisórias", "Quem teve a maior parte das medidas provisórias aprovada?", "Medida provisória vale assim que o presidente assina, mas perde a validade se o Congresso não aprovar. Só contamos as que já tiveram desfecho, da eleição de 2002 em diante.", (g) => g.mps && [g.mps.aprovadas, g.mps.editadas - g.mps.analise], "medidas"),
  },
};

/** Como os assuntos se juntam na escolha. O que não estiver aqui aparece solto, no fim. */
export const GRUPOS = {
  presidente: {
    "Eleição": ["votos"],
    "O país durante o mandato": ["inflacao", "pib", "desemprego", "divida", "homicidios", "bebes", "desmatamento"],
    "Trabalho com o Congresso": ["leis", "mps"],
  },
};

/** A pessoa com o número de cada lista: `lugar` = { contas, resultados }, `doMandato` = { contas, receitas, casa, governo }. */
export function comListas(cargo, p, lugar, doMandato) {
  const g = doMandato.governo;
  const q = { ...p, m: { ...p.m }, detalhes: {}, periodos: {}, pares: {} };
  if (g) q.mandato = g.ate < g.fim ? `desde ${g.inicio.slice(0, 4)}` : `${g.inicio.slice(0, 4)} a ${g.fim.slice(0, 4)}`;
  for (const { chave, ler } of Object.values(LISTAS[cargo])) {
    const x = ler?.(lugar, p, doMandato);
    if (!x) continue;
    q.m[chave] = x.valor;
    q.detalhes[chave] = x.detalhe;
    // Antes e depois, cada um com os seus anos: é o que a tela desenha lado a lado.
    if (x.par) q.pares[chave] = x.par.map(([valor, texto], i) => ({ valor, texto, quando: x.periodo?.split(" e ")[i] || ["Antes da posse", "No mandato"][i] }));
    // Presidente há um por mandato: cada um tem os seus anos, e é isso que se compara.
    if (cargo !== "presidente") q.periodos[chave] = x.periodo;
    else if (x.periodo) q.detalhes[chave] += ` (${x.periodo})`;
  }
  return q;
}
/** O governo de um presidente, com o aviso de que acabou antes da hora. */
export const governoDe = (g, ano) => g && { ...g, interrompido: g.fim.slice(0, 4) < ano + 4 };

// ---------- Ordem ----------
/** Quem entra na lista, na ordem e com a posição; só do mesmo período, o que mais gente tem. Empate divide a posição. */
export function ordenar(cfg, pessoas) {
  const com = pessoas.filter((p) => p.m[cfg.chave] != null && (!cfg.entra || cfg.entra(p)));
  const periodos = com.reduce((m, p) => m.set(p.periodos?.[cfg.chave], (m.get(p.periodos?.[cfg.chave]) || 0) + 1), new Map());
  const [periodo] = [...periodos].sort((a, b) => b[1] - a[1])[0] || [];
  const itens = com.filter((p) => p.periodos?.[cfg.chave] === periodo)
    .sort((a, b) => (cfg.crescente ? 1 : -1) * (a.m[cfg.chave] - b.m[cfg.chave]))
    .map((d, i, l) => ({ d, pos: l.findIndex((x) => x.m[cfg.chave] === d.m[cfg.chave]) + 1 }));
  return { itens, periodo, fora: pessoas.length - itens.length };
}

/** Sai do menu a lista sem dado e a que tem gente demais empatada na ponta: os primeiros seriam só ordem alfabética. */
export function serve(cfg, pessoas) {
  const v = ordenar(cfg, pessoas).itens.map(({ d }) => d.m[cfg.chave]);
  const empate = (x) => v.filter((y) => y === x).length > Math.max(10, v.length / 10);
  return v.length > 0 && v[0] !== v.at(-1) && !empate(v[0]) && !(cfg.pontas && empate(v.at(-1)));
}
/** O aviso embaixo de toda lista: que não é nota, e quem ficou de fora. `tempo` é o mínimo no cargo, já por extenso. */
export function notaDosRankings(cargo, { tempo, semDatas }) {
  if (cargo === "presidente") return "Os números não são notas: crises, pandemia, Congresso e o governo anterior também pesam. Quando um governo foi interrompido, ele fica fora das listas que misturariam os anos de quem assumiu.";
  if (cargo === "estadual" || cargo === "vereador") return "Os números não são notas. Quem passou parte do mandato fora do cargo tende a ter menos projetos.";
  if (cargo === "governador" || cargo === "prefeito") return "Os números não são notas. Cada um aparece pelo mandato para o qual foi eleito: se saiu antes do fim, os anos de quem ficou no lugar também entram.";
  return `Só entra quem ficou pelo menos ${tempo} ${semDatas && cargo === "deputado" ? "entre a primeira e a última votação, porque a Câmara não publica as datas deste mandato" : "no cargo"}. Os números não são notas: viagens oficiais, por exemplo, também reduzem a participação.`;
}
