// "Como ver como meu deputado votou" (#/como-meu-deputado-votou): os textos, iguais na tela e para os robôs. Sem nada de tela.
export const TITULO_VOTOU = "Como ver como meu deputado votou";
// O que vai no título da aba, do buscador e da prévia; o h1 e a imagem seguem com TITULO_VOTOU.
export const TITULO_BUSCA_VOTOU = "Como saber como meu deputado votou: passo a passo";
export const ABERTURA_VOTOU = "Procure o deputado pelo nome ou pelo CEP, abra o perfil dele e veja a parte “Como votou”.";
export const PASSOS_VOTOU = [
  { texto: "Se você não sabe quem é o seu deputado, digite o CEP e veja os deputados do seu estado.", rota: "/quem-me-representa", botao: "Quem me representa" },
  { texto: "Se já sabe o nome, procure na lista de deputados federais e abra o perfil.", rota: "/politicos?cargo=deputado", botao: "Procurar pelo nome" },
  { texto: "No perfil, a parte “Como votou nas últimas propostas?” mostra as mais recentes. O botão “Ver todos os votos” abre a lista do mandato, com busca por assunto ou número, filtro por voto (Sim, Não ou Outros) e, para deputados, filtro por ano." },
  { texto: "Para partir de um assunto, abra as Pautas. Quando a votação registrou o nome de cada um, a proposta mostra “Como cada deputado votou”.", rota: "/pautas", botao: "Ver as Pautas" },
  { texto: "Para comparar com a sua opinião, faça o teste de afinidade: você responde sobre votações e vê quais deputados votaram mais parecido.", rota: "/afinidade", botao: "Teste de afinidade" },
];
export const TITULO_VOTOS = "O que quer dizer cada voto";
export const VOTOS = [
  ["Sim", "a favor do que estava sendo votado."],
  ["Não", "contra o que estava sendo votado."],
  ["Abstenção", "participou da votação sem escolher Sim nem Não."],
  ["Obstrução", "não votou Sim nem Não para tentar adiar ou travar a votação."],
  ["Presidia a sessão", "estava comandando a sessão e, em regra, quem preside não vota."],
];
export const AVISO_VOTOS = "Leia o que estava em votação: ela pode ser sobre o projeto inteiro, sobre um trecho ou sobre um pedido de adiamento.";
export const TITULO_LIMITES = "Quando não dá para saber";
export const LIMITES = [
  "Só dá para ver o voto quando a votação registra o nome de cada um. Na votação simbólica não há registro individual.",
  "Na votação secreta do Senado, o registro mostra só quem votou, não o voto.",
  "A lista do perfil traz votações sobre projetos com voto registrado. Votações internas ficam de fora.",
];
export const TITULO_ALCANCE = "Deputado estadual e vereador";
export const ALCANCE = "Os votos que o site mostra são de deputados federais e senadores, desde 1991. Para deputado estadual e vereador, o site não mostra como cada um votou.";
export const FONTE_VOTOU = "Fonte: dados abertos da Câmara dos Deputados e do Senado Federal. No perfil do deputado, o link “Conferir na página da Câmara” leva ao site oficial.";
