// Página "Dados para a sua IA" (#/dados-abertos): os textos, para a tela e para os robôs, e a lista de arquivos.
// Quem escreve os arquivos, a cada publicação, é dados-em-texto.mjs. Sem nada de tela.
export const TITULO_DADOS = "Dados para a sua IA";
export const ABERTURA_DADOS = "Baixe os números do site em texto e pergunte o que quiser ao ChatGPT, ao Claude ou a outra IA.";
export const AVISO_DADOS = "A IA pode errar. Peça a fonte e confira o número no site antes de passar adiante.";
export const PASTA_DADOS = "dados";
/** Um arquivo por assunto: deputado não se mistura com senador. */
export const ARQUIVOS_DADOS = {
  deputados: ["Deputados federais", "Partido, estado, votos, projetos, leis e gasto com a cota de cada um."],
  senadores: ["Senadores", "Partido, estado, votos, projetos, leis e gasto com a cota de cada um."],
  "votacoes-camara": ["Votações da Câmara", "O que foi votado, o resultado e o que o governo pediu."],
  "votacoes-senado": ["Votações do Senado", "O que foi votado, o placar e o que o governo pediu."],
  executivo: ["Presidentes e governadores", "Quem venceu cada eleição desde 1994, com os votos."],
  "linha-do-tempo": ["O país ano a ano", "Produção, renda, pobreza, preços, juros e contas do governo desde 1995, com o governo de cada ano."],
  pais: ["Saúde, escola e saneamento por ano", "Homicídios, mortes de bebês, escola, água, esgoto, desemprego e desmatamento."],
  renovacao: ["Quem chega e quem sai do Congresso", "Os eleitos, os que ficam e os que saem."],
  trocas: ["Quem mudou de partido", "De onde saiu, para onde foi e em que data."],
};
export const PERGUNTAS_DADOS = [
  "Quem são os deputados do meu estado e como cada um vota?",
  "O que o Senado aprovou no último ano?",
  "Como a pobreza e a renda mudaram em cada governo?",
  "Quantos deputados mudaram de partido, e para onde foram?",
];
/** O pedido pronto para colar na IA junto com o arquivo. */
export const PEDIDO_DADOS = "Responda só com os números do arquivo que vou enviar. Se a resposta não estiver nele, diga que não está. Explique em palavras simples e não dê opinião sobre os políticos.";
