// O país ano a ano, dos dados de collector/linha_do_tempo.py. Sem DOM: a tela (linha-do-tempo.js) e as páginas de api/
// usam as mesmas palavras e a mesma conta.
import { legivel } from "./eleitos-regras.js";
import { fmtDec, fmtInt, fmtPct } from "./formato.js";

export const ARQUIVO = "linha-do-tempo.json";
export const LUGARES = { mundo: "Mundo", america_latina: "América Latina" };
/** Recortes do ranking: a região é a do Banco Mundial. */
export const RECORTES = { mundo: "Mundo", LCN: "América Latina e Caribe" };
export const TITULO = "O país ano a ano";
export const ABERTURA = "Escolha um assunto e veja como o Brasil mudou desde 1995.";
export const MEDIAS = { mundo: "Média do mundo", america_latina: "Média da América Latina" };
/** Atalhos da tela e países do jogo: nomes que quase todo mundo reconhece. É uma escolha do site; o campo e a lista têm todos. */
export const ATALHOS = ["US", "AR", "CN", "PT", "JP", "DE"];
export const CONHECIDOS = ["AR", "AU", "BO", "BR", "CA", "CL", "CN", "CO", "DE", "EG", "ES", "FR", "GB", "GR", "HT", "ID", "IL", "IN", "IT", "JP", "KR", "MA", "MX", "NG", "NO", "PE", "PL", "PT", "PY", "RU", "SA", "SE", "CH", "TR", "US", "UY", "ZA", "AO", "MZ", "QA"];
/** O mesmo conjunto para todos os governos. `mais` completa "Quem ...?" e diz o que é o 1º da lista, que nunca quer dizer melhor.
 * pontos: a diferença é em pontos, não em vezes. janela: anos para trás que valem na lista, para pesquisa que não sai todo ano.
 * unidade: para o arquivo de dados.
 * oscila: taxa que sobe e desce; o resumo é o menor e o maior ano. jogo: false onde o número conta mortes. */
export const MEDIDAS = {
  pib_pessoa: {
    nome: "Produção por pessoa", unidade: "US$ por ano", pergunta: "Quanto o país produz por pessoa?", mais: "produz mais por pessoa",
    medida: "É tudo o que o país produz em um ano, dividido pelos habitantes (PIB por habitante).",
    aviso: "É o que se produz no lugar, não o que cada pessoa ganha.",
    fmt: (v) => `US$ ${fmtInt(v)}`,
    fonte: (m) => `Já sem a inflação e ajustado ao custo de vida de cada país, em dólares de ${m.base}. Fonte: Banco Mundial.`,
  },
  crescimento: {
    nome: "Crescimento da economia", unidade: "%", pergunta: "Quanto a economia cresceu no ano?", mais: "cresceu mais", pontos: true, oscila: true,
    medida: "É quanto a produção do país (PIB) aumentou ou diminuiu de um ano para o outro, sem a inflação.",
    aviso: "Número negativo quer dizer que a economia encolheu.",
    fmt: fmtPct, fonte: () => "Fonte: Banco Mundial.",
  },
  inflacao: {
    nome: "Inflação", unidade: "%", pergunta: "Quanto os preços subiram no ano?", mais: "teve a maior alta de preços", pontos: true, oscila: true,
    medida: "É a alta dos preços ao consumidor, na média de um ano sobre a média do ano anterior.",
    aviso: "Nas outras telas do site a inflação vai de dezembro a dezembro, por isso o número é um pouco diferente.",
    fmt: fmtPct, fonte: () => "Fonte: Banco Mundial.",
  },
  desemprego: {
    nome: "Desemprego", unidade: "%", pergunta: "Quantos procuram trabalho e não acham?", mais: "tem mais desemprego", pontos: true,
    medida: "É a parte das pessoas que trabalham ou procuram trabalho e que está sem emprego.",
    aviso: "É uma estimativa feita do mesmo jeito para todos os países, por isso pode diferir um pouco da do IBGE.",
    fmt: fmtPct, fonte: () => "Fonte: Organização Internacional do Trabalho, pelo Banco Mundial.",
  },
  pobreza: {
    nome: "Pobreza", unidade: "% da população", pergunta: "Quantos vivem na pobreza?", mais: "tem mais pobreza", pontos: true, janela: 2,
    medida: "É a parte da população que vive com menos de US$ 8,30 por dia, já ajustado ao custo de vida de cada país.",
    aviso: "A pesquisa do Brasil mudou em 2012, então a comparação com os anos anteriores é aproximada. Em 2000 e 2010 não há dado.",
    fmt: fmtPct, fonte: () => "Fonte: Banco Mundial, com as pesquisas de cada país.",
  },
  desigualdade: {
    nome: "Desigualdade", unidade: "Gini, 0 a 100", pergunta: "Quanto a renda é desigual?", mais: "é mais desigual", pontos: true, janela: 2,
    medida: "É o índice de Gini: 0 seria todo mundo com a mesma renda, e 100, uma pessoa só com tudo.",
    aviso: "A pesquisa do Brasil mudou em 2012, então a comparação com os anos anteriores é aproximada. Em 2000 e 2010 não há dado. Alguns países medem a renda, e outros, o consumo.",
    fmt: fmtDec, fonte: () => "Fonte: Banco Mundial, com as pesquisas de cada país.",
  },
  homicidios: {
    nome: "Homicídios", unidade: "a cada 100 mil habitantes", pergunta: "Quantas pessoas são assassinadas?", mais: "tem mais homicídios por habitante", janela: 2, jogo: false,
    medida: "São os homicídios em um ano a cada 100 mil habitantes.",
    aviso: "Cada país registra do seu jeito. Nas outras telas do site o número vem do Ministério da Saúde e é um pouco diferente.",
    fmt: fmtDec, fonte: () => "Fonte: Nações Unidas, pelo Banco Mundial.",
  },
  bebes: {
    nome: "Mortes de bebês", unidade: "a cada mil nascidos", pergunta: "Quantos bebês morrem antes de 1 ano?", mais: "tem mais mortes de bebês por nascimento", jogo: false,
    medida: "São as mortes antes de 1 ano de idade a cada mil bebês nascidos vivos.",
    aviso: "É uma estimativa feita do mesmo jeito para todos os países. Nas outras telas do site o número vem do Ministério da Saúde.",
    fmt: fmtDec, fonte: () => "Fonte: Nações Unidas, pelo Banco Mundial.",
  },
  renda: {
    nome: "Renda por pessoa", unidade: "R$ por mês", pergunta: "Qual é a renda de cada pessoa?",
    medida: "É a renda da casa em um mês, dividida por quem mora nela. Junta salário, aposentadoria, benefícios e outros ganhos.",
    aviso: "A pesquisa mudou em 2012, e o Ipea ajustou os anos anteriores para dar para comparar. Em 2000 e 2010 não há dado.",
    fmt: (v) => `R$ ${fmtInt(v)}`, fonte: (m) => `Já sem a inflação, em reais de ${m.base}. Fonte: Ipea, com as pesquisas do IBGE.`,
  },
  juros: {
    nome: "Juros", unidade: "% ao ano", pergunta: "Qual foi a taxa de juros do país?", pontos: true, oscila: true,
    medida: "É a taxa básica, a Selic, na média dos meses do ano. Ela serve de base para os outros juros.",
    aviso: "Quem decide a taxa é o Banco Central. O juro que as pessoas pagam é maior.",
    fmt: fmtPct, fonte: () => "Fonte: Banco Central.",
  },
  contas: {
    nome: "Contas do governo", unidade: "% do PIB", pergunta: "Sobrou ou faltou dinheiro no governo?", pontos: true, oscila: true,
    resumo: (v) => `faltou em ${v.filter((x) => x < 0).length} dos ${v.length} anos`,
    medida: "É o que o governo arrecadou menos o que gastou, sem contar os juros da dívida, em relação à produção do país (PIB).",
    aviso: "Número negativo quer dizer que faltou dinheiro. Junta governo federal, estados, cidades e estatais. A conta deste jeito existe desde 2002.",
    fmt: (v) => `${fmtPct(v)} do PIB`, fonte: () => "Fonte: Banco Central.",
  },
  divida: {
    nome: "Dívida do governo", unidade: "% do PIB", pergunta: "Quanto o governo deve?", pontos: true,
    medida: "É a dívida bruta no fim do ano, em relação a tudo o que o país produz em um ano (PIB).",
    aviso: "Junta governo federal, estados e cidades. A conta deste jeito existe desde o fim de 2006.",
    fmt: (v) => `${fmtPct(v)} do PIB`, fonte: () => "Fonte: Banco Central.",
  },
  desmatamento: {
    nome: "Desmatamento", unidade: "km²", pergunta: "Quanto da Amazônia foi derrubado?",
    medida: "É a área de floresta derrubada na Amazônia, medida por satélite.",
    aviso: "O ano vai de agosto do ano anterior a julho. O número mais novo ainda pode ser ajustado.",
    fmt: (v) => `${fmtInt(v)} km²`, fonte: () => "Fonte: Inpe.",
  },
};
export const PADRAO = "pib_pessoa";
export const temPaises = (dados) => Object.keys(dados.paises).length > 0;
/** Medida pedida no endereço, ou a primeira. */
export const medidaPedida = (d, chave) => (Object.hasOwn(MEDIDAS, chave || "") && d.medidas[chave] ? chave : PADRAO);
/** Posição do último ano com dado do Brasil. */
export const ultimo = (dados) => dados.series.brasil.findLastIndex((v) => v != null);
/** Posição do dado mais novo até o ano i, olhando no máximo `janela` anos para trás; -1 se não há. */
export function maisNovo(valores, i, janela = 0) {
  for (let k = i; k >= 0 && k >= i - janela; k--) if (valores[k] != null) return k;
  return -1;
}
/** O último ano em que os dois lugares têm dado; -1 se nunca. */
export const anoEmComum = (a, b) => a.findLastIndex((v, i) => v != null && b[i] != null);

const NOMES = new Intl.DisplayNames("pt-BR", { type: "region" });
/** "Estados Unidos", de "US"; "Hong Kong", sem o complemento. */
export const nomeDoPais = (codigo) => NOMES.of(codigo).replace(/, RAE.*| \(.*\)$/, "");
export const nomeDoLugar = (lugar) => LUGARES[lugar] || nomeDoPais(lugar);
export const valoresDe = (medida, lugar) => medida.series[lugar] || medida.paises[lugar];
/** Países que dá para comparar com o Brasil, em ordem alfabética: [[código, nome]]. */
export const paisesParaComparar = (dados) => Object.keys(dados.paises).filter((c) => c !== "BR").map((c) => [c, nomeDoPais(c)]).sort((a, b) => a[1].localeCompare(b[1], "pt-BR"));

/** Do maior para o menor, só quem tem dado naquele ano ou na janela da medida: [{codigo, nome, valor, ano, pos}]. `ano` só vem quando é outro. */
export function ranking(d, chave, recorte, i) {
  const { janela } = MEDIDAS[chave];
  const lista = Object.entries(d.medidas[chave].paises).filter(([c]) => recorte === "mundo" || d.paises[c] === recorte)
    .map(([codigo, v]) => { const k = maisNovo(v, i, janela); return { codigo, valor: v[k], ...(k >= 0 && k !== i && { ano: d.anos[k] }) }; })
    .filter((x) => x.valor != null).sort((a, b) => b.valor - a.valor);
  return lista.map((x) => ({ ...x, nome: nomeDoPais(x.codigo), pos: lista.findIndex((y) => y.valor === x.valor) + 1 }));
}
/** "O Brasil é o 90º entre 194 países e territórios com dado em 2025." */
export function posicaoDoBrasil(lista, ano, recorte, janela = 0) {
  const br = lista.find((x) => x.codigo === "BR");
  const onde = recorte === "mundo" ? "" : ` d${recorte === "LCN" ? "a" : "e"} ${RECORTES[recorte]}`;
  return br ? `O Brasil é o ${br.pos}º entre ${fmtInt(lista.length)} países e territórios${onde} com dado em ${ano}${janela ? ` ou até ${janela} anos antes` : ""}.` : `O Brasil não tem dado em ${ano}.`;
}

const emPontos = (n) => `${fmtDec(n)} ${n < 2 ? "ponto" : "pontos"}`;
const umaCasa = (n) => Math.round(n * 10) / 10;
/** A diferença em uma frase, tendo o Brasil como régua: "3,8 vezes o Brasil", "14% a menos que o Brasil", "2,1 pontos a mais que o Brasil". */
export function diferenca(outro, brasil, pontos) {
  if (outro == null || brasil == null) return "Sem dado para comparar";
  if (pontos) {
    const n = umaCasa(outro - brasil);
    return n ? `${emPontos(Math.abs(n))} a ${n > 0 ? "mais" : "menos"} que o Brasil` : "Igual ao Brasil";
  }
  const r = outro / brasil;
  if (r >= 1.95) return `${fmtDec(umaCasa(r))} vezes o Brasil`;
  const p = Math.round(Math.abs(r - 1) * 100);
  return p ? `${p}% ${r > 1 ? "a mais" : "a menos"} que o Brasil` : "Quase igual ao Brasil";
}
/** O período em uma frase. "48% a mais que em 1995"; na medida que oscila, "de -3,5% a 7,5%". */
export function noPeriodo(m, valores, anos) {
  const com = anos.map((_, i) => i).filter((i) => valores[i] != null);
  if (com.length < 2) return "sem dado para comparar";
  const [a, b] = [com[0], com.at(-1)];
  if (m.resumo) return m.resumo(com.map((i) => valores[i]));
  if (m.oscila) { const [menor, maior] = extremos(valores); return `de ${m.fmt(valores[menor])} a ${m.fmt(valores[maior])}`; }
  const dif = m.pontos ? umaCasa(valores[b] - valores[a]) : Math.round((100 * (valores[b] - valores[a])) / valores[a]);
  return dif ? `${m.pontos ? emPontos(Math.abs(dif)) : `${fmtInt(Math.abs(dif))}%`} a ${dif > 0 ? "mais" : "menos"} que em ${anos[a]}` : `igual a ${anos[a]}`;
}
/** Posições do menor e do maior valor. */
function extremos(valores) {
  const com = valores.filter((v) => v != null);
  return [valores.indexOf(Math.min(...com)), valores.indexOf(Math.max(...com))];
}
/** "O menor foi em 2015 e o maior, em 2010." Só para a medida que oscila. */
export function quandoOscilou(m, valores, anos) {
  if (!m.oscila || valores.every((v) => v == null)) return "";
  const [menor, maior] = extremos(valores);
  return `O menor foi em ${anos[menor]} e o maior, em ${anos[maior]}.`;
}
/** Quem tinha número menor que o do Brasil no primeiro ano e hoje tem maior, e o contrário. Só entra quem tem dado nos dois. */
export function ultrapassagens(d, chave, recorte) {
  const { paises } = d.medidas[chave];
  const br = paises.BR;
  const [de, ate] = [br.findIndex((v) => v != null), ultimo(d.medidas[chave])];
  const outros = Object.entries(paises).filter(([c]) => c !== "BR" && (recorte === "mundo" || d.paises[c] === recorte))
    .map(([, v]) => [v[de], v[maisNovo(v, ate, MEDIDAS[chave].janela)]]).filter(([a, b]) => a != null && b != null);
  return {
    de: d.anos[de], ate: d.anos[ate], total: outros.length,
    passaram: outros.filter(([a, b]) => a < br[de] && b > br[ate]).length,
    ficaram: outros.filter(([a, b]) => a > br[de] && b < br[ate]).length,
  };
}
/** Os três primeiros e quem está logo antes e logo depois do Brasil. Devolve grupos de linhas seguidas. */
export function resumoDoRanking(lista) {
  const br = lista.findIndex((x) => x.codigo === "BR");
  const quais = lista.filter((_, i) => i < 3 || (br >= 0 && Math.abs(i - br) <= 2));
  return quais.reduce((g, x) => { const ultimo = g.at(-1); if (ultimo && lista.indexOf(x) === lista.indexOf(ultimo.at(-1)) + 1) ultimo.push(x); else g.push([x]); return g; }, []);
}
/** Pares do jogo, sem repetir país: o primeiro tem o Brasil, e a diferença é sempre de pelo menos 25% (e de 2 pontos, se a medida é em pontos). */
export function paresDoJogo(d, chave, quantos, sorteio = Math.random) {
  const m = MEDIDAS[chave];
  if (m.jogo === false || !temPaises(d.medidas[chave])) return [];
  const conhecidos = new Map(ranking(d, chave, "mundo", ultimo(d.medidas[chave])).filter((x) => CONHECIDOS.includes(x.codigo)).map((x) => [x.codigo, x]));
  const livres = [...conhecidos.values()].map((x) => [x.codigo === "BR" ? -1 : sorteio(), x]).sort((a, b) => a[0] - b[0]).map(([, x]) => x);
  const longe = (a, b) => { const menor = Math.min(a.valor, b.valor); const dif = Math.max(a.valor, b.valor) - menor; return dif >= Math.abs(menor) / 4 && dif >= (m.pontos ? 2 : 0); };
  const pares = [];
  while (pares.length < quantos && livres.length > 1) {
    const a = livres.shift();
    const k = livres.findIndex((x) => longe(a, x));
    if (k < 0) continue;
    const par = [a, livres.splice(k, 1)[0]];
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

/** "4% menos que em 2015", "1,2 ponto a mais que em 2015". Sem o ano anterior, nada. */
export function mudanca(valores, anos, i, pontos) {
  const [agora, antes] = [valores[i], valores[i - 1]];
  if (agora == null || antes == null) return "";
  if (pontos) {
    const n = umaCasa(agora - antes);
    return n ? `${emPontos(Math.abs(n))} a ${n > 0 ? "mais" : "menos"} que em ${anos[i - 1]}` : `igual a ${anos[i - 1]}`;
  }
  const p = Math.round((1000 * (agora - antes)) / antes) / 10;
  return p ? `${fmtDec(Math.abs(p))}% ${p > 0 ? "mais" : "menos"} que em ${anos[i - 1]}` : `igual a ${anos[i - 1]}`;
}
