// "Quanto ganha um deputado federal": os textos, iguais na tela e para os robôs. Os valores que mudam vêm de data/.
import { fmtBRL, NOME_UF } from "./formato.js";

export const TITULO_GANHA_DEPUTADO = "Quanto ganha um deputado federal";
export const FONTE_SUBSIDIO = "https://www2.camara.leg.br/transparencia/acesso-a-informacao/copy_of_perguntas-frequentes/deputados";
export const FONTE_COTA = "https://www2.camara.leg.br/comunicacao/assessoria-de-imprensa/guia-para-jornalistas/cota-parlamentar";
export const emReais = (n) => n.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
/** Limite mensal da cota por estado. Espelha a última tabela de collector/teto.py (testes conferem). */
export const LIMITES_COTA = {
  AC: 57359.87, AL: 53164.36, AM: 56151.46, AP: 55929.26, BA: 50965.29, CE: 54879.34, DF: 41612.55, ES: 49160.15, GO: 46979.73,
  MA: 54537.99, MG: 47645.91, MS: 52707.93, MT: 51439.83, PA: 54624.17, PB: 54402.48, PE: 53997.81, PI: 53195.84, PR: 50807.19,
  RJ: 47267.41, RN: 55198.09, RO: 56267.90, RR: 58474.70, RS: 53086.78, SC: 51951.42, SE: 52248.86, SP: 48727.46, TO: 51525.80,
};

export const descricaoGanhaDeputado = (custo) => `O salário bruto de um deputado federal é de ${emReais(custo.salario)} por mês. Veja também o gasto com equipe, a cota e o limite por estado.`;

/** `custo` = data/custo.json; `medianas` = data/medianas.json. */
export function blocosGanhaDeputado(custo, medianas) {
  const ufs = Object.entries(NOME_UF).sort((a, b) => a[1].localeCompare(b[1], "pt-BR"));
  return [
    ["p", `Um deputado federal ganha ${emReais(custo.salario)} por mês de salário bruto, chamado de subsídio. Fonte: `, { texto: "perguntas frequentes da Câmara dos Deputados", href: FONTE_SUBSIDIO }, "."],
    ["p", "São 513 deputados federais, cada um com mandato de quatro anos, segundo a mesma página da Câmara. O valor do subsídio é o bruto, antes dos descontos."],
    ["h2", "Gastos do mandato não são salário"],
    ["p", "Além do salário, o mandato tem outras despesas pagas com dinheiro público. As duas maiores que o site acompanha são a verba de gabinete, que paga a equipe, e a cota parlamentar, que paga despesas como passagens, escritório e combustível. Nenhuma das duas é salário do deputado."],
    ["p", "“O comum” é o valor de quem está no meio da fila: metade dos deputados está acima e metade abaixo."],
    ["ul",
      `O gasto comum com equipe é de ${fmtBRL(custo.mediana_gabinete)} por mês. Vem dos dados do site, tirados da página de cada deputado no site da Câmara, com pagamentos publicados até ${custo.ate}.`,
      `O gasto comum com a cota é de ${fmtBRL(medianas.cota_mensal)} por mês. Vem dos dados do site, com os gastos publicados pela Câmara dos Deputados.`],
    ["h2", "Limite mensal da cota por estado"],
    ["p", "O limite da cota muda de um estado para outro, conforme o custo das passagens aéreas até Brasília. Ele é um teto, não um valor entregue ao deputado. Vale o Ato da Mesa 43/2009, com o reajuste do Ato 244/2026 desde março de 2026. Fonte: ", { texto: "guia da cota parlamentar, na Câmara", href: FONTE_COTA }, "."],
    ["ul", ...ufs.map(([uf, nome]) => `${nome}: ${emReais(LIMITES_COTA[uf])}`)],
    ["h2", "O que fica de fora desta página"],
    ["p", "Ficam de fora 13º, auxílio-moradia (menos o complemento pago pela cota), apartamento funcional, plano de saúde e viagens oficiais: o custo real é maior."],
    ["h2", "Veja cada deputado"],
    ["ul", { texto: "Lista de deputados federais", href: "/politicos?cargo=deputado" }, { texto: "Rankings de deputados federais", href: "/rankings?cargo=deputado" }, { texto: "De onde vêm os números", href: "/metodologia" }],
  ];
}
