// O país ano a ano, dos dados de collector/linha_do_tempo.py. Sem DOM: a tela (linha-do-tempo.js) e as páginas de api/
// usam as mesmas palavras e a mesma conta.
import { legivel } from "./eleitos-regras.js";
import { fmtDec, fmtInt } from "./formato.js";

export const ARQUIVO = "linha-do-tempo.json";
export const LUGARES = { mundo: "Mundo", america_latina: "América Latina" };
/** Recortes do ranking: a região é a do Banco Mundial. */
export const RECORTES = { mundo: "Mundo", LCN: "América Latina e Caribe" };
export const TITULO = "O país ano a ano";
export const ABERTURA = "A média de um mandato esconde o que aconteceu dentro dele. Aqui, cada ano aparece sozinho.";
export const MEDIDAS = {
  pib_pessoa: {
    pergunta: "Quanto o país produz por pessoa?",
    ranking: "Quem produz mais por pessoa?",
    aviso: "É o que se produz no lugar, não o que cada pessoa ganha.",
    medida: "PIB dividido pelo número de habitantes, por ano",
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

/** Limites e marcas do eixo, em números redondos. */
export function eixo(valores) {
  const [menor, maior] = [Math.min(...valores), Math.max(...valores)];
  const bruto = (maior - menor || Math.abs(maior) || 1) / 3;
  const dez = 10 ** Math.floor(Math.log10(bruto));
  const passo = [1, 2, 2.5, 5, 10].map((n) => n * dez).find((n) => n >= bruto);
  const de = Math.floor(menor / passo) * passo;
  const marcas = [];
  for (let v = de; v <= maior; v += passo) marcas.push(v);
  return { de, ate: maior + (maior - de) * 0.06, marcas };
}
