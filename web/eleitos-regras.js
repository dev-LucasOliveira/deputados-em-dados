// Regras de quem venceu eleição, sem depender de navegador: o site (eleitos-dados.js) e a prévia dos links (api/) usam as mesmas.

export const MUNICIPAIS = ["prefeito", "vereador"];
/** Mandato do Congresso (57) ou ano (2022) para o ano da eleição do cargo. */
export function anoDaEleicao(cargo, n) {
  if (n > 1900) return n;
  return MUNICIPAIS.includes(cargo) ? 2024 + 4 * (n - 57) : 2022 + 4 * (n - 57);
}

const POSSE = { presidente: "01-05", governador: "01-06", estadual: "02-01", deputado: "02-01", senador: "02-01", prefeito: "01-01", vereador: "01-01" };
/** O mandato dessa eleição já começou? Entre a eleição e a posse, quem está no cargo é o eleito de antes. */
export const jaComecou = (cargo, ano) => new Date() >= posseDe(cargo, ano);
export const posseDe = (cargo, ano) => new Date(`${ano + 1}-${POSSE[cargo]}T00:00:00`);

// ---------- Pessoa ----------
const SIGLAS = { "PC do B": "PCdoB", "UNIÃO": "União", REPUBLICANOS: "Republicanos", SOLIDARIEDADE: "Solidariedade", CIDADANIA: "Cidadania", AVANTE: "Avante", PATRIOTA: "Patriota", "MISSÃO": "Missão", PODE: "PODE" };
export const siglaLegivel = (s) => SIGLAS[s] || s;
/** O TSE publica tudo em maiúsculas. */
export const legivel = (nome) => (nome || "").toLocaleLowerCase("pt-BR").replace(/\.(?=\p{L}{3})/gu, ". ").replace(/\s+/g, " ").trim()
  .replace(/(^|[\s.'’"(-])(\p{L})/gu, (_, antes, letra) => antes + letra.toLocaleUpperCase("pt-BR"))
  .replace(/ (D[aeo]s?|E) /g, (p) => p.toLowerCase())
  .replace(/ (Ii|Iii|Iv|Jr)(?=$|\s)/g, (p) => (p === " Jr" ? p : p.toUpperCase()))
  .replace(/ D(['’])/g, " d$1")
  .replace(/(?<!\p{L})(?!(?:Dr|Jr|Pr|Sr)(?!\p{L}))[B-DF-HJ-NP-TV-XZ][b-df-hj-np-tv-xz]{1,3}(?![\p{L}.])/gu, (s) => s.toUpperCase()); // JHC, JK

const TITULOS = /^(dr|dra|prof|professor|professora|pastor|pastora|delegado|delegada|coronel|capitão|sargento|cabo|major|doutor|doutora)\.?$/i;
/** "MS" de "Marina Silva"; título ("Dr.", "Pastor") não conta. */
export function letrasDe(nome) {
  const partes = nome.split(/\s+/).filter((p) => /^\p{L}/u.test(p) && !/^(d[aeo]s?|e)$/i.test(p));
  const uteis = partes.filter((p) => !TITULOS.test(p));
  const [um, ...resto] = uteis.length ? uteis : partes;
  return `${um?.[0] || ""}${resto.at(-1)?.[0] || ""}`.toLocaleUpperCase("pt-BR");
}
/** Desenho com as iniciais, para quem está sem foto oficial em collector/fotos.py. */
export function iniciais(nome) {
  const letras = letrasDe(nome);
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120"><rect width="120" height="120" fill="#EFE7D8"/><text x="60" y="62" text-anchor="middle" dominant-baseline="central" font-family="system-ui,sans-serif" font-size="40" font-weight="600" fill="#6B5222">${letras}</text></svg>`;
  return `data:image/svg+xml,${encodeURIComponent(svg)}`;
}

/** O TSE só publica fotos e bens das eleições de 2006 em diante. */
export const TSE_COMPLETO = 2006;

const fotoGuardada = (ano, uf, n) => `data/eleitos/fotos/${ano}/${ano < 2010 ? `${uf}-` : ""}${n}.webp`; // até 2008 o número se repete entre estados
const fotoDoPacote = (ano, uf, n, p, t) => `/api/foto?${new URLSearchParams({ ano, uf, n, p, t })}`;

/** [endereço, de onde veio]. Primeiro a foto oficial daquela eleição; depois a oficial da mesma pessoa em outro lugar
 *  e, por último, a do Wikimedia Commons. `foto` 2: o TSE publicou a daquela eleição em preto e branco, e ela só vale
 *  se não houver uma colorida. O perfil diz a origem (creditoDaFoto). */
function fotoDe(x, ano, posicoes, emprestadas) {
  const pb = x.foto === 2;
  if (x.foto && !(pb && (x.foto_de || x.wiki))) return [fotoGuardada(ano, x.uf, x.id), { tipo: "tse", ano, pb }];
  const aqui = posicoes?.[x.id];
  if (aqui?.[1]) return [fotoDoPacote(ano, x.uf, x.id, ...aqui), { tipo: "tse", ano, pb: ano <= 2016 }]; // até 2016, todas são em preto e branco
  if (x.foto_de) {
    const [a, b, c] = x.foto_de;
    if (a === "senado") return [`data/senado/fotos/${b}.webp`, { tipo: "senado", pb }];
    if (a === "camara") return [`https://www.camara.leg.br/internet/deputado/bandep/${b}.jpg`, { tipo: "camara", pb }];
    return [fotoGuardada(a, b, c), { tipo: "tse", ano: a, pb }];
  }
  const outra = emprestadas?.[x.id];
  if (outra) return [fotoDoPacote(...outra), { tipo: "tse", ano: outra[0] }];
  return x.wiki ? [`data/eleitos/commons/${x.wiki}.webp`, { tipo: "commons", codigo: x.wiki, pb }] : [null, null];
}

// Em 1994 o TSE lista dois vices na chapa eleita, porque houve troca, e não diz qual ficou.
const VICE_DE_OUTRA_FONTE = {
  "presidente-1994": { nome: ["Marco Maciel", "PFL"], fonte: "Presidência da República", href: "https://www.gov.br/planalto/pt-br/vice-presidencia/acesso-a-informacao/institucional/biografia-dos-vice-presidentes-da-republica/marco-maciel" },
};

export function pessoaDe(cargo, ano, campos, linha, posicoes, emprestadas) {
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
export function marcarTrocas(pessoas) {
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

const soLetras = (t) => (t || "").normalize("NFD").toLowerCase().replace(/[^a-z]/g, "");
/** O TSE escreve a mesma cidade com e sem acento, hífen ou apóstrofo, conforme o ano. */
export const mesmaCidade = (a, b) => soLetras(a) === soLetras(b);

// O mandato acaba em 31 de janeiro, mas os dados só trocam em maio (collector/legislatura.py).
export function mandatoAcabou(n) {
  const hoje = new Date().toLocaleDateString("en-CA", { timeZone: "America/Sao_Paulo" });
  return hoje >= `${2027 + 4 * (n - 57)}-02-01`;
}

// ---------- Situação de deputado ou senador (politicos.js e api/) ----------
export const entrouSuplente = (p) => p.suplente || p.entrou === "suplente";
export const afastado = (p) => p.saida?.[0] === "afastamento" && !entrouSuplente(p); // a vaga continua no nome da pessoa
/** O título do aviso no topo do perfil; null para quem está ou terminou na vaga em que foi eleito. */
export function tituloSituacao(p, encerrado) {
  if (!p.noCargo) return encerrado ? "Saiu antes do fim do mandato" : afastado(p) ? "Fora do cargo hoje" : "Não está mais no cargo";
  if (entrouSuplente(p)) return encerrado ? "Terminou o mandato como suplente" : "Está no cargo como suplente";
  return p.entrou === "efetivado" ? "Entrou como suplente" : null;
}
