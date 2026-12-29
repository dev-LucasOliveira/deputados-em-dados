// Cadastro de cargos da República Transparente: tudo o que muda de um cargo para outro mora aqui.
// Não importa app.js (evita ciclo). Cargo novo entra em CARGOS só quando tiver dados.
import { arquivoDe, avisoGastoRecente, caminho, legislaturas, mandatoAcabou } from "./legislatura.js";
import { h } from "./pautas.js";
import { chaveMateria, classificar, tituloSimples } from "./pautas-regras.js";
import { fmtBRL, fmtDec, fmtInt, fmtPct, fmtPct0 } from "./formato.js";
import { CARGOS_TSE } from "./eleitos-dados.js";
import { contagensDoSenado } from "./carreira.js";
import { conhecidosPrimeiro, ehConhecido, elencoDosJogos, temConhecidos } from "./conhecidos.js";

// ---------- Leitura de JSON com cache e normalização de nomes ----------
const cache = new Map();

// Parte dos nomes do mandato 2019–2023 vem da Câmara toda em maiúsculas.
const nomeLegivel = (nome) =>
  nome !== nome.toUpperCase()
    ? nome
    : nome.toLowerCase().replace(/(^|[\s.'’-])(\p{L})/gu, (_, antes, letra) => antes + letra.toUpperCase()).replace(/ (D[aeo]s?|E) /g, (p) => p.toLowerCase());

/** Tamanho da base inteira (collector/totais.py), igual em qualquer mandato; null sem o arquivo. */
let totais;
export const lerTotais = () => (totais ??= fetch("data/totais.json").then((r) => (r.ok ? r.json() : null)).catch(() => null));

/** Lê do mandato em tela ou, com `n`, de um mandato específico. */
export function getJSON(url, n) {
  const chave = n ? `${n} ${url}` : url;
  if (!cache.has(chave)) {
    cache.set(
      chave,
      (n ? arquivoDe(url, n) : caminho(url)).then((real) => fetch(real)).then((r) => {
        if (!r.ok) throw new Error(`${url}: HTTP ${r.status}`);
        return r.json();
      }).then((dado) => {
        for (const d of Array.isArray(dado) ? dado : [dado]) {
          if (typeof d?.nome === "string") d.nome = nomeLegivel(d.nome);
          if (typeof d?.siglaPartido === "string") d.siglaPartido = d.siglaPartido.replace(/\*+$/, ""); // "PP**": a Câmara marca siglas usadas por mais de um partido
        }
        return dado;
      })
    );
  }
  return cache.get(chave);
}

export { fmtInt, fmtDec, fmtPct, fmtPct0, fmtBRL };

export const projetosTxt = (v) => `${fmtInt(v)} ${v === 1 ? "projeto" : "projetos"}`;
const leisTxt = (v) => `${fmtInt(v)} ${v === 1 ? "lei" : "leis"}`;
export function textoCoautor(m) {
  const n = m.leis_coautor;
  if (!n) return m.leis_principal ? "não assinou junto nenhuma outra" : "não assinou junto nenhuma";
  const outras = m.leis_principal ? (n === 1 ? "outra " : "outras ") : "";
  return `assinou junto ${outras}${fmtInt(n)}`;
}
export const textoLeis = (d) => `1º autor de ${fmtInt(d.m.leis_principal)}, ${textoCoautor(d.m)}`;

// ---------- Rótulos de voto ----------
export const VOTO_CAMARA = { S: "Sim", N: "Não", A: "Abstenção", O: "Obstrução", P: "Presidia a sessão" };
export const VOTO_SENADO = { S: "Sim", N: "Não", A: "Abstenção", P: "Presente, não votou", M: "Em atividade do Senado", L: "De licença", F: "Faltou", X: "Presidia a sessão" };

const contou = (v) => ["S", "N", "A", "O"].includes(v);
export const DECIDE_NO_SENADO = /^votação (nominal )?(d[aoe]s? )?(projetos?|propostas?|substitutivo|medida|plp?|pec|mpv|pdl|pls|plc|prs)\b/i;

// ---------- Métricas da Câmara ----------
export const METRICAS_CAMARA = [
  { k: "participacao_votos", rot: "Votações em que votou", dica: "De cada 100 votações com nome registrado no Plenário, em quantas votou. O tempo de licença não conta.", fmt: fmtPct, pct: true },
  { k: "presenca_plenario", rot: "Sessões em que esteve presente", dica: "De cada 100 sessões de votação do Plenário, em quantas registrou presença. O tempo de licença não conta.", fmt: fmtPct, pct: true },
  { k: "alinhamento_governo", rot: "Votou como o governo pediu", dica: "De cada 100 votos Sim ou Não, quantos foram iguais ao que o líder do governo pediu. Mostra posição, não qualidade.", fmt: fmtPct, pct: true },
  { k: "alinhamento_partido", rot: "Votou como o partido pediu", dica: "De cada 100 votos, quantos foram iguais ao que o partido (ou a federação) pediu no dia. Só aparece com pelo menos 20 votações desse tipo.", fmt: fmtPct, pct: true },
  { k: "projetos_peso_autor_principal", rot: "Projetos em que é o primeiro autor", dica: "Projetos de lei e propostas de mudança na Constituição em que o deputado é o primeiro a assinar.", fmt: fmtInt },
  { k: "projetos_principal_por_ano", rot: "Projetos por ano, como primeiro autor", dica: "Os projetos em que é o primeiro autor, divididos pelos anos em que esteve no cargo. O tempo de licença não conta.", fmt: fmtDec },
  { k: "projetos_peso", rot: "Projetos que assinou, sozinho ou com colegas", dica: "Todos os projetos de lei e propostas de mudança na Constituição com a assinatura do deputado, mesmo sem ser o primeiro da lista.", fmt: fmtInt },
  { k: "leis_principal", rot: "Leis em que é o primeiro autor", dica: "Propostas que viraram lei e que têm o deputado como o primeiro a assinar.", fmt: fmtInt },
  { k: "leis_coautor", rot: "Leis que assinou junto", dica: "Outras leis em que assinou com colegas, sem ser o primeiro da lista.", fmt: fmtInt },
  { k: "cota_mensal", rot: "Gasto médio por mês com a cota", dica: "A cota é o dinheiro público para passagens, combustível, escritório e divulgação. O limite muda conforme o estado.", fmt: fmtBRL },
  { k: "cota_teto_pct", rot: "Quanto usou do limite da cota", dica: "Parte do limite do seu estado que foi usada. Serve para comparar estados com limites diferentes. Pode passar de 100%: líderes e presidentes de comissão têm um adicional, e há passagens pagas fora do limite.", fmt: fmtPct, pct: true },
];

const MEDIDAS_SENADO = [
  { k: "votou_pct", rot: "Votações em que votou", fmt: fmtPct, pct: true },
  { k: "governo_pct", rot: "Votou como o governo pediu", fmt: fmtPct, pct: true },
  { k: "projetos_principal", rot: "Projetos de lei em que é o primeiro autor", fmt: fmtInt, total: true },
  { k: "projetos", rot: "Projetos de lei que assinou, sozinho ou com colegas", fmt: fmtInt, total: true },
  { k: "pecs_principal", rot: "Mudanças na Constituição em que é o primeiro autor", fmt: fmtInt, total: true },
  { k: "pecs", rot: "Mudanças na Constituição que assinou, sozinho ou com colegas", fmt: fmtInt, total: true },
  { k: "leis_principal", rot: "Leis em que é o primeiro autor", fmt: fmtInt },
  { k: "leis", rot: "Leis que assinou, sozinho ou com colegas", fmt: fmtInt },
  { k: "relatorias", rot: "Propostas que relatou", fmt: fmtInt, total: true },
  { k: "cota_mensal", rot: "Gasto médio por mês com a cota", fmt: fmtBRL },
];

/** Medidas do comparador na carreira toda, com os mesmos nomes do mandato. O limite da cota fica de fora: só existe no mandato atual. */
const SO_CARREIRA = [
  { k: "leis_coautor", rot: "Leis que assinou junto", fmt: fmtInt },
  { k: "equipe_mensal", rot: "Custo da equipe por mês", fmt: fmtBRL },
  // Sem "por ano": o pagamento sai depois da escolha, até com a pessoa já fora do cargo.
  { k: "emendas_total", rot: "Emendas pagas, dinheiro que escolheu onde aplicar", fmt: fmtBRL, semPorAno: true },
];
const medidasCarreira = (medidas, ks) => ks.map((k) => [...medidas, ...SO_CARREIRA].find((m) => m.k === k));

export const MORADIA_SENADO = {
  imovel: "usou um imóvel do Senado para morar em Brasília", auxilio: "recebeu auxílio-moradia",
  ambos: "usou um imóvel do Senado e também recebeu auxílio-moradia; o Senado não informa em que meses", nenhum: "não usou imóvel do Senado nem auxílio-moradia",
};
/** [ano, dados] do ano mais recente com a equipe e os gastos fora da cota publicados; vazio sem nenhum. */
function recursosDoSenador(l) {
  const anos = l.recursos.equipe?.pessoas[l.p.id] || {};
  const ano = Object.keys(anos).sort().pop();
  return ano ? [ano, anos[ano]] : [];
}

// Sorteio determinístico por data da coleta, para vitrine sem viés.
function sorteioDeterministico(lista, n, semente = "") {
  const passo = [...semente].reduce((s, c) => (s * 31 + c.charCodeAt(0)) >>> 0, 1);
  return [...lista]
    .map((x) => [(((x.id * 2654435761) ^ passo) >>> 0), x])
    .sort((a, b) => a[0] - b[0])
    .slice(0, n)
    .map(([, x]) => x);
}

/** Emendas do período, só com os anos em que quem foi eleito já escolhia o destino; null no mandato que não tem. */
const lerEmendas = (url, n) => getJSON(url, n).catch(() => null).then((e) => (e?.anos[0] > 2023 + 4 * (n - 57) ? e : null));
/** A linha das emendas no comparador. Em períodos diferentes, por ano: os arquivos têm números diferentes de anos. */
function linhaDeEmendas(lados, emendasDe, pessoasDe, periodosDiferentes, comumDe) {
  const total = (l) => (p) => {
    const v = pessoasDe(emendasDe(l) || {})?.[p.id]?.total;
    return v == null ? null : periodosDiferentes ? v / emendasDe(l).anos.length : v;
  };
  const periodos = [...new Set(lados.map(emendasDe).filter(Boolean).map(({ anos }) => `${anos[0]} a ${anos.at(-1)}`))].sort();
  return periodos.length > 0 && [`Emendas pagas${periodosDiferentes ? " por ano" : ""}, dinheiro que escolheu onde aplicar`, fmtBRL, false, lados.map((l) => total(l)(l.p)),
    lados.map((l) => comumDe(l.lista, total(l))), `De ${periodos.join(" e de ")}`];
}

const comFotoSenado = (s) => ({ ...s, urlFoto: `data/senado/fotos/${s.id}.webp`, urlFotoReserva: `https://legis.senado.leg.br/senadores/fotos-oficiais/${s.id}` });

// ---------- Rankings iguais nas duas Casas ----------
const RANK_RELATORIAS = { aba: "Relatorias", titulo: "Quem foi relator de mais propostas?", sub: "O relator estuda a proposta e recomenda aprovar, mudar ou rejeitar. Quem escolhe o relator é o presidente da comissão ou da Casa.", chave: "relatorias", val: (p) => fmtInt(p.m.relatorias), unid: (p) => (p.m.relatorias === 1 ? "proposta" : "propostas") };
const RANKS_EMENDAS = {
  emendas: { aba: "Emendas", titulo: "Quem teve mais dinheiro de emendas pago?", sub: "Dinheiro do orçamento federal que a pessoa escolheu onde aplicar e que já foi pago. O limite por ano é igual para todos da mesma Casa, por isso os primeiros ficam quase empatados.", chave: "emendas_total", val: (p) => fmtBRL(p.m.emendas_total), unid: () => "pagos" },
  cidades: { aba: "Cidades", titulo: "Quem mandou emendas para mais cidades?", sub: "Cidades que receberam dinheiro de emendas da pessoa. Atender mais cidades espalha o dinheiro; atender menos concentra. Nenhum dos dois é melhor.", chave: "emendas_cidades", val: (p) => fmtInt(p.m.emendas_cidades), unid: (p) => (p.m.emendas_cidades === 1 ? "cidade" : "cidades") },
};
/** O que só os rankings leem, junto dos números de cada pessoa: emendas, relatorias e equipe. */
export async function comRecursos(cargo, pessoas, n) {
  const { emendas, custo } = await CARGOS[cargo].lerRecursos(n);
  const relatorias = cargo === "deputado" ? await getJSON("data/relatorias.json", n).catch(() => null) : null;
  return pessoas.map((p) => {
    const e = (emendas?.deputados || emendas?.senadores)?.[p.id];
    return { ...p, m: { ...p.m, emendas_total: e?.total, emendas_cidades: e?.n_cidades,
      relatorias: relatorias ? relatorias.deputados[p.id]?.total : p.m.relatorias, equipe_mensal: custo?.deputados[p.id]?.mensal || null } };
  });
}

// ---------- Cadastro dos cargos ----------
// Mandato em que a fonte não diz o que o governo pediu: a linha sai, em vez de um traço em todos.
const semGoverno = (m, comum, chave) => m.semGoverno || (Object.keys(comum).length > 0 && comum[chave] == null);

export const CARGOS = {
  senador: {
    um: "senador",
    varios: "senadores",
    titulo: "Senadores",
    casa: "Senado",
    rota: "senador",
    rotasAntigas: ["senadores"],
    pasta: "senado/senadores",
    esfera: "federal",
    poder: "legislativo",
    lugar: "uf",
    recursos: ["votos", "gastos", "projetos", "relatorias", "emendas", "contato"],
    temAfinidade: false,
    temConhecidos: false,
    explica: "Cada estado tem três, com mandato de oito anos. Votam as leis do país e aprovam nomes para cargos como o de ministro do Supremo. Se um deles sai ou tira licença longa, o suplente assume.",
    numeros: (m, c = {}) => [m.votou_pct == null && m.votou ? ["Votos registrados", fmtInt(m.votou)] : ["Votações em que votou", fmtPct0(m.votou_pct), c.votou_pct != null && fmtPct0(c.votou_pct)], ...(semGoverno(m, c, "governo_pct") ? [] : [["Votou com o governo", fmtPct0(m.governo_pct), c.governo_pct != null && fmtPct0(c.governo_pct)]]), ["Projetos como 1º autor", fmtInt(m.projetos_principal), c.projetos_principal > 0 && fmtInt(c.projetos_principal)]],
    ordens: () => [["votou_pct", "Votações em que votou"], ["governo_pct", "Votou como o governo pediu"], ["projetos_principal", "Projetos em que é o primeiro autor"], ["projetos", "Projetos de lei que assinou"], ["leis_principal", "Leis em que é o primeiro autor"], ["cota_mensal", "Gasto médio por mês com a cota"]],
    async lerLista(n) {
      try {
        const [lista, senado, camara] = await Promise.all(["senado/senadores", "senado/meta", "meta"].map((arq) => getJSON(`data/${arq}.json`, n)));
        if (senado.legislatura !== camara.legislatura) return [];
        const falta = lista.every((s) => s.m.governo_pct == null);
        return lista.map((s) => ({ ...comFotoSenado(s), m: { ...s.m, semGoverno: falta }, cargo: "senador", noCargo: s.no_cargo,
          dias: s.dias || (s.no_cargo ? 1461 : 0), semDatas: !s.dias })); // chegou ao fim, mas o Senado não publica as datas
      } catch {
        return [];
      }
    },
    lerPerfil: (id, n) => getJSON(`data/senado/senadores/${id}.json`, n),
    /** Só para o comparador: { emendas, equipe }, cada um o arquivo todo ou null no período que não tem. */
    lerRecursos: (n) => Promise.all([lerEmendas("data/senado/emendas.json", n), getJSON("data/senado/recursos.json", n).catch(() => null)])
      .then(([emendas, equipe]) => ({ emendas, equipe: equipe?.legislatura === n ? equipe : null })),
    moradiaDe(l) {
      const [ano, x] = recursosDoSenador(l);
      return x?.moradia && `Em ${ano}, ${MORADIA_SENADO[x.moradia]}.`;
    },
    lerComum: (n) => getJSON("data/senado/meta.json", n).then((m) => m.comum),
    lerMeta: (n) => getJSON("data/senado/meta.json", n).catch(() => null),
    async lerVotacoes(n) {
      return { vots: await getJSON("data/senado/votacoes.json", n), materias: {} };
    },
    async votacoesDecisivas(n) {
      const porProposta = new Map();
      (await getJSON("data/senado/votacoes.json", n)).forEach((v, idx) => {
        if (!v.placar || !DECIDE_NO_SENADO.test(v.o_que) || /destac|requerimento|urgência/i.test(v.o_que)) return;
        const titulo = tituloSimples(v.ementa).titulo;
        const antes = porProposta.get(v.id);
        if (titulo && v.placar[0] + v.placar[1] > 0 && !(antes && antes.data >= v.data)) {
          porProposta.set(v.id, { idx, cod: v.id, data: v.data, titulo, placar: v.placar, gov: { S: "Sim", N: "Não" }[v.gov] });
        }
      });
      return [...porProposta.values()];
    },
    votosDe: (d) => new Map([...d.votos].map((v, i) => [i, v]).filter(([, v]) => contou(v))),
    rotulosVoto: VOTO_SENADO,
    rotuloGoverno: (v) => VOTO_SENADO[v.gov] || "Sem registro",
    rotuloVotacoesComuns: "Votações abertas em que os dois votaram",
    celulaVotacao(v) {
      const titulo = tituloSimples(v.ementa, 160).titulo || v.id;
      return [v.url ? h("a", { class: "table-link", href: v.url, target: "_blank", rel: "noopener" }, titulo) : titulo, h("small", { class: "celula-nota" }, `${v.id}. ${v.o_que.slice(0, 140)}`)];
    },
    medidasCarreira: medidasCarreira(MEDIDAS_SENADO, ["votou_pct", "governo_pct", "projetos_principal", "projetos", "pecs_principal", "pecs", "leis_principal", "leis_coautor", "relatorias", "cota_mensal"]),
    /** Os números de um mandato, com as contagens para refazer as porcentagens. */
    lerNumeros: async (p, n) => {
      const [d, vots] = await Promise.all([getJSON(`data/senado/senadores/${p.id}.json`, n), p.m.governo_pct == null ? null : getJSON("data/senado/votacoes.json", n)]);
      return contagensDoSenado(d, vots);
    },
    medidasComparar(lados, periodosDiferentes, comumDe) {
      const diasDe = (p) => p.dias ?? p.m.dias;
      const emendas = linhaDeEmendas(lados, (l) => l.recursos.emendas, (e) => e.senadores, periodosDiferentes, comumDe);
      const ultimos = lados.map(recursosDoSenador);
      const somaFora = (x) => x.fora.reduce((s, [, v]) => s + v, 0);
      const doAno = (l, ano) => Number(ano) === l.recursos.equipe.ano;
      const daEquipe = lados.some((l) => l.recursos.equipe) ? [
        ["Pessoas na equipe", fmtInt, false, ultimos.map(([, x]) => (x ? x.gabinete + x.escritorios || null : null)), lados.map((l) => l.recursos.equipe?.comum.equipe),
          "No gabinete e nos escritórios do estado", ultimos.map(([ano]) => ano && `Em ${ano}`)],
        ["Gasto fora da cota em um ano", fmtBRL, false, ultimos.map(([, x]) => (x ? somaFora(x) : null)), lados.map((l) => l.recursos.equipe?.comum.fora),
          "Viagens oficiais, correios, material, passagens e anúncios", lados.map((l, i) => {
            const [ano] = ultimos[i];
            return ano && (!doAno(l, ano) ? `Em ${ano}` : l.recursos.equipe.inteiros.includes(l.p.id) ? `Em ${ano}` : `Em ${ano}, sem estar no cargo o ano todo`);
          })],
      ] : [];
      const medidas = MEDIDAS_SENADO.map((m) => {
        if (!(periodosDiferentes && m.total)) return [m.rot, m.fmt, m.pct, lados.map((l) => l.d.m[m.k]), lados.map((l) => l.comum[m.k])];
        const porAno = (p) => (diasDe(p) && p.m[m.k] != null ? (p.m[m.k] * 365) / diasDe(p) : null);
        return [`${m.rot}, por ano`, fmtDec, false, lados.map((l) => porAno(l.p)), lados.map((l) => comumDe(l.lista, porAno))];
      });
      return [...medidas, ...daEquipe, emendas].filter(Boolean);
    },
    medidasJogos(desde) {
      return [
        { k: "leis_principal", rot: "Leis", quem: "é primeiro autor de mais leis", dif: 0, txt: (s) => `1º autor de ${fmtInt(s.m.leis_principal)}, de ${leisTxt(s.m.leis)} que assinou`,
          tema: { id: "leis", rot: "Leis como 1º autor", titulo: "De quantas leis cada um é o primeiro autor?", sub: "Propostas que viraram lei em que o senador assina primeiro.", fmt: (s) => leisTxt(s.m.leis_principal) } },
        { k: "cota_mensal", rot: "Gasto da cota por mês", menor: true, dif: 1000, quem: "teve a menor média mensal de gasto da cota", txt: (s) => `${fmtBRL(s.m.cota_mensal)}/mês`,
          tema: { id: "cota_mensal", rot: "Uso da cota", titulo: "Quanto gastam da cota por mês?", sub: "Média mensal. A cota paga passagens, escritório e divulgação, e o limite muda conforme o estado.", fmt: (s) => fmtBRL(s.m.cota_mensal) } },
        { k: "projetos_principal", rot: "Projetos de lei como 1º autor", quem: "é primeiro autor de mais projetos de lei", dif: 5, txt: (s) => projetosTxt(s.m.projetos_principal),
          tema: { id: "projetos", rot: "Projetos", titulo: "De quantos projetos de lei cada um é o primeiro autor?", sub: `Projetos de lei em que assina primeiro, desde ${desde}.` } },
        { k: "votou_pct", rot: "Participação em votações", quem: "participou de mais votações do Plenário", dif: 5, txt: (s) => fmtPct(s.m.votou_pct),
          tema: { id: "votos", rot: "Participação em votações", titulo: "Em que parte das votações eles votaram?", sub: "De cada 100 votações do Plenário, em quantas votou, contando as secretas." } },
        { k: "governo_pct", rot: "Votos com o governo", quem: "votou mais vezes como o governo pediu", dif: 5, txt: (s) => fmtPct(s.m.governo_pct),
          tema: { id: "governo", rot: "Votos com o governo", titulo: "Quanto eles votam com o governo?", sub: "De cada 100 votos Sim ou Não, quantos foram iguais ao que o governo pediu." } },
        { k: "relatorias", rot: "Propostas que relatou", quem: "foi relator de mais propostas", dif: 5, txt: (s) => `${fmtInt(s.m.relatorias)} ${s.m.relatorias === 1 ? "proposta" : "propostas"}`,
          tema: { id: "relatorias", rot: "Propostas que relatou", titulo: "De quantas propostas cada um foi relator?", sub: "O relator estuda a proposta e recomenda aprovar, mudar ou rejeitar." } },
      ];
    },
    rankings: () => ({
      participacao: { aba: "Votações", titulo: "Quem mais e quem menos vota?", sub: "Em quantas votações do Plenário cada um votou, contando as secretas. Licenças não contam como falta.", chave: "votou_pct", pontas: ["Votaram mais", "Votaram menos"], val: (s) => fmtPct(s.m.votou_pct), unid: () => "das votações" },
      governo: { aba: "Governo", titulo: "Quem mais e quem menos vota com o governo?", sub: "Quantos votos foram iguais ao que o líder do governo pediu. Mostra posição, não qualidade.", chave: "governo_pct", pontas: ["Mais votos iguais", "Menos votos iguais"], val: (s) => fmtPct(s.m.governo_pct), unid: () => "dos votos iguais" },
      projetos: { aba: "Projetos", titulo: "Quem mais apresentou projetos?", sub: "Projetos de lei em que o senador é o primeiro a assinar. Quantidade não mede qualidade.", chave: "projetos_principal", val: (s) => fmtInt(s.m.projetos_principal), unid: (s) => `como primeiro autor; assinou ${fmtInt(s.m.projetos)} ao todo` },
      gastos: { aba: "Gastos", titulo: "Quem mais gastou da cota por mês?", sub: "Média por mês. A cota paga passagens, escritório e divulgação, e o limite muda conforme o estado.", chave: "cota_mensal", val: (s) => fmtBRL(s.m.cota_mensal), unid: () => "por mês" },
      leis: { aba: "Leis", titulo: "Quem é o primeiro autor de mais leis?", sub: "Leis em que o senador é o primeiro a assinar. Aprovar uma lei costuma levar anos.", chave: "leis_principal", val: (s) => fmtInt(s.m.leis_principal), unid: () => "como primeiro autor" },
      relatorias: { ...RANK_RELATORIAS, sub: `${RANK_RELATORIAS.sub} Entram as das comissões.` },
      ...RANKS_EMENDAS,
    }),
    vitrine(noCargo, meta) {
      return { pessoas: sorteioDeterministico(noCargo, 4, meta?.gerado_em || ""), nota: "Quatro nomes sorteados. O sorteio muda quando os dados são atualizados." };
    },
  },

  deputado: {
    um: "deputado federal",
    varios: "deputados federais",
    titulo: "Deputados federais",
    casa: "Câmara",
    rota: "deputado",
    rotasAntigas: ["deputados"],
    pasta: "deputados",
    padrao: true,
    esfera: "federal",
    poder: "legislativo",
    lugar: "uf",
    recursos: ["votos", "presenca", "gastos", "projetos", "relatorias", "emendas", "eleicao", "bens", "contato"],
    temAfinidade: true,
    temConhecidos: true,
    explica: "Votam as leis do país e o orçamento, com mandato de quatro anos. Cada estado tem de 8 a 70, conforme a população.",
    numeros: (m, c = {}) => [m.participacao_votos == null && m.votos ? ["Votos registrados", fmtInt(m.votos)] : ["Votações em que votou", fmtPct0(m.participacao_votos), c.participacao_votos != null && fmtPct0(c.participacao_votos)], ...(semGoverno(m, c, "alinhamento_governo") ? [] : [["Votou com o governo", fmtPct0(m.alinhamento_governo), c.alinhamento_governo != null && fmtPct0(c.alinhamento_governo)]]), ["Projetos como 1º autor", fmtInt(m.projetos_peso_autor_principal), c.projetos_peso_autor_principal != null && fmtInt(c.projetos_peso_autor_principal)]],
    ordens: (camara) => camara.metricas.map((m) => [m.k, m.rot]),
    async lerLista(n) {
      const lista = await getJSON("data/deputados.json", n);
      const ultimoDia = lista.reduce((max, d) => (d.m.fim > max ? d.m.fim : max), "");
      const falta = lista.every((d) => d.m.alinhamento_governo == null);
      return lista.map((d) => ({ ...d, m: { ...d.m, semGoverno: falta }, cargo: "deputado", noCargo: d.no_cargo ?? (!ultimoDia || d.m.fim === ultimoDia), dias: d.m.dias, semDatas: !d.m.inicio }));
    },
    lerPerfil: (id, n) => getJSON(`data/deputados/${id}.json`, n),
    /** Só para o comparador: { emendas, custo }, cada um o arquivo todo ou null no mandato que não tem. */
    lerRecursos: (n) => Promise.all([lerEmendas("data/emendas.json", n), getJSON("data/custo.json", n).catch(() => null)]).then(([emendas, custo]) => ({ emendas, custo })),
    moradiaDe: (l) => ({ imovel: "Usou apartamento funcional da Câmara, em todo o mandato ou em parte dele.", auxilio: "Recebeu auxílio-moradia, em todo o mandato ou em parte dele." })[l.recursos.custo?.deputados[l.p.id]?.moradia],
    lerComum: (n) => getJSON("data/medianas.json", n),
    lerMeta: (n) => getJSON("data/meta.json", n).catch(() => null),
    async lerVotacoes(n) {
      const [vots, materias] = await Promise.all([
        getJSON("data/votacoes.json", n),
        arquivoDe("data/materias.json", n).then((u) => fetch(u)).then((r) => (r.ok ? r.json() : {})).catch(() => ({})),
      ]);
      return { vots, materias };
    },
    async votacoesDecisivas(n) {
      const [votacoes, materias] = await Promise.all([getJSON("data/votacoes.json", n), getJSON("data/materias.json", n)]);
      const porProposta = new Map();
      votacoes.forEach((v, idx) => {
        const materia = materias[v.id.split("-")[0]];
        const placar = v.descricao.match(/sim: (\d+); não: (\d+)/i);
        if (!materia?.[4] || !placar || classificar(v.descricao, v.aprovacao).peso < 8) return;
        const [sigla, numero, ano, , ementa] = materia;
        const cod = chaveMateria({ sigla, numero, ano });
        const titulo = tituloSimples(ementa).titulo;
        const p = [Number(placar[1]), Number(placar[2])];
        const antes = porProposta.get(cod);
        if (titulo && p[0] + p[1] > 0 && !(antes && antes.data >= v.data)) {
          porProposta.set(cod, { idx, cod, data: v.data, titulo, placar: p, gov: v.gov });
        }
      });
      return [...porProposta.values()];
    },
    votosDe: (d) => new Map(d.votos),
    rotulosVoto: VOTO_CAMARA,
    rotuloGoverno: (v) => v.gov || "Sem registro",
    rotuloVotacoesComuns: "Votações em que os dois votaram",
    celulaVotacao(v, materias, endereco) {
      const m = materias[v.id.split("-")[0]];
      if (!m?.[4]) return [v.prop && `${v.prop}: `, v.descricao.slice(0, 210)];
      const [sigla, numero, ano, id, ementa] = m;
      const titulo = tituloSimples(ementa).titulo;
      return [
        id ? h("a", { class: "table-link", href: endereco(`#/proposta/${id}`) }, titulo) : titulo,
        h("small", { class: "celula-nota" }, `${sigla} ${numero}/${ano}. ${v.descricao.slice(0, 140)}`),
      ];
    },
    medidasCarreira: medidasCarreira(METRICAS_CAMARA, ["participacao_votos", "presenca_plenario", "alinhamento_governo", "alinhamento_partido", "projetos_peso_autor_principal", "projetos_peso", "leis_principal", "leis_coautor", "cota_mensal", "equipe_mensal", "emendas_total"]),
    /** Os números do mandato, com as emendas e o custo da equipe onde a fonte tem. */
    async lerNumeros(p, n) {
      const { emendas, custo } = await this.lerRecursos(n);
      return { ...p.m, emendas_total: emendas?.deputados[p.id]?.total, equipe_mensal: custo?.deputados[p.id]?.mensal || null };
    },
    medidasComparar(lados, periodosDiferentes, comumDe) {
      const doCusto = (l, p) => l.recursos.custo?.deputados[p.id];
      // O número de pessoas só vale no mandato em curso: nos guardados, a fonte não é confiável e o arquivo não traz.
      const pessoas = (l) => (p) => (mandatoAcabou(l.n) ? null : doCusto(l, p)?.pessoas || null);
      const equipe = [
        ["Custo da equipe por mês", fmtBRL, false, lados.map((l) => doCusto(l, l.p)?.mensal || null), lados.map((l) => l.recursos.custo?.mediana_gabinete), "Salários de quem trabalha no gabinete, em média"],
        !periodosDiferentes && ["Pessoas na equipe hoje", fmtInt, false, lados.map((l) => pessoas(l)(l.p)), lados.map((l) => comumDe(l.lista, pessoas(l)))],
        linhaDeEmendas(lados, (l) => l.recursos.emendas, (e) => e.deputados, periodosDiferentes, comumDe),
      ].filter(Boolean);
      const medidas = METRICAS_CAMARA
        .filter((m) => !(periodosDiferentes && ["projetos_peso", "projetos_peso_autor_principal"].includes(m.k)))
        .map((m) => [m.rot, m.fmt, m.pct, lados.map((l) => l.d.m[m.k]), lados.map((l) => l.comum[m.k]),
          m.k === "cota_mensal" && lados.map((l) => avisoGastoRecente(l.n)).find(Boolean)]);
      return [...medidas, ...equipe];
    },
    medidasJogos(desde, pessoas) {
      const teto = pessoas.some((d) => d.m.cota_teto_pct != null);
      return [
        { k: "leis_principal", rot: "Leis", quem: "é primeiro autor de mais leis", dif: 0, txt: textoLeis,
          tema: { id: "leis", rot: "Leis como 1º autor", titulo: "De quantas leis cada um é o primeiro autor?", sub: "Propostas que viraram lei em que o deputado assina primeiro. Ao revelar, aparecem também as que só assinou junto.", fmt: (d) => `${leisTxt(d.m.leis_principal)} (+${fmtInt(d.m.leis_coautor)} em conjunto)` } },
        { k: teto ? "cota_teto_pct" : "cota_mensal", rot: "Uso da cota parlamentar", menor: true, dif: teto ? 5 : 1000,
          quem: teto ? "usou a menor parte do limite da cota do seu estado" : "teve a menor média mensal de gasto da cota",
          txt: (d) => (teto ? `${fmtPct(d.m.cota_teto_pct)} do limite (${fmtBRL(d.m.cota_mensal)}/mês)` : `${fmtBRL(d.m.cota_mensal)}/mês`),
          tema: { id: "cota_mensal", rot: "Uso da cota", titulo: teto ? "Quanto do limite da cota eles usam?" : "Quanto gastam da cota por mês?", sub: teto ? "Parte usada do limite do estado de cada um, nos dias em exercício." : "Média mensal da Cota Parlamentar, nos meses em exercício.", fmt: (d) => (teto ? fmtPct(d.m.cota_teto_pct) : fmtBRL(d.m.cota_mensal)) } },
        { k: "presenca_plenario", rot: "Presença no Plenário", quem: "registrou a maior presença nas sessões de votação do Plenário", dif: 5, txt: (d) => fmtPct(d.m.presenca_plenario),
          tema: { id: "presenca", rot: "Presença no Plenário", titulo: "Qual a presença deles nas sessões?", sub: "De cada 100 sessões de votação do Plenário, em quantas esteve presente." } },
        { k: "projetos_peso_autor_principal", rot: "Projetos como 1º autor", quem: "é primeiro autor de mais projetos de lei ou de mudança na Constituição", dif: 5, txt: (d) => projetosTxt(d.m.projetos_peso_autor_principal),
          tema: { id: "projetos", rot: "Projetos", titulo: "De quantos projetos cada um é o primeiro autor?", sub: `Projetos de lei e de mudança na Constituição em que assina primeiro, desde ${desde}.` } },
        { k: "participacao_votos", rot: "Participação em votações", quem: "participou de mais votações do Plenário", dif: 5, txt: (d) => fmtPct(d.m.participacao_votos),
          tema: { id: "votos", rot: "Participação em votações", titulo: "Em que parte das votações eles votaram?", sub: "De cada 100 votações do Plenário, em quantas votou." } },
        { k: "alinhamento_governo", rot: "Votos com o governo", quem: "votou mais vezes como o governo pediu", dif: 5, txt: (d) => fmtPct(d.m.alinhamento_governo),
          tema: { id: "governo", rot: "Votos com o governo", titulo: "Quanto eles votam com o governo?", sub: "De cada 100 votos Sim ou Não, quantos foram iguais ao que o governo pediu." } },
        { k: "cota_total", soTema: true, txt: (d) => fmtBRL(d.m.cota_total),
          tema: { id: "cota_total", rot: "Cota no mandato todo", titulo: `Quanto gastaram da cota desde ${desde}?`, sub: "Tudo o que gastaram da cota no mandato, já com os descontos." } },
        { k: "alinhamento_partido", rot: "Votos com o partido", quem: "votou mais vezes como o próprio partido pediu", dif: 5, txt: (d) => fmtPct(d.m.alinhamento_partido) },
        { k: "projetos_principal_por_ano", rot: "Projetos por ano, como 1º autor", quem: "é primeiro autor de mais projetos por ano de mandato", dif: 2, txt: (d) => `${fmtDec(d.m.projetos_principal_por_ano)} por ano` },
      ];
    },
    rankings(pessoas) {
      const temTeto = pessoas.some((d) => d.m.cota_teto_pct != null);
      return {
        participacao: { aba: "Votações", titulo: "Quem mais e quem menos vota?", sub: "Em quantas das votações com nome registrado cada um votou. Licenças não contam como falta.", chave: "participacao_votos", pontas: ["Votaram mais", "Votaram menos"], val: (d) => fmtPct(d.m.participacao_votos), unid: () => "das votações" },
        governo: { aba: "Governo", titulo: "Quem mais e quem menos vota com o governo?", sub: "Quantos votos foram iguais ao que o líder do governo pediu. Mostra posição, não qualidade.", chave: "alinhamento_governo", pontas: ["Mais votos iguais", "Menos votos iguais"], val: (d) => fmtPct(d.m.alinhamento_governo), unid: () => "dos votos iguais" },
        projetos: { aba: "Projetos", titulo: "Quem mais apresentou projetos?", sub: "Projetos de lei e de mudança na Constituição em que o deputado é o primeiro a assinar. Quantidade não mede qualidade.", chave: "projetos_peso_autor_principal", val: (d) => fmtInt(d.m.projetos_peso_autor_principal), unid: (d) => `como primeiro autor; assinou ${fmtInt(d.m.projetos_peso)} ao todo` },
        gastos: temTeto
          ? { aba: "Gastos", titulo: "Quem mais usou do limite da cota?", sub: "A cota paga passagens, combustível, escritório e divulgação. O limite é maior para quem mora longe de Brasília.", chave: "cota_teto_pct", val: (d) => fmtPct(d.m.cota_teto_pct), unid: () => "do limite" }
          : { aba: "Gastos", titulo: "Quem mais gastou da cota por mês?", sub: "Média por mês. A cota paga passagens, combustível, escritório e divulgação, e o limite muda conforme o estado.", chave: "cota_mensal", val: (d) => fmtBRL(d.m.cota_mensal), unid: () => "por mês" },
        leis: { aba: "Leis", titulo: "Quem é o primeiro autor de mais leis?", sub: "Leis em que o deputado é o primeiro a assinar. A maioria não tem nenhuma: aprovar uma lei costuma levar anos.", chave: "leis_principal", val: (d) => fmtInt(d.m.leis_principal), unid: (d) => `como primeiro autor; ${textoCoautor(d.m)}` },
        presenca: { aba: "Presença", titulo: "Quem mais e quem menos vai às sessões?", sub: "Em quantas das sessões de votação do Plenário cada um registrou presença. Licenças não contam como falta.", chave: "presenca_plenario", pontas: ["Foram a mais sessões", "Foram a menos sessões"], val: (d) => fmtPct(d.m.presenca_plenario), unid: () => "das sessões" },
        partido: { aba: "Partido", titulo: "Quem mais e quem menos vota com o próprio partido?", sub: "Quantos votos foram iguais ao que o líder do partido pediu. Mostra posição, não qualidade.", chave: "alinhamento_partido", pontas: ["Mais votos iguais", "Menos votos iguais"], val: (d) => fmtPct(d.m.alinhamento_partido), unid: () => "dos votos iguais" },
        relatorias: { ...RANK_RELATORIAS, sub: `${RANK_RELATORIAS.sub} Só contam propostas deste mandato, para o relator mais recente.` },
        ...RANKS_EMENDAS,
        equipe: { aba: "Equipe", titulo: "Quem tem a equipe que custa mais e a que custa menos?", sub: "Salários de quem trabalha no gabinete, em média por mês. O limite é igual para todos os deputados.", chave: "equipe_mensal", pontas: ["Custam mais", "Custam menos"], val: (d) => fmtBRL(d.m.equipe_mensal), unid: () => "por mês" },
      };
    },
    vitrine(noCargo) {
      const escolhidos = conhecidosPrimeiro(noCargo).slice(0, 4);
      const todosConhecidos = escolhidos.length > 0 && escolhidos.every(ehConhecido);
      return { pessoas: escolhidos, nota: todosConhecidos ? "Quatro dos nomes mais conhecidos da Câmara." : "Quatro nomes, com sorteio para completar." };
    },
    exemploComparar(noCargo) {
      const [b, , , a] = conhecidosPrimeiro(noCargo).slice(0, 4);
      return [a, b];
    },
    elencoJogos: (lista) => elencoDosJogos(lista),
    temConhecidosEm: (lista) => temConhecidos(lista),
  },
  ...CARGOS_TSE,
};

export const cargoPadrao = () => Object.keys(CARGOS).find((c) => CARGOS[c].padrao) || Object.keys(CARGOS)[0];
export const cargoPorRota = (rota) => Object.keys(CARGOS).find((c) => !CARGOS[c].tse && CARGOS[c].rota === rota);
export const cargoPorRotaAntiga = (rota) => Object.keys(CARGOS).find((c) => CARGOS[c].rotasAntigas?.includes(rota));
export const temRecurso = (cargo, recurso) => Boolean(CARGOS[cargo]?.recursos?.includes(recurso));

/** Formata ["deputados federais", "senadores"] -> "deputados federais e senadores". */
export function juntarLista(itens) {
  if (itens.length <= 1) return itens[0] || "";
  return `${itens.slice(0, -1).join(", ")} e ${itens.at(-1)}`;
}
