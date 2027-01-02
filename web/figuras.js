// Figuras históricas do teste "O que você pensa". Escolha e leitura do site, sem dado oficial:
// não entram em nenhum número (fichas em FONTES-NOVOS-C.md). Mesmos eixos da bússola, de -100 a 100:
// econ é economia (esquerda a direita) e cost é costumes (progressista a conservador). A lista não segue a regra de só ter quem morreu há
// 30 anos ou mais: Friedman, Reagan, Thatcher e Mandela são exceções.
// `estado` (opcional) é o eixo Liberdade e regra: -100 rejeita o Estado, 100 quer regra e controle.
import { proximidade } from "./pensa-conta.js";

const f = (nome, epoca, quem, econ, cost, porque, estado) => ({ nome, epoca, quem, econ, cost, porque, ...(estado != null && { estado }) });

const LISTA = [
  f("Marco Aurélio", "121 a 180", "imperador romano e filósofo estoico", -10, 29, "Nas Meditações, pôs o dever, a disciplina e o bem comum acima do desejo pessoal."),
  f("Immanuel Kant", "1724 a 1804", "filósofo alemão do Iluminismo", 17, 14, "Defendeu a república com separação de poderes e o debate público livre, mas negou o direito de revolução."),
  f("Juscelino Kubitschek", "1902 a 1976", "médico e presidente do Brasil", -25, -8, "No Plano de Metas, somou investimento do Estado e capital estrangeiro, dentro da Constituição."),
  f("Abraham Lincoln", "1809 a 1865", "presidente dos Estados Unidos", -17, 7, "Assinou a Proclamação de Emancipação e apoiou ferrovias com ajuda federal e tarifas sobre importados."),
  f("George Washington", "1732 a 1799", "primeiro presidente dos Estados Unidos", 8, 36, "Deixou o poder após dois mandatos e, na despedida, chamou a religião e a moral de apoios da política."),
  f("Karl Marx", "1818 a 1883", "filósofo e economista alemão", -92, -71, "Defendeu o fim da propriedade privada dos meios de produção e criticou o papel da religião."),
  f("Rosa Luxemburgo", "1871 a 1919", "economista e militante socialista polonesa", -75, -79, "Defendeu a revolução socialista e a greve de massas, com liberdade para quem pensa diferente."),
  f("Simone de Beauvoir", "1908 a 1986", "filósofa e escritora francesa", -40, -79, "Criticou os papéis impostos às mulheres, lutou pela legalização do aborto e apoiou causas socialistas."),
  f("Florestan Fernandes", "1920 a 1995", "sociólogo brasileiro e deputado constituinte", -75, -57, "Defendeu a escola pública e o socialismo e contestou a ideia de que havia democracia racial no Brasil."),
  f("Franklin Roosevelt", "1882 a 1945", "presidente dos Estados Unidos", -58, -14, "No New Deal, criou a previdência social, obras públicas e regras mais duras para os bancos."),
  f("Platão", "cerca de 428 a 348 a.C.", "filósofo grego da Antiguidade", -75, 71, "Em A República, negou propriedade aos guardiões e propôs censurar poemas e músicas em nome da virtude."),
  f("Thomas More", "1478 a 1535", "jurista e pensador inglês, católico", -75, 71, "Em Utopia, imaginou uma sociedade sem propriedade privada; na vida, defendeu a Igreja contra a Reforma."),
  f("Leão XIII", "1810 a 1903", "papa da Igreja Católica", -17, 57, "Na encíclica Rerum Novarum, defendeu salário justo e associações de trabalhadores, junto da moral católica."),
  f("G. K. Chesterton", "1874 a 1936", "escritor e ensaísta inglês, católico", -25, 57, "Defendeu a propriedade dividida entre as famílias, contra os grandes monopólios, e a tradição cristã."),
  f("Alberto Pasqualini", "1901 a 1960", "senador gaúcho e teórico do trabalhismo", -58, 20, "Propôs um trabalhismo de inspiração cristã, com o Estado reduzindo desigualdades sem abolir a propriedade."),
  f("Edmund Burke", "1729 a 1797", "filósofo e parlamentar irlandês", 75, 50, "Defendeu a tradição, a propriedade e as mudanças graduais contra a ruptura da Revolução Francesa."),
  f("Visconde de Cairu", "1756 a 1835", "economista e senador do Império", 42, 64, "Difundiu Adam Smith no Brasil e apoiou a abertura dos portos, ao lado da monarquia e da Igreja."),
  f("Winston Churchill", "1874 a 1965", "primeiro-ministro do Reino Unido", 17, 43, "Líder conservador, defendeu a monarquia e o império britânico e criticou o controle estatal da economia."),
  f("Alexis de Tocqueville", "1805 a 1859", "pensador e deputado francês", 50, 14, "Em A Democracia na América, viu na religião, nos costumes e nas associações freios ao poder central."),
  f("Alexander Hamilton", "cerca de 1755 a 1804", "um dos fundadores dos Estados Unidos", 8, 29, "Defendeu governo central e Executivo fortes, banco nacional e apoio à indústria."),
  f("John Stuart Mill", "1806 a 1873", "filósofo e economista inglês", 8, -57, "Defendeu o mercado, a liberdade de opinião e de modo de vida e o voto das mulheres."),
  f("Thomas Jefferson", "1743 a 1826", "um dos fundadores dos Estados Unidos", 42, -43, "Redigiu a Declaração de Independência e defendeu separar Igreja e Estado e um governo central pequeno."),
  f("Frédéric Bastiat", "1801 a 1850", "economista e deputado francês", 92, -43, "Defendeu o livre comércio e a liberdade de associação e criticou privilégios criados por lei."),
  f("Rui Barbosa", "1849 a 1923", "jurista e senador brasileiro", -17, -57, "Defendeu a iniciativa privada, o Estado laico e o habeas corpus contra abusos do governo."),
  f("Adam Smith", "1723 a 1790", "filósofo e economista escocês", 33, 0, "Defendeu o livre comércio, com o Estado cuidando de justiça, defesa, educação básica e obras públicas."),

  // Anarquismo de esquerda e libertários: não viram rótulo
  f("Mikhail Bakunin", "1814 a 1876", "militante e pensador anarquista russo", -58, -79, "Em Estatismo e Anarquia (1873), rejeitou o Estado, inclusive um Estado socialista.", -100),
  f("Piotr Kropotkin", "1842 a 1921", "geógrafo e pensador anarquista russo", -83, -86, "Em A Conquista do Pão (1892), propôs comunas livres, com os bens em comum e sem governo.", -90),
  f("Emma Goldman", "1869 a 1940", "escritora e militante anarquista", -67, -100, "Em Anarquismo e Outros Ensaios (1910), criticou o Estado e a Igreja e defendeu a liberdade das mulheres.", -100),
  f("Murray Rothbard", "1926 a 1995", "economista norte-americano, anarcocapitalista", 100, -14, "Em Por uma Nova Liberdade (1973), propôs uma sociedade de mercado sem Estado.", -100),
  f("Ludwig von Mises", "1881 a 1973", "economista austríaco", 100, -21, "Em Liberalismo (1927), defendeu a propriedade privada, o livre comércio e um Estado limitado.", -70),
  f("Friedrich Hayek", "1899 a 1992", "economista e filósofo austríaco", 83, 14, "Em O Caminho da Servidão (1944), alertou que planejar toda a economia ameaça a liberdade.", -50),
  // Incluídos depois
  f("Maquiavel", "1469 a 1527", "pensador político", 17, 14, "Em O Príncipe e nos Discursos, tratou a religião como alicerce do Estado e defendeu o debate público."),
  f("Aristóteles", "384 a 322 a.C.", "filósofo grego", -25, 71, "Na Política, defendeu a propriedade privada com uso comum, a classe média forte e a educação pública."),
  f("Thomas Hobbes", "1588 a 1679", "filósofo inglês", -17, 36, "Em Leviatã, deu ao soberano a palavra final sobre propriedade, comércio, igreja e ensino em troca de paz."),
  f("John Locke", "1632 a 1704", "filósofo inglês", 58, -14, "No Segundo Tratado, disse que o governo existe para proteger a propriedade e pode ser deposto."),
  f("Jean-Jacques Rousseau", "1712 a 1778", "filósofo nascido em Genebra", -58, 21, "Defendeu a soberania popular e a igualdade entre cidadãos, com religião civil e censura dos costumes."),
  f("Montesquieu", "1689 a 1755", "filósofo e jurista francês", 50, -21, "Em O Espírito das Leis, defendeu um poder que freia outro, penas brandas e tolerância religiosa."),
  f("John Maynard Keynes", "1883 a 1946", "economista inglês", -25, -33, "Defendeu obra pública e déficit na recessão, mantendo a iniciativa privada."),
  f("Milton Friedman", "1912 a 2006", "economista norte-americano", 83, -25, "Em Capitalismo e Liberdade (1962), defendeu o livre comércio e um governo menor."),
  f("Ayn Rand", "1905 a 1982", "escritora e filósofa", 92, -50, "Defendeu um Estado só para polícia, justiça e defesa, e rejeitou tradição e religião como base da política."),
  f("Margaret Thatcher", "1925 a 2013", "primeira-ministra do Reino Unido", 67, 64, "Privatizou estatais, mudou as leis sindicais e votou pela volta da pena de morte."),
  f("Ronald Reagan", "1911 a 2004", "presidente dos Estados Unidos", 58, 64, "Cortou impostos, endureceu a guerra às drogas e propôs permitir oração nas escolas."),
  f("Mahatma Gandhi", "1869 a 1948", "líder da independência da Índia", -33, 21, "Defendeu a economia de aldeia, a não violência e a vida tradicional."),
  f("Nelson Mandela", "1918 a 2013", "presidente da África do Sul", -25, -79, "Liderou o fim do apartheid e governou com leis trabalhistas novas e abertura comercial."),
  f("Martin Luther King", "1929 a 1968", "pastor e líder dos direitos civis", -50, -43, "Liderou a luta pelos direitos civis e, no fim da vida, propôs uma renda anual garantida."),
  f("Che Guevara", "1928 a 1967", "guerrilheiro e ministro de Cuba", -92, 0, "Defendeu a economia planejada e apoiou o fechamento da imprensa de oposição."),
  f("Lênin", "1870 a 1924", "líder da Revolução Russa", -83, -36, "Estatizou bancos e a grande indústria, separou Igreja e Estado e proibiu os outros partidos."),
  f("Dom Pedro II", "1825 a 1891", "imperador do Brasil", 25, -14, "Pressionou pelo fim gradual da escravidão, defendeu a liberdade de imprensa e manteve a monarquia."),
  f("Joaquim Nabuco", "1849 a 1910", "abolicionista e diplomata", -8, -29, "Fez campanha pela abolição sem indenização aos donos e seguiu monarquista."),
  f("Tiradentes", "1746 a 1792", "líder da Inconfidência Mineira", 33, -7, "Participou da conspiração de 1789 contra a cobrança de impostos e o domínio de Portugal."),
];

// Fotos por nome, só com licença conferida. O arquivo fica em web/fotos-figuras/{slug}.jpg; sem entrada, aparecem as iniciais.
// "Nome": { foto: "/fotos-figuras/slug.jpg", creditoFoto: { autor: "", licenca: "", origem: "https://..." } }
const FOTOS = {
  "Marco Aurélio": { foto: "/fotos-figuras/marco-aurelio.jpg", creditoFoto: { autor: "Daniel Martin", licenca: "CC BY-SA 4.0", origem: "https://commons.wikimedia.org/wiki/File:MSR-ra-61-b-1-DM.jpg" } },
  "Immanuel Kant": { foto: "/fotos-figuras/immanuel-kant.jpg", creditoFoto: { autor: "Johann Gottlieb Becker (1720-1782)", licenca: "domínio público", origem: "https://commons.wikimedia.org/wiki/File:Immanuel_Kant_-_Gemaelde_1.jpg" } },
  "Juscelino Kubitschek": { foto: "/fotos-figuras/juscelino-kubitschek.jpg", creditoFoto: { autor: "Governo do Brasil", licenca: "domínio público", origem: "https://commons.wikimedia.org/wiki/File:Juscelino_Kubitschek_in_1956.jpg" } },
  "Abraham Lincoln": { foto: "/fotos-figuras/abraham-lincoln.jpg", creditoFoto: { autor: "Alexander Gardner", licenca: "domínio público", origem: "https://commons.wikimedia.org/wiki/File:Abraham_Lincoln_O-77_matte_collodion_print.jpg" } },
  "George Washington": { foto: "/fotos-figuras/george-washington.jpg", creditoFoto: { autor: "Gilbert Stuart", licenca: "domínio público", origem: "https://commons.wikimedia.org/wiki/File:Gilbert_Stuart_Williamstown_Portrait_of_George_Washington.jpg" } },
  "Karl Marx": { foto: "/fotos-figuras/karl-marx.jpg", creditoFoto: { autor: "John Jabez Edwin Mayall", licenca: "domínio público", origem: "https://commons.wikimedia.org/wiki/File:Karl_Marx_by_John_Jabez_Edwin_Mayall_1875_-_Restored.png" } },
  "Rosa Luxemburgo": { foto: "/fotos-figuras/rosa-luxemburgo.jpg", creditoFoto: { autor: "autor desconhecido", licenca: "domínio público", origem: "https://commons.wikimedia.org/wiki/File:Rosa_Luxemburg_(cropped).jpg" } },
  "Simone de Beauvoir": { foto: "/fotos-figuras/simone-de-beauvoir.jpg", creditoFoto: { autor: "Moshe Milner", licenca: "CC BY-SA 3.0", origem: "https://commons.wikimedia.org/wiki/File:Simone_De_Beauvoir_(cropped).jpg" } },
  "Florestan Fernandes": { foto: "/fotos-figuras/florestan-fernandes.jpg", creditoFoto: { autor: "Biblioteca Digital Curt Nimuendajú", licenca: "CC BY 3.0", origem: "https://commons.wikimedia.org/wiki/File:Florestan_Fernandes_(cropped).jpg" } },
  "Franklin Roosevelt": { foto: "/fotos-figuras/franklin-roosevelt.jpg", creditoFoto: { autor: "Leon Perskie", licenca: "CC BY 2.0", origem: "https://commons.wikimedia.org/wiki/File:FDR-1944-Campaign-Portrait_(3x4_retouched,_cropped).jpg" } },
  "Platão": { foto: "/fotos-figuras/platao.jpg", creditoFoto: { autor: "Marie-Lan Nguyen", licenca: "domínio público", origem: "https://commons.wikimedia.org/wiki/File:Plato_Silanion_Musei_Capitolini_MC1377.png" } },
  "Thomas More": { foto: "/fotos-figuras/thomas-more.jpg", creditoFoto: { autor: "Hans Holbein the Younger", licenca: "domínio público", origem: "https://commons.wikimedia.org/wiki/File:Hans_Holbein,_the_Younger_-_Sir_Thomas_More_-_Google_Art_Project.jpg" } },
  "Leão XIII": { foto: "/fotos-figuras/leao-xiii.jpg", creditoFoto: { autor: "Braun et Compagnie", licenca: "domínio público", origem: "https://commons.wikimedia.org/wiki/File:Papa_Leone_XIII_(3x4_cropped).jpeg" } },
  "G. K. Chesterton": { foto: "/fotos-figuras/g-k-chesterton.jpg", creditoFoto: { autor: "Ernest Herbert Mills", licenca: "domínio público", origem: "https://commons.wikimedia.org/wiki/File:Gilbert_Chesterton.jpg" } },
  "Alberto Pasqualini": { foto: "/fotos-figuras/alberto-pasqualini.jpg", creditoFoto: { autor: "Giovanni Leite", licenca: "CC BY-SA 4.0", origem: "https://commons.wikimedia.org/wiki/File:Alberto-Pasqualini.jpg" } },
  "Edmund Burke": { foto: "/fotos-figuras/edmund-burke.jpg", creditoFoto: { autor: "autor não informado", licenca: "domínio público", origem: "https://commons.wikimedia.org/wiki/File:Sir_Joshua_Reynolds_-_Edmund_Burke,_1729_-_1797._Statesman,_orator_and_author_-_PG_2362_-_National_Galleries_of_Scotland_(cropped).jpg" } },
  "Visconde de Cairu": { foto: "/fotos-figuras/visconde-de-cairu.jpg", creditoFoto: { autor: "Francisco Vieira de Campos (1865-1943)", licenca: "domínio público", origem: "https://commons.wikimedia.org/wiki/File:Francisco_Vieira_de_Campos_-_Jos%C3%A9_da_Silva_Lisboa,_Visconde_de_Cair%C3%BA,_1908,_Acervo_da_Associa%C3%A7%C3%A3o_Comercial_da_Bahia_(cropped).png" } },
  "Winston Churchill": { foto: "/fotos-figuras/winston-churchill.jpg", creditoFoto: { autor: "autor não informado", licenca: "domínio público", origem: "https://commons.wikimedia.org/wiki/File:Sir_Winston_Churchill_-_19086236948_(restored).jpg" } },
  "Alexis de Tocqueville": { foto: "/fotos-figuras/alexis-de-tocqueville.jpg", creditoFoto: { autor: "Théodore Chassériau", licenca: "domínio público", origem: "https://commons.wikimedia.org/wiki/File:Portrait_of_Alexis_de_Tocqueville.jpg" } },
  "Alexander Hamilton": { foto: "/fotos-figuras/alexander-hamilton.jpg", creditoFoto: { autor: "John Trumbull / Giuseppe Ceracchi", licenca: "domínio público", origem: "https://commons.wikimedia.org/wiki/File:Alexander_Hamilton_(NPG).jpg" } },
  "John Stuart Mill": { foto: "/fotos-figuras/john-stuart-mill.jpg", creditoFoto: { autor: "London Stereoscopic Company", licenca: "domínio público", origem: "https://commons.wikimedia.org/wiki/File:John_Stuart_Mill_by_London_Stereoscopic_Company,_c1870.jpg" } },
  "Thomas Jefferson": { foto: "/fotos-figuras/thomas-jefferson.jpg", creditoFoto: { autor: "Rembrandt Peale", licenca: "domínio público", origem: "https://commons.wikimedia.org/wiki/File:Official_Presidential_portrait_of_Thomas_Jefferson_(by_Rembrandt_Peale,_1800).jpg" } },
  "Frédéric Bastiat": { foto: "/fotos-figuras/frederic-bastiat.jpg", creditoFoto: { autor: "Émile Desmaisons. Lithograph by Auguste-Hilaire Léveillé.", licenca: "domínio público", origem: "https://commons.wikimedia.org/wiki/File:Bastiat.jpg" } },
  "Rui Barbosa": { foto: "/fotos-figuras/rui-barbosa.jpg", creditoFoto: { autor: "Fitz Gerald", licenca: "domínio público", origem: "https://commons.wikimedia.org/wiki/File:Ruy_Barbosa_1907.jpg" } },
  "Adam Smith": { foto: "/fotos-figuras/adam-smith.jpg", creditoFoto: { autor: "autor desconhecido", licenca: "domínio público", origem: "https://commons.wikimedia.org/wiki/File:Adam_Smith_The_Muir_portrait.jpg" } },
  "Mikhail Bakunin": { foto: "/fotos-figuras/mikhail-bakunin.jpg", creditoFoto: { autor: "Nadar", licenca: "domínio público", origem: "https://commons.wikimedia.org/wiki/File:Mikhail_Bakunin_Nader_(3x4_cropped).jpg" } },
  "Piotr Kropotkin": { foto: "/fotos-figuras/piotr-kropotkin.jpg", creditoFoto: { autor: "Nadar", licenca: "domínio público", origem: "https://commons.wikimedia.org/wiki/File:Peter_Kropotkin_circa_1900.jpg" } },
  "Emma Goldman": { foto: "/fotos-figuras/emma-goldman.jpg", creditoFoto: { autor: "Takuma Kajiwara", licenca: "domínio público", origem: "https://commons.wikimedia.org/wiki/File:Emma_Goldman_seated.jpg" } },
  "Murray Rothbard": { foto: "/fotos-figuras/murray-rothbard.jpg", creditoFoto: { autor: "Ludwig von Mises Institute", licenca: "CC BY 3.0", origem: "https://commons.wikimedia.org/wiki/File:Murray_Rothbard_Portrait.jpg" } },
  "Ludwig von Mises": { foto: "/fotos-figuras/ludwig-von-mises.jpg", creditoFoto: { autor: "Ludwig von Mises Institute", licenca: "CC BY-SA 3.0", origem: "https://commons.wikimedia.org/wiki/File:Ludwig_von_Mises_(3x4_cropped).jpg" } },
  "Friedrich Hayek": { foto: "/fotos-figuras/friedrich-hayek.jpg", creditoFoto: { autor: "The original uploader was DickClarkMises at English Wikipedia .", licenca: "CC BY-SA 3.0", origem: "https://commons.wikimedia.org/wiki/File:Friedrich_Hayek_portrait.jpg" } },
};

export const FIGURAS = LISTA.map((p) => ({ ...p, ...FOTOS[p.nome] }));

/** As `n` mais próximas, com a proximidade em %. `pesos`: [economia, costumes]. */
export function figurasProximas(econ, cost, n = 3, pesos = [1, 1]) {
  // Empate fica com quem vem antes na lista (a ordenação é estável).
  return FIGURAS.map((p) => ({ p, ...proximidade({ econ, cost }, p, pesos) })).sort((a, b) => a.distancia - b.distancia).slice(0, n)
    .map(({ p, pct }) => ({ ...p, pct }));
}
