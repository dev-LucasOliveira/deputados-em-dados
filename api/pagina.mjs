// Página inteira para buscadores e robôs de IA, que não executam JavaScript: o index.html do site com o título,
// a descrição, o canonical, os dados estruturados e o conteúdo da tela pedida. Separado de previa.mjs porque a
// CDN guarda por URL, não por user-agent. Quem entra aqui é decidido em vercel.json.
import { canonico, CARGOS_DE_LISTA, DOMINIO } from "../web/canonico.js";
import { jaComecou, legivel } from "../web/eleitos-regras.js";
import { DE_UF, fmtBRL, fmtInt, fmtPct, NOME_UF } from "../web/formato.js";
import { classificar, tituloSimples } from "../web/pautas-regras.js";
import { CARGOS, leitor, propostaDe, SITE, telaDe } from "./_telas.mjs";
import { carregarProposta } from "./_proposta.mjs";
import { cache, enderecoDe } from "./previa.mjs";

const TETO = 700;
const UM = { presidente: "presidente", governador: "governador", senador: "senador", deputado: "deputado federal", estadual: "deputado estadual", prefeito: "prefeito", vereador: "vereador" };
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
const a = (href, texto) => `<a class="link" href="${esc(href)}">${esc(texto)}</a>`;
const p = (texto) => `<p>${esc(texto)}</p>`;
const h2 = (texto) => `<h2>${esc(texto)}</h2>`;
const ul = (itens) => (itens.length ? `<ul>${itens.map((i) => `<li>${i}</li>`).join("")}</ul>` : "");
const maiuscula = (t) => t.replace(/^./, (l) => l.toUpperCase());
const data = (iso) => iso.slice(0, 10).split("-").reverse().join("/");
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
  if (x.cargo === "deputado" || x.cargo === "senador") return `/${x.cargo}/${x.id}${x.n ? `?leg=${x.n}` : ""}`;
  const [uf, ...sq] = x.id.split("-");
  return `/eleito/${x.ano}/${x.cargo}/${uf}/${sq.join("-")}`;
}
const itensDe = (lista) => lista.slice(0, TETO).map((x) => `${a(hrefDe(x), x.nome)}${esc(`, ${[x.partido, x.municipio, x.cargo === "presidente" ? "" : x.uf].filter(Boolean).join(", ")}`)}`);
const porNome = (lista) => [...lista].sort((x, y) => x.nome.localeCompare(y.nome, "pt-BR"));
// Como na página: deputados e senadores são os que estão no cargo.
const noCargo = (lista) => porNome(lista.filter((x) => x.tse || x.noCargo));

const atualizadoEm = async (d) => (await d.json("meta.json")).gerado_em;

// ---------- Pessoa ----------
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
  const situacao = !x.noCargo ? (x.n ? "Saiu antes do fim do mandato" : "Fora do cargo hoje") : x.suplente ? "Suplente em exercício" : x.n ? "" : "No cargo";

  let quando = `Mandato de ${periodo}.`;
  if (senador) {
    const s = await d.json(`${pasta}senado/senadores/${id}.json`);
    const anos = s.mandato.map((dia) => dia.slice(0, 4)).join(" a ");
    quando = `${s.suplente ? `Vaga de ${s.suplente_de}, mandato` : "Mandato"} de ${anos}. Números de ${periodo}.`;
  }
  else {
    const cru = (await d.json(`${pasta}deputados.json`)).find((q) => String(q.id) === id);
    if (m.dias) {
      const saiu = cru.no_cargo === false ? cru.saida?.[1] : m.fim;
      quando += ` ${!x.n && x.noCargo ? `No cargo desde ${data(m.inicio)}` : `No cargo entre ${data(m.inicio)} e ${data(saiu || m.fim)}`}. Ao todo, ${fmtInt(m.dias)} dias.`;
    }
  }

  const gastos = senador ? cob.gastos || (meta.cota_ate ? "completo" : "nao_publicado") : cob.gastos;
  const comGasto = gastos !== "nao_publicado" && gastos !== "parcial" && m.cota_mensal != null && (senador || m.cota_total != null);
  const votou = senador ? (cob.ausencias === "nao_publicado" ? null : m.votou_pct) : m.participacao_votos;
  const governo = senador ? m.governo_pct : m.alinhamento_governo;
  const proprios = cob.projetos === "nao_publicado" ? null : senador ? m.projetos_principal : m.projetos_peso_autor_principal ?? 0;
  const leis = cob.projetos === "nao_publicado" ? null : m.leis_principal;

  const tse = senador ? null : (await opcional(d.json(`${pasta}tse.json`)));
  const eleicao = tse?.deputados?.[id];
  const concorreu = eleicao?.cargo ? ` (candidatura a ${eleicao.cargo.toLowerCase()})` : "";

  const linhas = [
    ["Cargo", maiuscula(UM[cargo])], ["Partido", x.partido], ["Estado", NOME_UF[x.uf]], ["Situação", situacao],
    ["Votações em que votou", votou != null && `${Math.round(votou)} de cada 100`],
    ["Votou como o governo pediu", governo != null && `${Math.round(governo)} de cada 100 vezes`],
    [senador ? "Projetos de lei em que é o primeiro autor" : "Projetos em que é o primeiro autor", proprios != null && fmtInt(proprios)],
    ["Leis em que é o primeiro autor", leis != null && fmtInt(leis)],
    ["Gasto médio por mês com a cota", comGasto && fmtBRL(m.cota_mensal)],
    ["Quanto usou do limite da cota", comGasto && m.cota_teto_pct != null && `${Math.round(m.cota_teto_pct)}%`],
    [eleicao && `Votos na eleição de ${tse.ano}${concorreu}`, eleicao?.votos > 0 && fmtInt(eleicao.votos)],
    [eleicao && `Bens declarados em ${tse.ano}`, eleicao?.bens != null && (eleicao.bens ? fmtBRL(eleicao.bens) : "nada declarado")],
  ].filter(([, v]) => v);

  const perguntas = [
    votou != null && [`Como ${x.nome} vota?`, `${x.nome} votou em ${Math.round(votou)} de cada 100 votações.${governo != null ? ` Votou como o governo pediu em ${Math.round(governo)} de cada 100 vezes.` : ""}`],
    comGasto && [`Quanto ${x.nome} gasta da cota?`, `${x.nome} gastou em média ${fmtBRL(m.cota_mensal)} por mês com a cota. É a cota que paga despesas do mandato; salário e equipe não entram nessa conta.`],
    proprios != null && [`O que ${x.nome} propôs?`, `${x.nome} é o primeiro autor de ${fmtInt(proprios)} ${proprios === 1 ? "projeto" : "projetos"}${senador ? " de lei" : ""}.${leis != null ? ` Leis em que é o primeiro autor: ${fmtInt(leis)}.` : ""}`],
  ].filter(Boolean);

  const tem = juntar([votou != null && "votos", comGasto && "gastos", proprios != null && "projetos"].filter(Boolean).slice(0, 2));
  const base = `${x.nome} (${x.partido}-${x.uf}), ${UM[cargo]}`;
  const fonte = senador ? a("https://www12.senado.leg.br/dados-abertos", "Dados abertos do Senado Federal") : a("https://dadosabertos.camara.leg.br/", "Dados abertos da Câmara dos Deputados");
  const resumo = `${maiuscula(UM[cargo])}, ${x.partido}, ${NOME_UF[x.uf]}. ${quando}`;
  return {
    titulo: caber(x.n ? `${base}, ${comeco}–${comeco + 4}` : `${base}: ${tem || "mandato"}`, base, `${x.nome} (${x.partido}-${x.uf})`),
    descricao: `${resumo}${situacao ? ` ${situacao}.` : ""}`,
    h1: x.nome,
    migalhas: [inicio, politicos, listaDe(cargo), [x.nome]],
    leg: x.n || "",
    corpo: p(resumo) +
      ul(linhas.map(([r, v]) => `<strong>${esc(r)}:</strong> ${esc(v)}`)) +
      perguntas.map(([q, r]) => h2(q) + p(r)).join("") +
      `<p>Fonte oficial: ${fonte}${eleicao ? `; eleição e bens: ${a("https://dadosabertos.tse.jus.br/", "Tribunal Superior Eleitoral")}` : ""}. Dados de ${data(atual.gerado_em)}.</p>` +
      ul([a(`/estado/${x.uf}`, `Quem representa ${NOME_UF[x.uf]}`), a(`/politicos?cargo=${cargo}`, `Lista de ${CARGOS[cargo].varios.toLowerCase()}`),
        a(`/comparar?${senador ? "cargo=senador&" : ""}a=${x.id}`, "Comparar com outro")]),
    pessoa: { cargo: UM[cargo], partido: x.partido, foto: x.fotos[0] },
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
      ul([...(!NOME_UF[x.uf] ? [] : [a(`/estado/${x.uf}`, `Quem representa ${NOME_UF[x.uf]}`)]), a(`/politicos?cargo=${cargo}`, `Lista de ${CARGOS[cargo].varios.toLowerCase()}`),
        a(`/comparar?cargo=${cargo}&a=${x.id}.${x.ano}`, "Comparar com outro")]),
    pessoa: { cargo: UM[cargo], partido: x.partido, foto: x.fotos[0] },
  };
}

// ---------- Listas ----------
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
  const lista = porEstado ? [] : noCargo((await d.lista(cargo, { ano: q.get("ano"), uf })).filter((x) => !uf || cargo === "presidente" || x.uf === uf));
  const onde = uf && cargo !== "presidente" ? ` ${doEstado(uf)}` : "";
  const resumo = porEstado ? `Escolha o estado para ver ${info.varios.toLowerCase()}.`
    : `${fmtInt(lista.length)} ${lista.length === 1 ? UM[cargo] : info.varios.toLowerCase()}${onde} ${congresso ? "no cargo" : lista.length === 1 ? "que venceu a eleição" : "que venceram a eleição"}${lista[0]?.ano ? ` de ${lista[0].ano}` : ""}.`;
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
    h1: `Quem representa ${artigo}${NOME_UF[uf]}`,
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
  return todas.map((v) => ({ ...v, proposta: propostaDe(materias, v), materia: materias[v.id.split("-")[0]], info: classificar(v.descricao, v.aprovacao) }))
    .filter((v) => v.info.peso >= 8 && /^\d+$/.test(v.proposta));
}

async function deProposta(d, pedido) {
  const atuais = await decisivas(d);
  const doParecer = (await d.json("votacoes.json")).find((v) => String(v.idProp) === pedido);
  const id = doParecer ? propostaDe(await d.json("materias.json"), doParecer) : pedido;
  const x = await carregarProposta(id);
  if (x.naoExiste) naoExiste();
  if (!x.codigo) throw new Error(`Câmara sem resposta para a proposta ${id}`);
  let votos = atuais.filter((v) => v.proposta === id);
  if (!votos.length) {
    const { anteriores } = await d.json("meta.json");
    votos = (await Promise.all(anteriores.map((n) => decisivas(d, n)))).flat().filter((v) => v.proposta === id);
  }
  const linhas = votos.sort((v, w) => w.data.localeCompare(v.data)).map((v) => {
    const [, sim, nao] = /Sim:\s*(\d+)[;,.]?\s*N[ãa]o:\s*(\d+)/i.exec(v.descricao) || [];
    return `${v.info.frase}, em ${data(v.data)}${nao ? `: ${sim} Sim e ${nao} Não` : ""}.`;
  });
  return {
    titulo: caber(`${x.codigo}: ${x.titulo}`, `${x.codigo}: como os deputados votaram`),
    descricao: `${x.codigo}. ${x.situacao ? `Situação: ${x.situacao}. ` : ""}Veja em que pé está e como os deputados votaram.`,
    h1: `${x.codigo}: ${x.titulo}`,
    migalhas: [inicio, ["Pautas", "/pautas"], [x.codigo]],
    corpo: (x.situacao ? p(`Situação: ${x.situacao}.`) : "") + (x.ementa ? h2("O texto oficial resume assim") + p(x.ementa) : "") +
      (linhas.length ? h2("Como os deputados votaram") + ul(linhas.map(esc)) : "") +
      `<p>Fonte oficial: ${a(`https://www.camara.leg.br/proposicoesWeb/fichadetramitacao?idProposicao=${id}`, `${x.codigo} na Câmara dos Deputados`)}. Dados de ${data(await atualizadoEm(d))}.</p>`,
  };
}

// ---------- Telas fixas ----------
const FONTES = [
  ["https://dadosabertos.camara.leg.br/", "Câmara dos Deputados: votos, presença, propostas e gastos"],
  ["https://www12.senado.leg.br/dados-abertos", "Senado Federal: senadores"],
  ["https://portaldatransparencia.gov.br/", "Portal da Transparência: emendas"],
  ["https://siconfi.tesouro.gov.br/", "Tesouro Nacional: contas do governo federal, de estados e de prefeituras"],
  ["https://datasus.saude.gov.br/informacoes-de-saude-tabnet/", "Ministério da Saúde"],
  ["https://www.gov.br/inep/pt-br/areas-de-atuacao/pesquisas-estatisticas-e-indicadores/ideb", "Inep: Ideb"],
  ["https://sidra.ibge.gov.br/", "IBGE"],
  ["https://terrabrasilis.dpi.inpe.br/", "Inpe: desmatamento"],
  ["http://www.ipeadata.gov.br/", "Ministério do Trabalho, pelo Ipea"],
  ["https://dadosabertos.almg.gov.br/", "Assembleia de Minas Gerais"],
  ["https://www.saopaulo.sp.leg.br/", "Câmara Municipal de São Paulo"],
  ["https://dadosabertos.tse.jus.br/", "Tribunal Superior Eleitoral: eleição, campanha e bens"],
  ["https://commons.wikimedia.org/", "Wikimedia Commons: parte das fotos"],
];
const FIXAS = {
  pautas: ["O que a Câmara está decidindo", "Acompanhe as votações recentes e a próxima pauta, explicadas em linguagem simples.", "Pautas"],
  afinidade: ["Quem vota mais parecido com você?", "Responda como votaria em propostas reais e veja os deputados que votam mais parecido.", "Teste de afinidade"],
  rankings: ["O que os números mostram", "De presidente a vereador: quem está nas pontas de cada lista, cada cargo comparado só com ele mesmo.", "Rankings"],
  jogos: ["Aprenda política jogando", "Cinco jogos com dados oficiais, de presidente a vereador.", "Jogos"],
  comparar: ["Compare dois políticos", "Escolha duas pessoas do mesmo cargo e veja votos, projetos, gastos e bens lado a lado.", "Comparar"],
  metodologia: ["De onde vêm os números", "As fontes oficiais, como cada conta é feita e o que ainda falta.", "Metodologia"],
};
const METODO = [
  ["Por que não damos nota", [
    "Políticos trabalham de jeitos diferentes: uns escrevem projetos, outros fiscalizam o governo, negociam acordos ou cuidam da sua região. Nenhuma nota única mostraria isso. Por isso cada número aparece ao lado do “comum”.",
    "O que é “o comum”: colocamos em fila todos os que têm o mesmo cargo, do menor para o maior número. O comum é o de quem está no meio da fila: metade tem mais, metade tem menos. Os estatísticos chamam de mediana.",
  ]],
  ["O que os números não mostram", [
    "Só entram votações em que o voto de cada um fica registrado (as “nominais”). Muita coisa é aprovada sem esse registro, por acordo, e não aparece aqui.",
    "Períodos de licença registrados no histórico da Câmara são descontados. Ausência pontual, justificada ou não, continua contando nas porcentagens de presença e de participação em votações.",
    "Quem ficou menos de 90 dias no cargo não tem média mensal de gasto, e quem teve menos de 20 votos com pedido do governo ou do partido não tem essa porcentagem.",
    "Uma lei pode ter muitos autores. Separamos quem assina primeiro de quem assinou junto. Conta o que virou lei ou mudou a Constituição.",
    "A Câmara e o Senado só publicam os gastos com a cota a partir de 2008. O Tribunal Superior Eleitoral publica os eleitos desde 1994 e os bens declarados de 2006 em diante.",
  ]],
];

async function deFixa(d, rota) {
  const [h1, texto, nome] = FIXAS[rota];
  const tela = { titulo: caber(`${h1} | ${SITE}`, h1), descricao: texto, h1, migalhas: [inicio, [nome]], corpo: p(texto) };
  if (rota === "pautas") {
    const vistas = new Map();
    for (const v of (await decisivas(d)).sort((x, y) => y.data.localeCompare(x.data))) if (!vistas.has(v.proposta)) vistas.set(v.proposta, v);
    tela.corpo += h2("Propostas votadas recentemente") + ul([...vistas.values()].slice(0, 30).map((v) => {
      const [sigla, numero, ano, , ementa] = v.materia || [];
      const rotulo = sigla ? `${sigla} ${numero}/${ano}${ementa ? `: ${tituloSimples(ementa, 110).titulo}` : ""}` : v.prop;
      return `${a(`/proposta/${v.proposta}`, rotulo)} ${esc(`(${data(v.data)})`)}`;
    }));
  }
  if (rota === "metodologia") {
    const gerado = await atualizadoEm(d);
    tela.corpo = p("Tudo aqui é coletado automaticamente de fontes oficiais.") +
      METODO.map(([titulo, textos]) => h2(titulo) + textos.map(p).join("")).join("") +
      h2("Fontes oficiais") + ul(FONTES.map(([href, t]) => a(href, t))) + p(`Dados de ${data(gerado)}.`);
    tela.dados = { "@type": "Dataset", name: h1, description: texto, dateModified: gerado, isBasedOn: FONTES.map(([href]) => href) };
  }
  if (rota === "rankings" || rota === "comparar" || rota === "jogos") tela.corpo += h2("Por cargo") + linksDeCargo();
  tela.corpo += ul([a("/politicos", "Políticos"), a("/metodologia", "De onde vêm os números")].filter((l) => !l.includes(`href="/${rota}"`)));
  return tela;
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
    case "senador": return numero ? deCongresso(d, rota, resto[0]) : naoExiste();
    case "eleito": {
      const [ano, cargo, uf, sq] = resto;
      if (!/^\d{4}$/.test(ano) || !Object.hasOwn(CARGOS, cargo) || cargo === "deputado" || cargo === "senador" || !sq) naoExiste();
      // Arquivo que não existe (ex.: prefeito do DF) é endereço errado, não falha.
      return deEleito(d, ano, cargo, uf, sq).catch((e) => (e.message.startsWith("404 eleitos/2") || e.message.startsWith("404 eleitos/1") ? naoExiste() : Promise.reject(e)));
    }
    case "proposta": return numero ? deProposta(d, resto[0]) : naoExiste();
    default: return Object.hasOwn(FIXAS, rota) ? deFixa(d, rota) : naoExiste();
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
    meta("og:image", `${origem}/api/og?v=5&l=${encodeURIComponent(endereco)}`);
    extras.push(`<meta property="og:url" content="${esc(url)}">`, `<link rel="canonical" href="${esc(url)}">`,
      jsonLd({ "@context": "https://schema.org", "@type": "BreadcrumbList", itemListElement: tela.migalhas.map(([name, href], i) => ({ "@type": "ListItem", position: i + 1, name, item: href ? `${DOMINIO}${href}` : url })) }));
    if (tela.pessoa) {
      const { cargo, partido, foto } = tela.pessoa;
      extras.push(jsonLd({ "@context": "https://schema.org", "@type": "Person", name: tela.h1, jobTitle: maiuscula(cargo), url,
        ...(partido && { memberOf: { "@type": "Organization", name: partido } }), ...(foto && { image: new URL(foto, `${DOMINIO}/`).href }) }));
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
    const previa = await telaDe(endereco, origin);
    return resposta(200, montar(html, tela, { url: canonico(endereco, { leg: tela.leg }), endereco, origem: origin, previa }), cache(true));
  } catch (e) {
    if (!(e instanceof NaoExiste)) {
      console.error("página", endereco, e.message);
      return falhou();
    }
    const tela = { titulo: `Página não encontrada | ${SITE}`, descricao: "Não encontramos esta página.", h1: "Página não encontrada",
      migalhas: [inicio, ["Página não encontrada"]], corpo: ul([a("/", "Início"), a("/politicos", "Políticos")]) };
    return casca(origin).then((html) => resposta(404, montar(html, tela, {}), cache(false)), falhou);
  }
}
