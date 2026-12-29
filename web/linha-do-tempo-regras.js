// O país ano a ano, dos dados de collector/linha_do_tempo.py. Sem DOM: a tela (linha-do-tempo.js) e as páginas de api/
// usam as mesmas palavras e a mesma conta.
import { legivel } from "./eleitos-regras.js";
import { fmtDec, fmtInt } from "./formato.js";

export const ARQUIVO = "linha-do-tempo.json";
export const LUGARES = { mundo: "Mundo", america_latina: "América Latina" };
/** Recortes do ranking: a região é a do Banco Mundial. */
export const RECORTES = { mundo: "Mundo", LCN: "América Latina e Caribe" };
export const TITULO = "O país ano a ano";
export const ABERTURA = "Escolha um país e veja a diferença para o Brasil.";
export const MEDIAS = { mundo: "Média do mundo", america_latina: "Média da América Latina" };
/** Atalhos da tela e países do jogo: nomes que quase todo mundo reconhece. É uma escolha do site; o campo e a lista têm todos. */
export const ATALHOS = ["US", "AR", "CN", "PT", "JP", "DE"];
export const CONHECIDOS = ["AR", "AU", "BO", "BR", "CA", "CL", "CN", "CO", "DE", "EG", "ES", "FR", "GB", "GR", "HT", "ID", "IL", "IN", "IT", "JP", "KR", "MA", "MX", "NG", "NO", "PE", "PL", "PT", "PY", "RU", "SA", "SE", "CH", "TR", "US", "UY", "ZA", "AO", "MZ", "QA"];
export const MEDIDAS = {
  pib_pessoa: {
    pergunta: "Quanto o país produz por pessoa?",
    ranking: "Quem produz mais por pessoa?",
    aviso: "É o que se produz no lugar, não o que cada pessoa ganha.",
    medida: "É tudo o que o país produz em um ano, dividido pelos habitantes.",
    fmt: (v) => `US$ ${fmtInt(v)}`,
    fonte: (m) => `Já sem a inflação e ajustado ao custo de vida de cada país, em dólares de ${m.base}. Fonte: Banco Mundial.`,
  },
};

const NOMES = new Intl.DisplayNames("pt-BR", { type: "region" });
/** "Estados Unidos", de "US"; "Hong Kong", sem o complemento. */
export const nomeDoPais = (codigo) => NOMES.of(codigo).replace(/, RAE.*| \(.*\)$/, "");
export const nomeDoLugar = (lugar) => LUGARES[lugar] || nomeDoPais(lugar);
export const valoresDe = (medida, lugar) => medida.series[lugar] || medida.paises[lugar];
/** Países que dá para comparar com o Brasil, em ordem alfabética: [[código, nome]]. */
export const paisesParaComparar = (d) => Object.keys(d.paises).filter((c) => c !== "BR").map((c) => [c, nomeDoPais(c)]).sort((a, b) => a[1].localeCompare(b[1], "pt-BR"));

/** Do maior para o menor, só quem tem dado naquele ano: [{codigo, nome, valor, pos}]. */
export function ranking(d, chave, recorte, i) {
  return Object.entries(d.medidas[chave].paises)
    .filter(([c, v]) => v[i] != null && (recorte === "mundo" || d.paises[c] === recorte))
    .sort((a, b) => b[1][i] - a[1][i])
    .map(([codigo, v], k, todos) => ({ codigo, nome: nomeDoPais(codigo), valor: v[i], pos: todos.findIndex(([, w]) => w[i] === v[i]) + 1 }));
}
/** "O Brasil é o 90º entre 194 países e territórios com dado em 2025." */
export function posicaoDoBrasil(lista, ano, recorte) {
  const br = lista.find((x) => x.codigo === "BR");
  const onde = recorte === "mundo" ? "" : ` d${recorte === "LCN" ? "a" : "e"} ${RECORTES[recorte]}`;
  return br ? `O Brasil é o ${br.pos}º entre ${fmtInt(lista.length)} países e territórios${onde} com dado em ${ano}.` : `O Brasil não tem dado em ${ano}.`;
}

/** A diferença em uma frase, tendo o Brasil como régua: "3,8 vezes o Brasil", "14% a menos que o Brasil". */
export function diferenca(outro, brasil) {
  if (outro == null || brasil == null) return "Sem dado para comparar";
  const r = outro / brasil;
  if (r >= 1.95) return `${fmtDec(Math.round(r * 10) / 10)} vezes o Brasil`;
  const p = Math.round(Math.abs(r - 1) * 100);
  return p ? `${p}% ${r > 1 ? "a mais" : "a menos"} que o Brasil` : "Quase igual ao Brasil";
}
/** "Brasil: 48% a mais que em 1995." Usa o primeiro e o último ano com dado. */
export function noPeriodo(valores, anos) {
  const com = anos.map((_, i) => i).filter((i) => valores[i] != null);
  if (com.length < 2) return "sem dado para comparar";
  const [a, b] = [com[0], com.at(-1)];
  const p = Math.round((100 * (valores[b] - valores[a])) / valores[a]);
  return `${p ? `${fmtInt(Math.abs(p))}% ${p > 0 ? "a mais" : "a menos"}` : "igual"} ${p ? "que em" : "a"} ${anos[a]}`;
}
/** Quem estava atrás do Brasil no primeiro ano e hoje está na frente, e o contrário. Só entra quem tem dado nos dois anos. */
export function ultrapassagens(d, chave, recorte) {
  const { paises } = d.medidas[chave];
  const fim = d.anos.length - 1;
  const br = paises.BR;
  const outros = Object.entries(paises).filter(([c, v]) => c !== "BR" && v[0] != null && v[fim] != null && (recorte === "mundo" || d.paises[c] === recorte));
  return {
    passaram: outros.filter(([, v]) => v[0] < br[0] && v[fim] > br[fim]).length,
    ficaram: outros.filter(([, v]) => v[0] > br[0] && v[fim] < br[fim]).length,
  };
}
/** Os três primeiros e quem está logo antes e logo depois do Brasil. Devolve grupos de linhas seguidas. */
export function resumoDoRanking(lista) {
  const br = lista.findIndex((x) => x.codigo === "BR");
  const quais = lista.filter((_, i) => i < 3 || (br >= 0 && Math.abs(i - br) <= 2));
  return quais.reduce((g, x) => { const ultimo = g.at(-1); if (ultimo && lista.indexOf(x) === lista.indexOf(ultimo.at(-1)) + 1) ultimo.push(x); else g.push([x]); return g; }, []);
}
/** Pares do jogo, sem repetir país: o primeiro tem o Brasil, e a diferença é sempre de pelo menos 25%. */
export function paresDoJogo(d, chave, quantos, sorteio = Math.random) {
  const i = d.anos.length - 1;
  const valor = (c) => d.medidas[chave].paises[c]?.[i];
  const livres = CONHECIDOS.filter((c) => valor(c) != null).map((c) => [c === "BR" ? -1 : sorteio(), c]).sort((a, b) => a[0] - b[0]).map(([, c]) => c);
  const pares = [];
  while (pares.length < quantos && livres.length > 1) {
    const a = livres.shift();
    const k = livres.findIndex((c) => Math.max(valor(a), valor(c)) / Math.min(valor(a), valor(c)) >= 1.25);
    if (k < 0) continue;
    const par = [a, livres.splice(k, 1)[0]].map((codigo) => ({ codigo, nome: nomeDoPais(codigo), valor: valor(codigo) }));
    pares.push(sorteio() < 0.5 ? par : par.reverse());
  }
  return pares;
}

const DIA = 864e5;
const MINIMO = 30; // dias no cargo para o ano contar também para aquele governo
const utc = (iso) => Date.parse(`${iso}T00:00:00Z`);
const porExtenso = (iso) => new Date(utc(iso)).toLocaleDateString("pt-BR", { day: "numeric", month: "long", timeZone: "UTC" }).replace(/^1 de/, "1º de");

/** Nome que cabe embaixo do gráfico: "FHC", "Temer". */
export function nomeCurto(nome) {
  if (/^FERNANDO HENRIQUE/i.test(nome)) return "FHC";
  return legivel(nome).split(" ").at(-1);
}

/** Governos que ficaram pelo menos 30 dias no cargo naquele ano. */
export function governosDoAno(governos, ano) {
  const [de, ate] = [Date.UTC(ano, 0, 1), Date.UTC(ano, 11, 31)];
  return governos.filter((g) => (Math.min(ate, utc(g.fim)) - Math.max(de, utc(g.inicio))) / DIA + 1 >= MINIMO);
}

/** "Governo Lula", ou os dois nomes com a data da troca. */
export function quemGovernou(governos, ano) {
  const g = governosDoAno(governos, ano);
  if (g.length < 2) return g.length ? `Governo ${nomeCurto(g[0].nome)}` : "";
  return `${nomeCurto(g[0].nome)} até ${porExtenso(g[0].fim)}, ${nomeCurto(g[1].nome)} depois`;
}

/** Faixa de cada governo, em anos contados do começo do gráfico. No ano de troca, a divisa passa no meio do ano. */
export function faixas(governos, anos) {
  const lista = [];
  anos.forEach((ano, i) => {
    const g = governosDoAno(governos, ano);
    g.forEach((x, k) => {
      const [de, ate] = [i + k / g.length, i + (k + 1) / g.length];
      if (lista.at(-1)?.governo === x) lista.at(-1).ate = ate;
      else lista.push({ governo: x, nome: nomeCurto(x.nome), de, ate });
    });
  });
  return lista;
}

/** "4% menos que em 2015". Sem o ano anterior, nada. */
export function mudanca(valores, anos, i) {
  const [agora, antes] = [valores[i], valores[i - 1]];
  if (agora == null || antes == null) return "";
  const p = Math.round((1000 * (agora - antes)) / antes) / 10;
  return p ? `${fmtDec(Math.abs(p))}% ${p > 0 ? "mais" : "menos"} que em ${anos[i - 1]}` : `igual a ${anos[i - 1]}`;
}
