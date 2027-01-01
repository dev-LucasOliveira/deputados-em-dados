// "Glossário": os termos, iguais na tela e para os robôs. As definições repetem o que o site já diz em outras telas.
export const TITULO_GLOSSARIO = "Glossário da política em palavras simples";
export const ABERTURA_GLOSSARIO = "Palavras que aparecem quando se acompanha o Congresso, explicadas em linguagem simples, com a página do site onde cada uma aparece.";

const pautas = { texto: "Ver as Pautas", href: "/pautas" };
const votos = { texto: "Como ver o voto do deputado", href: "/como-meu-deputado-votou" };
const numeros = { texto: "De onde vêm os números", href: "/metodologia" };

/** [termo, definição, link] */
export const TERMOS = [
  ["Projeto de lei", "Proposta que cria ou muda uma lei comum.", pautas],
  ["PEC", "Proposta de emenda à Constituição. Muda a Constituição e precisa de 3 em cada 5 votos, em dois turnos, na Câmara e no Senado.", pautas],
  ["Medida provisória", "Regra do presidente que já vale, mas só continua se o Congresso aprovar.", pautas],
  ["Plenário", "A reunião de todos os deputados ou de todos os senadores, onde as propostas são votadas.", pautas],
  ["Votação nominal", "Votação em que o voto de cada um fica registrado com o nome.", votos],
  ["Votação simbólica", "Votação sem registro individual. Muita coisa é aprovada assim, por acordo.", votos],
  ["Votação secreta", "No Senado, o registro mostra só quem votou, não o voto.", votos],
  ["Obstrução", "Não votar Sim nem Não para tentar adiar ou travar a votação.", votos],
  ["Abstenção", "Participar da votação sem escolher Sim nem Não.", votos],
  ["Quórum", "Número mínimo de votos ou de presentes que uma regra exige. Uma PEC, por exemplo, precisa de 3 em cada 5 votos: 308 dos 513 deputados.", pautas],
  ["Urgência", "Pedido para votar mais rápido, sem esperar todas as comissões.", pautas],
  ["Relator", "Quem analisa uma proposta de outra pessoa e escreve o texto que vai a voto.", numeros],
  ["Orientação do governo", "O que o líder do governo pede que se vote, Sim ou Não. Votar igual mostra posição, não qualidade.", numeros],
  ["Cota parlamentar", "Dinheiro para despesas do mandato, como passagens, escritório e combustível. Não é salário.", { texto: "Quanto ganha um deputado federal", href: "/quanto-ganha-deputado-federal" }],
  ["Verba de gabinete", "Dinheiro que paga a equipe do gabinete do deputado.", { texto: "Quanto ganha um deputado federal", href: "/quanto-ganha-deputado-federal" }],
  ["Mandato", "Tempo para o qual a pessoa foi eleita. O de deputado federal dura quatro anos, e o de senador, oito.", { texto: "Ver os políticos", href: "/politicos" }],
  ["Suplente", "Quem assume a vaga quando o titular sai de vez ou tira uma licença longa.", { texto: "Ver os senadores", href: "/politicos?cargo=senador" }],
];

export const blocosGlossario = () => [["p", ABERTURA_GLOSSARIO], ...TERMOS.flatMap(([termo, texto, link]) => [["h2", termo], ["p", texto], ["p", link]])];
