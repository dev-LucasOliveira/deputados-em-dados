// Página "Correções" (#/correcoes): os textos e a lista do que já foi corrigido, para a tela e para os robôs. Sem nada de tela.
// Corrigiu um número já publicado? Acrescente aqui, no topo: data, o que estava errado, como ficou e onde está a mudança.
const REPOSITORIO = "https://github.com/dev-LucasOliveira/republica-transparente";
export const TITULO_CORRECOES = "Correções";
export const ABERTURA_CORRECOES = "Quando um número sai errado, a gente corrige e conta aqui o que mudou.";
export const COMO_AVISAR = "Diga em qual página está, o que está errado e, se puder, o link da fonte oficial. O aviso fica público no GitHub e pede uma conta gratuita de lá. Não escreva dados pessoais.";
export const ERRO_NA_FONTE = "Se o erro está na fonte oficial, o site não muda o número por conta própria: tira da conta ou avisa na tela.";
export const LINK_AVISAR = `${REPOSITORIO}/issues/new?template=erro.yml`;
export const LINK_AVISOS = `${REPOSITORIO}/issues`;
export const CORRECOES = [
  { data: "2026-12-29", titulo: "Presença dos deputados", errado: "Sessões sem votação entravam na conta e baixavam a presença.", certo: "Elas saíram. No mandato atual, a presença mais comum passou de 87,1% para 94%. A dos mandatos desde 2003 também subiu.", link: `${REPOSITORIO}/pull/17` },
  { data: "2026-12-29", titulo: "Gastos com a cota em mandatos antigos", errado: "A Câmara publica alguns gastos com o sinal trocado, e eles diminuíam o total.", certo: "Agora entram como gasto nos números de 2009 a 2022.", link: `${REPOSITORIO}/pull/17` },
  { data: "2026-12-29", titulo: "Projetos e leis dos deputados", errado: "O número principal somava tudo o que a pessoa assinou, mesmo sem ser a autora principal. Nas leis, entravam outros tipos de documento.", certo: "O número principal conta só o primeiro autor, e só projeto conta como lei. O total assinado continua no perfil.", link: `${REPOSITORIO}/pull/17` },
  { data: "2026-12-29", titulo: "Contas de estados e cidades", errado: "Área sem informação aparecia como gasto zero, e valores absurdos da fonte entravam na conta.", certo: "Agora a tela diz que falta o dado ou que ele não é confiável.", link: `${REPOSITORIO}/pull/17` },
  { data: "2026-12-24", titulo: "Teste de afinidade", errado: "O teste comparava as respostas com as votações erradas e podia dar um resultado errado.", certo: "A comparação foi refeita e conferida com um cálculo separado.", link: `${REPOSITORIO}/pull/8` },
  { data: "2026-12-14", titulo: "Auxílio-moradia pago pela cota", errado: "Esse gasto era subtraído do total, em vez de somado.", certo: "O total subiu R$ 13 milhões, em 130 deputados, no mandato atual, e R$ 3 milhões, em 67 deputados, no anterior.", link: `${REPOSITORIO}/pull/5` },
  { data: "2026-12-13", titulo: "Deputados de licença", errado: "O tempo fora do cargo contava contra o deputado em votos, presença, projetos e gastos.", certo: "Só conta o tempo no cargo, e o perfil mostra os afastamentos.", link: `${REPOSITORIO}/commit/3d12f8b3` },
  { data: "2026-12-09", titulo: "Partido dos deputados", errado: "183 deputados apareciam com um partido antigo.", certo: "O partido passou a ser o atual.", link: `${REPOSITORIO}/commit/3d7c0cf3` },
];
