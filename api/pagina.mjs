// Página inteira para buscadores e robôs de IA, que não executam JavaScript: o index.html do site com o título,
// a descrição, o canonical, os dados estruturados e o conteúdo da tela pedida. Separado de previa.mjs porque a
// CDN guarda por URL, não por user-agent. Quem entra aqui é decidido em vercel.json.
import { ARQUIVO, CASAS, daCasa, explica, fraseReeleitos, GRUPOS, textos } from "../web/renovacao-regras.js";
import { ABERTURA_SEGUINDO, COMO_SEGUIR, SEGREDO_SEGUINDO, SOBRE_VOTOS_SEGUINDO, TITULO_SEGUINDO } from "../web/seguir-regras.js";
import { ABERTURA_CORRECOES, COMO_AVISAR, CORRECOES, ERRO_NA_FONTE, LINK_AVISAR, TITULO_CORRECOES } from "../web/correcoes-regras.js";
import { ABERTURA_DADOS, ARQUIVOS_DADOS, AVISO_DADOS, PASTA_DADOS, PEDIDO_DADOS, PERGUNTAS_DADOS, TITULO_DADOS } from "../web/dados-regras.js";
import { ABERTURA_REPRESENTA, SEGREDO_CEP, TITULO_BUSCA_REPRESENTA, TITULO_REPRESENTA } from "../web/representa-regras.js";
import { ABERTURA_VOTOU, ALCANCE, AVISO_VOTOS, FONTE_VOTOU, LIMITES, PASSOS_VOTOU, TITULO_ALCANCE, TITULO_BUSCA_VOTOU, TITULO_LIMITES, TITULO_VOTOS, TITULO_VOTOU, VOTOS } from "../web/como-votou-regras.js";
import { blocosGanhaDeputado, descricaoGanhaDeputado, TITULO_GANHA_DEPUTADO } from "../web/quanto-ganha-deputado-federal-regras.js";
import { blocosGanhaSenador, descricaoGanhaSenador, TITULO_GANHA_SENADOR } from "../web/quanto-ganha-senador-regras.js";
import { ABERTURA_GLOSSARIO, blocosGlossario, TERMOS, TITULO_GLOSSARIO } from "../web/glossario-regras.js";
import { ABERTURA_PRIVACIDADE, blocosPrivacidade, DATA_PRIVACIDADE, TITULO_PRIVACIDADE } from "../web/privacidade-regras.js";
import { ABERTURA_SOBRE, blocosSobre, TITULO_SOBRE } from "../web/sobre-regras.js";
import { ABERTURA_PERGUNTAS, blocosPerguntas, perguntas, TITULO_PERGUNTAS } from "../web/perguntas-frequentes-regras.js";
import { DESCRICAO_COMPARAR, TITULO_BUSCA_COMPARAR } from "../web/comparar-regras.js";
import { aberturaTrocas, ARQUIVO_TROCAS, CASAS_TROCAS, daCasaTrocas, FONTE_JANELA, frase, fraseJanela, NOTA_TROCAS, partidosDoMandato, TITULO_TROCAS, tituloTrocas } from "../web/trocas-regras.js";
import { ABERTURA_VOTADOS, arquivoVotados, cargoVotados, CARGOS_VOTADOS, NOTA_VOTADOS, TITULO_VOTADOS, votadosDe } from "../web/mais-votados-regras.js";
import { ARQUIVO as ARQUIVO_ANOS, LUGARES, MEDIAS, MEDIDAS as MEDIDAS_ANOS, posicaoDoBrasil, quemGovernou, ranking, temPaises, TITULO as TITULO_ANOS, ultimo } from "../web/linha-do-tempo-regras.js";
import { canonico, CARGOS_DE_LISTA, DOMINIO, enderecoDoPerfil, idDoPerfil } from "../web/canonico.js";
import { notaDosRankings } from "../web/rankings-listas.js";
import { jaComecou, legivel, mandatoAcabou, tituloSituacao } from "../web/eleitos-regras.js";
import { DE_UF, fmtBRL, fmtInt, fmtPct, milhar, NOME_UF, reais } from "../web/formato.js";
import { textoDaMetodologia } from "../web/metodologia.js";
import { NIVEIS, ROTULOS } from "../web/pensa-conta.js";
import { EIXOS } from "../web/pensa-dados.js";
import {
  acervoDaCamara, acervoDoSenado, contagemDoAcervo, dataCurta, detalheDoAcervo, resumoDoAcervo, TITULO_DO_ACERVO,
  agrupar, aoVivo, assuntosDaPauta, chaveMateria, classificar, contagemDeVotos, diaHora, diaIso, diaLegivel, foraDaLista, isDeliberativo,
  isPlenario, maisRecente, principalDe, proximoPasso, resolverAssunto, resumoDaAgenda, terminou, tituloSimples,
} from "../web/pautas-regras.js";
import { CARGOS, leitor, propostaDe, rankingPedido, SITE, telaDe } from "./_telas.mjs";
import { carregarProposta } from "./_proposta.mjs";
import { ler, semAoVivoVelho } from "./_camara.mjs";
import { cache, controleDe, enderecoDe } from "./previa.mjs";

const TETO = 700;
const UM = { presidente: "presidente", governador: "governador", senador: "senador", deputado: "deputado federal", estadual: "deputado estadual", prefeito: "prefeito", vereador: "vereador" };
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
const a = (href, texto) => `<a class="link" href="${esc(href)}">${esc(texto)}</a>`;
const p = (texto) => `<p>${esc(texto)}</p>`;
const h2 = (texto) => `<h2>${esc(texto)}</h2>`;
const ul = (itens) => (itens.length ? `<ul>${itens.map((i) => `<li>${i}</li>`).join("")}</ul>` : "");
const maiuscula = (t) => t.replace(/^./, (l) => l.toUpperCase());
const data = (iso) => iso.slice(0, 10).split("-").reverse().join("/");
// O nome do cargo "Presidente" não tem plural no cadastro.
const varios = (cargo) => (cargo === "presidente" ? "presidentes" : CARGOS[cargo].varios.toLowerCase());
const periodoDe = (n) => `${2023 + 4 * (n - 57)} a ${2027 + 4 * (n - 57)}`;
const doEstado = (uf) => `${DE_UF[uf]} ${NOME_UF[uf]}`;
/** O mais completo que couber em uns 60 caracteres. */
const caber = (...titulos) => titulos.find((t) => t.length <= 60) || titulos.at(-1);
const juntar = (itens) => (itens.length < 2 ? itens.join("") : `${itens.slice(0, -1).join(", ")} e ${itens.at(-1)}`);

class NaoExiste extends Error {}
const naoExiste = () => { throw new NaoExiste(); };
/** Arquivo que alguns mandatos não têm; qualquer outra falha continua sendo falha. */
const opcional = (promessa) => promessa.catch((e) => { if (e.message.startsWith("404 ")) return null; throw e; });

const inicio = ["Início", "/"];
const politicos = ["Políticos", "/politicos"];
const listaDe = (cargo) => [CARGOS[cargo].varios, `/politicos?cargo=${cargo}`];
const linksDeCargo = () => ul(CARGOS_DE_LISTA.map((c) => a(`/politicos?cargo=${c}`, CARGOS[c].varios)));
const linksDeEstado = (cargo) => ul(Object.keys(NOME_UF).filter((uf) => !(uf === "DF" && (cargo === "prefeito" || cargo === "vereador")))
  .map((uf) => a(cargo ? `/politicos?cargo=${cargo}&uf=${uf}` : `/estado/${uf}`, NOME_UF[uf])));

function hrefDe(x) {
  if (x.cargo === "deputado" || x.cargo === "senador") return `${enderecoDoPerfil(x.cargo, x.id, x.nome)}${x.n ? `?leg=${x.n}` : ""}`;
  const [uf, ...sq] = x.id.split("-");
  return `/eleito/${x.ano}/${x.cargo}/${uf}/${sq.join("-")}`;
}
const itensDe = (lista) => lista.slice(0, TETO).map((x) => `${a(hrefDe(x), x.nome)}${esc(`, ${[x.partido, x.municipio, x.cargo === "presidente" ? "" : x.uf].filter(Boolean).join(", ")}`)}`);
const porNome = (lista) => [...lista].sort((x, y) => x.nome.localeCompare(y.nome, "pt-BR"));
// Como na página: deputados e senadores são os que estão no cargo.
const noCargo = (lista) => porNome(lista.filter((x) => x.tse || x.noCargo));

const atualizadoEm = async (d) => (await d.json("meta.json")).gerado_em;

// ---------- Pessoa ----------
// Os mesmos nomes da tela (cargos.js, VOTO_CAMARA e VOTO_SENADO), que não carrega fora do navegador.
const VOTO_CAMARA = { S: "Sim", N: "Não", A: "Abstenção", O: "Obstrução", P: "Presidia a sessão" };
const VOTO_SENADO = { S: "Sim", N: "Não", A: "Abstenção", P: "Presente, não votou", M: "Em atividade do Senado", L: "De licença", F: "Faltou", X: "Presidia a sessão" };
/** Quantas votações o perfil lista para o robô: a página inteira tem de caber na função e ser lida até o fim. */
export const MAX_VOTOS = 40;
const FORA_DO_CARGO = "Não estava no cargo";

/** O voto do deputado em cada votação que decidiu o texto de uma proposta, da mais nova para a mais antiga.
 * `votos` são pares [posição em votacoes.json, letra]; `fora`, as faixas de posições em que não estava no cargo. */
export function votosDoDeputado(decisivas, votos, fora = []) {
  const dado = new Map(votos);
  return decisivas.map((v) => {
    const ausente = fora.some(([de, ate]) => v.i >= de && v.i <= ate);
    const [sigla, numero, ano, , ementa] = v.materia || [];
    const codigo = v.prop || (sigla ? `${sigla} ${numero}/${ano}` : "Proposta");
    return { i: v.i, codigo, href: `/proposta/${v.proposta}`, assunto: tituloSimples(ementa, 90).titulo, oQue: v.info.frase, data: v.data,
      voto: ausente ? FORA_DO_CARGO : VOTO_CAMARA[dado.get(v.i)] || "Ausente" };
  }).sort((a, b) => b.data.localeCompare(a.data) || b.i - a.i); // no mesmo dia, a última votação vem antes (2º turno antes do 1º)
}

/** O voto do senador em cada votação aberta: `letras` tem uma letra por votação de senado/votacoes.json, na mesma ordem. */
export function votosDoSenador(votacoes, letras) {
  return votacoes.map((v, i) => ({ i, codigo: v.id, href: v.url, assunto: tituloSimples(v.ementa, 90).titulo, oQue: String(v.o_que || "").replace(/[.\s]+$/, ""), data: v.data,
    voto: letras[i] === "." ? FORA_DO_CARGO : VOTO_SENADO[letras[i]] || "Sem registro" }))
    .sort((a, b) => b.data.localeCompare(a.data) || a.i - b.i); // o arquivo do Senado vem da mais recente para a mais antiga
}

/** Corta na última palavra que cabe, com reticências. */
const curta = (texto, max) => (texto.length <= max ? texto : `${texto.slice(0, max - 1).replace(/\s+\S*$/, "").replace(/[,.;:]$/, "")}…`);
/** A primeira opção que cabe em 160 caracteres; se nenhuma, a última cortada. */
const caber160 = (...opcoes) => opcoes.find((o) => o.length <= 160) || curta(opcoes.at(-1), 160);
const linhaDeVoto = (v) => `${v.href ? a(v.href, v.codigo) : esc(v.codigo)}${esc(`${v.assunto && v.assunto !== v.codigo ? `, ${v.assunto}` : ""}${v.assunto?.endsWith("…") ? "" : "."} ${v.oQue}, em ${data(v.data)}. Voto: ${v.voto}.`)}`;
async function deCongresso(d, cargo, id) {
  const x = (await d.pessoa(cargo, id)) || naoExiste();
  const pasta = x.n ? `${x.n}/` : "";
  const atual = await d.json("meta.json");
  const leg = x.n || atual.legislatura;
  const comeco = 2023 + 4 * (leg - 57);
  const periodo = `${comeco} a ${comeco + 4}`;
  const senador = cargo === "senador";
  const meta = await d.json(senador ? `${pasta}senado/meta.json` : `${pasta}meta.json`);
  const cob = meta.cobertura || {};
  const m = x.m;
  const noCargoHoje = !x.n && x.noCargo && !mandatoAcabou(atual.legislatura);
  const situacao = tituloSituacao(x, Boolean(x.n) || mandatoAcabou(atual.legislatura)) || (noCargoHoje ? "No cargo" : "");

  let quando = `Mandato de ${periodo}.`;
  let cotaTotal = m.cota_total;
  let lista = [], sobreALista = "", presenca = null;
  if (senador) {
    const s = await d.json(`${pasta}senado/senadores/${id}.json`);
    const abertas = await opcional(d.json(`${pasta}senado/votacoes.json`));
    if (abertas && typeof s.votos === "string" && s.votos.length === abertas.length && cob.votos !== "nao_publicado") {
      lista = votosDoSenador(abertas, s.votos);
      const secretas = meta.votacoes - meta.abertas;
      sobreALista = `O Senado fez ${fmtInt(abertas.length)} votações abertas, com o voto de cada um, neste período.${secretas > 0 ? ` Outras ${fmtInt(secretas)} foram secretas: o registro mostra quem votou, mas não o voto, e por isso elas não entram na lista.` : ""}`;
    }
    const anos = s.mandato.map((dia) => dia.slice(0, 4)).join(" a ");
    quando = `${s.suplente ? `Vaga de ${s.suplente_de}, mandato` : "Mandato"} de ${anos}. Números de ${periodo}.`;
    cotaTotal = s.gastos.reduce((soma, [, v]) => soma + v, 0);
  }
  else {
    // A mesma frase do topo do perfil (app.js, paginaDeputado).
    const cru = (await d.json(`${pasta}deputados.json`)).find((q) => String(q.id) === id);
    if (!m.inicio && cob.exercicio === "nao_publicado") quando += " A Câmara não publica as datas de entrada e saída deste mandato.";
    else if (m.dias) {
      const saiu = cru.no_cargo === false ? cru.saida?.[1] : m.fim;
      quando += ` ${noCargoHoje ? `No cargo desde ${data(m.inicio)}` : `No cargo entre ${data(m.inicio)} e ${data(saiu)}`}. Ao todo, ${fmtInt(m.dias)} dias.`;
    } else quando += " Sem período no cargo registrado.";
    const proprio = await opcional(d.json(`${pasta}deputados/${id}.json`));
    if (proprio?.votos && cob.votos !== "nao_publicado") {
      lista = votosDoDeputado(await decisivas(d, x.n), proprio.votos, proprio.fora || []);
      sobreALista = `A Câmara fez ${fmtInt(m.votacoes_janela ?? meta.votacoes)} votações com o voto de cada um neste mandato${m.votos != null ? `, e ${x.nome} votou em ${fmtInt(m.votos)}` : ""}. ${fmtInt(lista.length)} delas decidiram o texto de uma proposta.`;
    }
    if (cob.presenca !== "nao_publicado" && m.presenca_plenario != null) presenca = m.presenca_plenario;
  }

  // Só o que a tela mostra à vista, com a mesma precisão (app.js, blocoCusto; senado.js).
  const gastos = senador ? cob.gastos || (meta.cota_ate ? "completo" : "nao_publicado") : cob.gastos;
  const custo = senador ? null : await opcional(d.json(`${pasta}custo.json`));
  const completo = custo?.deputados[id]?.mensal != null;
  const comGasto = gastos !== "nao_publicado" && m.cota_mensal != null && (senador ? gastos !== "parcial" && cotaTotal > 0 : cotaTotal != null && (completo || gastos !== "parcial"));
  const votou = senador ? (cob.ausencias === "nao_publicado" ? null : m.votou_pct) : m.participacao_votos;
  const governo = senador ? m.governo_pct : m.alinhamento_governo;
  const proprios = cob.projetos === "nao_publicado" ? null : senador ? m.projetos_principal : m.projetos_peso_autor_principal ?? 0;
  const leis = cob.projetos === "nao_publicado" ? null : m.leis_principal;

  const tse = senador ? null : (await opcional(d.json(`${pasta}tse.json`)));
  const eleicao = tse?.deputados?.[id];
  // Como na página: sem candidatura nem bens anteriores, o bloco da eleição não aparece.
  const naTela = eleicao && (eleicao.cargo || eleicao.bens_antes != null);
  const concorreu = eleicao?.cargo ? ` (candidatura a ${eleicao.cargo.toLowerCase()})` : "";

  const partidos = partidosDoMandato(await opcional(d.json(ARQUIVO_TROCAS)), cargo, id, leg);
  const linhas = [
    ["Cargo", maiuscula(UM[cargo])], ["Partido", x.partido], ["Estado", NOME_UF[x.uf]], ["Situação", situacao],
    ["Votações em que votou", votou != null && `${Math.round(votou)} de cada 100`],
    ["Sessões do plenário em que esteve", presenca != null && `${Math.round(presenca)} de cada 100`],
    ["Votou como o governo pediu", governo != null && `${Math.round(governo)} de cada 100 vezes`],
    ["Votou igual à maioria do próprio partido", m.maioria_partido != null && `${Math.round(m.maioria_partido)} de cada 100 vezes`],
    [senador ? "Projetos de lei em que é o primeiro autor" : "Projetos em que é o primeiro autor", proprios != null && fmtInt(proprios)],
    ["Leis em que é o primeiro autor", leis != null && fmtInt(leis)],
    ["Gasto médio por mês com a cota", comGasto && reais(m.cota_mensal)],
    ["Quanto usou do limite da cota", !senador && comGasto && !completo && m.cota_teto_pct != null && `${Math.round(m.cota_teto_pct)}%`],
    [naTela && `Votos na eleição de ${tse.ano}${concorreu}`, naTela && eleicao.votos > 0 && fmtInt(eleicao.votos)],
    [naTela && `Bens declarados em ${tse.ano}`, naTela && eleicao.bens != null && (eleicao.bens ? milhar(eleicao.bens) : "nada declarado")],
  ].filter(([, v]) => v);

  const perguntas = [
    votou != null && [`Como ${x.nome} vota?`, `${x.nome} votou em ${Math.round(votou)} de cada 100 votações.${governo != null ? ` Votou como o governo pediu em ${Math.round(governo)} de cada 100 vezes.` : ""}${m.maioria_partido != null ? ` Votou igual à maioria do próprio partido em ${Math.round(m.maioria_partido)} de cada 100 vezes.` : ""}`],
    comGasto && [`Quanto ${x.nome} gasta da cota?`, `${x.nome} gastou em média ${reais(m.cota_mensal)} por mês com a cota. É a cota que paga despesas do mandato; salário e equipe não entram nessa conta.`],
    proprios != null && [`O que ${x.nome} propôs?`, `${x.nome} é o primeiro autor de ${fmtInt(proprios)} ${proprios === 1 ? "projeto" : "projetos"}${senador ? " de lei" : ""}.${leis != null ? ` Leis em que é o primeiro autor: ${fmtInt(leis)}.` : ""}`],
  ].filter(Boolean);

  const sigla = `${x.nome} (${x.partido}-${x.uf})`;
  const partes = [votou != null && "votos", presenca != null && "presença", comGasto && "gastos"].filter(Boolean);
  const fonte = senador ? a("https://www12.senado.leg.br/dados-abertos", "Dados abertos do Senado Federal") : a("https://dadosabertos.camara.leg.br/", "Dados abertos da Câmara dos Deputados");
  const resumo = `${maiuscula(UM[cargo])}, ${x.partido}, ${NOME_UF[x.uf]}. ${quando}`;
  // A resposta vem primeiro, com os números que a página mostra.
  const numeros = [
    votou != null && `votou em ${Math.round(votou)} de cada 100 votações`,
    presenca != null && `esteve em ${Math.round(presenca)} de cada 100 sessões do plenário`,
    governo != null && `votou como o governo pediu em ${Math.round(governo)} de cada 100 vezes`,
    comGasto && `gastou em média ${reais(m.cota_mensal)} por mês com a cota`,
  ].filter(Boolean);
  const resposta = numeros.length ? `${sigla}, ${UM[cargo]}, ${juntar(numeros)}, ${senador ? `de ${periodo}` : `no mandato de ${periodo}`}.` : `${sigla}, ${UM[cargo]}. Não há números publicados para o mandato de ${periodo}.`;
  const visiveis = lista.slice(0, MAX_VOTOS);
  const aoTodo = lista.length > visiveis.length ? ` Abaixo estão as ${visiveis.length} mais recentes de ${fmtInt(lista.length)}.` : lista.length ? " Abaixo estão todas, da mais recente para a mais antiga." : "";
  const endereco = `${enderecoDoPerfil(cargo, x.id, x.nome)}${x.n ? `?leg=${x.n}` : ""}`;
  return {
    titulo: x.n
      ? caber(`Como votou ${sigla}, de ${comeco} a ${comeco + 4}`, `Como votou ${x.nome}, de ${comeco} a ${comeco + 4}`, `${x.nome}, de ${comeco} a ${comeco + 4}`)
      : caber(`Como votou ${sigla}: ${juntar(partes) || "mandato"}`, `Como votou ${sigla}: votos e gastos`, `Como votou ${sigla}`, `Como votou ${x.nome}`),
    descricao: numeros.length ? caber160(...[2, 1].flatMap((n) => [`${sigla}, ${UM[cargo]}, ${juntar(numeros.slice(0, n))}.${lista.length ? " Veja o voto em cada proposta." : ""}`, `${sigla}, ${UM[cargo]}, ${juntar(numeros.slice(0, n))}.`])) : `${resumo}${situacao ? ` ${situacao}.` : ""}`,
    h1: `Como votou ${sigla}`,
    endereco,
    migalhas: [inicio, politicos, listaDe(cargo), [x.nome]],
    corpo: p(resposta) + p(`${resumo}${situacao ? ` ${situacao}.` : ""}`) + (partidos ? p(partidos) : "") +
      ul(linhas.map(([r, v]) => `<strong>${esc(r)}:</strong> ${esc(v)}`)) +
      (lista.length ? h2(`Como ${x.nome} votou em cada proposta`) + p(`${sobreALista}${aoTodo}`) + ul(visiveis.map(linhaDeVoto)) +
        (senador ? "" : p("Ausente quer dizer que não há voto dessa pessoa registrado na votação.")) : "") +
      perguntas.map(([q, r]) => h2(q) + p(r)).join("") +
      `<p>Fonte oficial: ${fonte}${naTela ? `; eleição e bens: ${a("https://dadosabertos.tse.jus.br/", "Tribunal Superior Eleitoral")}` : ""}. Dados de ${data(atual.gerado_em)}.</p>` +
      ul([a(`/estado/${x.uf}`, `Quem representa ${NOME_UF[x.uf]}`), a(`/politicos?cargo=${cargo}`, `Lista de ${varios(cargo)}`),
        a(`/comparar?${senador ? "cargo=senador&" : ""}a=${x.id}`, "Comparar com outro"), a("/como-meu-deputado-votou", "Como ler cada voto")]),
    pessoa: { nome: x.nome, cargo: noCargoHoje && UM[cargo], partido: x.partido, foto: x.fotos[0], atualizado: atual.gerado_em },
    dados: perguntas.length ? { "@type": "FAQPage", mainEntity: perguntas.map(([name, text]) => ({ "@type": "Question", name, acceptedAnswer: { "@type": "Answer", text } })) } : undefined,
  };
}

async function deEleito(d, ano, cargo, uf, sq) {
  const pedida = (await d.pessoa(cargo, `${uf}-${sq}`, ano)) || naoExiste();
  // Como na página: todas as eleições para o mesmo cargo no mesmo lugar, e os números da última que já começou.
  const outras = await Promise.all(pedida.tambem.filter((t) => typeof t[0] === "number" && t[1] === cargo && t[2] === (pedida.uf || "BR") && legivel(t[4]) === pedida.municipio)
    .map(([quando, , estado, outro]) => d.pessoa(cargo, `${estado}-${outro}`, quando)));
  const eleicoes = [...new Map([pedida, ...outras.filter(Boolean)].map((e) => [`${e.ano}/${e.id}`, e])).values()].sort((v, w) => w.ano - v.ano);
  const x = eleicoes.find((e) => jaComecou(cargo, e.ano)) || eleicoes[0];
  const futura = eleicoes.find((e) => !jaComecou(cargo, e.ano));
  const lugar = CARGOS[cargo].onde(x);
  const executivo = ["presidente", "governador", "prefeito"].includes(cargo);
  const m = x.m;
  const linhas = [
    ["Cargo", maiuscula(UM[cargo])], ["Partido", x.partido], ["Estado", NOME_UF[x.uf]], ["Cidade", x.municipio],
    ["Eleição", String(x.ano)],
    ["Votos", m.votos != null && fmtInt(m.votos)],
    [executivo ? "Dos votos válidos" : "", m.pct != null && fmtPct(m.pct)],
    ["Bens declarados", m.bens != null && (m.bens ? fmtBRL(m.bens) : "nada declarado")],
    ["Vice", x.vice && `${x.vice[0]} (${x.vice[1]})`],
  ].filter(([r, v]) => r && v);
  const sigla = [x.partido, cargo === "presidente" ? "" : x.uf].filter(Boolean).join("-");
  const nome = `${x.nome}${sigla ? ` (${sigla})` : ""}`;
  const base = `${nome}, ${UM[cargo]}`;
  const venceu = `Venceu a eleição para ${UM[cargo]} em ${juntar(eleicoes.map((e) => String(e.ano)).reverse())}.${futura ? ` O mandato da eleição de ${futura.ano} começa em ${futura.ano + 1}.` : ""}`;
  const resumo = `${x.partido ? `${x.partido}, ` : ""}${lugar}. ${venceu}`;
  return {
    titulo: caber(x.municipio ? `${base} de ${x.municipio}: votos e bens` : `${base}: votos e bens`, x.municipio ? `${base} de ${x.municipio}` : `${base} em ${x.ano}`, base, nome),
    descricao: resumo,
    h1: x.nome,
    migalhas: [inicio, politicos, listaDe(cargo), [x.nome]],
    corpo: p(resumo) + ul(linhas.map(([r, v]) => `<strong>${esc(r)}:</strong> ${esc(v)}`)) +
      p("O TSE informa quem venceu a eleição. Ele não diz se a pessoa assumiu ou se continua no cargo hoje.") +
      p("Os bens são informados pela própria pessoa, sem correção pela inflação; um aumento não indica irregularidade.") +
      `<p>Fonte oficial: ${a("https://dadosabertos.tse.jus.br/", "Tribunal Superior Eleitoral")}. Dados de ${data((await d.json("eleitos/meta.json")).gerado_em)}.</p>` +
      ul([...(!NOME_UF[x.uf] ? [] : [a(`/estado/${x.uf}`, `Quem representa ${NOME_UF[x.uf]}`)]), a(`/politicos?cargo=${cargo}`, `Lista de ${varios(cargo)}`),
        a(`/comparar?cargo=${cargo}&a=${x.id}.${x.ano}`, "Comparar com outro")]),
    pessoa: { partido: x.partido, foto: x.fotos[0] },
  };
}

// ---------- Listas ----------
/** A legislatura do endereço e se o mandato dela já acabou. */
async function mandatoEmTela(d) {
  const [guardada, { legislatura }] = await Promise.all([d.guardado(), d.json("meta.json")]);
  return { leg: guardada || legislatura, guardada, encerrado: Boolean(guardada) || mandatoAcabou(legislatura) };
}

async function dePoliticos(d, q, cargoFixo) {
  const cargo = cargoFixo || (CARGOS_DE_LISTA.includes(q.get("cargo")) ? q.get("cargo") : "");
  const uf = Object.hasOwn(NOME_UF, q.get("uf") || "") ? q.get("uf") : "";
  if (!cargo) {
    if (uf) return deEstado(d, uf);
    const resumo = "Presidente, governadores, senadores, deputados, prefeitos e vereadores, com dados oficiais, em linguagem simples e sem opinião.";
    return { titulo: "Políticos do Brasil, de presidente a vereador", descricao: resumo, h1: "Políticos", migalhas: [inicio, ["Políticos"]],
      corpo: p(resumo) + h2("Por cargo") + linksDeCargo() + h2("Por estado") + linksDeEstado() };
  }
  const info = CARGOS[cargo];
  const congresso = cargo === "deputado" || cargo === "senador";
  // Nos cargos com gente demais, a lista é por estado.
  const porEstado = info.porEstado && !uf;
  const todos = porEstado ? [] : (await d.lista(cargo, { ano: q.get("ano"), uf })).filter((x) => !uf || cargo === "presidente" || x.uf === uf);
  const lista = noCargo(todos);
  const onde = uf && cargo !== "presidente" ? ` ${doEstado(uf)}` : "";
  const nomes = lista.length === 1 ? UM[cargo] : varios(cargo);
  let resumo = porEstado ? `Escolha o estado para ver ${varios(cargo)}.`
    : `${fmtInt(lista.length)} ${nomes}${onde} ${lista.length === 1 ? "que venceu a eleição" : "que venceram a eleição"}${lista[0]?.ano ? ` de ${lista[0].ano}` : ""}.`;
  if (congresso) {
    // A frase da contagem na tela (politicos.js).
    const { encerrado, leg } = await mandatoEmTela(d);
    const quando = lista.length < todos.length ? (encerrado ? `no fim do mandato de ${periodoDe(leg)}` : "no cargo hoje") : `de ${periodoDe(leg)}`;
    resumo = `${fmtInt(lista.length)} ${nomes}${onde} ${quando}.`;
  }
  return {
    titulo: caber(`${info.varios}${onde}: ${congresso ? "votos e gastos" : "votos e bens"}`, `${info.varios}${onde}`),
    descricao: `${resumo} ${congresso ? "Veja como votam, o que propõem e quanto gastam." : "Veja quem venceu, com quantos votos e os bens que declarou."}`,
    h1: `${info.varios}${onde}`,
    migalhas: onde ? [inicio, politicos, listaDe(cargo), [NOME_UF[uf]]] : [inicio, politicos, [info.varios]],
    corpo: p(resumo) + ul(itensDe(lista)) + (cargo === "presidente" ? "" : h2("Por estado") + linksDeEstado(cargo)) + h2("Outros cargos") + linksDeCargo(),
  };
}

async function deEstado(d, uf) {
  if (!Object.hasOwn(NOME_UF, uf)) naoExiste();
  const cargos = ["governador", "senador", "deputado"];
  const listas = await Promise.all(cargos.map(async (c) => noCargo((await d.lista(c)).filter((x) => x.uf === uf))));
  const artigo = { do: "o ", da: "a ", de: "" }[DE_UF[uf]];
  const resumo = `Governador, senadores, deputados, prefeitos e vereadores ${doEstado(uf)}, com dados oficiais, em linguagem simples e sem opinião.`;
  return {
    titulo: caber(`Políticos ${doEstado(uf)}: governador, senadores e deputados`, `Políticos ${doEstado(uf)}`),
    descricao: resumo,
    h1: `Quem ${(await mandatoEmTela(d)).encerrado ? "representou" : "representa"} ${artigo}${NOME_UF[uf]}`,
    migalhas: [inicio, politicos, [NOME_UF[uf]]],
    corpo: p(resumo) + cargos.map((c, i) => h2(CARGOS[c].varios) + ul(itensDe(listas[i]))).join("") +
      h2("Mais cargos") + ul(CARGOS_DE_LISTA.filter((c) => c !== "presidente" && !(uf === "DF" && (c === "prefeito" || c === "vereador")))
        .map((c) => a(`/politicos?cargo=${c}&uf=${uf}`, `${CARGOS[c].varios} ${doEstado(uf)}`))),
  };
}

// ---------- Propostas ----------
/** As votações que decidiram o texto de alguma proposta, no mandato `n` (vazio: o atual). */
export async function decisivas(d, n) {
  const pasta = n ? `${n}/` : "";
  const [todas, materias] = await Promise.all([d.json(`${pasta}votacoes.json`), opcional(d.json(`${pasta}materias.json`)).then((m) => m || {})]);
  return todas.map((v, i) => ({ ...v, i, proposta: propostaDe(materias, v), materia: materias[v.id.split("-")[0]], info: classificar(v.descricao, v.aprovacao) }))
    .filter((v) => v.info.peso >= 8 && /^\d+$/.test(v.proposta));
}

const placarDe = (descricao) => {
  const [, sim, nao] = /Sim:\s*(\d+)[;,.]?\s*N[ãa]o:\s*(\d+)/i.exec(descricao) || [];
  return nao ? { sim: Number(sim), nao: Number(nao) } : null;
};
const TIPOS_DE_VOTO = ["Sim", "Não", "Abstenção", "Obstrução"];
/** A lista de nomes de uma votação, como a Câmara publica: quem votou Sim, quem votou Não e os demais. Com `links`, cada nome leva ao perfil. */
export function listaNominal(votos, links) {
  const nomes = new Map();
  for (const v of votos || []) {
    const q = v.deputado_;
    if (!q?.nome || !v.tipoVoto) continue;
    const tipo = TIPOS_DE_VOTO.includes(v.tipoVoto) ? v.tipoVoto : "Outros registros";
    const texto = `${q.nome} (${[q.siglaPartido, q.siglaUf].filter(Boolean).join("-")})`;
    nomes.set(tipo, [...(nomes.get(tipo) || []), { nome: q.nome, html: links && q.id ? a(enderecoDoPerfil("deputado", q.id, q.nome), texto) : esc(texto) }]);
  }
  return [...TIPOS_DE_VOTO, "Outros registros"].filter((t) => nomes.has(t)).map((t) => {
    const lista = nomes.get(t).sort((x, y) => x.nome.localeCompare(y.nome, "pt-BR"));
    const titulo = t === "Sim" ? "Quem votou Sim" : t === "Não" ? "Quem votou Não" : t;
    return `<h3>${esc(`${titulo}: ${fmtInt(lista.length)}`)}</h3>${ul(lista.map((x) => x.html))}`;
  }).join("");
}

async function deProposta(d, pedido) {
  const atuais = await decisivas(d);
  const doParecer = (await d.json("votacoes.json")).find((v) => String(v.idProp) === pedido);
  const id = doParecer ? propostaDe(await d.json("materias.json"), doParecer) : pedido;
  let votos = atuais.filter((v) => v.proposta === id);
  const doMandato = votos.length > 0;
  if (!votos.length) {
    const { anteriores } = await d.json("meta.json");
    votos = (await Promise.all(anteriores.map((n) => decisivas(d, n)))).flat().filter((v) => v.proposta === id);
  }
  votos.sort((v, w) => w.data.localeCompare(v.data) || w.i - v.i); // no mesmo dia, a última votação vem antes (2º turno antes do 1º)
  // A lista de nomes é a da votação mais recente que decidiu o texto. A Câmara às vezes não a entrega: a página sai sem ela.
  const principal = votos[0];
  const [x, nomes] = await Promise.all([carregarProposta(id), principal ? ler(`/votacoes/${principal.id}/votos`).then((r) => r.dados, () => null) : null]);
  if (x.naoExiste) naoExiste();
  if (!x.codigo) throw new Error(`Câmara sem resposta para a proposta ${id}`);
  const linhas = votos.map((v) => {
    const placar = placarDe(v.descricao);
    return `${v.info.frase}, em ${data(v.data)}${placar ? `: ${placar.sim} Sim e ${placar.nao} Não` : ""}.`;
  });
  const placar = principal && placarDe(principal.descricao);
  const nominal = Array.isArray(nomes) && nomes.length ? listaNominal(nomes, doMandato) : "";
  const resposta = principal && `${x.codigo}: na votação de ${data(principal.data)}, ${principal.info.frase.charAt(0).toLowerCase()}${principal.info.frase.slice(1)}${placar ? `, por ${placar.sim} votos Sim a ${placar.nao} Não` : ""}.${nominal ? " Veja abaixo quem votou Sim e quem votou Não." : ""}`;
  return {
    titulo: nominal ? caber(`${x.codigo}: quem votou sim e quem votou não`, `${x.codigo}: como os deputados votaram`) : principal ? caber(`${x.codigo}: como os deputados votaram`, `${x.codigo}: votação`) : caber(`${x.codigo}: ${x.titulo}`, `${x.codigo}: em que pé está`),
    descricao: principal ? curta(`${resposta.replace(" Veja abaixo quem votou Sim e quem votou Não.", "")} ${x.titulo}.`, 160) : `${x.codigo}. ${x.situacao ? `Situação: ${x.situacao}. ` : ""}Veja em que pé está.`,
    h1: nominal ? `${x.codigo}: quem votou sim e quem votou não` : principal ? `${x.codigo}: como os deputados votaram` : `${x.codigo}: ${x.titulo}`,
    migalhas: [inicio, ["Pautas", "/pautas"], [x.codigo]],
    corpo: (resposta ? p(resposta) : "") + p(`${x.titulo}.`) + (x.situacao ? p(`Situação: ${x.situacao}.`) : "") + (x.ementa ? h2("O texto oficial resume assim") + p(x.ementa) : "") +
      (linhas.length ? h2("Como os deputados votaram") + ul(linhas.map(esc)) : "") +
      (nominal ? h2(`Voto de cada deputado em ${data(principal.data)}`) + p(`${principal.info.frase}. Lista da Câmara dos Deputados, em ordem alfabética.`) + nominal : "") +
      `<p>Fonte oficial: ${a(`https://www.camara.leg.br/proposicoesWeb/fichadetramitacao?idProposicao=${id}`, `${x.codigo} na Câmara dos Deputados`)}. Dados de ${data(await atualizadoEm(d))}.</p>` +
      ul([a("/pautas", "Outras propostas"), a("/como-meu-deputado-votou", "Como ler cada voto")]),
  };
}

// ---------- Já votadas ----------
/** A tela "Já votadas" (acervo.js): o mandato `n` (vazio: o atual, `leg`), das duas Casas, da mais nova para a mais antiga. */
async function deAcervo(d, n, leg) {
  const pasta = n ? `${n}/` : "";
  const [camara, materias, senado, totais] = await Promise.all([
    d.json(`${pasta}votacoes.json`), d.json(`${pasta}materias.json`).catch(() => ({})), d.json(`${pasta}senado/votacoes.json`),
    d.json("totais.json").catch(() => null),
  ]);
  const propostas = [...acervoDaCamara(camara, materias, (id) => `/proposta/${id}`), ...acervoDoSenado(senado)].sort((x, y) => y.data.localeCompare(x.data));
  const resumo = resumoDoAcervo(totais);
  return {
    titulo: caber(`${TITULO_DO_ACERVO} | ${SITE}`, TITULO_DO_ACERVO),
    descricao: resumo,
    h1: TITULO_DO_ACERVO,
    corpo: p(resumo) + p(contagemDoAcervo(propostas.length, `de ${periodoDe(leg)}`)) +
      ul(propostas.slice(0, 30).map((x) => `${x.href ? a(x.href, x.titulo) : esc(x.titulo)} ${esc(`(${x.casa}, ${dataCurta(x.data)}). ${detalheDoAcervo(x)}`)}`)),
  };
}

// ---------- Telas fixas ----------
/** Fontes citadas nos dados estruturados da metodologia. */
const FONTES = [
  "https://dadosabertos.camara.leg.br/",
  "https://www12.senado.leg.br/dados-abertos",
  "https://portaldatransparencia.gov.br/",
  "https://siconfi.tesouro.gov.br/",
  "https://datasus.saude.gov.br/informacoes-de-saude-tabnet/",
  "https://www.gov.br/inep/pt-br/areas-de-atuacao/pesquisas-estatisticas-e-indicadores/ideb",
  "https://sidra.ibge.gov.br/",
  "https://terrabrasilis.dpi.inpe.br/",
  "http://www.ipeadata.gov.br/",
  "https://dadosabertos.almg.gov.br/",
  "https://www.saopaulo.sp.leg.br/",
  "https://dadosabertos.tse.jus.br/",
  "https://commons.wikimedia.org/",
];
const FIXAS = {
  pautas: ["O que a Câmara está decidindo", "Acompanhe as votações recentes e a próxima pauta, explicadas em linguagem simples.", "Pautas"],
  afinidade: ["Quem vota mais parecido com você?", "Responda como votaria em propostas reais e veja os deputados que votam mais parecido.", "Como você votaria"],
  pensa: ["O que você pensa sobre política?", "Teste de 24 a 96 afirmações: veja de qual campo político suas respostas ficam mais perto e quem pensa parecido. É uma estimativa, não um rótulo definitivo.", "O que você pensa"],
  rankings: ["Rankings dos políticos", "De presidente a vereador: quem está nas pontas de cada lista, cada cargo comparado só com ele mesmo.", "Rankings"],
  jogos: ["Aprenda política jogando", "Cinco jogos com dados oficiais, de presidente a vereador.", "Jogos"],
  comparar: ["Compare dois políticos", DESCRICAO_COMPARAR, "Comparar", TITULO_BUSCA_COMPARAR],
  metodologia: ["De onde vêm os números", "As fontes oficiais, como cada conta é feita e o que ainda falta.", "Metodologia"],
};
/** O mesmo `h` das telas, em texto, para o que é montado por módulo comum. */
const h = (tag, { class: classe, href } = {}, ...filhos) => ({
  html: `<${tag}${classe ? ` class="${classe}"` : ""}${href ? ` href="${esc(href)}"` : ""}>${filhos.flat(Infinity).filter((f) => f != null && f !== false).map((f) => f.html ?? esc(f)).join("")}</${tag}>`,
});

async function deMetodologia(d) {
  const { guardada } = await mandatoEmTela(d);
  const pasta = guardada ? `${guardada}/` : "";
  const ler = (arquivo) => d.json(`${pasta}${arquivo}`);
  const [meta, medianas, afinidade, custo, presenca, relatorias, senado, base] = await Promise.all([
    ler("meta.json"), ler("medianas.json"), opcional(ler("afinidade.json")), opcional(ler("custo.json")), opcional(ler("presenca.json")),
    opcional(ler("relatorias.json")), opcional(ler("senado/meta.json")), opcional(d.json("totais.json")),
  ]);
  if (!afinidade && !guardada) throw new Error("sem afinidade.json");
  const partes = textoDaMetodologia(h, { atual: !guardada, meta, medianas, afinidade: afinidade || { pautas: [] }, custo, presenca, relatorias, senado, base });
  return partes.flat(Infinity).filter(Boolean).map((x) => x.html).join("");
}

// ---------- Agora na Câmara ----------
/** A tela padrão de /pautas: o que vai ser votado, o que acabou de ser decidido e as comissões. */
async function agoraNaCamara() {
  const get = (caminho) => ler(caminho).then((r) => r.dados);
  const [{ dados: agenda, quando }, votacoes] = await Promise.all([
    ler(`/eventos?dataInicio=${diaIso()}&dataFim=${diaIso(14)}&itens=100&ordem=ASC&ordenarPor=dataHoraInicio`),
    get("/votacoes?itens=100&ordem=DESC&ordenarPor=dataHoraRegistro"),
  ]);
  const eventos = semAoVivoVelho(agenda, quando).filter((e) => isDeliberativo(e) && !terminou(e)).sort((x, y) => x.dataHoraInicio.localeCompare(y.dataHoraInicio));
  const plenario = eventos.filter(isPlenario);
  const vivo = plenario.find(aoVivo);
  const primeira = vivo || plenario[0];
  const titulo = (id, texto) => (id ? a(`/proposta/${id}`, texto) : esc(texto));

  let proximas = "";
  if (primeira) {
    const assuntos = assuntosDaPauta((await get(`/eventos/${primeira.id}/pauta`)) || []);
    const quem = (primeira.orgaos || []).some((o) => o.sigla === "CN") ? "Congresso (deputados e senadores)" : "Plenário (todos os deputados)";
    proximas = h2("Vai ser votado") + p(`${diaHora(primeira.dataHoraInicio)}: ${quem}`) +
      (assuntos.length ? ul(assuntos.slice(0, 6).map(({ prop, status }) => {
        const { titulo: nome, altera } = tituloSimples(prop.ementa);
        const codigo = `${prop.siglaTipo} ${prop.numero}/${prop.ano}`;
        return `${esc(status.rotulo)}: ${titulo(prop.id, nome || codigo)}${esc(` (${codigo})${altera ? `. Altera: ${altera}` : ""}`)}`;
      })) : p("A Câmara ainda não publicou os assuntos desta reunião.")) +
      plenario.filter((e) => e !== primeira).map((e) => p(`Depois: ${diaHora(e.dataHoraInicio)}`)).join("");
  }

  const grupos = agrupar(votacoes || []).slice(0, 8);
  const assuntos = new Map();
  let semAssunto = 0;
  let falhas = 0;
  const resolvidos = await Promise.all(grupos.map((g) => resolverAssunto(get, g).catch(() => { falhas++; return undefined; })));
  resolvidos.forEach((r, i) => {
    if (r === null) semAssunto += grupos[i].votos.length;
    if (!r) return;
    const chave = chaveMateria(r.ref);
    const assunto = assuntos.get(chave) || { ...r, votos: [] };
    assunto.prop ||= r.prop;
    assunto.votos.push(...grupos[i].votos);
    assuntos.set(chave, assunto);
  });
  if (falhas && !assuntos.size) throw new Error("Câmara sem resposta para as últimas votações");
  await Promise.all([...assuntos.values()].map(async (x) => {
    x.principal = principalDe(x.votos);
    x.data = x.votos.map((v) => v.dataHoraRegistro).sort().at(-1);
    x.lista = await get(`/votacoes/${encodeURIComponent(x.principal.id)}/votos`).catch(() => null);
  }));
  const decididos = [...assuntos.values()].sort(maisRecente).map((x) => {
    const { info } = x.principal;
    const { titulo: nome, altera } = tituloSimples(x.prop?.ementa);
    const codigo = chaveMateria(x.ref);
    const depois = proximoPasso(x.ref.sigla, info.tipo, x.prop?.statusProposicao?.descricaoSituacao);
    const n = x.lista?.length > 0 && contagemDeVotos(x.lista);
    return `<h3>${titulo(x.prop?.id, nome || codigo)}</h3>` + p(info.rotulo || "Em discussão") +
      (altera ? p(`Altera: ${altera}`) : "") +
      (n ? p(`${n.sim} a favor${n.outros ? ", " : " e "}${n.nao} contra${n.outros ? ` e ${n.outros} ${n.outros > 1 ? "outros" : "outro"}` : ""}`) : "") +
      (x.lista && !n ? p("Votação sem registro individual: não dá para saber como cada deputado votou.") : "") +
      (depois ? p(`E agora? ${depois}`) : "") +
      p(`${codigo}, ${diaLegivel(x.data)}`);
  }).join("") + (semAssunto ? p(foraDaLista(semAssunto)) : "");

  const comissoes = eventos.filter((e) => !isPlenario(e)).slice(0, 5)
    .map((e) => esc(`${(e.orgaos || []).map((o) => o.nome || o.apelido || o.sigla).join(", ")}: ${diaHora(e.dataHoraInicio)}`));

  return p(resumoDaAgenda(vivo, primeira)) + ul([a("/pautas?ver=historico", "Já votadas")]) + proximas +
    (decididos ? h2("Acabou de ser decidido") + decididos : "") +
    (comissoes.length ? h2("Nas comissões") + p("Grupos menores de deputados que analisam os projetos antes do Plenário.") + ul(comissoes) : "");
}

/** Cada lista inteira, na ordem da tela; sem cargo no endereço, o índice de todas elas. */
async function deRankings(d, q) {
  const [h1, texto] = FIXAS.rankings;
  const n = await d.guardado();
  const link = (busca, nome) => a(`/rankings?${new URLSearchParams({ ...busca, ...(n && { leg: n }) })}`, nome);
  const fim = ul([a("/politicos", "Políticos"), a("/metodologia", "De onde vêm os números")]);
  const r = await rankingPedido(d, q);
  if (!r) {
    const doCargo = await Promise.all(CARGOS_DE_LISTA.map(async (cargo) => {
      const { listas, servem } = await rankingPedido(d, new URLSearchParams({ cargo }));
      return h2(CARGOS[cargo].varios) + (servem.length ? ul(servem.map((lista) => link({ cargo, lista }, listas[lista].titulo))) : ul([link({ cargo }, "Escolha o estado")]));
    }));
    return { titulo: `${h1} | ${SITE}`, descricao: texto, h1, migalhas: [inicio, ["Rankings"]], corpo: p(texto) + doCargo.join("") + fim };
  }
  const { cargo, uf, municipio, listas, servem, chave, cfg, itens } = r;
  const lugar = { ...(uf && { uf }), ...(municipio && { cidade: municipio }) };
  const migalhas = [inicio, ["Rankings", "/rankings"]];
  const outros = h2("Outros cargos") + ul(CARGOS_DE_LISTA.filter((c) => c !== cargo).map((c) => link({ cargo: c }, `Rankings: ${CARGOS[c].varios.toLowerCase()}`)));
  const estados = CARGOS[cargo].porEstado ? h2("Por estado") + ul(Object.keys(NOME_UF).filter((x) => x !== "DF" || cargo === "estadual").map((x) => link({ cargo, uf: x }, NOME_UF[x]))) : "";
  if (!itens.length) {
    const falta = cargo === "vereador" ? "Vereador só é comparado com quem é da mesma cidade: escolha o estado e a cidade na página." : r.comGente ? "Ainda não há dado publicado para esta lista." : "Escolha o estado: cada assembleia é comparada só com ela mesma.";
    const nome = `Rankings: ${r.quem.toLowerCase()}`;
    return { titulo: `${nome} | ${SITE}`, descricao: `${nome}. ${falta}`, h1: nome, migalhas: [...migalhas, [CARGOS[cargo].varios]], corpo: p(falta) + estados + outros + fim, endereco: `/rankings?cargo=${cargo}` };
  }
  const valor = (x) => [cfg.val(x), cfg.unid(x)].filter(Boolean).join(" ");
  const dePessoa = (x) => [x.partido, x.mandato, x.municipio, cargo === "presidente" ? "" : x.uf].filter(Boolean).join(", ");
  const { pos: ultima } = itens.at(-1);
  // Com muita gente empatada na ponta, citar um nome só enganaria.
  const ponta = (pos, rotulo) => {
    const la = itens.filter((i) => i.pos === pos);
    return la.length > 3 ? "" : `${rotulo}: ${juntar(la.map(({ d: x }) => `${x.nome} (${dePessoa(x)})`))}, ${valor(la[0].d)}.`;
  };
  const resumo = [ponta(1, cfg.pontas?.[0] || "Em primeiro lugar"), cfg.pontas && ultima > 1 && ponta(ultima, cfg.pontas[1])].filter(Boolean).join(" ");
  const { dias_minimos: minimo = 365 } = await d.json(`${n ? `${n}/` : ""}meta.json`);
  const titulo = `${cfg.titulo} ${r.quem}`;
  const mostrados = itens.slice(0, TETO);
  return {
    titulo: caber(`${titulo} | ${SITE}`, titulo), h1: cfg.titulo, migalhas: [...migalhas, [`${CARGOS[cargo].varios}: ${cfg.aba.toLowerCase()}`]],
    descricao: `${r.topo}. ${resumo || cfg.sub}`,
    corpo: p(`${r.topo}.`) + (resumo ? p(resumo) : "") + p(cfg.sub)
      + `<ol>${mostrados.map(({ d: x, pos }) => `<li value="${pos}">${a(hrefDe(x), x.nome)}${esc(`, ${dePessoa(x)}: ${valor(x)}`)}</li>`).join("")}</ol>`
      + p(notaDosRankings(cargo, { tempo: minimo >= 365 ? "1 ano" : `${minimo} dias`, semDatas: itens.every((i) => i.d.semDatas) }))
      + h2("Outras listas do mesmo cargo") + ul(servem.filter((k) => k !== chave).map((lista) => link({ cargo, lista, ...lugar }, listas[lista].titulo))) + estados + outros + fim,
    dados: { "@type": "ItemList", name: titulo, description: cfg.sub, numberOfItems: mostrados.length, itemListElement: mostrados.slice(0, 50).map(({ d: x, pos }) => ({ "@type": "ListItem", position: pos, name: x.nome, url: `${DOMINIO}${hrefDe(x)}` })) },
    endereco: `/rankings?${new URLSearchParams({ cargo, lista: chave, ...lugar })}`,
  };
}

/** O teste "O que você pensa", com os números e nomes do próprio teste. */
function textoDoPensa() {
  const [curto, medio, completo] = NIVEIS;
  return h2("Como é o teste") + p(`Você responde se concorda ou discorda de afirmações sobre ${EIXOS.length} temas. O resultado mostra de qual campo político suas respostas ficam mais perto e quem pensa parecido.`)
    + h2("Três níveis") + p(`Você pode parar em ${curto}, ${medio} ou ${completo} afirmações. Com mais respostas, a estimativa fica mais precisa.`)
    + h2("Os cinco rótulos") + ul(ROTULOS.map(esc))
    + h2("É uma estimativa") + p("O resultado é uma estimativa aproximada, baseada em fontes de ciência política. Descreve as respostas, não a pessoa, e não é um rótulo definitivo.")
    + ul([a("/metodologia", "Como funciona o teste e quais são as fontes")]);
}

async function deFixa(d, rota, q) {
  const [h1, texto, nome, titulo = h1] = FIXAS[rota];
  const tela = { titulo: caber(`${titulo} | ${SITE}`, titulo), descricao: texto, h1, migalhas: [inicio, [nome]], corpo: p(texto) };
  if (rota === "pautas") {
    const { guardada, leg } = await mandatoEmTela(d);
    if (!guardada && q.get("ver") !== "historico") tela.corpo = await agoraNaCamara();
    else Object.assign(tela, await deAcervo(d, guardada, leg));
  }
  if (rota === "metodologia") {
    const gerado = await atualizadoEm(d);
    tela.corpo = await deMetodologia(d);
    tela.dados = { "@type": "Dataset", name: h1, description: texto, dateModified: gerado, isBasedOn: FONTES };
  }
  if (rota === "pensa") tela.corpo += textoDoPensa();
  if (rota === "comparar" || rota === "jogos") tela.corpo += h2("Por cargo") + linksDeCargo();
  tela.corpo += ul([a("/politicos", "Políticos"), a("/metodologia", "De onde vêm os números")].filter((l) => !l.includes(`href="/${rota}"`)));
  return tela;
}

/** Quem chega, quem fica e quem sai, com todos os nomes. */
async function deRenovacao(d) {
  const [dados, { legislatura }] = await Promise.all([d.json(ARQUIVO), d.json("meta.json")]);
  const { titulo, tituloAba, abertura, quando } = textos(dados);
  const link = ([cargo, id, leg], nome) => a(`${enderecoDoPerfil(cargo, id, nome)}${leg === legislatura ? "" : `?leg=${leg}`}`, nome);
  const item = (x) => `${x.perfil ? link(x.perfil, x.nome) : esc(x.nome)}${esc(`, ${[x.partido, x.uf, x.detalhe, x.etiqueta].filter(Boolean).join(", ")}`)}`;
  const daVez = Object.keys(CASAS).map((casa) => {
    const c = daCasa(dados, casa);
    return h2(CASAS[casa].nome) + p(c.frase) + (c.nota ? p(c.nota) : "")
      + Object.entries(GRUPOS).map(([g, rot]) => `<h3>${esc(`${rot} ${CASAS[casa].na}: ${c[g].length}`)}</h3>${p(explica(g, casa))}${ul(c[g].map(item))}`).join("");
  });
  return {
    titulo: caber(`${tituloAba} | ${SITE}`, tituloAba), h1: titulo, migalhas: [inicio, politicos, ["Quem chega e quem sai"]],
    descricao: `${Object.keys(CASAS).map((casa) => fraseReeleitos(dados, casa)).join(" ")} ${abertura} Veja, nome por nome, quem chega, quem fica e quem sai da Câmara e do Senado.`,
    corpo: p(abertura) + daVez.join("") + p(quando) + ul([a("/politicos", "Políticos"), a("/metodologia", "De onde vêm os números")]),
    dados: { "@type": "Dataset", name: titulo, description: `${abertura} Lista de quem chega, quem fica e quem sai da Câmara dos Deputados e do Senado Federal.`, dateModified: dados.gerado_em,
      isBasedOn: ["https://dadosabertos.tse.jus.br/", "https://dadosabertos.camara.leg.br/", "https://www12.senado.leg.br/dados-abertos"] },
  };
}

/** Todas as medidas em uma página só: o canônico não separa por assunto. */
async function deAnos(d) {
  const dados = await d.json(ARQUIVO_ANOS);
  const { anos, governos } = dados;
  const abertura = `O Brasil ano a ano desde ${anos[0]}, com quem governava em cada ano e a comparação com outros países. O número de um ano não é obra só de quem governava.`;
  const secoes = Object.entries(MEDIDAS_ANOS).map(([chave, m]) => {
    const x = dados.medidas[chave], i = ultimo(x), lista = temPaises(x) ? ranking(dados, chave, "mundo", i) : [];
    const linhas = anos.flatMap((ano, k) => (x.series.brasil[k] == null ? [] : [esc(`${ano}: ${m.fmt(x.series.brasil[k])}. ${quemGovernou(governos, ano)}.${Object.keys(LUGARES).filter((l) => x.series[l]?.[k] != null).map((l) => ` ${MEDIAS[l]}: ${m.fmt(x.series[l][k])}.`).join("")}`)]));
    return h2(`${m.nome}: ${m.pergunta}`) + p(`${m.medida} ${m.aviso} ${m.fonte(x)}`) + `<h3>Brasil, ano a ano</h3>${ul(linhas)}`
      + (lista.length ? `<h3>${esc(`Quem ${m.mais}?`)}</h3>${p(`${posicaoDoBrasil(lista, anos[i], "mundo", m.janela)} O primeiro da lista é o maior número, não o melhor.`)}${ul(lista.slice(0, 10).map((l) => esc(`${l.pos}º ${l.nome}: ${m.fmt(l.valor)}${l.ano ? ` (${l.ano})` : ""}`)))}` : "");
  });
  return {
    titulo: caber(`${TITULO_ANOS}: PIB, inflação, pobreza e juros por governo | ${SITE}`, `${TITULO_ANOS}, por governo | ${SITE}`), h1: TITULO_ANOS, migalhas: [inicio, [TITULO_ANOS]],
    descricao: `PIB por habitante, renda, pobreza, inflação, desemprego, juros e contas do governo no Brasil, de ${anos[0]} a ${anos.at(-1)}, com o governo de cada ano e outros países.`,
    corpo: p(abertura) + secoes.join("") + ul([a("/dados-abertos", "Dados para a sua IA"), a("/metodologia", "De onde vêm os números")]),
    dados: { "@type": "Dataset", name: `${TITULO_ANOS}: Brasil, ${anos[0]} a ${anos.at(-1)}`, description: abertura, dateModified: dados.gerado_em, temporalCoverage: `${anos[0]}/${anos.at(-1)}`, spatialCoverage: "Brasil",
      variableMeasured: Object.values(MEDIDAS_ANOS).map((m) => `${m.nome} (${m.unidade})`),
      isBasedOn: ["https://data.worldbank.org/", "http://www.ipeadata.gov.br/", "https://dadosabertos.bcb.gov.br/", "https://terrabrasilis.dpi.inpe.br/"] },
  };
}

function deSeguindo() {
  return {
    titulo: `${TITULO_SEGUINDO}: acompanhe um político sem cadastro | ${SITE}`, h1: TITULO_SEGUINDO, migalhas: [inicio, politicos, [TITULO_SEGUINDO]],
    descricao: ABERTURA_SEGUINDO,
    corpo: p(ABERTURA_SEGUINDO) + h2("Como seguir") + p(COMO_SEGUIR) + p(SEGREDO_SEGUINDO) + h2("O que aparece") + p(SOBRE_VOTOS_SEGUINDO) +
      ul([a("/politicos", "Políticos"), a("/quem-me-representa", "Quem me representa"), a("/metodologia", "De onde vêm os números")]),
    dados: { "@type": "WebPage", name: TITULO_SEGUINDO, description: ABERTURA_SEGUINDO },
  };
}

function deCorrecoes() {
  return {
    titulo: `${TITULO_CORRECOES}: o que já mudou e como avisar de um erro | ${SITE}`, h1: TITULO_CORRECOES, migalhas: [inicio, [TITULO_CORRECOES]],
    descricao: ABERTURA_CORRECOES,
    corpo: p(ABERTURA_CORRECOES) + h2("Achou um erro?") + p(COMO_AVISAR) + ul([a(LINK_AVISAR, "Avisar de um erro")]) + h2("O que já corrigimos") +
      ul(CORRECOES.map((c) => `${data(c.data)}. ${esc(c.titulo)}. Estava errado: ${esc(c.errado)} Como ficou: ${esc(c.certo)} ${a(c.link, "Ver a mudança no código")}`)) +
      p(ERRO_NA_FONTE) + ul([a("/metodologia", "De onde vêm os números")]),
    dados: { "@type": "WebPage", name: TITULO_CORRECOES, description: ABERTURA_CORRECOES, dateModified: CORRECOES[0].data },
  };
}

function deDadosAbertos() {
  const arquivos = Object.entries(ARQUIVOS_DADOS);
  return {
    titulo: `${TITULO_DADOS}: baixe em texto ou JSON | ${SITE}`, h1: TITULO_DADOS, migalhas: [inicio, [TITULO_DADOS]],
    descricao: ABERTURA_DADOS,
    corpo: p(ABERTURA_DADOS) + h2("Arquivos") +
      ul(arquivos.map(([nome, [titulo, oQueTem]]) => `${esc(titulo)}: ${esc(oQueTem)} ${a(`/${PASTA_DADOS}/${nome}.md`, "Texto")}, ${a(`/${PASTA_DADOS}/${nome}.json`, "JSON")}`)) +
      h2("Pedido para mandar à IA junto com o arquivo") + p(PEDIDO_DADOS) + h2("Perguntas para fazer") + ul(PERGUNTAS_DADOS.map(esc)) +
      p(AVISO_DADOS) + ul([a("/politicos", "Políticos"), a("/metodologia", "De onde vêm os números")]),
    dados: { "@type": "DataCatalog", name: TITULO_DADOS, description: ABERTURA_DADOS, isAccessibleForFree: true, dataset: arquivos.map(([nome, [titulo, oQueTem]]) => ({
      "@type": "Dataset", name: titulo, description: `${titulo}, do site ${SITE}. ${oQueTem}`, isAccessibleForFree: true, creator: { "@type": "Organization", name: SITE, url: DOMINIO },
      distribution: [["md", "text/markdown"], ["json", "application/json"]].map(([tipo, formato]) => ({ "@type": "DataDownload", encodingFormat: formato, contentUrl: `${DOMINIO}/${PASTA_DADOS}/${nome}.${tipo}` })),
    })) },
  };
}

function deRepresenta() {
  return {
    titulo: caber(`${TITULO_BUSCA_REPRESENTA} | ${SITE}`, TITULO_BUSCA_REPRESENTA), h1: TITULO_REPRESENTA, migalhas: [inicio, politicos, [TITULO_REPRESENTA]],
    descricao: ABERTURA_REPRESENTA,
    corpo: p(ABERTURA_REPRESENTA) + p(SEGREDO_CEP) +
      h2("Quem representa cada pessoa") + ul(["Na cidade: o prefeito e os vereadores.", "No estado: o governador e os deputados estaduais. No Distrito Federal, os deputados distritais.", "Em Brasília: os deputados federais eleitos pelo estado e três senadores."].map(esc)) +
      h2("Por estado") + ul(Object.entries(NOME_UF).sort((x, y) => x[1].localeCompare(y[1], "pt-BR")).map(([uf, nome]) => a(`/estado/${uf}`, nome))) +
      p("Fontes: Tribunal Superior Eleitoral, Câmara dos Deputados e Senado Federal.") + ul([a("/politicos", "Políticos"), a("/metodologia", "De onde vêm os números")]),
    dados: { "@type": "WebPage", name: TITULO_REPRESENTA, description: ABERTURA_REPRESENTA },
  };
}

function deComoVotou() {
  return {
    titulo: caber(`${TITULO_BUSCA_VOTOU} | ${SITE}`, TITULO_BUSCA_VOTOU), h1: TITULO_VOTOU, migalhas: [inicio, politicos, [TITULO_VOTOU]],
    descricao: ABERTURA_VOTOU,
    corpo: p(ABERTURA_VOTOU) + `<ol>${PASSOS_VOTOU.map((x) => `<li>${esc(x.texto)}${x.rota ? ` ${a(x.rota, x.botao)}` : ""}</li>`).join("")}</ol>` +
      h2(TITULO_VOTOS) + ul(VOTOS.map(([nome, texto]) => esc(`${nome}: ${texto}`))) + p(AVISO_VOTOS) +
      h2(TITULO_LIMITES) + ul(LIMITES.map(esc)) + h2(TITULO_ALCANCE) + p(ALCANCE) + p(FONTE_VOTOU) +
      ul([a("/politicos", "Políticos"), a("/metodologia", "De onde vêm os números")]),
    dados: { "@type": "WebPage", name: TITULO_VOTOU, description: ABERTURA_VOTOU },
  };
}

// ---------- Páginas de texto fixo ----------
// Os mesmos blocos da tela (web/texto-fixo.js).
const parteDe = (x) => (typeof x === "string" ? esc(x) : a(x.href, x.texto));
const corpoDe = (blocos) => blocos.map(([tipo, ...x]) => (tipo === "h2" ? h2(x[0]) : tipo === "ul" ? ul(x.map((i) => [i].flat().map(parteDe).join(""))) : `<p>${x.map(parteDe).join("")}</p>`)).join("");
const deTexto = (h1, descricao, blocos, migalhas, dados) => ({
  titulo: caber(`${h1} | ${SITE}`, h1), h1, descricao, migalhas: [...migalhas, [h1]], corpo: corpoDe(blocos),
  dados: dados || { "@type": "WebPage", name: h1, description: descricao },
});

async function deGanhaDeputado(d) {
  const [custo, medianas] = await Promise.all([d.json("custo.json"), d.json("medianas.json")]);
  return deTexto(TITULO_GANHA_DEPUTADO, descricaoGanhaDeputado(custo), blocosGanhaDeputado(custo, medianas), [inicio, politicos]);
}
async function deGanhaSenador(d) {
  const [custo, senado] = await Promise.all([d.json("custo.json"), d.json("senado/meta.json")]);
  return deTexto(TITULO_GANHA_SENADOR, descricaoGanhaSenador(custo), blocosGanhaSenador(custo, senado), [inicio, politicos]);
}
const deGlossario = () => deTexto(TITULO_GLOSSARIO, ABERTURA_GLOSSARIO, blocosGlossario(), [inicio], {
  "@type": "DefinedTermSet", name: TITULO_GLOSSARIO, description: ABERTURA_GLOSSARIO,
  hasDefinedTerm: TERMOS.map(([name, description]) => ({ "@type": "DefinedTerm", name, description })),
});
const dePrivacidade = () => deTexto(TITULO_PRIVACIDADE, ABERTURA_PRIVACIDADE, blocosPrivacidade(), [inicio], {
  "@type": "WebPage", name: TITULO_PRIVACIDADE, description: ABERTURA_PRIVACIDADE, dateModified: DATA_PRIVACIDADE,
});
const deSobre = () => deTexto(TITULO_SOBRE, ABERTURA_SOBRE, blocosSobre(), [inicio], { "@type": "AboutPage", name: TITULO_SOBRE, description: ABERTURA_SOBRE });
async function dePerguntas(d) {
  const [custo, meta] = await Promise.all([d.json("custo.json"), d.json("meta.json")]);
  return deTexto(TITULO_PERGUNTAS, ABERTURA_PERGUNTAS, blocosPerguntas(custo, meta), [inicio], {
    "@type": "FAQPage", mainEntity: perguntas(custo, meta).map(([name, text]) => ({ "@type": "Question", name, acceptedAnswer: { "@type": "Answer", text } })),
  });
}

async function deTrocas(d) {
  const [dados, { legislatura }] = await Promise.all([d.json(ARQUIVO_TROCAS), d.json("meta.json")]);
  const abertura = aberturaTrocas(dados);
  const janela = fraseJanela(dados);
  const leg = dados.legislatura === legislatura ? "" : `?leg=${dados.legislatura}`;
  return {
    titulo: caber(`${tituloTrocas(dados)} | ${SITE}`, tituloTrocas(dados)), h1: TITULO_TROCAS, migalhas: [inicio, politicos, [TITULO_TROCAS]],
    descricao: [abertura, janela].filter(Boolean).join(" "),
    corpo: p(abertura) + Object.entries(CASAS_TROCAS).map(([casa, { nome }]) => {
      const { linhas, resumo } = daCasaTrocas(dados, casa);
      const daJanela = casa === "deputado" && janela ? p(janela) + ul([a(FONTE_JANELA, "Datas no site do TSE")]) : "";
      return h2(nome) + daJanela + p(resumo) + ul(linhas.map((x) => `${a(`${enderecoDoPerfil(casa, x.id, x.nome)}${leg}`, x.nome)}${esc(`, ${x.uf}, ${data(x.data)}. ${frase(x)}.`)}`));
    }).join("") + p(NOTA_TROCAS) + p(`Fontes: Câmara dos Deputados e Senado Federal. Dados de ${data(dados.gerado_em)}.`) + ul([a("/politicos", "Políticos"), a("/metodologia", "De onde vêm os números")]),
    dados: { "@type": "Dataset", name: TITULO_TROCAS, description: abertura, dateModified: dados.gerado_em,
      isBasedOn: ["https://dadosabertos.camara.leg.br/", "https://www12.senado.leg.br/dados-abertos"] },
  };
}

async function deVotados(d, q) {
  const cargo = cargoVotados(q.get("cargo"));
  const uf = Object.hasOwn(NOME_UF, q.get("uf") || "") ? q.get("uf") : "";
  const [dados, { legislatura }] = await Promise.all([d.json(arquivoVotados(cargo)), d.json("meta.json")]);
  const x = votadosDe(cargo, dados, uf);
  const { varios } = CARGOS_VOTADOS[cargo];
  const onde = uf ? ` ${doEstado(uf)}` : "";
  const h1 = `${varios}${onde} mais votados em ${dados.ano} e desde ${dados.desde}`;
  const endereco = (y) => (y.perfil ? `${enderecoDoPerfil(y.perfil[0], y.perfil[1], y.nome)}${y.perfil[2] === legislatura ? "" : `?leg=${y.perfil[2]}`}` : y.href?.replace(/^#/, ""));
  const item = (comAno) => (y) => `${endereco(y) ? a(endereco(y), y.nome) : esc(y.nome)}${esc(`, ${y.partido}, ${y.uf}${comAno ? `, eleição de ${y.ano}` : ""}: ${fmtInt(y.m.votos)} votos`)}`;
  const ol = (itens) => `<ol>${itens.map((i) => `<li>${i}</li>`).join("")}</ol>`;
  const [p1] = x.agora;
  const resposta = p1 ? `${p1.nome}, ${p1.partido}, ${NOME_UF[p1.uf]}, teve ${fmtInt(p1.m.votos)} votos em ${dados.ano}${x.recorde && `, ${x.recorde}`}.` : ABERTURA_VOTADOS;
  return {
    titulo: caber(`${h1} | ${SITE}`, h1, `${varios}${onde} mais votados | ${SITE}`), h1, migalhas: [inicio, politicos, [TITULO_VOTADOS]],
    descricao: `${resposta} Veja a lista da última eleição e as maiores votações da história recente.`,
    corpo: p(resposta) + h2(x.titulo) + p(`${x.quem} ${x.posse}`) + ol(x.agora.map(item(false))) + h2(x.tituloSempre) + p(x.sobre) + ol(x.sempre.map(item(true))) + p(NOTA_VOTADOS)
      + h2("Outros cargos") + ul(Object.entries(CARGOS_VOTADOS).filter(([c]) => c !== cargo).map(([c, y]) => a(`/mais-votados?cargo=${c}`, y.varios)))
      + h2("Por estado") + ul(Object.entries(NOME_UF).map(([sigla, nome]) => a(`/mais-votados?cargo=${cargo}&uf=${sigla}`, nome)))
      + ul([a("/politicos", "Políticos"), a("/metodologia", "De onde vêm os números")]),
    dados: { "@type": "ItemList", name: h1, description: resposta, numberOfItems: x.agora.length, itemListElement: x.agora.map((y, i) => ({ "@type": "ListItem", position: i + 1, name: y.nome, ...(endereco(y) && { url: `${DOMINIO}${endereco(y)}` }) })) },
  };
}

/** A tela do endereço; lança NaoExiste se não há, e qualquer outro erro é falha de leitura. */
async function telaPagina(d, url) {
  const [rota, ...resto] = url.pathname.split("/").filter(Boolean);
  const q = url.searchParams;
  const numero = /^\d{1,12}$/.test(resto[0] || "");
  switch (rota) {
    case "politicos": return dePoliticos(d, q);
    case "deputados": return dePoliticos(d, q, "deputado");
    case "senadores": return dePoliticos(d, q, "senador");
    case "estado": return deEstado(d, (resto[0] || "").toUpperCase());
    case "deputado":
    case "senador": return idDoPerfil(resto[0]) && resto.length === 1 ? deCongresso(d, rota, idDoPerfil(resto[0])) : naoExiste();
    case "eleito": {
      const [ano, cargo, uf, sq] = resto;
      if (!/^\d{4}$/.test(ano) || !Object.hasOwn(CARGOS, cargo) || cargo === "deputado" || cargo === "senador" || !sq) naoExiste();
      // Arquivo que não existe (ex.: prefeito do DF) é endereço errado, não falha.
      return deEleito(d, ano, cargo, uf, sq).catch((e) => (e.message.startsWith("404 eleitos/2") || e.message.startsWith("404 eleitos/1") ? naoExiste() : Promise.reject(e)));
    }
    case "renovacao": return deRenovacao(d);
    case "mais-votados": return deVotados(d, q);
    case "trocas": return deTrocas(d);
    case "linha-do-tempo": return deAnos(d);
    case "seguindo": return deSeguindo();
    case "correcoes": return deCorrecoes();
    case "dados-abertos": return deDadosAbertos();
    case "quem-me-representa": return deRepresenta();
    case "como-meu-deputado-votou": return deComoVotou();
    case "quanto-ganha-deputado-federal": return resto.length ? naoExiste() : deGanhaDeputado(d);
    case "quanto-ganha-senador": return resto.length ? naoExiste() : deGanhaSenador(d);
    case "glossario": return resto.length ? naoExiste() : deGlossario();
    case "perguntas-frequentes": return resto.length ? naoExiste() : dePerguntas(d);
    case "privacidade": return resto.length ? naoExiste() : dePrivacidade();
    case "sobre": return resto.length ? naoExiste() : deSobre();
    case "rankings": return deRankings(d, q);
    case "proposta": return numero ? deProposta(d, resto[0]) : naoExiste();
    default: return Object.hasOwn(FIXAS, rota) ? deFixa(d, rota, q) : naoExiste();
  }
}

// ---------- HTML ----------
const cascas = new Map();
/** O index.html do próprio site, guardado por um minuto. */
async function casca(origem) {
  const guardada = cascas.get(origem);
  if (guardada && Date.now() - guardada.quando < 60_000) return guardada.html;
  const r = await fetch(`${origem}/`, { signal: AbortSignal.timeout(6000) });
  if (!r.ok) throw new Error(`${r.status} index.html`);
  const html = await r.text();
  if (!/<main id="app"[^>]*>/.test(html)) throw new Error("index.html sem #app");
  cascas.set(origem, { html, quando: Date.now() });
  return html;
}

const jsonLd = (x) => `<script type="application/ld+json">${JSON.stringify(x).replace(/</g, "\\u003c")}</script>`;

function montar(html, tela, { url, endereco, origem, previa }) {
  const meta = (nome, valor) => {
    html = html.replace(new RegExp(`(<meta (?:name|property)="${nome}" content=")[^"]*(")`), (_, de, ate) => de + esc(valor) + ate);
  };
  const migalhas = tela.migalhas.map(([nome, href]) => (href ? a(href, nome) : `<span aria-current="page">${esc(nome)}</span>`)).join(" ");
  const corpo = `<div class="container section-pad prose"><nav aria-label="Você está em">${migalhas}</nav><h1 class="titulo-lg">${esc(tela.h1)}</h1>${tela.corpo}</div>`;
  const extras = [];
  if (url) {
    html = html.replace(/<title>[\s\S]*?<\/title>/, () => `<title>${esc(tela.titulo)}</title>`);
    meta("description", tela.descricao);
    meta("og:title", previa.titulo);
    meta("og:description", previa.texto);
    meta("og:image", `${origem}/api/og?v=8&l=${encodeURIComponent(endereco)}`);
    extras.push(`<meta property="og:url" content="${esc(url)}">`, `<link rel="canonical" href="${esc(url)}">`,
      jsonLd({ "@context": "https://schema.org", "@type": "BreadcrumbList", itemListElement: tela.migalhas.map(([name, href], i) => ({ "@type": "ListItem", position: i + 1, name, item: href ? `${DOMINIO}${href}` : url })) }));
    if (tela.pessoa) {
      const { cargo, partido, foto } = tela.pessoa;
      const { nome = tela.h1, atualizado } = tela.pessoa;
      extras.push(jsonLd({ "@context": "https://schema.org", "@type": "ProfilePage", url, ...(atualizado && { dateModified: atualizado }),
        mainEntity: { "@type": "Person", name: nome, ...(cargo && { jobTitle: maiuscula(cargo) }), url,
          ...(partido && { memberOf: { "@type": "Organization", name: partido } }), ...(foto && { image: new URL(foto, `${DOMINIO}/`).href }) } }));
    }
    if (tela.dados) extras.push(jsonLd({ "@context": "https://schema.org", ...tela.dados, url }));
  } else {
    html = html.replace(/<title>[\s\S]*?<\/title>/, () => `<title>${esc(tela.titulo)}</title>`);
    meta("description", tela.descricao);
    extras.push('<meta name="robots" content="noindex">');
  }
  return html.replace("</head>", () => `${extras.join("\n")}\n</head>`)
    .replace(/(<main id="app"[^>]*?)>[\s\S]*?<\/main>/, (_, abre) => `${abre} data-pronta>${corpo}</main>`);
}

const resposta = (status, html, controle, extras) => new Response(html, { status, headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": controle, ...extras } });
const falhou = () => resposta(503, `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><title>Tente de novo em instantes</title></head><body><h1>Tente de novo em instantes</h1><p>Não foi possível ler os dados agora.</p></body></html>`, "no-store", { "Retry-After": "120" });

export async function GET(request) {
  const { origin } = new URL(request.url);
  const endereco = enderecoDe(request);
  const url = new URL(endereco, origin);
  try {
    const d = leitor(origin, url.searchParams.get("leg"));
    const [html, tela] = await Promise.all([casca(origin), telaPagina(d, url)]);
    // Endereço antigo do perfil, só com o número: vai de vez para o que tem o nome.
    if (tela.pessoa?.nome && tela.endereco.split("?")[0] !== url.pathname) {
      const busca = new URLSearchParams(url.search);
      return new Response(null, { status: 308, headers: { Location: `${tela.endereco.split("?")[0]}${busca.size ? `?${busca}` : ""}`, "Cache-Control": "public, max-age=0, s-maxage=86400" } });
    }
    const [previa, { anteriores }] = await Promise.all([telaDe(endereco, origin), d.json("meta.json")]);
    return resposta(200, montar(html, tela, { url: canonico(tela.endereco || endereco, { leg: url.searchParams.get("leg"), anteriores }), endereco, origem: origin, previa }), controleDe(endereco));
  } catch (e) {
    if (!(e instanceof NaoExiste)) {
      console.error("página", endereco, e.message);
      return falhou();
    }
    const tela = { titulo: `Página não encontrada | ${SITE}`, descricao: "Não encontramos esta página.", h1: "Página não encontrada",
      migalhas: [inicio, ["Página não encontrada"]], corpo: ul([a("/", "Início"), a("/politicos", "Políticos")]) };
    return casca(origin).then((html) => resposta(404, montar(html, tela, {}), "public, max-age=0, s-maxage=60"), falhou);
  }
}
