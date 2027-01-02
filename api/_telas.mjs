// O que a prévia de cada link do site diz e mostra. Recebe o endereço (/politicos?cargo=presidente&leg=55) e devolve
// { titulo, texto, imagem, ok }. Vale sozinho para mandato, eleição ou pessoa nova: tudo sai dos dados do site.
import { ARQUIVO, CASAS, daCasa, fraseReeleitos, GRUPOS, textos } from "../web/renovacao-regras.js";
import { ABERTURA_SEGUINDO, TITULO_SEGUINDO } from "../web/seguir-regras.js";
import { ABERTURA_CORRECOES, TITULO_CORRECOES } from "../web/correcoes-regras.js";
import { ABERTURA_DADOS, TITULO_DADOS } from "../web/dados-regras.js";
import { ABERTURA_REPRESENTA, TITULO_BUSCA_REPRESENTA, TITULO_REPRESENTA } from "../web/representa-regras.js";
import { ABERTURA_VOTOU, TITULO_BUSCA_VOTOU, TITULO_VOTOU } from "../web/como-votou-regras.js";
import { descricaoGanhaDeputado, TITULO_GANHA_DEPUTADO } from "../web/quanto-ganha-deputado-federal-regras.js";
import { descricaoGanhaSenador, TITULO_GANHA_SENADOR } from "../web/quanto-ganha-senador-regras.js";
import { ABERTURA_GLOSSARIO, TITULO_GLOSSARIO } from "../web/glossario-regras.js";
import { ABERTURA_PRIVACIDADE, TITULO_PRIVACIDADE } from "../web/privacidade-regras.js";
import { ABERTURA_SOBRE, TITULO_SOBRE } from "../web/sobre-regras.js";
import { ABERTURA_PERGUNTAS, TITULO_PERGUNTAS } from "../web/perguntas-frequentes-regras.js";
import { DESCRICAO_COMPARAR, TITULO_BUSCA_COMPARAR } from "../web/comparar-regras.js";
import { aberturaTrocas, ARQUIVO_TROCAS, CASAS_TROCAS, daCasaTrocas, fraseJanela, TITULO_TROCAS, tituloTrocas } from "../web/trocas-regras.js";
import { ABERTURA_VOTADOS, arquivoVotados, cargoVotados, TITULO_VOTADOS, votadosDe } from "../web/mais-votados-regras.js";
import { ABERTURA as ABERTURA_ANOS, ARQUIVO as ARQUIVO_ANOS, medidaPedida, MEDIDAS as MEDIDAS_ANOS, noPeriodo, quandoOscilou, TITULO as TITULO_ANOS, ultimo } from "../web/linha-do-tempo-regras.js";
import { DE_UF, fmtBRL, fmtDec, fmtInt, fmtPct, fmtPct0, NOME_UF } from "../web/formato.js";
import { anosDosMandatos, anosNoGoverno, contagensDoSenado, somarCarreira } from "../web/carreira.js";
import { conhecidosPrimeiro } from "../web/conhecidos.js";
import { classificar, norm, resumoDoAcervo, TITULO_DO_ACERVO } from "../web/pautas-regras.js";
import { anoDaEleicao, jaComecou, legivel, mandatoAcabou, marcarTrocas, mesmaCidade, MUNICIPAIS, pessoaDe, siglaLegivel, tituloSituacao, TSE_COMPLETO } from "../web/eleitos-regras.js";
import { doLugar, MEDIDAS } from "../web/resultados-conta.js";
import { comListas, governoDe, LISTAS, ordenar, RANKINGS_CONGRESSO, serve } from "../web/rankings-listas.js";
import { idDoPerfil } from "../web/canonico.js";
import { carregarProposta } from "./_proposta.mjs";

export const SITE = "República Transparente";
const LEMA = "Dados oficiais, em linguagem simples e sem opinião.";
export const CARGOS = {
  presidente: { varios: "Presidente", onde: () => "Presidência da República" },
  governador: { varios: "Governadores", onde: (p) => `Governo ${doEstado(p.uf)}` },
  senador: { varios: "Senadores", nome: "Senado", onde: (p) => `Senado, ${NOME_UF[p.uf] || ""}` },
  deputado: { varios: "Deputados federais", nome: "Câmara", onde: (p) => `Câmara dos Deputados, ${NOME_UF[p.uf] || ""}` },
  estadual: { varios: "Deputados estaduais", porEstado: true, onde: (p) => (p.uf === "DF" ? "Câmara Legislativa do Distrito Federal" : `Assembleia Legislativa ${doEstado(p.uf)}`) },
  prefeito: { varios: "Prefeitos", porEstado: true, onde: (p) => `Prefeitura de ${p.municipio}, ${p.uf}` },
  vereador: { varios: "Vereadores", porEstado: true, onde: (p) => `Câmara Municipal de ${p.municipio}, ${p.uf}` },
};
const ehCongresso = (c) => c === "deputado" || c === "senador";
const doEstado = (uf) => `${DE_UF[uf]} ${NOME_UF[uf]}`;
const nomeado = (tipo, c) => (Object.hasOwn(tipo, c || "") ? c : "");

// ---------- Leitura ----------
const lidos = new Map();
/** JSON do próprio site, guardado enquanto a função estiver de pé. Falha não fica guardada. */
function ler(origem, arquivo) {
  const url = `${origem}/data/${arquivo}`;
  if (!lidos.has(url)) {
    if (lidos.size > 40) lidos.clear();
    // Uma segunda tentativa quando a conexão cai no caminho; resposta de erro do site não se repete.
    const pedir = () => fetch(url, { signal: AbortSignal.timeout(6000) });
    lidos.set(url, pedir().catch(pedir).then((r) => {
      if (!r.ok) throw new Error(`${r.status} ${arquivo}`);
      return r.json();
    }).catch((e) => { lidos.delete(url); throw e; }));
  }
  return lidos.get(url);
}

export function leitor(origem, leg) {
  const json = (arquivo) => ler(origem, arquivo);
  const pasta = (n) => (n ? `${n}/` : "");
  const lerMeta = () => json("meta.json");
  /** Número do mandato pedido, se guardado; vazio para o de hoje. */
  const guardado = async (n = leg) => ((await lerMeta()).anteriores.includes(Number(n)) ? Number(n) : 0);

  async function congresso(cargo, pedido) {
    const n = await guardado(pedido);
    if (cargo === "senador") {
      return (await json(`${pasta(n)}senado/senadores.json`)).map((s) => ({
        id: s.id, cargo, n, nome: s.nome, partido: siglaLegivel(s.partido), uf: s.uf, m: s.m, dias: s.dias || (s.no_cargo ? 1461 : 0), noCargo: s.no_cargo, saida: s.saida,
        votou: s.m.votou_pct, governo: s.m.governo_pct, proprios: s.m.projetos_principal,
        suplente: Boolean(s.suplente), fotos: [`data/senado/fotos/${s.id}.webp`, `https://legis.senado.leg.br/senadores/fotos-oficiais/${s.id}`],
      }));
    }
    const lista = await json(`${pasta(n)}deputados.json`);
    const fim = lista.reduce((max, d) => (d.m.fim > max ? d.m.fim : max), "");
    return lista.map((d) => ({
      id: d.id, cargo, n, nome: d.nome === d.nome.toUpperCase() ? legivel(d.nome) : d.nome, partido: siglaLegivel((d.siglaPartido || "").replace(/\*+$/, "")), uf: d.siglaUf, m: d.m, dias: d.m.dias,
      votou: d.m.participacao_votos, governo: d.m.alinhamento_governo, proprios: d.m.projetos_peso_autor_principal,
      noCargo: d.no_cargo ?? (!fim || d.m.fim === fim), suplente: d.entrou === "suplente", entrou: d.entrou, saida: d.saida, fotos: [d.urlFoto],
    }));
  }

  /** Eleitos de um ano; nos cargos com gente demais, sem estado vem um recorte. */
  async function eleitos(cargo, ano, uf) {
    const { cargos } = await json("eleitos/meta.json");
    const anos = Object.keys(cargos[cargo] || {}).filter((a) => cargos[cargo][a] > 0).map(Number).sort((a, b) => b - a);
    const n = await guardado();
    const certo = Number(ano) || (n ? anoDaEleicao(cargo, n) : anos.find((a) => jaComecou(cargo, a)));
    if (!anos.includes(certo)) return [];
    const parte = CARGOS[cargo].porEstado ? `-${uf || "jogos"}` : "";
    const talvez = (arquivo) => json(arquivo).catch(() => null);
    const [dado, posicoes, emprestadas] = await Promise.all([
      json(`eleitos/${certo}/${cargo}${parte}.json`),
      certo >= TSE_COMPLETO && uf && MUNICIPAIS.includes(cargo) ? talvez(`eleitos/posicoes/${certo}/${uf}.json`) : null,
      certo < TSE_COMPLETO && uf ? talvez(`eleitos/emprestadas/${certo}/${uf}.json`) : null,
    ]);
    const pessoas = dado.linhas.map((l) => pessoaDe(cargo, certo, dado.campos, l, posicoes, emprestadas));
    return (cargo === "prefeito" ? marcarTrocas(pessoas) : pessoas).map((p) => ({ ...p, fotos: p.semFoto ? [] : [p.urlFoto] }));
  }

  const lista = (cargo, { ano, uf } = {}) => (ehCongresso(cargo) ? congresso(cargo) : eleitos(cargo, ano, uf));
  async function pessoa(cargo, id, n) {
    if (ehCongresso(cargo)) return (await congresso(cargo, n || leg)).find((p) => String(p.id) === id);
    const uf = id.split("-")[0];
    if (!NOME_UF[uf] && uf !== "BR") return null;
    const ano = Number(n) > 1900 ? Number(n) : anoDaEleicao(cargo, Number(n) || (await lerMeta()).legislatura);
    return (await eleitos(cargo, ano, uf)).find((p) => p.id === id || p.outrosIds?.includes(id));
  }
  /** Quem conhecemos pela eleição: os mandatos que já começaram, no mesmo estado ou na mesma cidade, como na página. */
  async function carreiraDeEleito(cargo, id, n) {
    const p = await pessoa(cargo, id, n);
    if (!p) return null;
    const outras = await Promise.all(p.tambem.filter((x) => x[1] === cargo).map(([ano, , uf, outro]) => pessoa(cargo, `${uf}-${outro}`, ano)));
    const todos = [p, ...outras].filter((q) => q && q.uf === p.uf && mesmaCidade(q.municipio, p.municipio) && jaComecou(cargo, q.ano)).sort((a, b) => b.ano - a.ano);
    if (!todos.length) return null;
    const governos = cargo === "presidente" ? (await json("presidentes.json")).mandatos : {};
    return { ...todos[0], mandatos: todos.length, anos: anosNoGoverno(todos.map((q) => ({ n: q.ano, g: governos[q.ano] }))) };
  }
  /** A pessoa no mandato mais novo, com os números de todos os que teve no cargo; `anos` diz quais entraram. */
  async function carreira(cargo, id, n) {
    if (!ehCongresso(cargo)) return carreiraDeEleito(cargo, id, n);
    const { legislatura, anteriores } = await lerMeta();
    const achados = (await Promise.all([legislatura, ...[...anteriores].sort((a, b) => b - a)].map(async (n) => ({ n, p: (await congresso(cargo, n)).find((p) => String(p.id) === id) })))).filter((x) => x.p);
    if (!achados.length) return null;
    const mandatos = await Promise.all(achados.map(async ({ n, p }) => ({ n, dias: 0, semDatas: true, // a imagem não mostra valor por ano
      m: cargo === "senador" ? contagensDoSenado(await json(`${pasta(p.n)}senado/senadores/${id}.json`)) : p.m })));
    const s = somarCarreira(cargo, mandatos);
    const valor = (k) => (s[k]?.de.length === mandatos.length ? s[k].valor : null); // sem espaço para dizer os anos: só o que cobre todos
    const [votou, proprios] = cargo === "senador" ? ["votou_pct", "projetos_principal"] : ["participacao_votos", "projetos_peso_autor_principal"];
    return { ...achados[0].p, votou: valor(votou), proprios: valor(proprios), m: { leis_principal: valor("leis_principal") }, anos: anosDosMandatos(achados.map((x) => x.n)) };
  }
  /** "Mandato de 2015 a 2019". O do senador dura oito anos, e os números são só destes quatro. */
  async function periodo(n, cargo) {
    const inicio = 2023 + 4 * ((n || (await guardado()) || (await lerMeta()).legislatura) - 57);
    return `${cargo === "senador" ? "Números" : "Mandato"} de ${inicio} a ${inicio + 4}`;
  }
  return { json, guardado, lista, pessoa, carreira, periodo };
}

// ---------- Pessoa ----------
const SINGULAR = [[/^votos$/, "voto"], [/^projetos/, "projeto"], [/^leis/, "lei"], [/^mandatos/, "mandato"]];
const rotulo = (rot, v) => (v === 1 ? SINGULAR.reduce((r, [de, para]) => r.replace(de, para), rot) : rot);
const cheios = (numeros) => numeros.filter(([, v, , vazio]) => v != null && !vazio).map(([rot, v, fmt]) => [rotulo(rot, v), fmt(v)]).slice(0, 3);
const siglas = (p) => [p.partido, p.uf].filter(Boolean).join(", ");

function numerosDe(p) {
  const { m } = p;
  if (p.mandatos) return cheios([["mandatos no cargo", p.mandatos, fmtInt]]); // votos e bens são de cada eleição e não se somam
  if (p.tse) return cheios([["votos", m.votos, fmtInt], ["dos votos válidos", m.pct, fmtPct], ["em bens declarados", m.bens, fmtBRL, !m.bens]]);
  return cheios([["das votações com voto registrado", p.votou, fmtPct0], ["projetos como 1º autor", p.proprios, fmtInt], ["leis como 1º autor", m.leis_principal, fmtInt]]);
}
const pct1 = (v) => `${v.toLocaleString("pt-BR", { minimumFractionDigits: 1, maximumFractionDigits: 1 })}%`;
/** Como foi o mandato de quem governa: [rótulo, valor, "era ..."]. Vazio se o mandato não começou ou falta o arquivo. */
async function numerosDoMandato(d, p) {
  if (!MEDIDAS[p.cargo] || !jaComecou(p.cargo, p.ano)) return [];
  try {
    if (p.cargo === "presidente") {
      const e = (await d.json("presidentes.json")).mandatos[p.ano]?.economia;
      const trajeto = (rot, x) => x && [rot, pct1(x[1][0]), `era ${pct1(x[0][0])}`];
      return [e?.inflacao && ["Inflação, média por ano", pct1(e.inflacao.ano)], e?.pib && ["Crescimento da economia (PIB), por ano", pct1(e.pib.ano)],
        trajeto("Desemprego", e?.desemprego), trajeto("Dívida pública, em relação ao PIB", e?.divida)].filter(Boolean);
    }
    const [dado, contas] = await Promise.all(p.cargo === "governador" ? [d.json("resultados/estados.json")] : [d.json(`resultados/${p.uf}.json`), d.json(`contas/${p.uf}.json`)]);
    const v = doLugar(p, { dado }, contas);
    return MEDIDAS[p.cargo].filter(([, , , curto]) => curto).map(([, conta, fmt, curto]) => [curto, fmt, conta(v, p.ano)])
      .filter(([, , x]) => x?.quando).map(([rot, fmt, x]) => [rot, fmt(x.depois), x.antes != null && `era ${fmt(x.antes)}`]);
  } catch { return []; }
}
const situacao = async (d, p) => (p.tse ? "" : tituloSituacao(p, Boolean(p.n) || mandatoAcabou((await d.json("meta.json")).legislatura)) || "");

// Cada aba do perfil tem prévia própria.
const ABAS = {
  votos: (p) => [`Como ${p.nome} votou`, "Veja voto por voto, com o assunto de cada proposta.",
    cheios([["das votações com voto registrado", p.votou, fmtPct0], ["dos votos com o governo", p.governo, fmtPct0], ["dos votos com o partido", p.m.alinhamento_partido, fmtPct0]])],
  proposicoes: (p) => [`O que ${p.nome} propôs`, "Veja os projetos e o que virou lei.",
    cheios([["projetos como 1º autor", p.proprios, fmtInt], ["leis como 1º autor", p.m.leis_principal, fmtInt], ["leis que assinou junto", p.m.leis_coautor, fmtInt]])],
  gastos: (p) => [`Quanto ${p.nome} gastou da cota`, "Veja mês a mês e com quem foi gasto.",
    cheios([["por mês, em média", p.m.cota_mensal, fmtBRL], ["do limite do estado", p.m.cota_teto_pct, fmtPct0]])],
};
ABAS.propostas = ABAS.proposicoes;

async function telaPessoa(d, p, aba) {
  if (!p) return null;
  const onde = CARGOS[p.cargo].onde(p);
  const quando = p.tse ? `Eleição de ${p.ano}` : await d.periodo(p.n, p.cargo);
  const base = { tipo: "pessoa", foto: p, topo: onde, nome: p.nome, linha: [p.partido, quando].filter(Boolean).join(". "), aviso: await situacao(d, p) };
  const frase = (ns) => ns.map(([rot, v]) => `${v} ${rot}`).join(", ");

  if (aba === "emendas" && p.cargo === "deputado" && !p.n) {
    const e = (await d.json("emendas.json").catch(() => null))?.deputados?.[p.id];
    if (e?.total) {
      const area = e.areas?.[0];
      const numeros = [["em emendas pagas", fmtBRL(e.total)], e.n_cidades > 0 && [e.n_cidades === 1 ? "cidade recebeu" : "cidades receberam", fmtInt(e.n_cidades)], area && [`foi para ${area[0]}`, fmtPct0(area[1])]].filter(Boolean);
      return { titulo: `Para onde ${p.nome} mandou dinheiro`, texto: `${frase(numeros)}. Veja as cidades e as áreas que receberam.`, imagem: { ...base, linha: [CARGOS[p.cargo].nome, siglas(p)].join(", "), topo: "Para onde mandou dinheiro", numeros } };
    }
  }
  const [titulo, texto, numeros] = (Object.hasOwn(ABAS, aba) && !p.tse && ABAS[aba](p)) || [];
  if (numeros?.length) return { titulo, texto: `${frase(numeros)}. ${texto}`, imagem: { ...base, linha: [CARGOS[p.cargo].nome, siglas(p)].join(", "), topo: titulo.replace(` ${p.nome}`, "").replace(/^./, (l) => l.toUpperCase()), numeros } };
  const geral = numerosDe(p);
  const vice = p.vice ? ` Vice: ${p.vice[0]} (${p.vice[1]}).` : "";
  return {
    titulo: `${p.nome}${p.partido ? ` (${p.partido})` : ""}: ${onde}`,
    texto: `${quando}.${base.aviso ? ` ${base.aviso}.` : ""}${geral.length ? ` ${frase(geral)}.` : ""}${vice}`,
    imagem: { ...base, numeros: geral },
  };
}

// ---------- Listas ----------
const porVotos = (a, b) => (b.m.votos || 0) - (a.m.votos || 0);
const primeiros = (cargo, lista) => (cargo === "deputado" ? conhecidosPrimeiro(lista.filter((p) => p.noCargo)) : ehCongresso(cargo) ? lista.filter((p) => p.noCargo) : [...lista].sort(porVotos));

async function telaPoliticos(d, q, cargoFixo) {
  const cargo = cargoFixo || nomeado(CARGOS, q.get("cargo"));
  const uf = nomeado(NOME_UF, q.get("uf"));
  const partido = (q.get("partido") || "").slice(0, 30);
  const busca = norm((q.get("q") || "").slice(0, 60));
  const passa = (p) => (!uf || p.uf === uf) && (!partido || p.partido === siglaLegivel(partido)) && (!busca || norm(`${p.nome} ${p.municipio || ""}`).includes(busca));

  if (!cargo) {
    if (uf && !partido && !busca) return telaEstado(d, uf);
    const [presidente, governadores, senadores, deputados] = await Promise.all(["presidente", "governador", "senador", "deputado"].map((c) => d.lista(c).catch(() => []).then((l) => primeiros(c, l.filter(passa)))));
    const gente = [...presidente.slice(0, 1), ...governadores.slice(0, 1), ...deputados.slice(0, 2), ...senadores.slice(0, 1), ...deputados.slice(2, 6), ...senadores.slice(1, 6)].slice(0, 6);
    return {
      titulo: partido && gente.length ? `Políticos: ${siglaLegivel(partido)}${uf ? `, ${NOME_UF[uf]}` : ""}` : "Políticos do Brasil",
      texto: `Presidente, governadores, senadores, deputados, prefeitos e vereadores. ${LEMA}`,
      imagem: { tipo: "lista", topo: await d.periodo(), gente },
    };
  }
  const info = CARGOS[cargo];
  const todos = await d.lista(cargo, { ano: q.get("ano"), uf });
  const achados = primeiros(cargo, todos.filter(passa));
  const quando = todos[0]?.tse ? `Eleição de ${todos[0].ano}` : await d.periodo();
  if (achados.length === 1) return telaPessoa(d, achados[0]);
  const recorte = [partido && achados.length && siglaLegivel(partido), uf && NOME_UF[uf]].filter(Boolean).join(", ");
  return {
    titulo: `${info.varios}${recorte ? `: ${recorte}` : ""}`,
    texto: `${quando}. ${ehCongresso(cargo) ? "Veja como votam, o que propõem e quanto gastam." : "Veja quem venceu, com quantos votos e os bens que declarou."} ${LEMA}`,
    imagem: { tipo: "lista", topo: quando, gente: achados.slice(0, 6) },
    ok: todos.length > 0,
  };
}

async function telaEstado(d, uf) {
  if (!nomeado(NOME_UF, uf)) return null;
  const [governador, senadores, deputados] = await Promise.all(["governador", "senador", "deputado"].map((c) => d.lista(c).catch(() => []).then((l) => primeiros(c, l.filter((p) => p.uf === uf)))));
  return {
    titulo: `Políticos ${doEstado(uf)}`,
    texto: `Governador, senadores, deputados, prefeitos e vereadores ${doEstado(uf)}. ${LEMA}`,
    imagem: { tipo: "lista", topo: await d.periodo(), gente: [...governador, ...senadores.slice(0, 3), ...deputados].slice(0, 6) },
  };
}

async function telaComparar(d, q) {
  const cargo = nomeado(CARGOS, q.get("cargo")) || "deputado";
  const toda = ["a", "b"].some((l) => q.get(l)?.endsWith(".todos")); // vale para os dois lados, como na página
  const dois = await Promise.all(["a", "b"].map((l) => {
    const [id, n] = (q.get(l) || "").split(".");
    if (id && toda) return d.carreira(cargo, id, n).catch(() => null);
    return id ? d.pessoa(cargo, id, n).catch(() => null) : null;
  }));
  if (!dois[0] || !dois[1]) return { titulo: TITULO_BUSCA_COMPARAR, texto: DESCRICAO_COMPARAR, imagem: { tipo: "texto", topo: "Comparar", desenho: "duelo", titulo: "Compare dois políticos do mesmo cargo" } };
  // De quem governa, o mandato; com menos de dois números em comum, a eleição.
  const mandatos = await Promise.all(dois.map((p) => (toda ? [] : numerosDoMandato(d, p))));
  const governo = mandatos[0].filter(([rot]) => mandatos[1].some(([r]) => r === rot)).length > 1;
  const governos = governo && cargo === "presidente" ? (await d.json("presidentes.json")).mandatos : {};
  const fim = (p) => Math.min(p.ano + 4, Number(governos[p.ano]?.fim.slice(0, 4)) || Infinity); // Dilma saiu em 2016
  const lados = await Promise.all(dois.map(async (p, i) => ({ foto: p, nome: p.nome, linha: siglas(p), quando: toda ? p.anos : governo ? `Mandato de ${p.ano + 1} a ${fim(p)}` : p.tse ? `Eleição de ${p.ano}` : await d.periodo(p.n, p.cargo), numeros: governo ? mandatos[i] : numerosDe(p) })));
  // Só o que os dois têm, na mesma ordem.
  const chave = (rot) => rot.replace(/^(voto|projeto|lei|mandato)s\b/, "$1"); // "1 projeto" e "5 projetos" são o mesmo número
  const comuns = lados[0].numeros.map(([rot]) => chave(rot)).filter((c) => lados[1].numeros.some(([r]) => chave(r) === c));
  for (const l of lados) l.numeros = comuns.map((c) => l.numeros.find(([rot]) => chave(rot) === c));
  const abertos = [...new Set(dois.map((p) => p.ano))].filter((ano) => governo && !jaComecou(cargo, ano + 4));
  const aviso = governo && `Estes números não dependem só de quem governa.${abertos.length ? ` O mandato iniciado em ${abertos[0] + 1} ainda não acabou.` : ""}`;
  const mesmo = !toda && lados[0].quando === lados[1].quando;
  return {
    titulo: `${dois[0].nome} e ${dois[1].nome}, lado a lado`,
    texto: toda ? `${CARGOS[cargo].varios}, na carreira toda no cargo. ${dois.map((p) => `${p.nome}: ${p.anos}`).join(". ")}.` : `${CARGOS[cargo].varios}. ${mesmo ? `${lados[0].quando}. ` : ""}${governo ? "Compare economia, saúde, segurança e escola em cada mandato, com dados oficiais." : "Compare os números oficiais dos dois."}`,
    imagem: { tipo: "comparar", topo: `${CARGOS[cargo].varios}${toda ? ". Carreira toda no cargo" : ""}${mesmo ? `. ${lados[0].quando}` : ""}`, lados, mesmo, aviso },
  };
}

// ---------- Outras telas ----------
const JOGOS = {
  trivia: ["Perguntas e respostas", "O que você sabe sobre a política brasileira?"],
  painel10: ["Painel 10", "Adivinhe os números de dez políticos"],
  duelo: ["Duelo", "Dois políticos frente a frente: quem fez mais?"],
  plenario: ["Como o Plenário votou?", "Tente acertar quantos votaram Sim"],
  cegas: ["Escolha às cegas", "Escolha pelos números e descubra quem é"],
};
function telaJogos(q) {
  const jogo = JOGOS[nomeado(JOGOS, q.get("modo"))];
  const cargo = CARGOS[nomeado(CARGOS, q.get("cargo"))];
  const com = cargo ? ` Nesta rodada: ${cargo.varios.toLowerCase()}.` : "";
  if (!jogo) return { titulo: "Aprenda política jogando", texto: `Cinco jogos com dados oficiais, de presidente a vereador.${com}`, imagem: { tipo: "texto", topo: "Jogos", titulo: "Aprenda política jogando", linha: "Cinco jogos com dados oficiais", desenho: "trivia" } };
  return { titulo: `${jogo[0].replace(/\?$/, "")}: jogue na ${SITE}`, texto: `${jogo[1]}${/[?]$/.test(jogo[1]) ? "" : "."}${com} Com dados oficiais.`, imagem: { tipo: "texto", topo: `Jogo: ${jogo[0]}`, titulo: jogo[1], linha: cargo?.varios, desenho: q.get("modo") } };
}

/** A Câmara registra muita votação no parecer, não na proposta: materias.json diz de qual proposta ele é. */
export const propostaDe = (materias, v) => String(materias[v.id.split("-")[0]]?.[3] || v.idProp || "");
/** Placar da votação mais recente que decidiu o texto da proposta. */
function placarDe(todas, id, materias) {
  const votos = todas.filter((v) => propostaDe(materias, v) === id).sort((a, b) => b.data.localeCompare(a.data));
  for (const v of votos) {
    const info = classificar(v.descricao, v.aprovacao);
    const [, sim, nao] = /Sim:\s*(\d+)[;,.]?\s*N[ãa]o:\s*(\d+)/i.exec(v.descricao) || [];
    if (info.peso >= 8 && nao && Number(sim) + Number(nao) > 0) return { sim: Number(sim), nao: Number(nao), frase: `${info.frase}, em ${v.data.slice(0, 10).split("-").reverse().join("/")}` };
  }
  return null;
}
/** Corta em palavra inteira, para o título caber grande na imagem. */
const cortar = (t, max) => (t.length <= max ? t : `${t.slice(0, max).replace(/\s+\S*$/, "").replace(/([\s,;:]+(de|do|da|dos|das|e|o|a|os|as|no|na|nos|nas|em|para|por|com|ao))*[\s,;:]*$/i, "")}...`);

async function telaProposta(d, pedido) {
  const [materias, todas] = await Promise.all([d.json("materias.json").catch(() => ({})), d.json("votacoes.json").catch(() => [])]);
  const doParecer = todas.find((v) => String(v.idProp) === pedido);
  const id = doParecer ? propostaDe(materias, doParecer) : pedido;
  const { codigo, titulo, situacao: fase } = await carregarProposta(id);
  const placar = placarDe(todas, id, materias);
  if (!codigo) return { titulo: "Proposta na Câmara", texto: "Veja em que pé está e como os deputados votaram.", imagem: { tipo: "texto", topo: "Câmara dos Deputados", titulo: "O que está sendo votado na Câmara" }, ok: false };
  return { titulo: `${codigo}: ${titulo}`, texto: `${placar ? `${placar.frase}: ${placar.sim} Sim e ${placar.nao} Não. ` : ""}${fase ? `Situação: ${fase}. ` : ""}Veja em que pé está e como os deputados votaram.`, imagem: { tipo: "texto", topo: `${codigo}, Câmara dos Deputados`, titulo: cortar(titulo, 105), linha: fase && `Situação: ${fase}`, placar } };
}

const FIXAS = {
  pautas: ["O que a Câmara está decidindo", "Acompanhe as votações recentes e a próxima pauta, explicadas em linguagem simples.", "Pautas"],
  afinidade: ["Quem vota mais parecido com você?", "Responda como votaria em propostas reais e veja os deputados que votam mais parecido.", "Como você votaria", "votos"],
  pensa: ["O que você pensa sobre política?", "Teste de 24 a 96 afirmações: veja de qual campo político suas respostas ficam mais perto e quem pensa parecido. É uma estimativa, não um rótulo definitivo.", "O que você pensa", "barras"],
  rankings: ["Rankings dos políticos", "De presidente a vereador: quem está nas pontas de cada lista, cada cargo comparado só com ele mesmo.", "Rankings", "lupa"],
  metodologia: ["De onde vêm os números", "As fontes oficiais, como cada conta é feita e o que ainda falta.", "Sobre os dados", "lupa"],
};
/** Quem entra nos rankings do cargo, com os números que a prévia alcança: contas, obras e casas locais ficam só na página. */
async function paraRankings(d, cargo, uf) {
  const talvez = (arquivo) => d.json(arquivo).catch(() => null);
  if (ehCongresso(cargo)) {
    const n = await d.guardado();
    const meta = await d.json(`${n ? `${n}/` : ""}meta.json`);
    const pasta = `${n ? `${n}/` : ""}${cargo === "senador" ? "senado/" : ""}`;
    const [todos, emendas, relatorias, custo] = await Promise.all([d.lista(cargo), talvez(`${pasta}emendas.json`), cargo === "deputado" && talvez(`${pasta}relatorias.json`), cargo === "deputado" && talvez(`${pasta}custo.json`)]);
    const valem = emendas?.anos[0] > 2023 + 4 * ((n || meta.legislatura) - 57) ? emendas : null;
    const pessoas = todos.filter((p) => (p.dias ?? 0) >= (meta.dias_minimos ?? 365)).map((p) => {
      const e = (valem?.deputados || valem?.senadores)?.[p.id];
      return { ...p, m: { ...p.m, emendas_total: e?.total, emendas_cidades: e?.n_cidades, relatorias: relatorias ? relatorias.deputados[p.id]?.total : p.m.relatorias, equipe_mensal: custo?.deputados?.[p.id]?.mensal || null } };
    });
    return { pessoas, listas: RANKINGS_CONGRESSO[cargo](pessoas) };
  }
  if (cargo === "presidente") {
    const [{ cargos }, meta, governos] = await Promise.all([d.json("eleitos/meta.json"), d.json("resultados/meta.json"), d.json("presidentes.json")]);
    const anos = Object.keys(cargos.presidente).map(Number).filter((a) => cargos.presidente[a] > 0 && jaComecou(cargo, a));
    const pessoas = (await Promise.all(anos.map((ano) => d.lista(cargo, { ano })))).flat();
    return { pessoas: pessoas.map((p) => comListas(cargo, p, { resultados: { meta } }, { governo: governoDe(governos.mandatos[p.ano], p.ano) })), listas: LISTAS[cargo] };
  }
  const pessoas = await d.lista(cargo, { uf });
  const [dado, contas, campanha] = await Promise.all([
    cargo === "governador" ? talvez("resultados/estados.json") : cargo === "prefeito" && uf ? talvez(`resultados/${uf}.json`) : null,
    cargo === "prefeito" && uf ? talvez(`contas/${uf}.json`) : null,
    pessoas.length && (cargo === "governador" || uf) ? talvez(`campanha/${pessoas[0].ano}/${cargo}${cargo === "governador" ? "" : `-${uf}`}.json`) : null,
  ]);
  return { listas: LISTAS[cargo], pessoas: pessoas.map((p) => {
    const q = comListas(cargo, p, { contas, resultados: dado && { dado } }, {});
    const valores = campanha?.contas[p.id.split("-")[1]];
    if (valores && p.m.votos) { q.m.campanha = valores.reduce((s, v) => s + v, 0); q.m.porVoto = q.m.campanha / p.m.votos; }
    return q;
  }) };
}
const NAO_DEPENDE = /^O resultado não depende só de quem governa\. /;
/** Rankings: a pergunta da lista e os números dela. Presidente, um mandato ao lado do outro; nos outros cargos, quem está nas pontas. */
/** O ranking que o endereço pede, com quem está nele e na ordem; null se não há cargo. A prévia e a página para robôs partem daqui. */
export async function rankingPedido(d, q) {
  const cargo = nomeado(CARGOS, q.get("cargo"));
  if (!cargo) return null;
  const uf = cargo === "presidente" || cargo === "governador" ? "" : nomeado(NOME_UF, q.get("uf"));
  const cidade = cargo === "vereador" ? (q.get("cidade") || "").slice(0, 60) : "";
  // Sem o estado (ou a cidade, no caso de vereador) não dá para saber quem comparar: vai só a pergunta.
  const comGente = !CARGOS[cargo].porEstado || cargo === "prefeito" || (uf && (cargo !== "vereador" || cidade));
  const { pessoas: todas, listas } = comGente ? await paraRankings(d, cargo, uf) : { pessoas: [], listas: LISTAS[cargo] };
  const pessoas = cidade ? todas.filter((p) => mesmaCidade(p.municipio, cidade)) : todas;
  const servem = Object.keys(listas).filter((k) => serve(listas[k], pessoas));
  const chave = nomeado(listas, q.get("lista")) || servem[0] || Object.keys(listas)[0];
  const cfg = listas[chave];
  const { itens, periodo } = ordenar(cfg, uf && ehCongresso(cargo) ? pessoas.filter((p) => p.uf === uf) : pessoas);
  const lugar = cidade && pessoas.length ? `${pessoas[0].municipio}, ${uf}` : uf ? NOME_UF[uf] : cargo === "prefeito" ? "capitais" : "";
  const quando = cargo === "presidente" ? "" : periodo ? `Dados de ${periodo}` : pessoas[0]?.tse ? `Eleição de ${pessoas[0].ano}` : ehCongresso(cargo) ? await d.periodo() : "";
  const quem = cargo === "presidente" ? "Presidentes, mandato por mandato" : `${CARGOS[cargo].varios}${lugar ? `, ${lugar}` : ""}`;
  return { cargo, uf, municipio: cidade && pessoas[0]?.municipio, listas, servem, chave, cfg, itens, comGente, topo: [quem, quando].filter(Boolean).join(". "), quem };
}
async function telaRankings(d, q) {
  const [geral, textoGeral, topo, desenho] = FIXAS.rankings;
  const r = await rankingPedido(d, q);
  if (!r) return { titulo: geral, texto: textoGeral, imagem: { tipo: "texto", topo, titulo: geral, desenho } };
  const { cargo, cfg, itens } = r;
  const explica = cfg.sub.replace(NAO_DEPENDE, "").split(/(?<=\.) /)[0];
  const base = { topo: r.topo, titulo: cfg.titulo, linha: explica };
  const tela = { titulo: cfg.titulo, texto: `${base.topo}. ${cfg.sub}`.trim() };
  if (itens.length < 2 || !r.servem.includes(r.chave)) return { ...tela, imagem: { ...base, tipo: "texto", desenho: "barras" } };
  if (cargo === "presidente") {
    const barras = [...itens].sort((a, b) => a.d.ano - b.d.ano).map(({ d: p }) => ({ foto: p, nome: p.nome, quando: p.mandato || String(p.ano), v: p.m[cfg.chave] }));
    // Nas listas de mudança o sinal diz se subiu ou caiu; "caiu 12%" não cabe em cima da barra.
    const muda = /^(caiu|subiu|ficou)/.test(cfg.val(itens[0].d));
    const pontos = /ponto/.test(cfg.val(itens[0].d));
    for (const b of barras) b.valor = `${muda && b.v > 0 ? "+" : ""}${fmtDec(b.v)}${pontos ? "" : "%"}`;
    return { ...tela, imagem: { ...base, tipo: "barras", linha: `${explica}${pontos ? " Em pontos." : ""}`, barras, aviso: NAO_DEPENDE.test(cfg.sub) && "O resultado não depende só de quem governa." } };
  }
  const cartao = ({ d: p, pos }) => ({ foto: p, nome: `${pos}º ${p.nome}`, linha: siglas(p), valor: cfg.val(p) });
  const grupos = cfg.pontas && itens.length > 3 ? [[cfg.pontas[0], itens.slice(0, 2).map(cartao)], [cfg.pontas[1], itens.slice(-2).map(cartao)]] : [["", itens.slice(0, 4).map(cartao)]];
  return { ...tela, imagem: { ...base, tipo: "pontas", grupos } };
}
/** O início: a capa é só a logo e o nome. */
async function telaRenovacao(d, q) {
  const dados = await d.json(ARQUIVO);
  const casa = nomeado(CASAS, q.get("cargo")) || "deputado";
  const { titulo: h1, tituloAba: titulo, abertura } = textos(dados);
  const ver = nomeado(GRUPOS, q.get("ver")) || "chegam";
  const uf = nomeado(NOME_UF, q.get("uf"));
  const c = daCasa(dados, casa);
  const gente = c[ver].filter((p) => (!uf || p.uf === uf) && p.fotos.length).slice(0, 6);
  const texto = `${fraseReeleitos(dados, casa)} ${abertura}`;
  if (!gente.length) return { titulo, texto, imagem: { tipo: "texto", topo: CASAS[casa].nome, titulo: h1 } };
  return { titulo, texto, imagem: { tipo: "lista", topo: `${GRUPOS[ver]} ${CASAS[casa].na}${uf ? `, ${NOME_UF[uf]}` : ""}`, gente } };
}

async function telaTrocas(d, q) {
  const dados = await d.json(ARQUIVO_TROCAS);
  const casa = nomeado(CASAS_TROCAS, q.get("cargo")) || "deputado";
  const uf = nomeado(NOME_UF, q.get("uf"));
  const topo = `${CASAS_TROCAS[casa].nome}${uf ? `, ${NOME_UF[uf]}` : ""}`;
  const janela = casa === "deputado" ? fraseJanela(dados) : "";
  return { titulo: tituloTrocas(dados), texto: `${aberturaTrocas(dados)} ${janela ? `${janela} ` : ""}${topo}: ${daCasaTrocas(dados, casa, uf || "").resumo}`, imagem: { tipo: "texto", topo, titulo: TITULO_TROCAS } };
}

async function telaVotados(d, q) {
  const cargo = cargoVotados(q.get("cargo"));
  const x = votadosDe(cargo, await d.json(arquivoVotados(cargo)), nomeado(NOME_UF, q.get("uf")));
  const [p] = x.agora;
  const titulo = TITULO_VOTADOS, topo = x.quem.slice(0, -1), gente = x.agora.filter((y) => y.fotos.length).slice(0, 6);
  return { titulo, texto: p ? `${topo}. ${p.nome} teve ${fmtInt(p.m.votos)} votos${x.recorde && `, ${x.recorde}`}.` : ABERTURA_VOTADOS,
    imagem: gente.length ? { tipo: "lista", topo, titulo: x.titulo, gente } : { tipo: "texto", topo, titulo } };
}

async function telaAnos(d, q) {
  const dados = await d.json(ARQUIVO_ANOS);
  const chave = medidaPedida(dados, q.get("medida"));
  const m = MEDIDAS_ANOS[chave], { brasil } = dados.medidas[chave].series, i = ultimo(dados.medidas[chave]);
  return { titulo: q.get("medida") ? `${m.nome}: ${TITULO_ANOS.toLowerCase()}` : TITULO_ANOS, texto: `${m.pergunta} No Brasil, ${m.fmt(brasil[i])} em ${dados.anos[i]}${m.oscila ? ". " + quandoOscilou(m, brasil, dados.anos) : `: ${noPeriodo(m, brasil, dados.anos)}.`} ${ABERTURA_ANOS}`,
    imagem: { tipo: "texto", topo: m.nome, titulo: TITULO_ANOS } };
}

const INICIO = {
  titulo: SITE,
  texto: `Como os políticos votam, o que propõem, quanto gastam e quem os elegeu: de presidente a vereador. ${LEMA}`,
  imagem: { tipo: "marca" },
};

/** A prévia de um endereço do site. Nunca falha: sem dados, vem a do início com ok = false. */
export async function telaDe(endereco, origem) {
  const url = new URL(endereco, origem);
  const [rota, ...resto] = url.pathname.split("/").filter(Boolean);
  const q = url.searchParams;
  const d = leitor(origem, q.get("leg"));
  const numero = /^\d{1,12}$/.test(resto[0] || "");
  const tela = async () => {
    switch (rota) {
      case undefined: return INICIO;
      case "politicos": return telaPoliticos(d, q);
      case "deputados": return telaPoliticos(d, q, "deputado");
      case "senadores": return telaPoliticos(d, q, "senador");
      case "estado": return telaEstado(d, (resto[0] || "").toUpperCase());
      case "deputado":
      case "senador": return idDoPerfil(resto[0]) ? telaPessoa(d, await d.pessoa(rota, idDoPerfil(resto[0])), q.get("aba")) : null;
      case "eleito": {
        const [ano, cargo, uf, id] = resto;
        return /^\d{4}$/.test(ano) && nomeado(CARGOS, cargo) && !ehCongresso(cargo) ? telaPessoa(d, await d.pessoa(cargo, `${uf}-${id}`, ano)) : null;
      }
      case "comparar": return telaComparar(d, q);
      case "rankings": return telaRankings(d, q);
      case "renovacao": return telaRenovacao(d, q);
      case "mais-votados": return telaVotados(d, q);
      case "trocas": return telaTrocas(d, q);
      case "linha-do-tempo": return telaAnos(d, q);
      case "como-meu-deputado-votou": return { titulo: TITULO_BUSCA_VOTOU, texto: ABERTURA_VOTOU, imagem: { tipo: "texto", topo: "Passo a passo", titulo: TITULO_VOTOU } };
      case "quem-me-representa": return { titulo: TITULO_BUSCA_REPRESENTA, texto: ABERTURA_REPRESENTA, imagem: { tipo: "texto", topo: "Sua cidade e seu estado", titulo: TITULO_REPRESENTA } };
      case "quanto-ganha-deputado-federal": return { titulo: TITULO_GANHA_DEPUTADO, texto: descricaoGanhaDeputado(await d.json("custo.json")), imagem: { tipo: "texto", topo: "Salário e gastos", titulo: TITULO_GANHA_DEPUTADO } };
      case "quanto-ganha-senador": return { titulo: TITULO_GANHA_SENADOR, texto: descricaoGanhaSenador(await d.json("custo.json")), imagem: { tipo: "texto", topo: "Salário e cota", titulo: TITULO_GANHA_SENADOR } };
      case "glossario": return { titulo: TITULO_GLOSSARIO, texto: ABERTURA_GLOSSARIO, imagem: { tipo: "texto", topo: "Glossário", titulo: TITULO_GLOSSARIO } };
      case "perguntas-frequentes": return { titulo: TITULO_PERGUNTAS, texto: ABERTURA_PERGUNTAS, imagem: { tipo: "texto", topo: "Sobre o site e o Congresso", titulo: TITULO_PERGUNTAS } };
      case "dados-abertos": return { titulo: TITULO_DADOS, texto: ABERTURA_DADOS, imagem: { tipo: "texto", topo: "Para baixar", titulo: TITULO_DADOS } };
      case "seguindo": return { titulo: TITULO_SEGUINDO, texto: ABERTURA_SEGUINDO, imagem: { tipo: "texto", topo: "Sem cadastro", titulo: TITULO_SEGUINDO } };
      case "correcoes": return { titulo: TITULO_CORRECOES, texto: ABERTURA_CORRECOES, imagem: { tipo: "texto", topo: "O que já corrigimos", titulo: TITULO_CORRECOES } };
      case "privacidade": return { titulo: TITULO_PRIVACIDADE, texto: ABERTURA_PRIVACIDADE, imagem: { tipo: "texto", topo: "Sem cadastro e sem cookies", titulo: TITULO_PRIVACIDADE } };
      case "sobre": return { titulo: TITULO_SOBRE, texto: ABERTURA_SOBRE, imagem: { tipo: "texto", topo: "Quem faz o site", titulo: TITULO_SOBRE } };
      case "jogos": return telaJogos(q);
      case "proposta": return numero ? telaProposta(d, resto[0]) : null;
      default: {
        // Como na tela (pautas.js): em mandato guardado ou em "Já votadas", Pautas é o acervo das duas Casas.
        if (rota === "pautas" && (q.get("ver") === "historico" || (await d.guardado()))) {
          const texto = resumoDoAcervo(await d.json("totais.json").catch(() => null));
          return { titulo: TITULO_DO_ACERVO, texto, imagem: { tipo: "texto", topo: FIXAS.pautas[2], titulo: TITULO_DO_ACERVO } };
        }
        const f = Object.hasOwn(FIXAS, rota) && FIXAS[rota];
        return f ? { titulo: f[0], texto: f[1], imagem: { tipo: "texto", topo: f[2], titulo: f[0], desenho: f[3] } } : null;
      }
    }
  };
  try {
    const t = await tela();
    if (t) return { ok: true, ...t };
  } catch (e) {
    console.error("prévia", rota, e.message);
  }
  return { ...INICIO, ok: false };
}
