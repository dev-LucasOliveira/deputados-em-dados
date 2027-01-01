// "Quanto ganha um senador": os textos, iguais na tela e para os robôs. Os valores que mudam vêm de data/.
import { fmtBRL } from "./formato.js";
import { emReais, FONTE_SUBSIDIO } from "./quanto-ganha-deputado-federal-regras.js";

export const TITULO_GANHA_SENADOR = "Quanto ganha um senador";
export const FONTE_CONSTITUICAO = "https://www.planalto.gov.br/ccivil_03/constituicao/constituicao.htm";

export const descricaoGanhaSenador = (custo) => `A Constituição manda o subsídio de senador ser igual ao de deputado federal, que a Câmara informa: ${emReais(custo.salario)} por mês.`;

/** `custo` = data/custo.json; `senado` = data/senado/meta.json. */
export function blocosGanhaSenador(custo, senado) {
  const [ano, mes] = senado.cota_ate.split("-");
  return [
    ["p", `A Constituição (art. 49, VII) manda o Congresso fixar subsídio idêntico para deputados federais e senadores. A Câmara informa ${emReais(custo.salario)} para os deputados. Subsídio é o salário bruto do mês, antes dos descontos.`],
    ["p", "Fontes: ", { texto: "Constituição Federal", href: FONTE_CONSTITUICAO }, ", ", { texto: "perguntas frequentes da Câmara dos Deputados", href: FONTE_SUBSIDIO }, "."],
    ["h2", "Quantos são e quanto tempo ficam"],
    ["p", "Pelo artigo 46 da Constituição, cada estado e o Distrito Federal elegem três senadores, o que dá 81 ao todo. O mandato é de oito anos, e cada senador é eleito com dois suplentes, na mesma chapa. Se um senador sai de vez ou tira uma licença longa, o suplente assume. ", { texto: "Constituição Federal", href: FONTE_CONSTITUICAO }, "."],
    ["p", "Como o mandato dura oito anos, as 81 vagas não são trocadas de uma vez: em cada eleição mudam 27 ou 54 delas, e os outros senadores continuam."],
    ["h2", "A cota não é salário"],
    ["p", "A cota paga despesas do mandato, como passagens, escritório e divulgação. O limite muda de um estado para outro, e o Senado tem regras próprias, diferentes das da Câmara. O salário do senador e o da equipe não entram nessa conta."],
    ["p", `O gasto comum com a cota é de ${fmtBRL(senado.comum.cota_mensal)} por mês. Vem dos dados do site, tirados dos Dados Abertos do Senado, com gastos publicados até ${mes}/${ano}. “O comum” é o valor de quem está no meio da fila: metade dos senadores está acima e metade abaixo.`],
    ["p", "No perfil de cada senador, o site mostra quanto a pessoa usou da cota por mês, em que gastou e como votou. Os números são mostrados sem nota e sem opinião."],
    ["h2", "Veja cada senador"],
    ["ul", { texto: "Lista de senadores", href: "/politicos?cargo=senador" }, { texto: "Rankings de senadores", href: "/rankings?cargo=senador" }, { texto: "De onde vêm os números", href: "/metodologia" }],
  ];
}
