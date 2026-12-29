// Quem venceu eleição para um cargo que o site só conhece pela Justiça Eleitoral: cadastro e leitura.
// Dados de collector/eleitos.py. Entra em CARGOS com `tse: true`; aqui o período ("n") é o ano da eleição.
// Não importa cargos.js, app.js nem politicos.js: cargos.js é que importa este arquivo.
import { buscarDado } from "./dados.js";
import { legislaturas, periodoPorExtenso } from "./legislatura.js";
import { fmtBRL, fmtInt, fmtPct } from "./formato.js";
import { anoDaEleicao, jaComecou, marcarTrocas, MUNICIPAIS, pessoaDe, TSE_COMPLETO } from "./eleitos-regras.js";

export { anoDaEleicao, iniciais, jaComecou, legivel, mesmaCidade, posseDe, siglaLegivel, TSE_COMPLETO } from "./eleitos-regras.js";

// ---------- Leitura ----------
const guardados = new Map();
// Estes arquivos não mudam com o mandato em tela, por isso não passam por caminho().
function ler(arquivo) {
  if (!guardados.has(arquivo)) {
    guardados.set(arquivo, buscarDado(`data/eleitos/${arquivo}.json`).then((r) => (r.ok ? r.json() : null)).catch(() => null));
  }
  return guardados.get(arquivo);
}

/** Que eleições existem e quantos eleitos há em cada uma; null sem os dados. */
export const lerEleitos = () => ler("meta");
/** { "deputado/ID": [...], "senador/ID": [...] }: a mesma pessoa em outras eleições. */
export const lerLigacoes = () => ler("ligacoes").then((x) => x || {});
/** { ano: { eleicao, com: [número], sem: [número] } }: quem registrou programa de governo. */
export const lerPropostas = () => ler("propostas").then((x) => x || {});

/** Eleições com dados do cargo, da mais nova para a mais antiga. */
export async function eleicoesDe(cargo) {
  const meta = await lerEleitos();
  return Object.entries(meta?.cargos?.[cargo] || {}).filter(([, total]) => total > 0).map(([ano]) => Number(ano)).sort((a, b) => b - a);
}

/** A eleição que combina com o mandato em tela, ou nulo quando não a temos: nunca outra no lugar. */
export async function eleicaoDoMandato(cargo) {
  const [anos, { arquivada }] = await Promise.all([eleicoesDe(cargo), legislaturas()]);
  const certa = arquivada ? anoDaEleicao(cargo, arquivada) : anos.find((a) => jaComecou(cargo, a));
  return anos.includes(certa) ? certa : null;
}

/** Num mandato guardado, a eleição que combina com ele; hoje, a última cujo mandato já começou. */
export async function eleicaoEmTela(cargo) {
  const [anos, { arquivada }] = await Promise.all([eleicoesDe(cargo), legislaturas()]);
  const certa = arquivada ? anoDaEleicao(cargo, arquivada) : anos.find((a) => jaComecou(cargo, a));
  return anos.includes(certa) ? certa : arquivada ? anos.at(-1) : anos[0]; // mandato de antes da primeira eleição que temos: a mais antiga
}

/** { código: [autor, licença, página] } das fotos do Wikimedia Commons. */
export const lerCreditos = () => ler("commons").then((x) => x || {});

async function pessoasDo(arquivo, cargo, ano) {
  const uf = MUNICIPAIS.includes(cargo) && arquivo.split("-")[1];
  const antigo = ano < TSE_COMPLETO;
  const ondeEstado = arquivo.split("-")[1];
  const [dado, posicoes, emprestadas] = await Promise.all([ler(`${ano}/${arquivo}`), !antigo && uf && ler(`posicoes/${ano}/${uf}`),
    antigo && ondeEstado && ondeEstado !== "jogos" && ler(`emprestadas/${ano}/${ondeEstado}`)]);
  const pessoas = dado ? dado.linhas.map((l) => pessoaDe(cargo, ano, dado.campos, l, posicoes, emprestadas)) : [];
  return cargo === "prefeito" ? marcarTrocas(pessoas) : pessoas;
}

/** Uma pessoa pelo endereço; null se não existe. */
export async function lerEleito(ano, cargo, uf, sq) {
  if (!CARGOS_TSE[cargo]) return null;
  return (await pessoasDo(CARGOS_TSE[cargo].porEstado ? `${cargo}-${uf}` : cargo, cargo, ano)).find((p) => p.id === `${uf}-${sq}` || p.outrosIds?.includes(`${uf}-${sq}`)) || null;
}

// ---------- Dinheiro da campanha (collector/campanha.py) ----------
/** Põe em cada pessoa quanto a campanha recebeu e de onde. Só na comparação e no perfil: as listas não precisam. */
async function comCampanha(cargo, ano, uf, pessoas) {
  const dado = await ler(`../campanha/${ano}/${cargo}${cargo === "estadual" || MUNICIPAIS.includes(cargo) ? `-${uf}` : ""}`);
  for (const p of dado ? pessoas : []) {
    const valores = dado.contas[p.id.split("-")[1]];
    if (!valores) continue; // sem contas na fonte: fica sem dado, não zero
    p.receitas = Object.fromEntries(dado.origens.map((o, i) => [o, valores[i]]));
    p.m.campanha = valores.reduce((s, v) => s + v, 0);
    p.m.partido = p.m.campanha ? (100 * p.receitas.partido) / p.m.campanha : null;
    p.m.porVoto = p.m.votos ? p.m.campanha / p.m.votos : null;
  }
  return pessoas;
}
export const lerCampanha = (p) => comCampanha(p.cargo, p.ano, p.uf, [p]);

// ---------- Cadastro ----------
const meio = (valores) => {
  const v = valores.filter((x) => x != null).sort((a, b) => a - b);
  return v.length ? (v[(v.length - 1) >> 1] + v[v.length >> 1]) / 2 : null;
};
const nVotos = (v) => (v == null ? "—" : `${fmtInt(v)} ${v === 1 ? "voto" : "votos"}`);
export const nBens = (v) => (v == null ? "—" : v ? fmtBRL(v) : "nada declarado");

function cargoTse(cargo, info) {
  const { executivo, porEstado } = info;
  const medidas = [
    ["votos", "Votos que recebeu", fmtDeVotos],
    ...(executivo ? [["pct", "Parte dos votos válidos", (v) => fmtPct(v), true]] : []),
    ["bens", "Bens que declarou", (v) => nBens(v)],
  ];
  const daCampanha = [
    ["campanha", "Dinheiro que a campanha recebeu", fmtBRL],
    ["porVoto", "Dinheiro da campanha para cada voto", fmtCentavos],
    ["partido", "Parte do dinheiro que veio do partido", (v) => fmtPct(v), true],
  ];
  return {
    tse: true, rota: "eleito", esfera: executivo ? "executivo" : "legislativo", lugar: porEstado ? "municipio" : "uf",
    recursos: ["eleicao"], temAfinidade: false, temConhecidos: false,
    ...info,
    numeros: (m, c = {}) => [["Votos", m.votos == null ? "—" : fmtInt(m.votos), c.votos != null && fmtInt(c.votos)], ...(executivo ? [["Dos votos válidos", fmtPct(m.pct), c.pct != null && fmtPct(c.pct)]] : []), ["Bens declarados", nBens(m.bens), c.bens != null && nBens(c.bens)]]
      .filter(([, v]) => v !== "—"),
    ordens: () => medidas.map(([k, rot]) => [k, rot]),
    /** Nos cargos com gente demais para um arquivo só, sem `uf` vem o recorte dos jogos. */
    async lerLista(n, uf) {
      const { arquivada } = await legislaturas();
      const ano = n || arquivada ? anoDaEleicao(cargo, n || arquivada) : await eleicaoEmTela(cargo);
      if (!(await eleicoesDe(cargo)).includes(ano)) return [];
      return pessoasDo(porEstado ? `${cargo}-${uf || "jogos"}` : cargo, cargo, ano);
    },
    async lerPerfil(id, n) {
      const [uf, sq] = id.split("-");
      const p = await lerEleito(anoDaEleicao(cargo, n), cargo, uf, sq);
      return p && (await lerCampanha(p))[0];
    },
    async lerComum(n, uf, comDinheiro = true) {
      const lista = await this.lerLista(n, uf);
      if (lista.length && comDinheiro) await comCampanha(cargo, lista[0].ano, uf, lista);
      return Object.fromEntries([...medidas, ...daCampanha].map(([k]) => [k, lista.length > 2 ? meio(lista.map((p) => p.m[k])) : null]));
    },
    medidasComparar: (lados) => [...medidas, ...daCampanha].map(([k, rot, fmt, pct]) => [rot, fmt, pct, lados.map((l) => l.d.m[k]), lados.map((l) => l.comum[k])]),
    medidasJogos: (ano) => [
      { k: "votos", rot: "Votos", quem: "recebeu mais votos", dif: porEstado ? 200 : 20000, txt: (p) => nVotos(p.m.votos),
        tema: { id: `votos-${cargo}`, rot: "Votos", titulo: "Quantos votos cada um recebeu?", sub: `Votos na eleição de ${ano}. Estados e cidades maiores têm mais eleitores.` } },
      executivo && { k: "pct", rot: "Parte dos votos válidos", quem: "venceu com a maior parte dos votos válidos", dif: 2, txt: (p) => fmtPct(p.m.pct),
        tema: { id: `pct-${cargo}`, rot: "Parte dos votos", titulo: "Com que parte dos votos cada um venceu?", sub: `De cada 100 votos válidos no turno que decidiu a eleição de ${ano}.` } },
      { k: "bens", rot: "Bens declarados", quem: "declarou mais bens à Justiça Eleitoral", dif: 50000, txt: (p) => nBens(p.m.bens),
        tema: { id: `bens-${cargo}`, rot: "Bens declarados", titulo: "Quanto cada um declarou em bens?", sub: `Valor que a própria pessoa informou à Justiça Eleitoral em ${ano}.` } },
    ].filter(Boolean),
  };
}
const fmtCentavos = (v) => (v == null ? "—" : v.toLocaleString("pt-BR", { style: "currency", currency: "BRL" }));
function fmtDeVotos(v) {
  return fmtInt(v);
}

export const CARGOS_TSE = {
  presidente: cargoTse("presidente", {
    um: "presidente", varios: "presidentes", titulo: "Presidente", casa: "Presidência", executivo: true, semJogos: true,
    explica: "Chefia o governo do país por quatro anos: propõe o orçamento, sanciona ou veta leis e escolhe os ministros.",
  }),
  governador: cargoTse("governador", {
    um: "governador", varios: "governadores", titulo: "Governadores", casa: "Governo do estado", executivo: true,
    explica: "Quem governa o estado, por quatro anos: polícia, ensino médio, hospitais estaduais e estradas.",
  }),
  estadual: cargoTse("estadual", {
    um: "deputado estadual", varios: "deputados estaduais", titulo: "Deputados estaduais", casa: "Assembleia", porEstado: true,
    explica: "Votam as leis do estado e fiscalizam o governador, por quatro anos. No Distrito Federal são os deputados distritais.",
  }),
  prefeito: cargoTse("prefeito", {
    um: "prefeito", varios: "prefeitos", titulo: "Prefeitos", casa: "Prefeitura", executivo: true, porEstado: true,
    explica: "Quem governa a cidade, por quatro anos: creches, postos de saúde, ônibus, lixo e ruas.",
  }),
  vereador: cargoTse("vereador", {
    um: "vereador", varios: "vereadores", titulo: "Vereadores", casa: "Câmara Municipal", porEstado: true,
    explica: "Votam as leis da cidade e fiscalizam o prefeito, por quatro anos.",
  }),
};
export const ehTse = (cargo) => Boolean(CARGOS_TSE[cargo]);

/** "eleição de 2022" nos cargos do TSE, "2023 a 2027" nos do Congresso. */
export const nomePeriodo = (cargo, n) => (ehTse(cargo) ? `eleição de ${anoDaEleicao(cargo, n)}` : periodoPorExtenso(n));
/** Períodos com dados possíveis do cargo, do mais novo ao mais antigo. */
export async function periodosDe(cargo) {
  if (ehTse(cargo)) return eleicoesDe(cargo);
  const { atual, anteriores } = await legislaturas();
  return [atual, ...[...anteriores].sort((a, b) => b - a)];
}
/** Cargos do cadastro que têm dados hoje. */
export async function cargosComDados(todos) {
  const tem = await Promise.all(todos.map(async (c) => !ehTse(c) || (await eleicoesDe(c)).length > 0));
  return todos.filter((_, i) => tem[i]);
}
