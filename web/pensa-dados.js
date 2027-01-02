// Teste "O que você pensa": temas, afirmações e ligação com votações. Tudo aqui é escolha do site.
// Sem DOM: a metodologia também é montada no servidor.

// `neg` é o polo de posição -100 e `pos` o de +100. `frases` vão do polo negativo ao positivo, sem o meio.
// `cartao` são os rótulos dos dois polos (negativo, positivo) só no cartão em imagem.
const eixo = (id, nome, neg, pos, [bemNeg, maisNeg, maisPos, bemPos], cartao) => ({ id, nome, neg, pos, frases: [bemNeg, maisNeg, maisPos, bemPos], cartao });

export const EIXOS = [
  eixo("economia", "Estado x mercado", "Estado", "Mercado", ["bem a favor do Estado", "mais Estado", "mais mercado", "bem a favor do mercado"], ["Estado na economia", "Livre mercado"]),
  eixo("impostos", "Impostos e gasto", "Mais serviços", "Menos impostos", ["bem a favor de mais serviços", "mais serviços públicos", "menos impostos", "bem a favor de menos impostos"], ["Mais serviços públicos", "Menos impostos"]),
  eixo("costumes", "Costumes", "Mudança", "Tradição", ["bem a favor da mudança", "mais mudança", "mais tradição", "bem a favor da tradição"], ["Costumes liberais", "Costumes tradicionais"]),
  eixo("seguranca", "Segurança e punição", "Prevenção e garantias", "Punição mais dura", ["bem a favor de prevenção e garantias", "mais prevenção e garantias", "mais punição", "bem a favor de punição mais dura"], ["Prevenção ao crime", "Punição mais dura"]),
  eixo("ambiente", "Meio ambiente", "Preservar", "Produzir", ["bem a favor de preservar", "mais preservação", "mais produção", "bem a favor de produzir"], ["Preservar a natureza", "Produzir mais"]),
  eixo("poder", "Brasília x cidades", "Brasília", "Cidades", ["bem a favor de Brasília decidir", "mais decisão em Brasília", "mais decisão nas cidades", "bem a favor de as cidades decidirem"], ["Decisão em Brasília", "Decisão nas cidades"]),
  eixo("religiao", "Religião na vida pública", "Estado laico", "Fé na vida pública", ["bem a favor do Estado laico", "mais Estado laico", "mais fé na vida pública", "bem a favor da fé na vida pública"], ["Estado laico", "Fé na vida pública"]),
  eixo("liberdade", "Liberdade e regra", "Liberdade", "Regra e controle", ["bem a favor da liberdade de cada um", "mais liberdade", "mais regra", "bem a favor de regra e controle"], ["Liberdade individual", "Regra e controle"]),
];

// Cada tema começa por um polo diferente, para quem concorda com tudo não sair de um lado nem no teste curto.
const COMECA = { economia: -1, impostos: 1, costumes: -1, seguranca: -1, ambiente: 1, poder: -1, religiao: 1, liberdade: 1 };
// Doze por tema, da mais geral à mais específica, alternando os polos: [texto, entenda, frase se concorda,
// frase se discorda, fonte]. `fonte` só existe quando a redação parte de uma pergunta publicada.
const TEXTOS = {
  economia: [
    ["É bom que o governo atue com força na economia para evitar abusos das empresas.", "Trata de quanto o governo planeja, investe e regula, em vez de deixar empresas e consumidores decidirem.", "Quer o governo atuando com força contra abusos de empresas", "Não quer o governo atuando com força contra empresas", "adaptada do Datafolha"],
    ["Quanto menos o governo atrapalhar a competição entre as empresas, melhor para todos.", "Trata de deixar preços, investimentos e negócios mais por conta de quem compra e de quem vende.", "Quer que o governo atrapalhe menos a competição", "Não acha que menos governo na competição seja melhor", "adaptada do Datafolha"],
    ["O governo, no lugar de empresas particulares, deve ser dono das empresas mais importantes do país.", "São empresas de setores como energia, petróleo e bancos.", "Quer o governo como dono das empresas mais importantes", "Não quer o governo como dono das grandes empresas", "adaptada de LAPOP Brasil 2008, ROS1"],
    ["Vender empresas do governo para a iniciativa privada costuma melhorar o serviço.", "É o que se chama de privatização.", "Acha que privatizar costuma melhorar o serviço", "Não acha que privatizar melhore o serviço"],
    ["O governo, mais do que cada pessoa, deve ser o principal responsável pelo bem-estar de todos.", "Trata de quem deve garantir que as pessoas vivam bem.", "Vê o governo como principal responsável pelo bem-estar", "Não vê o governo como principal responsável pelo bem-estar", "adaptada de LAPOP Brasil 2008, ROS2"],
    ["Deve ser mais barato e simples para uma empresa contratar e demitir.", "Trata das regras e dos custos da carteira assinada.", "Quer que contratar e demitir seja mais barato e simples", "Não quer facilitar a contratação e a demissão"],
    ["O governo, mais do que as empresas particulares, deve ser o principal responsável por criar empregos.", "Trata de quem deve puxar a criação de trabalho no país.", "Vê o governo como principal responsável por criar empregos", "Não vê o governo como principal responsável pelos empregos", "adaptada de LAPOP Brasil 2008, ROS3"],
    ["O Brasil deve baixar as taxas de produtos importados, mesmo que a indústria daqui sofra.", "Taxa menor barateia o produto de fora e aumenta a concorrência com o que é feito no país.", "Quer baixar as taxas de produtos importados", "Não quer baixar taxas de importados à custa da indústria"],
    ["A lei deve garantir ao trabalhador direitos que a empresa não possa negociar.", "São direitos como férias, 13º e limite de horas, que hoje a lei garante.", "Quer direitos do trabalhador garantidos em lei", "Quer mais liberdade para negociar direitos"],
    ["Patrão e empregado devem poder combinar jornada e condições sem tantas exigências da lei.", "Trata de quanto um acordo pode valer no lugar da regra geral.", "Quer que patrão e empregado combinem mais entre si", "Não quer trocar as regras da lei por acordos"],
    ["Quem trabalha por aplicativo deve ter direitos garantidos em lei.", "Motoristas e entregadores hoje não têm carteira assinada.", "Quer direitos em lei para quem trabalha por aplicativo", "Não quer novos direitos em lei para quem usa aplicativo"],
    ["Os Correios e os bancos do governo deveriam ser vendidos.", "Essas empresas são do governo federal e prestam serviço em todo o país.", "Quer a venda dos Correios e dos bancos do governo", "Não quer vender os Correios nem os bancos do governo"],
  ],
  impostos: [
    ["É melhor pagar menos imposto e contratar por conta própria escola e plano de saúde.", "É a escolha entre ficar com mais dinheiro ou ter mais coisas pagas por todos.", "Prefere pagar menos imposto e contratar escola e saúde", "Não troca serviço público por menos imposto", "adaptada do Datafolha"],
    ["É melhor pagar mais imposto e receber de graça educação e saúde.", "Saúde e educação públicas são pagas com impostos.", "Aceita pagar mais imposto por saúde e educação de graça", "Não quer pagar mais imposto por saúde e educação", "adaptada do Datafolha"],
    ["O governo gasta demais e deveria cortar despesas antes de cobrar mais.", "Quando falta dinheiro, o governo pode cortar, cobrar mais ou se endividar.", "Quer cortar despesas antes de cobrar mais imposto", "Não acha que cortar gastos deva vir primeiro"],
    ["O governo deve agir com firmeza para diminuir a diferença de renda entre ricos e pobres.", "Programas de renda, salário mínimo e impostos são formas de agir sobre essa diferença.", "Quer o governo agindo para diminuir a desigualdade de renda", "Não quer o governo mexendo na diferença de renda", "adaptada de LAPOP Brasil 2023"],
    ["Deve existir um limite rígido para o quanto o governo pode gastar por ano.", "Um teto de gastos segura a dívida, mas também limita investimentos.", "Quer um limite rígido para o gasto do governo", "Não quer um limite rígido para o gasto do governo"],
    ["Quem ganha muito deve pagar uma parte maior da renda em impostos.", "Trata de como dividir a conta entre quem tem mais e quem tem menos.", "Quer que quem ganha muito pague uma parte maior", "Não quer cobrar parte maior de quem ganha muito"],
    ["Empresas pagam imposto demais no Brasil.", "Imposto sobre empresas afeta investimento, emprego, preços e a arrecadação.", "Acha que as empresas pagam imposto demais", "Não acha que as empresas paguem imposto demais"],
    ["O salário mínimo e as aposentadorias devem subir acima da inflação todo ano.", "Isso aumenta a renda de muita gente e também a despesa do governo.", "Quer salário mínimo e aposentadoria acima da inflação", "Não quer aumento obrigatório acima da inflação"],
    ["O número de cargos e de órgãos do governo deveria diminuir bastante.", "Trata do tamanho da máquina pública e do que ela custa.", "Quer bem menos cargos e órgãos no governo", "Não quer reduzir bastante o tamanho do governo"],
    ["Vale o governo se endividar para fazer obras e melhorar serviços.", "Dívida permite fazer agora e pagar depois, com juros.", "Aceita o governo se endividar para obras e serviços", "Não quer o governo se endividando para obras"],
    ["Benefícios sociais devem ter regras mais apertadas e durar menos tempo.", "Trata de quem pode receber ajuda do governo e por quanto tempo.", "Quer benefícios sociais com regras mais apertadas", "Não quer apertar as regras dos benefícios sociais"],
    ["Grandes fortunas e heranças altas devem pagar mais imposto.", "É um imposto sobre o patrimônio, além do que se paga sobre a renda.", "Quer mais imposto sobre grandes fortunas e heranças", "Não quer mais imposto sobre fortunas e heranças"],
  ],
  costumes: [
    ["A sociedade melhora quando revê costumes antigos.", "Trata de quanto os hábitos e valores devem mudar com o tempo.", "Acha que a sociedade melhora ao rever costumes antigos", "Não acha que rever costumes antigos melhore a sociedade"],
    ["Os valores tradicionais da família devem ser preservados.", "Trata da importância de manter o modelo de família e de criação que veio das gerações anteriores.", "Quer preservar os valores tradicionais da família", "Não dá prioridade a preservar a família tradicional"],
    ["Casais do mesmo sexo devem ter o direito de se casar.", "Trata do casamento reconhecido em lei.", "Apoia o casamento entre pessoas do mesmo sexo", "É contra o casamento entre pessoas do mesmo sexo", "adaptada de LAPOP Brasil 2023"],
    ["Temas de sexualidade devem ser tratados pela família, e não pela escola.", "Discute quem ensina crianças e adolescentes sobre o assunto.", "Quer que sexualidade seja assunto da família, não da escola", "Não quer tirar da escola o tema da sexualidade"],
    ["A homossexualidade deve ser aceita por toda a sociedade.", "Trata de como a sociedade deve tratar quem é gay, lésbica ou bissexual.", "Quer que a homossexualidade seja aceita por todos", "Não acha que a sociedade deva aceitar a homossexualidade", "adaptada do Datafolha"],
    ["O aborto deve continuar proibido na maior parte dos casos.", "Hoje a lei só o permite em poucas situações.", "Quer manter o aborto proibido na maior parte dos casos", "Não quer manter a proibição atual do aborto"],
    ["A mulher deve poder interromper a gravidez nas primeiras semanas.", "Hoje, fora de poucas exceções, isso é crime.", "Quer que a mulher possa abortar nas primeiras semanas", "É contra liberar o aborto nas primeiras semanas"],
    ["Uma criança se desenvolve melhor quando criada por um pai e uma mãe.", "Trata de qual arranjo de família é visto como o ideal.", "Acha melhor a criação por um pai e uma mãe", "Não acha que pai e mãe sejam o único bom arranjo"],
    ["Pessoas trans devem poder ser tratadas pelo gênero com que se identificam.", "Envolve nome, documentos e o modo de tratamento.", "Quer que pessoas trans sejam tratadas como se identificam", "Não quer o tratamento pelo gênero com que se identificam"],
    ["Escolas devem cobrar disciplina e respeito à autoridade como faziam antigamente.", "Trata do jeito de organizar a convivência na escola.", "Quer escolas com a disciplina de antigamente", "Não quer voltar à disciplina escolar de antigamente"],
    ["Cotas para grupos que sofreram discriminação são um jeito justo de corrigir desigualdades.", "Cotas reservam parte das vagas em universidades e concursos.", "Apoia as cotas para corrigir desigualdades", "Não considera as cotas um jeito justo"],
    ["Conteúdo com cena de sexo ou violência deveria ter regras mais rígidas para proteger os valores das famílias.", "Trata de classificação e limites em TV, internet e eventos.", "Quer regras mais rígidas para cenas de sexo e violência", "Não quer regras mais rígidas para conteúdos"],
  ],
  seguranca: [
    ["A maior causa do crime é a falta de oportunidades iguais para todos.", "Compara a falta de escola e trabalho com outras causas do crime.", "Vê a falta de oportunidades como a maior causa do crime", "Não vê a falta de oportunidades como maior causa do crime", "adaptada do Datafolha"],
    ["Para reduzir o crime, é preciso aumentar as penas.", "Discute se penas maiores evitam o crime.", "Quer penas maiores para reduzir o crime", "Não acha que aumentar penas reduza o crime", "adaptada de LAPOP Brasil 2017"],
    ["Quem está preso deve ter chance de estudar e trabalhar para voltar à sociedade.", "Trata do que a prisão deve fazer além de isolar.", "Quer que o preso possa estudar e trabalhar", "Não dá prioridade a estudo e trabalho na prisão"],
    ["Para alguns crimes, a pena de morte é a punição mais adequada.", "Hoje o Brasil não tem pena de morte em tempos de paz.", "Aceita a pena de morte para alguns crimes", "É contra a pena de morte", "adaptada de Evans, Heath e Lalljee (1996)"],
    ["A polícia deve ser fiscalizada de perto quando usa a força.", "Câmeras no uniforme e investigação de mortes são formas de fiscalizar.", "Quer a polícia fiscalizada de perto no uso da força", "Não quer mais fiscalização sobre a força policial"],
    ["O policial que atira em serviço deve ter mais proteção contra processos.", "Trata de quando o uso da força pela polícia pode ser punido.", "Quer mais proteção ao policial que atira em serviço", "Não quer proteger mais o policial que atira"],
    ["Uma pessoa só deve ser presa para cumprir pena depois de esgotados os recursos.", "Recurso é o pedido para um tribunal superior rever a decisão.", "Quer prisão só depois de esgotados os recursos", "Aceita a prisão antes do fim dos recursos"],
    ["Adolescentes que cometem crimes graves devem ser punidos como adultos.", "Hoje, menores de 18 anos seguem regras próprias.", "Quer adolescentes de crimes graves punidos como adultos", "Não quer punir adolescentes como adultos", "adaptada do Datafolha"],
    ["Penas alternativas são melhores que prisão para crimes sem violência.", "Exemplos são serviço à comunidade, multa e monitoramento.", "Prefere penas alternativas em crimes sem violência", "Não prefere penas alternativas à prisão"],
    ["As saídas temporárias de presos deveriam acabar.", "São as saídas em datas especiais para quem já tem regime mais leve.", "Quer o fim das saídas temporárias de presos", "Quer manter as saídas temporárias de presos"],
    ["Operações policiais em comunidades devem ter regras que protejam os moradores.", "Trata de como combater o crime em áreas onde vive muita gente.", "Quer regras que protejam moradores em operações policiais", "Não quer mais regras para operações em comunidades"],
    ["O Exército deve ajudar a policiar as cidades quando a violência cresce.", "Normalmente o policiamento é feito pelas polícias dos estados.", "Quer o Exército ajudando a policiar quando a violência cresce", "Não quer o Exército fazendo policiamento"],
  ],
  ambiente: [
    ["O crescimento da economia deve ter prioridade, mesmo que prejudique o meio ambiente.", "Trata do peso dado a emprego e renda diante do impacto ambiental.", "Põe o crescimento da economia na frente do meio ambiente", "Não aceita crescer à custa do meio ambiente", "adaptada de LAPOP Brasil 2017"],
    ["O meio ambiente deve ter prioridade, mesmo que a economia cresça menos.", "Trata do que priorizar quando as duas coisas se chocam.", "Põe o meio ambiente na frente do crescimento", "Não põe o meio ambiente acima do crescimento", "adaptada de LAPOP Brasil 2017"],
    ["A licença ambiental para obras e negócios deve ser mais rápida e simples.", "Licença é a autorização que analisa os danos antes de uma obra começar.", "Quer licença ambiental mais rápida e simples", "Não quer simplificar a licença ambiental"],
    ["Desmatar ilegalmente deve ser punido com muito mais rigor.", "Trata de multas, embargos e prisão por derrubada proibida.", "Quer punir o desmatamento ilegal com muito mais rigor", "Não quer endurecer a punição por desmatamento"],
    ["Terras indígenas e áreas protegidas ocupam espaço demais no Brasil.", "São áreas onde a produção é proibida ou limitada.", "Acha que há área protegida e indígena demais", "Não acha que haja área protegida demais"],
    ["O Brasil deve criar mais áreas protegidas, mesmo que limite a agricultura ali.", "Áreas protegidas são parques, reservas e terras indígenas.", "Quer mais áreas protegidas, mesmo limitando o plantio", "Não quer criar áreas protegidas que limitem o plantio"],
    ["O Brasil deve explorar petróleo em novas áreas, inclusive perto da Amazônia.", "Traz dinheiro e energia, com risco de acidente e mais poluição.", "Quer explorar petróleo em novas áreas", "Não quer petróleo em novas áreas"],
    ["Quem polui mais deve pagar mais por isso.", "Trata de cobrar das empresas pelo dano que causam.", "Quer que quem polui mais pague mais", "Não quer cobrar mais de quem polui mais"],
    ["Asfaltar estradas na Amazônia é necessário, mesmo com risco de mais desmatamento.", "Estradas ligam cidades isoladas e também facilitam a ocupação da floresta.", "Quer asfaltar estradas na Amazônia", "Não quer asfaltar estradas com risco de desmatamento"],
    ["Agrotóxicos perigosos deveriam ter regras de uso bem mais duras.", "São produtos usados contra pragas nas plantações.", "Quer regras mais duras para agrotóxicos perigosos", "Não quer endurecer as regras de agrotóxicos"],
    ["Regras ambientais atrapalham demais quem produz no campo.", "Trata do custo das exigências para agricultores e pecuaristas.", "Acha que regras ambientais atrapalham quem produz", "Não acha que regras ambientais atrapalhem demais"],
    ["O país deve reduzir o uso de petróleo e carvão, mesmo que a energia fique mais cara no começo.", "Esses combustíveis aquecem o planeta.", "Quer usar menos petróleo e carvão, mesmo com custo", "Não quer pagar mais para usar menos petróleo e carvão"],
  ],
  poder: [
    ["As regras mais importantes devem ser iguais no país todo, decididas em Brasília.", "Trata de uniformidade: a mesma regra para todos os brasileiros.", "Quer as regras mais importantes iguais no país todo", "Não quer centralizar as regras em Brasília"],
    ["Os serviços públicos deveriam ser mais responsabilidade das cidades que do governo federal.", "São serviços como saúde, escola, limpeza e transporte.", "Quer os serviços públicos mais com as cidades", "Não quer passar os serviços públicos para as cidades", "adaptada de LAPOP Brasil 2008, LGL2A"],
    ["O governo federal deve redistribuir dinheiro dos lugares mais ricos para os mais pobres.", "Brasília arrecada boa parte dos impostos e reparte entre estados e cidades.", "Quer repartir dinheiro dos lugares ricos para os pobres", "Não quer que Brasília redistribua entre os lugares"],
    ["As cidades deveriam administrar mais dinheiro público que o governo federal.", "Trata de quem recebe o dinheiro e decide onde gastar.", "Quer as cidades administrando mais dinheiro", "Não quer as cidades administrando mais dinheiro que Brasília", "adaptada de LAPOP Brasil 2008, LGL2B"],
    ["A educação básica deve seguir um currículo único para o país.", "Define o que todo aluno precisa aprender, em qualquer lugar.", "Quer um currículo escolar único para o país", "Não quer um currículo único para o país"],
    ["Cada cidade deveria decidir as próprias regras para as suas escolas.", "Trata de horários, calendário e o que se ensina além do básico.", "Quer que cada cidade decida as regras das escolas", "Não quer regras de escola decididas por cidade"],
    ["A saúde deve ser planejada pelo governo federal para o país inteiro.", "Trata de quem define prioridades, compras e campanhas.", "Quer a saúde planejada pelo governo federal", "Não quer a saúde planejada a partir de Brasília"],
    ["Prefeituras sabem melhor que Brasília onde o dinheiro deve ser gasto.", "Compara a decisão perto de casa com a decisão na capital.", "Acha que a prefeitura sabe melhor onde gastar", "Não acha que a prefeitura saiba gastar melhor"],
    ["O salário dos professores deve ter um piso definido para todo o país.", "Piso é o menor valor que estados e cidades podem pagar.", "Quer um piso nacional para professores", "Não quer um piso nacional para professores"],
    ["Cada cidade deveria poder definir o salário dos seus servidores sem seguir um piso nacional.", "Servidores são quem trabalha para a prefeitura.", "Quer que cada cidade defina o salário dos servidores", "Quer um piso nacional também nas cidades"],
    ["As regras de transporte e trânsito devem ser as mesmas em todas as cidades.", "Trata de uma regra só para o país ou uma para cada lugar.", "Quer as mesmas regras de transporte em todas as cidades", "Não quer uma regra única de transporte para o país"],
    ["Cidades devem ter liberdade para regular o comércio e o transporte do próprio jeito.", "Trata de horários, aplicativos e serviços locais.", "Quer cidades livres para regular comércio e transporte", "Não quer deixar comércio e transporte só com as cidades"],
  ],
  religiao: [
    ["Princípios religiosos devem ter um papel na política.", "Trata de quanto a fé pode orientar leis e políticas.", "Quer princípios religiosos com papel na política", "Não quer princípios religiosos na política", "adaptada do CHES América Latina 2020"],
    ["O governo e as leis devem ficar separados de qualquer religião.", "É o que se chama de Estado laico.", "Quer governo e leis separados de qualquer religião", "Não quer separar totalmente governo e religião"],
    ["É bom que líderes religiosos participem da política.", "Trata de padres, pastores e outros líderes se candidatando ou apoiando candidatos.", "Vê como boa a participação de líderes religiosos", "Não vê como boa a política feita por líderes religiosos"],
    ["Líderes religiosos não deveriam tentar influenciar o voto nas eleições.", "Trata de padres, pastores e outros líderes pedindo voto.", "Não quer líderes religiosos influenciando o voto", "Aceita que líderes religiosos falem sobre o voto", "adaptada do ISSP e da Pesquisa Mundial de Valores"],
    ["Escolas públicas deveriam ter espaço para oração e leitura religiosa.", "Trata da presença da religião na escola paga por todos.", "Quer espaço para oração nas escolas públicas", "Não quer oração nas escolas públicas"],
    ["Igrejas e templos deveriam pagar impostos como as outras organizações.", "Hoje eles têm isenção de vários impostos.", "Quer que igrejas paguem impostos", "Não quer cobrar impostos de igrejas"],
    ["Igrejas devem continuar sem pagar impostos, pelo trabalho que fazem.", "Muitas mantêm obras sociais além do culto.", "Quer manter as igrejas sem pagar impostos", "Não quer manter a isenção das igrejas"],
    ["Prédios públicos não deveriam exibir símbolos de uma religião.", "Um exemplo são os crucifixos em tribunais e plenários.", "Não quer símbolos religiosos em prédios públicos", "Aceita símbolos religiosos em prédios públicos"],
    ["Símbolos e feriados religiosos fazem parte da cultura e devem ser mantidos nos espaços públicos.", "Trata de tradição religiosa em repartições e no calendário.", "Quer manter símbolos e feriados religiosos", "Não dá prioridade a símbolos e feriados religiosos"],
    ["O ensino religioso não deveria fazer parte da escola pública.", "Hoje ele é uma matéria opcional no ensino fundamental.", "Não quer ensino religioso na escola pública", "Aceita o ensino religioso na escola pública"],
    ["O governo pode apoiar projetos sociais de igrejas com dinheiro público.", "Por exemplo, convênios para acolher pessoas ou tratar dependentes.", "Aceita dinheiro público em projetos sociais de igrejas", "Não quer dinheiro público em projetos de igrejas"],
    ["Dinheiro público não deve bancar eventos religiosos.", "Trata de shows, festas e marchas ligados a uma fé.", "Não quer dinheiro público em evento religioso", "Aceita dinheiro público em evento religioso"],
  ],
  liberdade: [
    ["O governo precisa de autoridade para impor regras, nos negócios e na vida das pessoas.", "Trata de quanto o governo pode mandar, no trabalho e em casa.", "Quer o governo com autoridade para impor regras", "Não quer o governo impondo regras nos negócios e na vida"],
    ["Cada um deve poder fazer o que quiser, desde que não tire a mesma liberdade dos outros.", "Trata do limite para o governo interferir na vida pessoal.", "Quer que cada um faça o que quiser sem tirar a liberdade alheia", "Não acha que baste respeitar a liberdade dos outros", "adaptada de Iyer e colegas (2012)"],
    ["A escola deve ensinar as crianças a obedecer à autoridade.", "Trata do que a escola deve passar além das matérias.", "Quer a escola ensinando obediência à autoridade", "Não quer a escola ensinando obediência à autoridade", "adaptada de Evans, Heath e Lalljee (1996)"],
    ["Quem tem sucesso nos negócios tem o direito de usar o dinheiro como quiser.", "Trata de quanto o governo pode mexer no que a pessoa ganhou.", "Defende que quem ganhou o dinheiro use como quiser", "Não vê o dinheiro ganho como só de quem ganhou", "adaptada de Iyer e colegas (2012)"],
    ["A lei deve ser sempre obedecida, mesmo quando é uma lei errada.", "Trata de quando é aceitável descumprir uma regra.", "Quer a lei obedecida mesmo quando está errada", "Não aceita obedecer a uma lei errada", "adaptada de Evans, Heath e Lalljee (1996)"],
    ["Quem é contra o governo deve poder fazer reuniões e passeatas.", "Trata do direito de protestar.", "Defende reuniões e passeatas contra o governo", "Não quer reuniões e passeatas contra o governo liberadas", "adaptada de Evans, Heath e Lalljee (1996)"],
    ["Censurar filmes e revistas é necessário para proteger os valores morais.", "Censura é proibir ou cortar uma obra antes que as pessoas vejam.", "Aceita censurar filmes e revistas pela moral", "É contra censurar filmes e revistas", "adaptada de Evans, Heath e Lalljee (1996)"],
    ["O governo se mete demais na vida das pessoas e nos negócios.", "Trata de regras, licenças, proibições e fiscalização.", "Acha que o governo se mete demais", "Não acha que o governo se meta demais"],
    ["Redes sociais devem ser obrigadas por lei a retirar conteúdo nocivo.", "Discute quem controla o que é publicado na internet.", "Quer obrigar redes sociais a retirar conteúdo nocivo", "Não quer lei obrigando redes a retirar conteúdo"],
    ["O governo não deve ter acesso às mensagens das pessoas sem ordem da Justiça, em nenhum caso.", "Trata do sigilo das conversas.", "Não quer acesso a mensagens sem ordem da Justiça", "Admite exceções ao sigilo das mensagens"],
    ["O país precisa de um governo grande e forte para funcionar.", "Trata do tamanho do governo e do que ele controla.", "Quer um governo grande e forte", "Não quer um governo grande e forte"],
    ["Vacinar-se deveria ser sempre uma escolha, sem consequência para quem recusa.", "Discute obrigação de vacina e exigências ligadas a ela.", "Quer que vacinar seja escolha sem consequência", "Não quer vacina como escolha sem consequência"],
  ],
};
// Nestas, o polo não segue a alternância (a frase mais natural era a do outro lado).
const POLO_FIXO = {
  "economia-11": -1, "economia-12": 1,
  "impostos-11": 1, "impostos-12": -1,
  "costumes-11": -1, "costumes-12": 1,
  "seguranca-11": -1, "seguranca-12": 1,
  "poder-11": -1, "poder-12": 1,
};

export const AFIRMACOES = EIXOS.flatMap((e) => TEXTOS[e.id].map(([texto, entenda, seSim, seNao, fonte], i) => {
  const id = `${e.id}-${i + 1}`;
  return { id, eixo: e.id, polo: POLO_FIXO[id] ?? (i % 2 ? -COMECA[e.id] : COMECA[e.id]), texto, entenda, seSim, seNao, ...(fonte && { fonte }) };
}));

// Votação → [tema, para que lado vai o voto Sim]. Só ligação direta; as outras ficam de fora.
export const VOTOS_POR_EIXO = {
  "PDL 98/2023": ["economia", 1],
  "PL 1085/2023": ["economia", -1],
  "PL 8889/2017": ["economia", -1],
  "PL 4675/2025": ["economia", -1],
  "PL 9543/2018": ["economia", -1],
  "PL 4614/2024": ["impostos", 1],
  "PDL 214/2025": ["impostos", 1],
  "PL 4173/2023": ["impostos", -1],
  "PLP 243/2023": ["impostos", -1],
  "PLP 163/2025": ["impostos", -1],
  "PL 6155/2026": ["impostos", -1],
  "PLP 128/2025": ["impostos", -1],
  "PLP 233/2023": ["impostos", -1],
  "PL 1112/2023": ["seguranca", 1],
  "PL 3780/2023": ["seguranca", 1],
  "PL 5582/2025": ["seguranca", 1],
  "PL 4149/2004": ["seguranca", 1],
  "PL 6020/2023": ["seguranca", 1],
  "PL 490/2007": ["ambiente", 1],
  "PL 182/2024": ["ambiente", -1],
  "PL 1366/2022": ["ambiente", 1],
  "PL 4994/2023": ["ambiente", 1],
  "PDL 3/2025": ["costumes", 1],
  "PEC 5/2023": ["religiao", 1],
};
