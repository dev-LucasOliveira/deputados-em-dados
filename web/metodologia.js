// Texto da página "De onde vêm os números", o mesmo na tela (app.js) e para os buscadores (api/pagina.mjs). Sem DOM:
// quem chama passa o `h` que monta cada elemento.
import { PRECISAO_PENSA, PRECISAO_VOTARIA } from "./precisao.js";
import { fmtBRL, fmtDec, fmtInt, fmtPct } from "./formato.js";
import { MIN_POR_EIXO, PRIOR } from "./pensa-conta.js";
import { EIXOS, VOTOS_POR_EIXO } from "./pensa-dados.js";

/** A mesma medida e a mesma conta na Câmara e no Senado (collector/maioria.py). */
export const MAIORIA_DO_PARTIDO = { k: "maioria_partido", rot: "Votou igual à maioria do partido", dica: "De cada 100 votos Sim ou Não, quantos foram iguais ao da maioria dos colegas de partido. Vale o partido do dia do voto. Só aparece com pelo menos 20 votações.", fmt: fmtPct, pct: true };
export const CONTA_DA_MAIORIA = "Na maioria do partido, comparamos cada voto Sim ou Não com o que mais colegas do mesmo partido escolheram, sem contar o voto da própria pessoa. Vale o partido em que ela estava no dia. Ficam fora as votações com menos de 3 colegas votando Sim ou Não e as que terminaram empatadas entre eles.";

// Referências do teste "O que você pensa" e do teste de votações.
const BASES = [
  ["Economia e costumes são duas dimensões: Kitschelt (1994), The Transformation of European Social Democracy, Cambridge University Press.", "https://doi.org/10.1017/CBO9780511622014"],
  ["Hooghe, Marks e Wilson (2002), Comparative Political Studies 35(8).", "https://doi.org/10.1177/001041402236310"],
  ["A mesma separação aplicada ao Brasil: Martínez-Gallardo e colegas (2022), CHES América Latina, Party Politics.", "https://doi.org/10.1177/13540688221090604"],
  ["Não somar os dois eixos: entre eleitores de 99 países, eles não andam juntos. Malka, Lelkes e Soto (2019), British Journal of Political Science 49(3).", "https://doi.org/10.1017/S0007123417000072"],
  ["Os quatro quadrantes (os nomes são escolha do site): Lefkofridi, Wagner e Willmann (2014), West European Politics 37(1).", "https://doi.org/10.1080/01402382.2013.818354"],
  ["Traço libertário: libertários põem a liberdade individual acima dos outros valores: Iyer e colegas (2012), PLoS ONE 7(8).", "https://doi.org/10.1371/journal.pone.0042366"],
  ["Frases sobre obediência, lei, pena e liberdade: Evans, Heath e Lalljee (1996), The British Journal of Sociology 47(1).", "https://www.catherinedevries.eu/stats/Evans.pdf"],
  ["Frases sobre economia (ROS1 a ROS3) e sobre governo federal e cidades (LGL2A e LGL2B): LAPOP, Brasil 2008.", "https://lapop.app.vanderbilt.edu/datasets/resources/single/bra_2008_qd_por_p_v18.pdf"],
  ["Líderes religiosos e voto: item do ISSP, também usado na Pesquisa Mundial de Valores.", "https://www.ark.ac.uk/sol/surveys/gen_social_att/bsa_ro/2008/website/Religious_Observance/RLGINFVT.html"],
  ["Redação de outras frases: LAPOP Brasil (2017 e 2023), Datafolha e CHES América Latina.", "https://www.vanderbilt.edu/lapop/brazil/ABBra2023-Brazil-Questionnaire-V9.3.3.3-Por-230602-W.pdf"],
  ["Cortes das faixas menores: Bolognesi, Ribeiro e Codato (2023), Dados 66(2).", "https://doi.org/10.1590/dados.2023.66.2.303"],
  ["24% dos brasileiros não se colocam na régua de esquerda e direita (dados de 2008): Zechmeister e Corral (2010), AmericasBarometer Insights 38."],
  ["Anarquismo e libertarianismo como famílias de ideias: The Oxford Handbook of Political Ideologies (2013)."],
  ["Frases nos dois sentidos, contra o hábito de concordar: Baumgartner e Steenkamp (2001), Journal of Marketing Research 38(2)."],
  ["Mostrar quanto a nota pode variar: a ideia do erro padrão de medida, Harvill (1991), Educational Measurement 10(2).", "https://doi.org/10.1111/j.1745-3992.1991.tb00195.x"],
];

// ---------- Teste de afinidade ----------
/** [nível, quantas votações]. O médio só existe enquanto for menor que o completo. */
export const niveisDoTeste = (total) => [
  ["rapido", Math.min(12, total)],
  ...(total > 25 ? [["medio", 25]] : []),
  ["completo", total],
];

// ---------- Métricas da Câmara ----------
export const METRICAS_CAMARA = [
  { k: "participacao_votos", rot: "Votações em que votou", dica: "De cada 100 votações com nome registrado no Plenário, em quantas votou. O tempo de licença não conta.", fmt: fmtPct, pct: true },
  { k: "presenca_plenario", rot: "Sessões em que esteve presente", dica: "De cada 100 sessões de votação do Plenário, em quantas registrou presença. O tempo de licença não conta.", fmt: fmtPct, pct: true },
  { k: "alinhamento_governo", rot: "Votou como o governo pediu", dica: "De cada 100 votos Sim ou Não, quantos foram iguais ao que o líder do governo pediu. Mostra posição, não qualidade.", fmt: fmtPct, pct: true },
  { k: "alinhamento_partido", rot: "Votou como o partido pediu", dica: "De cada 100 votos, quantos foram iguais ao que o partido (ou a federação) pediu no dia. Só aparece com pelo menos 20 votações desse tipo.", fmt: fmtPct, pct: true },
  MAIORIA_DO_PARTIDO,
  { k: "projetos_peso_autor_principal", rot: "Projetos em que é o primeiro autor", dica: "Projetos de lei e propostas de mudança na Constituição em que o deputado é o primeiro a assinar.", fmt: fmtInt },
  { k: "projetos_principal_por_ano", rot: "Projetos por ano, como primeiro autor", dica: "Os projetos em que é o primeiro autor, divididos pelos anos em que esteve no cargo. O tempo de licença não conta.", fmt: fmtDec },
  { k: "projetos_peso", rot: "Projetos que assinou, sozinho ou com colegas", dica: "Todos os projetos de lei e propostas de mudança na Constituição com a assinatura do deputado, mesmo sem ser o primeiro da lista.", fmt: fmtInt },
  { k: "leis_principal", rot: "Leis em que é o primeiro autor", dica: "Propostas que viraram lei e que têm o deputado como o primeiro a assinar.", fmt: fmtInt },
  { k: "leis_coautor", rot: "Leis que assinou junto", dica: "Outras leis em que assinou com colegas, sem ser o primeiro da lista.", fmt: fmtInt },
  { k: "cota_mensal", rot: "Gasto médio por mês com a cota", dica: "A cota é o dinheiro público para passagens, combustível, escritório e divulgação. O limite muda conforme o estado.", fmt: fmtBRL },
  { k: "cota_teto_pct", rot: "Quanto usou do limite da cota", dica: "Parte do limite do seu estado que foi usada. Serve para comparar estados com limites diferentes. Pode passar de 100%: líderes e presidentes de comissão têm um adicional, e há passagens pagas fora do limite.", fmt: fmtPct, pct: true },
];

/** Tudo o que vem depois do título. `atual`: a legislatura em tela é a de hoje. */
// Lida de fotos-destaque/creditos.json na hora; no servidor (api/pagina.mjs) fica só o link para o arquivo.
function creditosDasFotos(h) {
  const lista = h("ul", {}, h("li", {}, h("a", { href: "/fotos-destaque/creditos.json" }, "Arquivo com os créditos")));
  if (typeof document !== "undefined") {
    fetch("/fotos-destaque/creditos.json")
      .then((r) => (r.ok ? r.json() : Promise.reject()))
      .then((fotos) => lista.replaceChildren(...fotos.map((c) => h(
        "li",
        {},
        h("strong", {}, `${c.nome}: `),
        `${c.autor}, ${c.licenca}. Tratamento: ${c.tratamento}. `,
        h("a", { href: c.fonte, target: "_blank", rel: "noopener" }, "Fonte")
      ))))
      .catch(() => {});
  }
  return h("details", { id: "creditos-fotos", class: "creditos-fotos" }, h("summary", {}, "Créditos das fotos"), lista);
}

export function textoDaMetodologia(h, { atual, meta, medianas, afinidade, custo, presenca, relatorias, senado, base }) {
  const legislatura = meta.legislatura;
  const anoInicio = 2023 + 4 * (legislatura - 57);
  const periodo = `${anoInicio}–${anoInicio + 4}`;
  const minimo = Math.round(meta.dias_minimos ?? 365);
  const rotuloMinimo = minimo >= 365 ? "1 ano" : `${minimo} dias`;
  const temTeste = afinidade.pautas.length > 0;
  // O teste de afinidade usa votações da 57ª; depois dela, só quem estava lá tem voto.
  const notaPautas = legislatura === 57 ? "" : " As pautas são do mandato 2023–2027: a comparação vale só para quem já era deputado.";
  const semHistorico = meta.cobertura?.exercicio === "nao_publicado";
  let n = 0;
  const titulo = (texto) => h("h2", {}, `${++n}. ${texto}`);
  return [
    h(
      "p",
      {},
      `Tudo aqui é coletado automaticamente de fontes oficiais: ${atual ? "a Câmara dos Deputados (votos, presença, propostas e gastos), o Senado Federal (senadores), o Portal da Transparência (emendas), o Tesouro Nacional (contas do governo federal, de estados e de prefeituras), o Ministério da Saúde, o Inep, o IBGE, o Inpe e o Ministério do Trabalho (o que mudou em cada lugar), as Assembleias de Minas Gerais, Acre, Alagoas, Amazonas, Paraíba, Piauí, Rondônia, Roraima e Tocantins e a Câmara Municipal de São Paulo (projetos e leis) e o Tribunal Superior Eleitoral (eleição, campanha e bens)" : `a Câmara dos Deputados, o Senado Federal, ${legislatura >= 55 ? "o Portal da Transparência (emendas), " : ""}e o Tribunal Superior Eleitoral (eleições)`}. ${base ? `A base tem ${fmtInt(base.pessoas)} políticos, de presidente a vereador, ${fmtInt(base.votacoes.deputado + base.votacoes.senador)} votações da Câmara e do Senado desde ${base.votacoes_desde} e ${fmtInt(base.eleicoes)} eleições desde ${base.eleicoes_desde}. ` : ""}Os números desta página cobrem o mandato ${periodo}, que começou em fevereiro de ${anoInicio}. A Câmara chama esse período de quatro anos de ${legislatura}ª Legislatura.`
    ),
    h("p", {}, "Veja também: ",
      h("a", { class: "link", href: "/perguntas-frequentes" }, "perguntas frequentes"), ", ",
      h("a", { class: "link", href: "/glossario" }, "glossário"), ", ",
      h("a", { class: "link", href: "/quanto-ganha-deputado-federal" }, "quanto ganha um deputado federal"), " e ",
      h("a", { class: "link", href: "/quanto-ganha-senador" }, "quanto ganha um senador"), "."),
    titulo("Por que não damos nota"),
    h(
      "p",
      {},
      "Políticos trabalham de jeitos diferentes: uns escrevem projetos, outros fiscalizam o governo, negociam acordos ou cuidam da sua região. Nenhuma nota única mostraria isso. Por isso cada número aparece ao lado do “comum”."
    ),
    h("p", {}, h("strong", {}, "O que é “o comum”: "), `colocamos em fila todos os que têm o mesmo cargo, com pelo menos ${rotuloMinimo} nele, do menor para o maior número. O comum é o de quem está no meio da fila: metade tem mais, metade tem menos. Os estatísticos chamam de mediana.`),
    titulo("O que cada número dos deputados quer dizer"),
    h("ul", {}, METRICAS_CAMARA.filter((m) => medianas[m.k] != null).map((m) => h("li", {}, h("strong", {}, `${m.rot}: `), m.dica))),
    ...(temTeste ? [
      titulo("Como funciona o teste Como você votaria"),
      h(
        "p",
        {},
        `Escolhemos ${afinidade.pautas.length} votações do Plenário com muita participação e em que os partidos discordaram de verdade. Você pode responder ${niveisDoTeste(afinidade.pautas.length).slice(0, -1).map(([, q]) => q).join(", ")} ou todas as ${afinidade.pautas.length}. A ordem é fixa e sai dos próprios votos: vêm primeiro as que mais separam os deputados, e o teste maior contém o menor. A afinidade é a parte dos votos iguais (Sim com Sim, Não com Não) nas votações em que você e o deputado se posicionaram. Só entra na lista quem votou em pelo menos 60% das votações que você respondeu, nunca menos de 3.` + notaPautas
      ),
      h(
        "p",
        {},
        "O número de um partido é a média dos deputados dele que entraram na comparação, e só aparece com 5 ou mais. Por tema, contamos todos os votos iguais dos deputados de cada um desses partidos nas votações do tema que você respondeu. O resultado também diz em quantas votações você votou como o governo federal pediu, quando você respondeu pelo menos cinco em que ele orientou Sim ou Não."
      ),
      h("p", {}, h("strong", {}, "Precisão: "), `medida com os votos reais dos deputados. Com 12 votações, em ${PRECISAO_VOTARIA[12]} de cada 100 casos o partido mais próximo está entre os 3 primeiros partidos do teste completo; com 25, em ${PRECISAO_VOTARIA[25]}. A medida é sobre partidos: o deputado no topo muda mais de um tamanho de teste para outro.`),
      h(
        "p",
        {},
        "Este teste não dá rótulo de esquerda ou direita: ele descreve com quem você votaria parecido nessas votações, e votar parecido não é pensar parecido. No Brasil, o voto em plenário segue muito a relação com o governo (Zucco, 2009, The Journal of Politics, doi.org/10.1017/S0022381609090896; Zucco e Lauderdale, 2011, Legislative Studies Quarterly, doi.org/10.1111/j.1939-9162.2011.00019.x). A conta é feita no seu aparelho: suas respostas não são enviadas a ninguém."
      )
    ] : []),
    titulo("Como funciona o teste O que você pensa"),
    h("p", {}, h("strong", {}, "São escolhas do site: "), `os ${EIXOS.length} temas, as afirmações, as faixas, a ligação entre votações e temas e a posição das figuras históricas e dos políticos conhecidos. Nada disso é dado oficial.`),
    h("p", {}, h("strong", {}, "Figuras históricas e políticos conhecidos: "), "a posição de cada nome é uma estimativa aproximada do site, não um dado oficial, e não entra em nenhum número nem ranking. A proximidade mostrada compara só as duas posições gerais, economia e costumes, e não significa apoio nem recomendação."),
    h("p", {}, "Quando a pessoa está do outro lado em um desses eixos, e nenhum dos dois está no meio (menos de 15 para qualquer lado), essa diferença pesa uma vez e meia. A ideia vem da teoria direcional do voto, em que o lado conta antes da distância (Rabinowitz e Macdonald, 1989, ", h("a", { href: "https://doi.org/10.2307/1956436" }, "doi.org/10.2307/1956436"), "); o tamanho do acréscimo é escolha do site. A proximidade nunca aparece como 100%, porque é uma estimativa."),
    h("p", {}, "A pessoa em destaque no resultado é a de menor distância, em economia e costumes, entre figuras históricas e políticos conhecidos; no empate, a figura histórica. É uma estimativa aproximada do site: não diz que a pessoa se define assim, nem é apoio ou crítica."),
    h("p", {}, "Para as figuras históricas, lemos o que cada uma escreveu ou fez, em outra época, e só os temas contam. Para os políticos conhecidos, usamos uma lista fechada de temas. Em costumes: aborto, drogas, direitos LGBT, armas, pena e maioridade penal, religião na vida pública e gênero na escola. Em economia: privatização, regra de gasto, previdência, lei trabalhista, impostos sobre os mais ricos e estatais ou controle de preços. Para quem atuou antes de 1990, os temas são os da época."),
    h("p", {}, "Cada político recebe até três leituras, cada uma de -100 a 100: a classificação acadêmica do partido em que esteve, o lado dos seus votos, atos e programas nesses temas e como a própria pessoa se define em fala pública datada. Nos temas, ato, voto, projeto e programa escrito de campanha valem um ponto; fala, plano conhecido só pela imprensa e posição da bancada que a pessoa liderava valem meio. Temas provados só pelo mesmo documento contam como um. Tema sem prova conta como neutro: até dois por leitura, sem passar dos seis temas de economia nem dos sete de costumes. A posição é a média simples das leituras que existem. Posição mista em um tema conta zero. Cada pessoa tem um ponto só: quem mudou de partido ou de posição fica na média. O número mede de que lado a pessoa ficou em cada tema, não o quanto: por isso um político de hoje pode aparecer mais na ponta do que uma figura histórica que governou."),
    h("p", {}, "Limites: para parte dos nomes só existe uma ou duas dessas leituras, e em alguns casos os costumes vêm de poucos temas. O número é aproximado e pode mudar quando a pessoa votar ou se posicionar de novo."),
    h("p", {}, "São 96 afirmações, 12 por tema, metade puxando para cada lado. Você pode parar em 24, 48 ou 96. As respostas vão de -2 (discordo totalmente) a 2 (concordo totalmente)."),
    h("ul", {}, EIXOS.map((e) => h("li", {}, h("strong", {}, `${e.nome}: `), `${e.neg} ou ${e.pos}.`))),
    h("p", {}, h("strong", {}, "Posição: "), "em cada tema, viramos as respostas para o lado do segundo polo e fazemos a média. A média vezes 50 dá a posição, de -100 (primeiro polo) a 100 (segundo). Até 15 para qualquer lado é equilíbrio, de 15 a 50 é “mais” um lado, acima de 50 é “bem a favor”."),
    h("p", {}, h("strong", {}, "Pode variar até aqui: "), `é o trecho dourado. A conta é 100 vezes o desvio, dividido por 2 vezes a raiz do número de respostas no tema. O desvio soma o quanto suas respostas variaram a um valor de base de ${String(PRIOR).replace(".", ",")}, para três respostas iguais não parecerem certeza total. O trecho mostra quanto a posição ainda pode mudar. O valor de base foi escolhido com respostas simuladas, não com pessoas.`),
    h("p", {}, h("strong", {}, "Precisão: "), `testamos no computador, com 20 mil pessoas inventadas, não com gente de verdade. Com 24 afirmações o nome principal é o mesmo do teste de 96 em ${PRECISAO_PENSA[24]} de cada 100 casos; com 48, em ${PRECISAO_PENSA[48]}. O de 96 acerta o nome em ${PRECISAO_PENSA[96]}.`),
    h("p", {}, h("strong", {}, "Rótulo: "), "descreve as respostas, não a pessoa. A economia é a média dos temas Estado x mercado e Impostos e gasto. Os costumes, a média de Costumes, Religião na vida pública e Segurança e punição. Os dois não se somam: o nome principal diz em qual canto a combinação cai. Com os dois a menos de 30 do meio, é Centro. Fora disso, costumes 15 ou mais para o lado conservador dão Direita nacionalista, se a economia estiver 15 ou mais para o lado do Estado, ou Direita conservadora, nos outros casos. Com costumes progressistas ou no meio, a economia decide: Esquerda progressista, se pende para o Estado, ou Direita liberal, se pende para o mercado. Quando um dos eixos está perto do meio, a tela também diz o nome vizinho. Meio ambiente e Brasília x cidades aparecem só nas barras."),
    h("p", {}, h("strong", {}, "Por que esses nomes: "), "o nome de cada região é escolha do site e segue o uso mais comum no Brasil. Quem junta costumes conservadores e Estado forte na economia aparece como Direita nacionalista: o lado segue os costumes, e nacionalista é o nome mais usado no Brasil para a direita que quer Estado forte na economia. O teste não pergunta sobre nação. O estudo citado mostra que os quatro cantos existem; os nomes não vêm dele. Por isso não existe “esquerda conservadora” no resultado. Em nomes de outra época, a região do mapa não é rótulo da pessoa."),
    h("p", {}, h("strong", {}, "Rótulos menores: "), "na economia e nos costumes há cinco faixas, com cortes em -40, -10, 10 e 40. Sobre as regras são três: mais autonomia, equilibrado ou mais controle. Quem passa de 40 para um dos lados de Liberdade e regra vê também um traço: libertário, ou de um Estado mais presente."),
    h("p", {}, h("strong", {}, "Anarquista e anarcocapitalista não viram rótulo: "), "não encontramos uma escala testada que permita dar esse nome a alguém pelas respostas. Eles aparecem só entre as figuras históricas."),
    h("p", {}, h("strong", {}, "O que você defendeu e onde você se coloca: "), "as três frases saem das suas respostas mais fortes, de temas diferentes. A pergunta de onde você se coloca é opcional, é comparada com o eixo da economia, não muda nenhuma conta e não vai para o link nem para o cartão."),
    h("p", {}, h("strong", {}, "Deputados: "), `ligamos ${Object.keys(VOTOS_POR_EIXO).length} votações a um tema, só quando o Sim aponta claramente para um lado. A posição do deputado num tema é a parte de votos para o segundo polo menos a parte para o primeiro, vezes 100, e só vale com ${MIN_POR_EIXO} votos ou mais. Só entra tema com ${MIN_POR_EIXO} votações ligadas ou mais, e o deputado precisa de posição em pelo menos três de cada quatro desses temas. A proximidade é 100 menos metade da distância média. Temas que você escolheu como mais importantes valem o dobro e não mudam a sua posição. Voto também depende de governo, oposição e acordo.`),
    h("p", {}, h("strong", {}, "Figuras históricas: "), "é uma brincadeira, com a leitura do site sobre o que cada uma escreveu ou fez, em outra época. Não entram em nenhum número."),
    h("p", {}, h("strong", {}, "Em que isto se baseia:")),
    h("ul", {}, BASES.map(([texto, link]) => h("li", {}, texto, link ? [" ", h("a", { href: link }, link.replace("https://", ""))] : null))),
    h("p", {}, h("strong", {}, "O que é escolha do site:")),
    h("ul", {}, [
      "Os nomes em português dos quadrantes e o nome Centro, que a literatura não dá.",
      "O corte em -30 e 30 para o Centro, o de 15 para o lado conservador e os cortes das faixas menores, criados para partidos e aplicados aqui a pessoas.",
      "Os nomes dos traços sobre o Estado e o limite de 40 para mostrá-los.",
      "Os 8 temas, em qual grupo cada um entra e a redação das frases, inclusive as adaptadas de pesquisas.",
      "As figuras históricas e a posição de cada uma.",
      "Os políticos conhecidos e a posição de cada um: média entre a classificação do partido, o lado dos votos e atos em uma lista fechada de temas e como a pessoa se define. Quem mudou com o tempo fica na média.",
      "A conta de quanto o resultado pode variar e a precisão.",
    ].map((t) => h("li", {}, t))),
    h("p", {}, "A conta é feita no seu aparelho. O link compartilhado leva só as posições e as margens, não as respostas."),
    h("p", {}, h("strong", {}, "Fotos: "), "as fotos em destaque no resultado vêm de acervos públicos ou têm licença livre, e a lista abaixo diz de onde veio cada uma. Foram recortadas e postas em fundo preto, e de algumas foram tirados objetos ou outras pessoas. Fotos e gravuras antigas em preto e branco ou sépia tiveram a cor reconstituída por inteligência artificial: não é a cor original. Em algumas, a nitidez foi recuperada por inteligência artificial a partir da foto original. Pinturas mantêm as cores da pintura, e bustos em mármore não foram coloridos. A imagem de Tiradentes é uma representação artística, pintura de Décio Villares, porque não há retrato dele feito em vida."),
    creditosDasFotos(h),
    titulo("O que os números não mostram"),
    h(
      "ul",
      {},
      h("li", {}, "Só entram votações em que o voto de cada um fica registrado (as “nominais”). Muita coisa é aprovada sem esse registro, por acordo, e não aparece aqui."),
      semHistorico ? h("li", {}, "A Câmara não publica quando cada deputado deste mandato entrou, saiu ou tirou licença. Sem isso não calculamos porcentagens de presença nem de participação, e a lista inclui os suplentes que passaram pelo cargo.") : h("li", {}, "Períodos de licença registrados no histórico da Câmara são descontados. Ausência pontual, justificada ou não (atestado, missão oficial), continua contando nas porcentagens de presença e de participação em votações."),
      ...(presenca?.legislatura === legislatura ? [
        h("li", {}, "No perfil, os dias de presença, falta justificada e falta sem justificativa no Plenário vêm da página de cada deputado no site da Câmara, que decide quais justificativas aceita. Lá a conta é por dia, não por sessão, e por ano completo de calendário: os números podem diferir um pouco da porcentagem de presença, e o primeiro ano pode incluir dias de janeiro, ainda do mandato anterior."),
      ] : [
        h("li", {}, "Para este mandato, não temos as faltas justificadas separadas das não justificadas."),
      ]),
      meta.min_na_lista && h("li", {}, `Na presença, deixamos de fora as sessões em que a lista publicada pela Câmara tem menos de ${meta.min_na_lista} nomes. A sessão só abre com um décimo dos deputados: uma lista menor está incompleta, e contaria como falta de todos.`),
      !semHistorico && h("li", {}, "Quem preside a sessão em regra não vota. Na Câmara, essas votações contam como participação, e o perfil avisa quando são muitas."),
      medianas.maioria_partido != null && h("li", {}, `${CONTA_DA_MAIORIA} O número mostra só quantas vezes os votos foram iguais, não o motivo.`),
      h("li", {}, `Quem ficou menos de 90 dias no cargo não tem média mensal de gasto${semHistorico ? "" : ", e quem teve menos de 20 votos com pedido do governo ou do partido não tem essa porcentagem"}. Com tão pouco, um caso só mudaria tudo.`),
      medianas.cota_teto_pct != null && h("li", {}, "O limite mensal da Cota Parlamentar varia de estado para estado, conforme o custo das passagens aéreas até Brasília. Por isso comparamos quanto cada um usou do limite do próprio estado, contando só os dias em exercício (anexo do Ato da Mesa 43/2009 e, desde março de 2026, o reajuste do Ato 244/2026). O limite não inclui o adicional de líderes e presidentes de comissão nem as passagens reembolsadas à parte: por isso alguns passam de 100%."),
      atual && h("li", {}, "A lista de gastos do ano soma, em reais, a cota que cada deputado usou nos meses daquele ano, já com os descontos e sem ajustar pelo limite do estado. Os últimos meses ainda podem subir, porque o deputado tem até 90 dias para entregar as notas."),
      h("li", {}, "Alguns deputados aparecem mais por escolha nossa: os cartões da página inicial, o exemplo do comparador e os jogos usam uma lista de 30 nomes conhecidos no país, de partidos diferentes. Estar na lista não é elogio nem crítica, e ela não muda nenhum número nem a ordem dos rankings. Nos testes, ela só desempata resultados idênticos. Na página inicial só entra quem está no cargo (num mandato encerrado, quem estava no fim dele ou, sem essa data, quem passou pelo cargo); quando alguém sai, entra o próximo da lista. Os senadores da página inicial são sorteados."),
      h("li", {}, "Uma lei pode ter muitos autores. Separamos quem assina primeiro de quem assinou junto. Conta o que virou lei ou mudou a Constituição; regras internas da Câmara e decretos legislativos não contam."),
      relatorias && h("li", {}, "O relator analisa uma proposta de outra pessoa e escreve o texto que vai a voto. A Câmara publica só o relator mais recente de cada proposta: quem relatou antes e passou adiante não aparece. Contamos as propostas numeradas neste mandato, e quantidade não mede qualidade.")
    ),
    ...(custo ? [
      titulo("Quanto custa cada deputado"),
      h(
        "p",
        {},
        `Somamos o salário bruto, a média mensal da verba de gabinete (que paga a equipe) e a média mensal da cota, contando o tempo em exercício. O salário e a verba vêm da página de cada deputado no site da Câmara (camara.leg.br), com pagamentos publicados até ${custo.ate}. Ficam de fora 13º, auxílio-moradia (menos o complemento pago pela cota), apartamento funcional, plano de saúde e viagens oficiais: o custo real é maior. Para alguns deputados, quase todos com pouco tempo no cargo, a Câmara publica a verba zerada: aí mostramos só a cota.${atual ? "" : " Neste mandato, não mostramos quantas pessoas havia na equipe: a página da Câmara não conta quem saiu no último dia do ano, e o número ficaria errado."}`
      ),
    ] : []),
    ...(atual || legislatura >= 55 ? [
      titulo("Emendas ao orçamento"),
      h(
        "p",
        {},
        `O destino das emendas vem do Portal da Transparência do governo federal (portaldatransparencia.gov.br). Somamos o que já foi pago das emendas individuais dos orçamentos deste mandato, a partir do segundo ano: o primeiro foi emendado por quem estava no Congresso antes. ${atual ? "Vale para deputados e senadores." : "Neste mandato, só temos as dos deputados."} A cidade é a de quem recebeu o dinheiro, que nem sempre é onde ele foi usado. Quando um deputado ou senador assume emendas de um ex-parlamentar, elas entram no total dele, e o perfil mostra quanto é. A área (saúde, educação e outras) é a que o governo registra para cada emenda; a “emenda Pix” não tem área definida.`
      ),
    ] : []),
    ...(atual ? [
      titulo("Telefone, e-mail e redes dos gabinetes"),
      h("p", {}, "Vêm do cadastro da Câmara e do Senado e aparecem só para quem está no cargo. As redes são as que o próprio gabinete informou."),
      titulo("Eleição, campanha e bens"),
      h(
        "p",
        {},
        "Resultado, votos, receitas de campanha e bens declarados vêm dos arquivos abertos do Tribunal Superior Eleitoral (dadosabertos.tse.jus.br). Os bens são informados pela própria pessoa e comparados sem correção pela inflação; um aumento não indica irregularidade. Os dados podem mudar enquanto a Justiça Eleitoral julga candidaturas e contas."
      ),
    ] : []),
    ...(senado ? [
      titulo("Os números do Senado"),
      h("p", {}, `Vêm dos dados abertos do Senado Federal e cobrem as votações do Plenário desde fevereiro de ${anoInicio}, mesmo quando o senador já estava no cargo antes. O mandato de senador dura oito anos.`),
      h(
        "ul",
        {},
        h("li", {}, `Das ${fmtInt(senado.votacoes)} votações, ${fmtInt(senado.votacoes - senado.abertas)} foram secretas, quase sempre para aprovar nomes indicados a cargos públicos. Nelas só dá para saber quem votou, não o voto.`),
        h("li", {}, "“Votações em que votou” inclui as secretas. Licenças e as votações em que a pessoa presidia a sessão saem da conta. Quem estava presente e não votou, ou estava em atividade do Senado fora do Plenário, continua na conta; o perfil mostra cada caso separado."),
        h("li", {}, "“Votou com o governo” usa só votações abertas em que o líder do governo pediu Sim ou Não. Aparece a partir de 20 votos."),
        senado.comum?.maioria_partido != null && h("li", {}, "“Votou igual à maioria do partido” segue a mesma conta da Câmara, só com as votações abertas. Quem está em partido com poucos senadores pode ficar sem esse número."),
        h("li", {}, "As relatorias incluem as das comissões, com a data em que a pessoa foi escolhida. Por isso o número é bem maior que o da Câmara, e os dois não devem ser comparados."),
        h("li", {}, "Os suplentes, quem substituiu quem e o motivo da saída vêm da lista de mandatos do Senado. Para os deputados, vêm do histórico da Câmara, que não informa qual deputado cada suplente substituiu."),
        h("li", {}, "A cota do Senado tem regras e limites próprios. O salário do senador e o da equipe não entram."),
        h("li", {}, "O tamanho da equipe, a moradia e os gastos fora da cota (viagens oficiais, correios, material, passagens e anúncios) vêm da página de transparência de cada senador, só no mandato atual. A equipe não conta estagiários nem terceirizados. Os gastos são os de um ano, e o comum considera só quem está no cargo desde o começo dele. Quando o Senado não publica o ano de uma pessoa, dizemos que falta o dado, em vez de mostrar zero.")
      ),
    ] : []),
    titulo("Presidente, governadores, deputados estaduais, prefeitos e vereadores"),
    h("p", {}, "Destes cargos o site mostra a eleição, os bens declarados e, da eleição de 2018 em diante, de onde veio o dinheiro da campanha, dos arquivos abertos do Tribunal Superior Eleitoral. Dos presidentes, mostra também o que fizeram no cargo. Dos governadores e prefeitos, as contas do governo e o que mudou no lugar em cada mandato. Cada lista tem quem venceu a eleição, e não quem está no cargo hoje: o TSE não informa quem saiu depois. O que os deputados estaduais e vereadores fazem fica em sites separados de cada estado e cidade: por enquanto entram os projetos e as leis dos deputados de Minas Gerais, Acre, Alagoas, Amazonas, Paraíba, Piauí, Rondônia, Roraima e Tocantins e dos vereadores da cidade de São Paulo."),
    h("p", {}, "O programa de governo de presidente e governadores, desde a eleição de 2018, está na página de cada candidato no TSE. O site confere nos arquivos do tribunal se o programa foi entregue e mostra o caminho; não copia, não resume nem avalia. Quando o arquivo não aparece, o perfil avisa."),
    h("p", {}, "O que cada presidente fez vem do Senado (medidas provisórias e vetos) e da Câmara (projetos do Poder Executivo)."),
    h("ul", {},
      h("li", {}, "Cada ato conta para quem estava no cargo quando ele foi assinado. O que chegou ao Congresso no começo de um mandato, com mensagem do ano anterior, é de quem saiu."),
      h("li", {}, "Michel Temer não venceu eleição para presidente, por isso não está na lista. O que o governo dele fez, de maio de 2016 a 2018, não conta para ninguém. Na página O país ano a ano, que segue os anos e não as eleições, o governo dele aparece."),
      h("li", {}, "A parte das medidas provisórias aprovadas não conta as que ainda estão em análise. A parte dos vetos derrubados só conta os que o Congresso já decidiu, e inclui os que caíram em parte."),
      h("li", {}, "Um projeto do governo que entrou em outro projeto, e virou lei por ele, não aparece como lei."),
      h("li", {}, "A economia vem das séries do Banco Central, com dados do IBGE: inflação (IPCA), PIB, desemprego e dívida bruta do governo. Fica separada porque não depende só do presidente.")),
    h("p", {}, "As contas dos estados (desde 2015) e das prefeituras (desde 2017) vêm do Siconfi, o sistema do Tesouro Nacional em que cada governo declara o que gastou."),
    h("ul", {},
      h("li", {}, "Usamos a despesa liquidada: o serviço foi prestado ou o produto foi entregue. Fica de fora o que um órgão paga a outro do mesmo governo."),
      h("li", {}, "O valor de cada ano é dividido pela população que o Tesouro usa e corrigido pela inflação (IPCA). O site mostra a média dos anos do mandato."),
      h("li", {}, "As contas são do governo inteiro. Se quem venceu a eleição saiu antes do fim, os anos de quem ficou no lugar também entram."),
      h("li", {}, "Quando a soma das áreas não bate com o total declarado, o ano fica de fora e a tela avisa."),
      h("li", {}, "Quando o total de um ano foge muito do normal do próprio lugar, comparamos com outro relatório oficial do Tesouro. Se ele não confirma, o ano fica de fora e a tela avisa. Não corrigimos o valor por nossa conta."),
      h("li", {}, "Quando uma área não aparece nas contas de um ano, a média dela usa só os outros anos. Não dá para saber se o gasto foi zero ou se faltou informar."),
      h("li", {}, "O Tesouro responde um lugar e um ano por vez. Por isso as cidades entram aos poucos, das maiores para as menores, e a tela avisa quando ainda falta algum ano.")),
    h("p", {}, "De onde veio o dinheiro e quanto virou obra também vêm do Siconfi, do relatório que cada governo publica no fim do ano. Só para os estados (desde 2015) e as capitais (desde 2017)."),
    h("ul", {},
      h("li", {}, "Dinheiro próprio são os impostos e taxas que o governo cobra. Repasses são o que ele recebe de outros governos. Já saem da conta as partes que ele é obrigado a passar adiante, para as cidades e para o Fundeb. Empréstimos não entram."),
      h("li", {}, "Investimento é obra, equipamento e compra de imóvel, já entregue. Mostramos quanto é de cada R$ 100 gastos e por morador."),
      h("li", {}, "O comum compara os estados entre si e as capitais entre si, no mesmo mandato. Ano sem relatório, ou com relatório que não fecha, fica de fora e a tela avisa.")),
    h("p", {}, "O que mudou em cada lugar compara o antes e o depois da posse. Não é nota de quem governou: outros governos, a pandemia e o que já vinha de antes também pesam."),
    h("ul", {},
      h("li", {}, "Mortes de bebês, homicídios, nascimentos e população vêm do Ministério da Saúde. Somamos os quatro anos antes da posse e os do mandato, porque um ano só oscila demais. Cada caso conta no lugar em que a pessoa morava."),
      h("li", {}, "O Ideb, do Inep, junta as notas das provas com a aprovação dos alunos e sai a cada dois anos."),
      h("li", {}, "Água, esgoto e desemprego vêm do IBGE, só para os estados e o país. Desmatamento na Amazônia vem do Inpe, medido de agosto a julho."),
      h("li", {}, "Vagas com carteira por cidade vêm do Ministério do Trabalho, pelo Ipea: contratações menos demissões por mil moradores, só em anos completos, desde 2021."),
      h("li", {}, "O gasto do governo federal por área vem do Tesouro Nacional, desde 2015, corrigido pela inflação. Só entram anos inteiros no cargo."),
      h("li", {}, "Vacinação ficou de fora porque o Ministério da Saúde mudou o jeito de contar em 2023, e água e esgoto por cidade porque a pesquisa foi trocada no mesmo ano: o antes e o depois não se comparam.")),
    h("p", {}, "Projetos e leis dos deputados de Minas Gerais (desde a eleição de 2014) e dos vereadores de São Paulo (desde a de 2016) vêm das próprias casas. Ligamos pelo nome e, quando ele não basta, o perfil avisa. Contam os projetos apresentados no mandato, com todos os autores, e só se comparam pessoas da mesma casa. Separamos as leis que dão nome a lugares, criam datas ou reconhecem entidades por palavras do resumo oficial: pode haver engano."),
    h("p", {}, "Os projetos e leis dos deputados estaduais de Alagoas, Paraíba, Piauí e Roraima (desde a eleição de 2014), Acre, Amazonas e Rondônia (desde a de 2018) e Tocantins (desde a de 2022) vêm do sistema de cada Assembleia. O comparador só junta deputados da mesma casa, porque cada uma conta do seu jeito. O Acre não publica quais projetos viraram lei, e Alagoas não publica por completo os do mandato de 2019 a 2022: nesses casos dizemos que falta o dado. O mesmo vale para quem não tem nenhum projeto no registro da casa."),
    h("p", {}, "A mesma pessoa em cargos diferentes é ligada pelo cadastro da Justiça Eleitoral, nunca só pelo nome."),
    base && h("p", {}, `Os ${fmtInt(base.pessoas)} políticos da base são contados uma vez cada, mesmo com vários cargos e mandatos. Entram os deputados federais e senadores que passaram pelo cargo desde ${base.votacoes_desde}, inclusive suplentes, e quem venceu as eleições para os outros cargos cujo mandato já começou. Alguém que venceu e não assumiu pode estar na conta, porque o TSE não informa. Quando a fonte não permite ligar dois registros, a mesma pessoa pode contar mais de uma vez.`),
    titulo("Quem chega e quem sai do Congresso"),
    h("p", {}, "Comparamos a lista de eleitos do Tribunal Superior Eleitoral com quem estava no cargo antes da posse, nas listas da Câmara e do Senado. A ligação entre as duas é feita pelo cadastro da Justiça Eleitoral, não só pelo nome."),
    h("ul", {},
      h("li", {}, "Quem estava no cargo e venceu de novo fica. Quem venceu e não estava no cargo chega, mesmo que já tenha passado pelo Congresso antes."),
      h("li", {}, "A Câmara conta como reeleito quem ocupou o cargo em qualquer momento do mandato, até como suplente. Nós contamos quem estava no cargo no fim do ano da eleição. Por isso o número dela é um pouco maior."),
      h("li", {}, "No Senado o mandato dura oito anos. Em cada eleição mudam 27 ou 54 das 81 vagas, e os outros senadores continuam."),
      h("li", {}, "Se um senador no meio do mandato vence para outro cargo, a vaga passa para o primeiro suplente."),
      h("li", {}, "A lista usa o resultado publicado pelo tribunal. Decisões da Justiça depois da eleição podem mudar um nome."),
      h("li", {}, "A ocupação é a que cada pessoa escreveu no registro da candidatura.")),
    titulo("Os mais votados"),
    h("p", {}, "Os votos vêm do Tribunal Superior Eleitoral, eleição por eleição, desde 1994. Antes disso ele não publica o resultado de cada candidato."),
    h("ul", {},
      h("li", {}, "Só entra quem venceu a eleição. Quem teve muitos votos e ficou de fora da vaga não aparece."),
      h("li", {}, "Para governador, quando houve segundo turno, valem os votos dele."),
      h("li", {}, "Em algumas eleições cada estado escolhe dois senadores, e a pessoa vota duas vezes. Os números desses anos são maiores e não se comparam direto com os dos outros."),
      h("li", {}, "O número de eleitores cresceu com o tempo e muda de um estado para outro. Mais votos não quer dizer uma parte maior dos eleitores."),
      h("li", {}, "Decisões da Justiça depois da eleição podem mudar um nome.")),
    titulo("O país ano a ano"),
    h("p", {}, "A média de um mandato esconde o que aconteceu dentro dele. Por isso a página mostra cada ano, desde 1995, com as mesmas medidas para todos os governos. O número de um ano não é obra só de quem governava: o que veio de antes, o Congresso, a pandemia e o resto do mundo também pesam."),
    h("ul", {},
      h("li", {}, "As medidas com outros países vêm do Banco Mundial: produção por pessoa, crescimento, inflação, desemprego, pobreza, desigualdade, homicídios e mortes de bebês. Ele reúne dados de cada país, das Nações Unidas e da Organização Internacional do Trabalho."),
      h("li", {}, "As medidas só do Brasil vêm do Ipea (renda), do Banco Central (juros, contas e dívida do governo) e do Inpe (desmatamento)."),
      h("li", {}, "Um governo aparece no ano se ficou no cargo pelo menos 30 dias dele. Em 2016 aparecem dois: Dilma Rousseff até 11 de maio e Michel Temer depois. O número é do ano inteiro e não dá para dividir entre os dois."),
      h("li", {}, "Só entram anos completos. Ano sem dado aparece como sem dado, e nunca é calculado por nós."),
      h("li", {}, "Pobreza, desigualdade e homicídios não saem todo ano em todos os países. Na lista vale o dado mais novo dos dois anos anteriores, com o ano escrito ao lado."),
      h("li", {}, "O primeiro da lista é quem tem o maior número, não o melhor. Territórios com dado próprio, como Hong Kong, também contam."),
      h("li", {}, "A conta de quem passou ou ficou atrás do Brasil só usa quem tem dado no começo e no fim do período."),
      h("li", {}, "Em 2012 mudou a pesquisa do Brasil que mede renda, pobreza e desigualdade. A comparação com os anos anteriores é aproximada."),
      h("li", {}, "Alguns números são um pouco diferentes dos de outras telas do site, porque aqui a conta é a mesma para todos os países. A inflação é a média do ano, e não a de dezembro a dezembro."),
      h("li", {}, "Os países dos atalhos e do jogo são uma escolha nossa, entre os mais conhecidos. No jogo a diferença entre os dois é de pelo menos 25%, e de 2 pontos nas medidas em porcentagem. Homicídios e mortes de bebês não têm jogo, por respeito."),
      h("li", {}, "As bandeiras vêm do projeto aberto country-flag-icons, com licença MIT.")),
    titulo("Dados para baixar"),
    h("p", {}, "Os arquivos em texto e JSON saem dos mesmos números das páginas e são refeitos a cada atualização do site. Não têm CPF, e-mail nem telefone."),
    titulo("Quem me representa"),
    h("p", {}, "Para achar a cidade pelo CEP, usamos os endereços dos locais de votação publicados pelo TSE. Se o CEP fica entre dois locais da mesma cidade, é ela. Se fica entre duas cidades, a página pergunta qual é a sua."),
    h("ul", {},
      h("li", {}, "O CEP não é enviado nem guardado: a conta é feita no aparelho de quem visita."),
      h("li", {}, "O resultado pode errar perto da divisa entre cidades. Por isso dá para escolher o estado e a cidade à mão."),
      h("li", {}, "Para prefeito, vereador, governador e deputado estadual, mostramos quem venceu a última eleição cujo mandato já começou. Para deputado federal e senador, quem está no cargo.")),
    titulo("Quem você segue"),
    h("p", {}, "A lista fica guardada só no aparelho de quem visita. Mostramos as três últimas votações do Plenário que decidiram uma proposta, as mesmas para todos da mesma casa. Votação de urgência, destaque e requerimento fica de fora. Quando não há voto publicado, a tela diz que não há registro."),
    titulo("Quem mudou de partido"),
    h("p", {}, "Na Câmara, usamos o histórico de cada deputado, que registra o dia de cada alteração de partido. No Senado, usamos a lista de filiações de cada senador. A data é a do registro oficial, que pode vir dias depois da filiação."),
    h("ul", {},
      h("li", {}, "Só entram mudanças do mandato atual, com dia publicado."),
      h("li", {}, "Quando um partido se junta a outro ou muda de nome, a casa também registra a alteração, e ela aparece na lista."),
      h("li", {}, "Deputados e senadores ficam em listas separadas. Não dizemos o motivo, porque a fonte não informa.")),
    titulo("Dados antigos: o que encontramos e o que falta"),
    h("ul", {},
      h("li", {}, h("strong", {}, "Votações da Câmara antes de 2003: "), "os dados abertos quase não têm. Buscamos no serviço antigo de votações, também da Câmara (camara.leg.br/SitCamaraWS), que guarda o voto de cada deputado desde 1991. Ele quase nunca diz se a proposta passou nem o que o governo pediu: mostramos o placar e deixamos o resto sem resposta. Podem existir votações que a Câmara não publicou."),
      h("li", {}, h("strong", {}, "Presença e datas na Câmara antes de 2003: "), "não encontramos publicação confiável de quem entrou, saiu ou faltou."),
      h("li", {}, h("strong", {}, "Senado nos anos 1990: "), "há votações e projetos, mas o registro de faltas é incompleto, e em parte dos casos não há relatores, partido nem datas."),
      h("li", {}, h("strong", {}, "Gastos com a cota: "), "a Câmara e o Senado só publicam a partir de 2008."),
      h("li", {}, h("strong", {}, "Eleições: "), "o Tribunal Superior Eleitoral publica os eleitos desde 1994. Os arquivos de 1990 e 1992 não estão disponíveis."),
      h("li", {}, h("strong", {}, "Bens declarados: "), "só existem publicados de 2006 em diante. Antes disso não encontramos fonte pública e confiável."),
      h("li", {}, h("strong", {}, "Vices: "), "vêm do Tribunal Superior Eleitoral. A exceção é a eleição presidencial de 1994, em que o tribunal lista dois nomes: usamos a biografia oficial da Presidência da República, que confirma Marco Maciel."),
      h("li", {}, h("strong", {}, "Fotos: "), "vêm da Câmara, do Senado e, de 2006 em diante, do Tribunal Superior Eleitoral. Para eleições mais antigas, usamos a foto de uma eleição posterior da mesma pessoa ou da Wikimedia Commons. O tribunal publicou em preto e branco as fotos até 2016 e parte das de 2018: quando há uma colorida da mesma pessoa em outra fonte oficial ou na Wikimedia Commons, usamos essa. O perfil diz de onde veio cada foto."))
  ];
}
