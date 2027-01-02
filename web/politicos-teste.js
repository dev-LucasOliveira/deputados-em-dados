// Políticos conhecidos no teste "O que você pensa". Lista separada das figuras históricas.
// Posição estimada pelo site a partir do que é público: partido, votos, atos e declarações (fichas em FONTES-NOVOS-A.md e FONTES-NOVOS-B.md).
// Um ponto por pessoa: quem mudou ao longo do tempo fica com a média dos períodos. Não entra em nenhum número nem ranking.
// econ: economia, -100 esquerda a 100 direita. cost: costumes, -100 progressista a 100 conservador.
// base (confiança do eixo mais fraco): "firme" (três fontes, ou duas com votos e atos), "declaracao" (duas sem votos e atos), "estimativa" (uma).
// Sem posição em um dos eixos, o nome fica fora (Tancredo Neves e Roberto Campos).
import { proximidade } from "./pensa-conta.js";

const p = (nome, quem, econ, cost, base = "firme") => ({ nome, quem, econ, cost, base });

const LISTA = [
  // Presidentes
  p("Fernando Collor", "presidente de 1990 a 1992", 40, 17, "estimativa"),
  p("Itamar Franco", "presidente de 1992 a 1994", -17, 0, "estimativa"),
  p("Fernando Henrique Cardoso", "presidente de 1995 a 2002", 42, -50, "estimativa"),
  p("Lula", "presidente de 2003 a 2010 e desde 2023", -40, -53),
  p("Dilma Rousseff", "presidente de 2011 a 2016", -28, -32),
  p("Michel Temer", "presidente de 2016 a 2018", 37, 14),
  p("Jair Bolsonaro", "presidente de 2019 a 2022", 65, 81),
  // No Congresso
  p("Nikolas Ferreira", "deputado federal", 63, 79),
  p("Erika Hilton", "deputada federal", -78, -42, "estimativa"),
  p("Tabata Amaral", "deputada federal", -9, -57),
  p("Kim Kataguiri", "deputado federal", 83, 62),
  p("Guilherme Boulos", "deputado federal", -79, -33, "estimativa"),
  p("Aécio Neves", "deputado federal, ex-governador de Minas Gerais", 37, 3),
  p("Flávio Bolsonaro", "senador", 63, 68),
  p("José Serra", "ex-senador e ex-governador de São Paulo", -11, -22),
  p("Simone Tebet", "ex-senadora e ex-ministra", 31, -16),
  // Governo e candidaturas
  p("Fernando Haddad", "ex-prefeito de São Paulo e ex-ministro", -50, -67),
  p("Geraldo Alckmin", "ex-governador de São Paulo e vice-presidente", -5, -12),
  p("Ciro Gomes", "ex-governador do Ceará, candidato a presidente", -31, -31),
  p("Marina Silva", "ex-senadora e ex-ministra, candidata a presidente", -23, -29, "estimativa"),
  p("Ronaldo Caiado", "ex-senador e governador de Goiás", 60, 21),
  p("Romeu Zema", "governador de Minas Gerais", 78, 72),
  p("Renan Santos", "candidato a presidente em 2026", 45, 20, "estimativa"),
  p("Augusto Cury", "candidato a presidente em 2026", 8, 13, "estimativa"),
  // Outros nomes de hoje
  p("Tarcísio de Freitas", "governador de São Paulo", 63, 60),
  p("Sergio Moro", "senador, ex-juiz e ex-ministro da Justiça", 60, 59),
  p("Michelle Bolsonaro", "ex-primeira-dama, eleita senadora em 2026", 84, 42, "estimativa"),
  p("Pablo Marçal", "empresário, candidato a prefeito de São Paulo em 2024", 52, 25, "estimativa"),
  p("Eduardo Leite", "governador do Rio Grande do Sul", 30, -16, "estimativa"),
  p("João Amoêdo", "fundador do Novo, candidato a presidente em 2018", 59, 45),
  p("Damares Alves", "senadora, ex-ministra", 39, 70),
  p("Eduardo Suplicy", "deputado estadual, ex-senador por São Paulo", -69, -63, "estimativa"),
  p("Cabo Daciolo", "ex-deputado federal, candidato a presidente em 2018", -16, 42, "estimativa"),
  // De antes de 1990 e outros
  p("Getúlio Vargas", "presidente de 1930 a 1945 e de 1951 a 1954", -68, 64, "estimativa"),
  p("Jânio Quadros", "presidente em 1961", 0, 70, "estimativa"),
  p("João Goulart", "presidente de 1961 a 1964", -61, -33, "estimativa"),
  p("José Sarney", "presidente de 1985 a 1990", 9, 10, "estimativa"),
  p("Enéas Carneiro", "candidato a presidente em 1989, 1994 e 1998, deputado de 2003 a 2007", -50, 62, "estimativa"),
  p("Leonel Brizola", "governador do Rio Grande do Sul e do Rio de Janeiro", -68, -50, "estimativa"),
  p("Ulysses Guimarães", "presidente da Câmara e da Constituinte de 1987 e 1988", -27, -17, "estimativa"),
  p("Carlos Lacerda", "governador da Guanabara de 1960 a 1965", 30, 50, "estimativa"),
  p("Luís Carlos Prestes", "senador de 1946 a 1948, líder do Partido Comunista", -62, -17, "estimativa"),
  p("Darcy Ribeiro", "ministro, vice-governador do Rio de Janeiro e senador", -60, -38, "estimativa"),
  p("Paulo Maluf", "governador de São Paulo de 1979 a 1982, prefeito e deputado", 60, 25, "estimativa"),
  p("Mário Covas", "governador de São Paulo de 1995 a 2001", -15, -60, "estimativa"),
];

// Fotos por nome, só com licença conferida. O arquivo fica em web/fotos-politicos/{slug}.jpg; sem entrada, aparecem as iniciais.
// "Nome": { foto: "/fotos-politicos/slug.jpg", creditoFoto: { autor: "", licenca: "", origem: "https://..." } }
const FOTOS = {
  "Aécio Neves": { foto: "/fotos-politicos/aecio-neves.jpg", creditoFoto: { autor: "Senado Federal", licenca: "foto oficial", origem: "https://legis.senado.leg.br/senadores/fotos-oficiais/391" } },
  "Augusto Cury": { foto: "/fotos-politicos/augusto-cury.jpg", creditoFoto: { autor: "Lima Andruška", licenca: "CC BY-SA 2.0", origem: "https://commons.wikimedia.org/wiki/File:Augusto_Cury.jpg" } },
  "Ciro Gomes": { foto: "/fotos-politicos/ciro-gomes.jpg", creditoFoto: { autor: "Roosewelt Pinheiro / Agência Brasil", licenca: "CC BY 3.0 br", origem: "https://commons.wikimedia.org/wiki/File:Ciro_Gomes_em_29-07-2010_(Ag%C3%AAncia_Brasil)_(2)_(cropped_3x4).jpg" } },
  "Dilma Rousseff": { foto: "/fotos-politicos/dilma-rousseff.jpg", creditoFoto: { autor: "Roberto Stuckert Filho / Presidência da República", licenca: "CC BY 3.0 br", origem: "https://commons.wikimedia.org/wiki/File:Dilma_Rousseff_-_foto_oficial_2011-01-09_(cropped).jpg" } },
  "Erika Hilton": { foto: "/fotos-politicos/erika-hilton.jpg", creditoFoto: { autor: "Câmara dos Deputados", licenca: "foto oficial", origem: "https://www.camara.leg.br/internet/deputado/bandep/220645.jpg" } },
  "Fernando Collor": { foto: "/fotos-politicos/fernando-collor.jpg", creditoFoto: { autor: "Ubirajara Dettimar / Presidência da República", licenca: "CC BY-SA 2.0", origem: "https://commons.wikimedia.org/wiki/File:Foto_oficial_do_presidente_Fernando_Collor_de_Melo._(38405801411)_(cropped).jpg" } },
  "Fernando Haddad": { foto: "/fotos-politicos/fernando-haddad.jpg", creditoFoto: { autor: "Vice-Presidência da República", licenca: "CC BY 2.0", origem: "https://commons.wikimedia.org/wiki/File:2025-01-16_San%C3%A7%C3%A3o_do_Projeto_de_Lei_Complementar_n%C2%BA_68_2024_de_regulamenta%C3%A7%C3%A3o_da_reforma_tribut%C3%A1ria_(54270457428)_(cropped).jpg" } },
  "Fernando Henrique Cardoso": { foto: "/fotos-politicos/fernando-henrique-cardoso.jpg", creditoFoto: { autor: "Agência Brasil", licenca: "CC BY 3.0 br", origem: "https://commons.wikimedia.org/wiki/File:Fernando_Henrique_Cardoso_(1999).jpg" } },
  "Flávio Bolsonaro": { foto: "/fotos-politicos/flavio-bolsonaro.jpg", creditoFoto: { autor: "Senado Federal", licenca: "foto oficial", origem: "https://legis.senado.leg.br/senadores/fotos-oficiais/5894" } },
  "Geraldo Alckmin": { foto: "/fotos-politicos/geraldo-alckmin.jpg", creditoFoto: { autor: "Lula Oficial", licenca: "CC BY-SA 4.0", origem: "https://commons.wikimedia.org/wiki/File:25.07.2022_-_FOTOS_OFICIAIS_-_VAMOS_JUNTOS_PELO_BRASIL_-_LULA_E_ALCKMIN_-_52240549662_(cropped).jpg" } },
  "Guilherme Boulos": { foto: "/fotos-politicos/guilherme-boulos.jpg", creditoFoto: { autor: "Câmara dos Deputados", licenca: "foto oficial", origem: "https://www.camara.leg.br/internet/deputado/bandep/220639.jpg" } },
  "Itamar Franco": { foto: "/fotos-politicos/itamar-franco.jpg", creditoFoto: { autor: "Radiobrás", licenca: "CC BY 3.0 br", origem: "https://commons.wikimedia.org/wiki/File:Itamar_Franco_(cropped).jpg" } },
  "Jair Bolsonaro": { foto: "/fotos-politicos/jair-bolsonaro.jpg", creditoFoto: { autor: "Isac Nóbrega / PR", licenca: "CC BY 2.0", origem: "https://commons.wikimedia.org/wiki/File:Jair_Bolsonaro_2019_Portrait_(3x4_cropped).jpg" } },
  "José Serra": { foto: "/fotos-politicos/jose-serra.jpg", creditoFoto: { autor: "Senado Federal", licenca: "foto oficial", origem: "https://legis.senado.leg.br/senadores/fotos-oficiais/90" } },
  "Kim Kataguiri": { foto: "/fotos-politicos/kim-kataguiri.jpg", creditoFoto: { autor: "Câmara dos Deputados", licenca: "CC BY 3.0", origem: "https://commons.wikimedia.org/wiki/File:Deputado_Federal_Kim_Kataguiri.jpg" } },
  "Lula": { foto: "/fotos-politicos/lula.jpg", creditoFoto: { autor: "Ricardo Stuckert / PR", licenca: "CC BY 2.0", origem: "https://commons.wikimedia.org/wiki/File:Foto_oficial_de_Luiz_In%C3%A1cio_Lula_da_Silva_(ombros).jpg" } },
  "Marina Silva": { foto: "/fotos-politicos/marina-silva.jpg", creditoFoto: { autor: "Câmara dos Deputados", licenca: "foto oficial", origem: "https://www.camara.leg.br/internet/deputado/bandep/220637.jpg" } },
  "Michel Temer": { foto: "/fotos-politicos/michel-temer.jpg", creditoFoto: { autor: "Beto Barata / PR", licenca: "CC BY 2.0", origem: "https://commons.wikimedia.org/wiki/File:Michel_Temer_(foto_oficial).jpg" } },
  "Nikolas Ferreira": { foto: "/fotos-politicos/nikolas-ferreira.jpg", creditoFoto: { autor: "Câmara dos Deputados", licenca: "foto oficial", origem: "https://www.camara.leg.br/internet/deputado/bandep/209787.jpg" } },
  "Renan Santos": { foto: "/fotos-politicos/renan-santos.jpg", creditoFoto: { autor: "Romerito Pontes", licenca: "CC BY 4.0", origem: "https://commons.wikimedia.org/wiki/File:Renan_Santos.jpg" } },
  "Romeu Zema": { foto: "/fotos-politicos/romeu-zema.jpg", creditoFoto: { autor: "Governo do Estado de São Paulo", licenca: "CC BY 4.0", origem: "https://commons.wikimedia.org/wiki/File:Romeu_Zema_2025_(cropped).jpg" } },
  "Ronaldo Caiado": { foto: "/fotos-politicos/ronaldo-caiado.jpg", creditoFoto: { autor: "Bianca Kida", licenca: "CC BY 2.0", origem: "https://commons.wikimedia.org/wiki/File:Foto_oficial_do_governador_de_Goi%C3%A1s,_Ronaldo_Caiado_em_2023_(ombros).jpg" } },
  "Simone Tebet": { foto: "/fotos-politicos/simone-tebet.jpg", creditoFoto: { autor: "Senado Federal", licenca: "foto oficial", origem: "https://legis.senado.leg.br/senadores/fotos-oficiais/5527" } },
  "Tabata Amaral": { foto: "/fotos-politicos/tabata-amaral.jpg", creditoFoto: { autor: "Câmara dos Deputados", licenca: "foto oficial", origem: "https://www.camara.leg.br/internet/deputado/bandep/204534.jpg" } },
};

export const POLITICOS = LISTA.map((q) => ({ ...q, ...FOTOS[q.nome] }));

export const BASES = {
  firme: "por três fontes, ou duas com votos e atos",
  declaracao: "por duas fontes, sem votos e atos",
  estimativa: "parte por uma fonte só",
};

/** Os `n` mais próximos, com a proximidade em %. `pesos`: [economia, costumes]. */
export function politicosProximos(econ, cost, n = 3, pesos = [1, 1]) {
  // Empate fica com quem vem antes na lista (a ordenação é estável).
  return POLITICOS.map((q) => ({ q, ...proximidade({ econ, cost }, q, pesos) })).sort((a, b) => a.distancia - b.distancia).slice(0, n)
    .map(({ q, pct }) => ({ ...q, pct }));
}
