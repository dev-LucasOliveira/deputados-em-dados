// "Política de privacidade": o texto, igual na tela e para os robôs. Cada frase descreve o que o código faz hoje:
// mudou o que o site guarda ou carrega de fora (anúncios, por exemplo), mudar aqui e a data.
import { INSTAGRAM } from "./contato-regras.js";

export const TITULO_PRIVACIDADE = "Política de privacidade";
export const ABERTURA_PRIVACIDADE = "O República Transparente não pede cadastro, não usa cookies e não vende dados. Veja o que fica guardado no seu aparelho e o que outros serviços recebem.";
export const DATA_PRIVACIDADE = "2027-01-02";

export const blocosPrivacidade = () => [
  ["p", ABERTURA_PRIVACIDADE],
  ["h2", "O que o site não faz"],
  ["ul",
    "Não pede nome, e-mail, telefone nem senha. Não existe cadastro.",
    "Não usa cookies.",
    "Não vende nem repassa dados de quem visita.",
    "Não acompanha você em outros sites."],
  ["h2", "O que fica guardado no seu aparelho"],
  ["p", "Algumas escolhas ficam guardadas só no seu navegador, para o site lembrar delas na próxima visita. Elas não saem do seu aparelho."],
  ["ul",
    "Os políticos que você segue.",
    "O deputado que você escolheu em Pautas para ver os votos.",
    "Seu melhor resultado em cada jogo.",
    "Quem você separou para comparar, só até fechar a aba."],
  ["p", "Para apagar tudo, limpe os dados do site nas configurações do navegador."],
  ["h2", "O que outros serviços recebem"],
  ["p", "Como em qualquer site, abrir uma página mostra ao servidor o endereço de internet do seu aparelho (o IP) e o tipo de navegador. No República Transparente, isso acontece com estes serviços:"],
  ["ul",
    "Vercel, que hospeda o site e conta as visitas sem cookies. A contagem mostra quantas vezes cada página foi aberta, de que país e em que tipo de aparelho, sem dizer quem é a pessoa.",
    "Google Fonts, que entrega a letra usada no site.",
    "Câmara dos Deputados e Senado Federal, porque algumas páginas buscam pautas, votações e fotos direto nos serviços públicos das duas Casas."],
  ["p", "Cada um tem regras próprias: ", { texto: "privacidade da Vercel", href: "https://vercel.com/legal/privacy-policy" }, " e ", { texto: "privacidade do Google", href: "https://policies.google.com/privacy" }, "."],
  ["h2", "Anúncios"],
  ["p", "Hoje o site não tem anúncios. Se passar a ter, esta página vai dizer antes quais dados o serviço de anúncios usa e como recusar."],
  ["h2", "Dados dos políticos"],
  ["p", "O site mostra dados públicos de quem ocupa ou disputou cargo eletivo, publicados por órgãos oficiais: votos, presença, gastos, campanha e bens declarados. CPF não aparece no site. Telefone e e-mail são os do gabinete, divulgados pela própria Casa."],
  ["p", "Achou um dado errado? ", { texto: "Veja como avisar", href: "/correcoes" }, "."],
  ["h2", "Links para outros sites"],
  ["p", "Os links para fontes oficiais e redes sociais levam a sites que têm regras próprias de privacidade."],
  ["h2", "Seus direitos e contato"],
  ["p", "A Lei Geral de Proteção de Dados garante a você saber o que é feito com os seus dados e pedir a correção ou a exclusão deles. Como o site não guarda dados de quem visita, não há o que apagar do nosso lado."],
  ["p", "O responsável pelo site é Lucas Oliveira. Dúvidas e pedidos vão pelo direct do Instagram, ", INSTAGRAM, "."],
  ["h2", "Mudanças nesta página"],
  ["p", "Atualizada em 2 de janeiro de 2027. Quando algo mudar no site, o texto e a data mudam junto."],
];
