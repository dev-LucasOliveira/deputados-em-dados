// Quem venceu eleição para um cargo que o site só conhece pela Justiça Eleitoral: cadastro e leitura.
// Dados de collector/eleitos.py. Entra em CARGOS com `tse: true`; aqui o período ("n") é o ano da eleição.
// Não importa cargos.js, app.js nem politicos.js: cargos.js é que importa este arquivo.
import { legislaturas, periodoPorExtenso } from "./legislatura.js";
import { fmtBRL, fmtInt, fmtPct } from "./formato.js";

// ---------- Leitura ----------
const guardados = new Map();
// Estes arquivos não mudam com o mandato em tela, por isso não passam por caminho().
function ler(arquivo) {
  if (!guardados.has(arquivo)) {
    guardados.set(arquivo, fetch(`data/eleitos/${arquivo}.json`).then((r) => (r.ok ? r.json() : null)).catch(() => null));
  }
  return guardados.get(arquivo);
}

/** Que eleições existem e quantos eleitos há em cada uma; null sem os dados. */
export const lerEleitos = () => ler("meta");
/** { "deputado/ID": [...], "senador/ID": [...] }: a mesma pessoa em outras eleições. */
export const lerLigacoes = () => ler("ligacoes").then((x) => x || {});

const MUNICIPAIS = ["prefeito", "vereador"];
/** Mandato do Congresso (57) ou ano (2022) para o ano da eleição do cargo. */
export function anoDaEleicao(cargo, n) {
  if (n > 1900) return n;
  return MUNICIPAIS.includes(cargo) ? 2024 + 4 * (n - 57) : 2022 + 4 * (n - 57);
}

/** Eleições com dados do cargo, da mais nova para a mais antiga. */
export async function eleicoesDe(cargo) {
  const meta = await lerEleitos();
  return Object.entries(meta?.cargos?.[cargo] || {}).filter(([, total]) => total > 0).map(([ano]) => Number(ano)).sort((a, b) => b - a);
}

const POSSE = { presidente: "01-05", governador: "01-06", estadual: "02-01", prefeito: "01-01", vereador: "01-01" };
/** O mandato dessa eleição já começou? Entre a eleição e a posse, quem está no cargo é o eleito de antes. */
export const jaComecou = (cargo, ano) => new Date() >= new Date(`${ano + 1}-${POSSE[cargo]}T00:00:00`);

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

// ---------- Pessoa ----------
const SIGLAS = { "PC do B": "PCdoB", "UNIÃO": "União", REPUBLICANOS: "Republicanos", SOLIDARIEDADE: "Solidariedade", CIDADANIA: "Cidadania", AVANTE: "Avante", PATRIOTA: "Patriota", PODE: "PODE" };
export const siglaLegivel = (s) => SIGLAS[s] || s;
/** O TSE publica tudo em maiúsculas. */
export const legivel = (nome) => (nome || "").toLocaleLowerCase("pt-BR").replace(/\.(?=\p{L}{3})/gu, ". ").replace(/\s+/g, " ").trim()
  .replace(/(^|[\s.'’"(-])(\p{L})/gu, (_, antes, letra) => antes + letra.toLocaleUpperCase("pt-BR"))
  .replace(/ (D[aeo]s?|E) /g, (p) => p.toLowerCase())
  .replace(/ (Ii|Iii|Iv|Jr)(?=$|\s)/g, (p) => (p === " Jr" ? p : p.toUpperCase()))
  .replace(/ D(['’])/g, " d$1")
  .replace(/(?<!\p{L})(?!(?:Dr|Jr|Pr|Sr)(?!\p{L}))[B-DF-HJ-NP-TV-XZ][b-df-hj-np-tv-xz]{1,3}(?![\p{L}.])/gu, (s) => s.toUpperCase()); // JHC, JK

const TITULOS = /^(dr|dra|prof|professor|professora|pastor|pastora|delegado|delegada|coronel|capitão|sargento|cabo|major|doutor|doutora)\.?$/i;
/** Desenho com as iniciais, para quem está sem foto oficial em collector/fotos.py. */
export function iniciais(nome) {
  const partes = nome.split(/\s+/).filter((p) => /^\p{L}/u.test(p) && !/^(d[aeo]s?|e)$/i.test(p));
  const uteis = partes.filter((p) => !TITULOS.test(p));
  const [um, ...resto] = uteis.length ? uteis : partes;
  const letras = `${um?.[0] || ""}${resto.at(-1)?.[0] || ""}`.toLocaleUpperCase("pt-BR");
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120"><rect width="120" height="120" fill="#EFE7D8"/><text x="60" y="62" text-anchor="middle" dominant-baseline="central" font-family="system-ui,sans-serif" font-size="40" font-weight="600" fill="#6B5222">${letras}</text></svg>`;
  return `data:image/svg+xml,${encodeURIComponent(svg)}`;
}

/** O TSE só publica fotos e bens das eleições de 2006 em diante. */
export const TSE_COMPLETO = 2006;

const fotoGuardada = (ano, uf, n) => `data/eleitos/fotos/${ano}/${ano < 2010 ? `${uf}-` : ""}${n}.webp`; // até 2008 o número se repete entre estados
const fotoDoPacote = (ano, uf, n, p, t) => `/api/foto?${new URLSearchParams({ ano, uf, n, p, t })}`;

/** [endereço, de onde veio]. Primeiro a foto oficial daquela eleição; depois a oficial da mesma pessoa em outro lugar
 *  e, por último, a do Wikimedia Commons. O perfil diz a origem (creditoDaFoto). */
function fotoDe(x, ano, posicoes, emprestadas) {
  if (x.foto) return [fotoGuardada(ano, x.uf, x.id), { tipo: "tse", ano }];
  const aqui = posicoes?.[x.id];
  if (aqui?.[1]) return [fotoDoPacote(ano, x.uf, x.id, ...aqui), { tipo: "tse", ano }];
  if (x.foto_de) {
    const [a, b, c] = x.foto_de;
    if (a === "senado") return [`data/senado/fotos/${b}.webp`, { tipo: "senado" }];
    if (a === "camara") return [`https://www.camara.leg.br/internet/deputado/bandep/${b}.jpg`, { tipo: "camara" }];
    return [fotoGuardada(a, b, c), { tipo: "tse", ano: a }];
  }
  const outra = emprestadas?.[x.id];
  if (outra) return [fotoDoPacote(...outra), { tipo: "tse", ano: outra[0] }];
  return x.wiki ? [`data/eleitos/commons/${x.wiki}.webp`, { tipo: "commons", codigo: x.wiki }] : [null, null];
}

/** { código: [autor, licença, página] } das fotos do Wikimedia Commons. */
export const lerCreditos = () => ler("commons").then((x) => x || {});

// Em 1994 o TSE lista dois vices na chapa eleita, porque houve troca, e não diz qual ficou.
const VICE_DE_OUTRA_FONTE = {
  "presidente-1994": { nome: ["Marco Maciel", "PFL"], fonte: "Presidência da República", href: "https://www.gov.br/planalto/pt-br/vice-presidencia/acesso-a-informacao/institucional/biografia-dos-vice-presidentes-da-republica/marco-maciel" },
};

function pessoaDe(cargo, ano, campos, linha, posicoes, emprestadas) {
  const x = Object.fromEntries(campos.map((c, i) => [c, linha[i]]));
  const nome = legivel(x.nome);
  const [foto, origemFoto] = fotoDe(x, ano, posicoes, emprestadas);
  const viceDeFora = !x.vice && VICE_DE_OUTRA_FONTE[`${cargo}-${ano}`];
  return {
    id: `${x.uf}-${x.id}`, cargo, ano, tse: true, nome,
    partido: siglaLegivel(x.partido), uf: x.uf === "BR" ? "" : x.uf, municipio: x.municipio ? legivel(x.municipio) : "",
    m: { votos: x.votos, pct: x.pct, bens: ano < TSE_COMPLETO ? null : x.bens }, turno: x.turno,
    vice: x.vice ? [legivel(x.vice[0]), siglaLegivel(x.vice[1])] : viceDeFora ? viceDeFora.nome : null, fonteVice: viceDeFora || null,
    tambem: x.tambem || [],
    // `dias` igual para todos: nenhum corte por tempo no cargo vale aqui, a fonte só conta a eleição.
    dias: 1461, noCargo: false, etiqueta: null,
    semFoto: !foto, origemFoto, urlFoto: foto || iniciais(nome),
    href: `#/eleito/${ano}/${cargo}/${x.uf}/${x.id}`,
  };
}

/** Em 2000 o TSE dá como eleitos dois nomes da mesma chapa a prefeito, com os mesmos votos: houve troca de candidato,
 *  e ele não diz qual ficou. Os dois aparecem, avisando (`mesmaChapa`). Registro repetido da mesma pessoa vira um só. */
function marcarTrocas(pessoas) {
  const chapas = Map.groupBy ? Map.groupBy(pessoas, (p) => p.municipio) : pessoas.reduce((m, p) => m.set(p.municipio, [...(m.get(p.municipio) || []), p]), new Map());
  const repetidas = new Set();
  for (const grupo of chapas.values()) {
    if (grupo.length < 2) continue;
    for (const p of grupo) {
      if (repetidas.has(p)) continue;
      const juntos = grupo.filter((o) => o !== p && o.partido === p.partido && o.m.votos != null && o.m.votos === p.m.votos);
      for (const o of juntos.filter((o) => o.nome === p.nome)) {
        repetidas.add(o);
        (p.outrosIds ||= []).push(o.id);
      }
      const outro = juntos.find((o) => o.nome !== p.nome);
      if (outro) Object.assign(p, { mesmaChapa: { nome: outro.nome, href: outro.href }, etiqueta: "Um de dois nomes da chapa eleita" });
    }
  }
  return pessoas.filter((p) => !repetidas.has(p));
}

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

// ---------- Cadastro ----------
const meio = (valores) => {
  const v = valores.filter((x) => x != null).sort((a, b) => a - b);
  return v.length ? (v[(v.length - 1) >> 1] + v[v.length >> 1]) / 2 : null;
};
const nVotos = (v) => (v == null ? "—" : `${fmtInt(v)} ${v === 1 ? "voto" : "votos"}`);
export const nBens = (v) => (v == null ? "—" : v ? fmtBRL(v) : "nenhum");

function cargoTse(cargo, info) {
  const { executivo, porEstado } = info;
  const medidas = [
    ["votos", "Votos que recebeu", fmtDeVotos],
    ...(executivo ? [["pct", "Parte dos votos válidos", (v) => fmtPct(v), true]] : []),
    ["bens", "Bens que declarou", (v) => nBens(v)],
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
      return lerEleito(anoDaEleicao(cargo, n), cargo, uf, sq);
    },
    async lerComum(n, uf) {
      const lista = await this.lerLista(n, uf);
      return Object.fromEntries(medidas.map(([k]) => [k, lista.length > 2 ? meio(lista.map((p) => p.m[k])) : null]));
    },
    medidasComparar: (lados) => medidas.map(([k, rot, fmt, pct]) => [rot, fmt, pct, lados.map((l) => l.d.m[k]), lados.map((l) => l.comum[k])]),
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
