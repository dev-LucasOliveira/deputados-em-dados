// "Sobre": o que é o site, quem faz e como falar com a gente. O texto é igual na tela e para os robôs.
import { INSTAGRAM } from "./contato-regras.js";

export const TITULO_SOBRE = "Sobre o República Transparente";
export const ABERTURA_SOBRE = "Site que mostra o que os políticos fazem no cargo, com dados oficiais e linguagem simples. Veja quem faz e como falar com a gente.";

export const blocosSobre = () => [
  ["p", ABERTURA_SOBRE],
  ["h2", "O que é"],
  ["p", "O República Transparente junta num lugar só o que os órgãos oficiais publicam sobre quem ocupa cargo eletivo: como votou, quanto gastou, quantas vezes faltou, que leis propôs, de onde veio o dinheiro da campanha e o que declarou de bens."],
  ["p", "Deputados federais e senadores são acompanhados voto a voto. Presidentes, governadores, prefeitos, deputados estaduais e vereadores entram com o resultado das eleições e, onde há dados, com o que fizeram no cargo."],
  ["h2", "Sem opinião"],
  ["p", "O site não dá nota, não diz quem é bom ou ruim e não recomenda voto. Os números são fatos com contexto: cada um vem com a explicação do que mede e do que deixa de fora. A conclusão é sua."],
  ["h2", "De onde vêm os dados"],
  ["p", "Tudo vem de fontes oficiais e abertas, como a Câmara dos Deputados, o Senado Federal, o Tribunal Superior Eleitoral, o Portal da Transparência e o Tesouro Nacional. A lista completa e cada conta estão em ", { texto: "De onde vêm os números", href: "/metodologia" }, "."],
  ["h2", "Quem faz"],
  ["p", "O site é feito por ", { texto: "Lucas Oliveira", href: "https://lucascoliveira.com" }, ", desenvolvedor de software, como projeto independente. Não tem ligação com partido, político ou governo."],
  ["p", "O código é aberto, com licença MIT. Qualquer pessoa pode ver como cada número é calculado, conferir e reaproveitar: ", { texto: "código no GitHub", href: "https://github.com/dev-LucasOliveira/republica-transparente" }, "."],
  ["h2", "Fale com a gente"],
  ["p", "O contato é pelo direct do Instagram, ", INSTAGRAM, ". Dúvidas, sugestões e pedidos de imprensa podem ir por lá."],
  ["h2", "Achou um erro?"],
  ["p", "Dado errado tem um caminho próprio, em que todo mundo vê o que já foi corrigido: ", { texto: "Correções e avisos de erro", href: "/correcoes" }, "."],
  ["h2", "Mais sobre o site"],
  ["ul",
    { texto: "Perguntas frequentes", href: "/perguntas-frequentes" },
    { texto: "Glossário da política em palavras simples", href: "/glossario" },
    { texto: "Dados para a sua IA", href: "/dados-abertos" },
    { texto: "Política de privacidade", href: "/privacidade" }],
];
