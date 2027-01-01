// "Perguntas frequentes": iguais na tela, para os robôs e nos dados estruturados. As respostas repetem o que o site já diz.
import { ABERTURA_VOTOU, LIMITES } from "./como-votou-regras.js";
import { ABERTURA_DADOS, AVISO_DADOS } from "./dados-regras.js";
import { COMO_AVISAR } from "./correcoes-regras.js";
import { SEGREDO_CEP } from "./representa-regras.js";
import { emReais } from "./quanto-ganha-deputado-federal-regras.js";

export const TITULO_PERGUNTAS = "Perguntas frequentes";
export const ABERTURA_PERGUNTAS = "Respostas curtas sobre o site e sobre o Congresso: votos, salário, cota, fontes dos dados e como avisar de um erro.";

const dia = (iso) => iso.slice(0, 10).split("-").reverse().join("/");

/** [pergunta, resposta, link]. `custo` = data/custo.json; `meta` = data/meta.json. */
export const perguntas = (custo, meta) => [
  ["Como ver como meu deputado votou?", ABERTURA_VOTOU, { texto: "Passo a passo", href: "/como-meu-deputado-votou" }],
  ["De onde vêm os dados?", "De fontes oficiais, coletadas automaticamente. Entre elas estão a Câmara dos Deputados, o Senado Federal, o Portal da Transparência, o Tesouro Nacional e o Tribunal Superior Eleitoral.", { texto: "De onde vêm os números", href: "/metodologia" }],
  ["De quando são os dados?", `A coleta mais recente dos dados da Câmara é de ${dia(meta.gerado_em)}. Os gastos mais novos podem subir depois, porque o deputado tem até 90 dias para entregar as notas.`, { texto: "De onde vêm os números", href: "/metodologia" }],
  ["Por que não vejo o voto em algumas votações?", `${LIMITES[0]} ${LIMITES[1]}`, { texto: "O que quer dizer cada voto", href: "/como-meu-deputado-votou" }],
  ["Quanto ganha um deputado federal?", `O salário bruto é de ${emReais(custo.salario)} por mês. A cota parlamentar e a verba de gabinete são gastos do mandato, não salário.`, { texto: "Ver os detalhes", href: "/quanto-ganha-deputado-federal" }],
  ["O que é a cota parlamentar?", "É o dinheiro para despesas do mandato, como passagens, escritório e combustível. Não é salário, e o limite muda de um estado para outro.", { texto: "Limite por estado", href: "/quanto-ganha-deputado-federal" }],
  ["O que quer dizer “o comum”?", "Colocamos em fila todos os que têm o mesmo cargo, do menor para o maior número. O comum é o de quem está no meio da fila: metade tem mais, metade tem menos.", { texto: "De onde vêm os números", href: "/metodologia" }],
  ["O site dá nota aos políticos?", "Não. Políticos trabalham de jeitos diferentes, e nenhuma nota única mostraria isso. Por isso cada número aparece ao lado do comum.", { texto: "Rankings", href: "/rankings" }],
  ["Como avisar de um erro?", COMO_AVISAR, { texto: "Correções e avisos de erro", href: "/correcoes" }],
  ["Como baixar os dados?", `${ABERTURA_DADOS} ${AVISO_DADOS}`, { texto: "Dados para a sua IA", href: "/dados-abertos" }],
  ["O CEP que eu digito é guardado?", SEGREDO_CEP, { texto: "Quem me representa", href: "/quem-me-representa" }],
];

export const blocosPerguntas = (custo, meta) => [["p", ABERTURA_PERGUNTAS], ...perguntas(custo, meta).flatMap(([q, r, link]) => [["h2", q], ["p", r], ["p", link]])];
