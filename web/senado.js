// Senado: leitura dos dados e perfil (#/senador/{id}); a lista fica em politicos.js. Dados de collector/senado.py.
// app.js e este arquivo se importam: nada daqui pode usar app.js antes de uma página abrir.
import { botaoSeguir } from "./seguir.js";
import { linhaDosPartidos } from "./trocas.js";
import { buscarDado } from "./dados.js";
import { h } from "./pautas.js";
import { CARGOS, MORADIA_SENADO } from "./cargos.js";
import { compararMandatos, enderecoDe, legislaturas, mandatoAcabou, outrosMandatos, periodoDe } from "./legislatura.js";
import { blocoEleicoesSenador, blocoLigacoes, creditoDoSenador } from "./eleitos.js";
import { lerLigacoes } from "./eleitos-dados.js";
import { barraComum, barraEmPartes, caminhos, listaDeBarras, numeroGrande, reais } from "./visual.js";
import { bloco, corpoDoPerfil, detalhes, nota } from "./perfil.js";
import { avisoSituacao, partidoDe, voltarAoEstado } from "./politicos.js";
import { CONTA_DA_MAIORIA } from "./metodologia.js";
import { tituloSimples } from "./pautas-regras.js";
import {
  barras, blocoContato, blocoEmendas, blocoGoverno, blocoPergunta, criarTabela, dadoNaoPublicado, faixa, fmtBRL, fmtData, fmtInt, fmtPct0, getJSON, imgDeputado,
  linhaDaMaioria, norm, SEM_DADO_OFICIAL,
} from "./app.js";

const comFoto = (s) => ({ ...s, urlFoto: `data/senado/fotos/${s.id}.webp`, urlFotoReserva: `https://legis.senado.leg.br/senadores/fotos-oficiais/${s.id}` });

/** Lista de senadores do mandato em tela (ou do `n`), ou vazia quando ele não tem dados do Senado. */
export async function lerSenadores(n) {
  try {
    const [lista, senado, camara] = await Promise.all(["senado/senadores", "senado/meta", "meta"].map((arq) => getJSON(`data/${arq}.json`, n)));
    return senado.legislatura === camara.legislatura ? lista.map(comFoto) : []; // na virada, o Senado pode atrasar
  } catch {
    return [];
  }
}

async function semSenado(titulo, frase, temLista = false) {
  const { atual, arquivada } = await legislaturas();
  return h("div", { class: "container section-pad" },
    h("h1", { class: "titulo-lg" }, titulo),
    h("p", { class: "lead-copy" }, frase),
    temLista
      ? h("a", { class: "btn-outline btn-sm", href: "#/politicos?cargo=senador" }, "Ver a lista de senadores")
      : arquivada && h("a", { class: "btn-outline btn-sm", href: enderecoDe(atual, atual, "#/politicos?cargo=senador") }, `Ver o mandato ${periodoDe(atual)}`));
}

// ---------- Perfil ----------
export const VOTO = { S: "Sim", N: "Não", A: "Abstenção", P: "Presente, não votou", M: "Em atividade do Senado", L: "De licença", F: "Faltou", X: "Presidia a sessão" };
const classeVoto = (v) => (v === "S" ? "sim" : v === "N" ? "nao" : "outro");
const vezes = (n) => `${fmtInt(n)} ${n === 1 ? "vez" : "vezes"}`;
const linkMateria = (p) => (p.url ? h("a", { class: "table-link", href: p.url, target: "_blank", rel: "noopener" }, p.id) : p.id);

/** Quem assume se a vaga abrir. O porquê de cada um estar ou não no cargo fica no aviso do topo (`avisoSituacao`). */
function blocoSuplentes(s, comPerfil, encerrado) {
  const p = (...t) => h("p", null, ...t);
  const minha = s.chapa.find(([, id]) => id === s.id)[0];
  const [proximo, ...outros] = s.chapa.filter(([ordem]) => ordem > minha);
  if (!proximo || !(s.no_cargo || encerrado)) return null;
  const nome = ([, id, n]) => (comPerfil.has(id) ? h("a", { class: "link", href: `#/senador/${id}` }, n) : n);
  const regra = p("Cada senador é eleito com dois suplentes, na mesma chapa. Se sai de vez ou tira uma licença longa, o suplente assume, com os mesmos poderes.");
  if (encerrado) return minha === 0 && blocoPergunta("Quem eram os suplentes?", `${[proximo, ...outros].map((x) => x[2]).join(" e ")}.`, regra);
  return blocoPergunta("Quem assume se a vaga abrir?", `${proximo[2]}, ${proximo[0]}º suplente.`,
    outros.map((x) => p("Depois, pela ordem: ", nome(x), `, ${x[0]}º suplente.`)), regra);
}

const fonte = () => h("p", { class: "pergunta-fonte" }, "Fonte: Senado Federal, dados abertos.");

/** Quantas pessoas trabalham para o senador e onde ele mora. Ano sem publicação fica como falta de dado. */
function blocoEquipe(s, recursos) {
  if (!recursos) return null;
  const titulo = "Quantas pessoas trabalham para o mandato?";
  const deQuem = recursos.pessoas[s.id] || {};
  const ano = Object.keys(deQuem).sort().pop();
  if (!ano) return bloco("equipe", titulo, {}, nota(SEM_DADO_OFICIAL), fonte());
  const { gabinete, escritorios, moradia } = deQuem[ano];
  const total = gabinete + escritorios;
  const atual = s.no_cargo && ano === recursos.gerado_em.slice(0, 4);
  const { equipe } = recursos.comum;
  return bloco("equipe", titulo, {},
    numeroGrande(fmtInt(total), total === 1 ? "pessoa" : "pessoas"),
    nota(!atual ? `Em ${ano}, o último ano publicado para esta pessoa.` : total === equipe ? `Igual ao comum, que é ${fmtInt(equipe)}.` : `${total > equipe ? "Mais" : "Menos"} que o comum, que é ${fmtInt(equipe)}.`),
    gabinete && escritorios
      ? barraEmPartes([["No gabinete, em Brasília", gabinete], ["Em escritórios no estado", escritorios]], fmtInt)
      : h("p", null, gabinete ? "Os dados do Senado não trazem ninguém em escritório no estado neste ano." : "Os dados do Senado não trazem ninguém no gabinete de Brasília neste ano."),
    moradia && h("p", null, h("strong", null, "Moradia: "), `em ${ano}, ${MORADIA_SENADO[moradia]}.`),
    detalhes("Quem entra nessa conta",
      h("p", null, "Entram os contratados pelo gabinete, os servidores do Senado e os cedidos por outros órgãos. Estagiários e terceirizados ficam de fora. O Senado não informa, junto desses números, quanto a equipe custa."), fonte()));
}

/** O que o Senado paga além da cota, no ano mais recente com dados cheios. */
function foraDaCota(s, recursos) {
  const deQuem = recursos?.pessoas[s.id] || {};
  const ano = deQuem[recursos?.ano] ? String(recursos.ano) : Object.keys(deQuem).sort().pop();
  if (!ano) return null;
  const { fora } = deQuem[ano];
  const total = fora.reduce((soma, [, x]) => soma + x, 0);
  const comum = recursos.comum.fora;
  const comparar = Number(ano) === recursos.ano && recursos.inteiros.includes(s.id);
  if (!total) return h("p", null, `Fora da cota, o Senado não registrou outros gastos em ${ano}.`);
  return [
    h("p", null, "Fora da cota, o Senado pagou mais ", h("strong", null, reais(total)), ` em ${ano}.${comparar ? ` O comum é ${reais(comum)}.` : ""}`),
    detalhes("O que foi pago fora da cota", listaDeBarras(fora.map(([nome, x]) => [nome, (100 * x) / fora[0][1], reais(x)])), fonte()),
  ];
}

function perguntas(s, votacoes, todos, meta, abrir, encerrado, comPerfil, { eleicoes, ligacoes, emendas, recursos }) {
  const { m } = s;
  const { comum } = meta;
  const p = (...t) => h("p", null, ...t);
  const item = (rot, n) => n > 0 && h("li", null, h("strong", null, `${rot}: `), vezes(n));

  const v = s.votacoes;
  const semFaltas = meta.cobertura?.ausencias === "nao_publicado";
  const aparece = bloco("presenca", "Aparece para votar?", {},
    m.votou_pct != null && !semFaltas
      ? [barraComum("Votações em que votou", m.votou_pct, comum.votou_pct), nota(`O risco preto é o comum entre os senadores: ${Math.round(comum.votou_pct)}.`)]
      : nota(semFaltas ? `Votou em ${fmtInt(v.votou)} das votações publicadas.` : "Ficou pouco tempo no cargo para medir."),
    semFaltas && p("O Senado quase não registrou quem faltou às votações deste período. Por isso não calculamos a porcentagem."),
    detalhes("Faltas, licenças e votações secretas",
      h("ul", null, item("Votou", v.votou), item("Estava presente e não votou", v.presente), item("Em atividade do Senado fora do Plenário", v.atividade),
        item("Faltou", v.faltou), item("De licença (fora da conta)", v.licenca), item("Presidia a sessão (fora da conta)", v.presidiu)),
      p(`Inclui as votações secretas, que são ${fmtInt(meta.votacoes - meta.abertas)} de ${fmtInt(meta.votacoes)} no período.`), fonte()));

  const lado = blocoGoverno(m.governo_pct, comum.governo_pct, todos.map((x) => x.m.governo_pct).filter((x) => x != null),
    comum.governo_pct == null ? "Não encontramos o que o governo pediu em cada votação." : "Há poucos votos para dizer.", "senadores",
    linhaDaMaioria(m, comum),
    detalhes("Como fazemos a conta",
      comum.governo_pct != null && p("Comparamos cada voto com o que o líder do governo pediu. Só entram as votações abertas em que ele pediu Sim ou Não."),
      m.maioria_partido != null && p(CONTA_DA_MAIORIA), fonte()));

  // Uma linha por proposta: a mesma pode ter ido a voto mais de uma vez.
  const vistas = new Set();
  const ultimos = votosPublicos(s, votacoes).filter(({ v: x }) => !vistas.has(x.id) && vistas.add(x.id)).slice(0, 4);
  const votou = ultimos.length > 0 && bloco("votos", "Como votou nas últimas propostas?", { largo: true },
    h("div", { class: "pt-votos" }, h("div", { class: "pt-linhas" }, ultimos.map((x) => linhaVoto(x, true))),
      h("button", { type: "button", class: "btn-outline btn-sm pt-mais", onclick: () => abrir("votos") }, "Ver todos os votos")));

  const leis = s.projetos.filter((x) => x.lei).sort((a, b) => b.principal - a.principal).slice(0, 3);
  const relatou = m.relatorias == null
    ? p("Não encontramos, nos dados do Senado, quem relatou as propostas deste período.")
    : p(`Recebeu para relatar ${fmtInt(m.relatorias)} ${m.relatorias === 1 ? "proposta" : "propostas"} em comissões e no Plenário (o comum: ${fmtInt(comum.relatorias)}). O relator analisa a proposta de outra pessoa e escreve o texto que vai a voto.`);
  const semProjetos = meta.cobertura?.projetos === "nao_publicado";
  const trabalho = semProjetos
    ? bloco("projetos", "O que propôs?", {}, nota(SEM_DADO_OFICIAL), p("Neste período, os projetos de cada senador não aparecem na base do Senado."), relatou, fonte())
    : bloco("projetos", "O que propôs?", {},
      numeroGrande(fmtInt(m.projetos_principal), m.projetos_principal === 1 ? "projeto de lei próprio" : "projetos de lei próprios"),
      nota(`São os que assinou como primeiro autor. O comum é ${fmtInt(comum.projetos_principal)}. Contando os de colegas, assinou ${fmtInt(m.projetos)} ao todo.`),
      p(m.leis ? `${fmtInt(m.leis)} ${m.leis === 1 ? "proposta virou" : "propostas viraram"} lei, ${m.leis_principal ? `${fmtInt(m.leis_principal)} como primeiro autor` : "nenhuma como primeiro autor"}.` : `Nenhuma das propostas virou lei${encerrado ? "" : " até agora"}.`),
      leis.length > 0 && h("ul", null, leis.map((x) => h("li", null, linkMateria(x), `: ${tituloSimples(x.ementa, 110).titulo}`))),
      detalhes("Mudanças na Constituição e propostas que analisou",
        p(`É o primeiro autor de ${fmtInt(m.pecs_principal)} ${m.pecs_principal === 1 ? "proposta" : "propostas"} de mudança na Constituição (o comum: ${fmtInt(comum.pecs_principal)}). Contando as de colegas, assinou ${fmtInt(m.pecs)} ao todo: cada uma precisa da assinatura de 27 senadores para começar.`),
        relatou, fonte()));

  const total = s.gastos.reduce((soma, [, x]) => soma + x, 0);
  const cobGastos = meta.cobertura?.gastos || (meta.cota_ate ? "completo" : "nao_publicado");
  const uso = comum.cota_mensal != null ? faixa(m.cota_mensal, comum.cota_mensal, comum.cota_mensal * 0.15) : null;
  const gasto = cobGastos === "nao_publicado"
    ? bloco("custo", "Quanto gasta?", {}, nota(SEM_DADO_OFICIAL), p("O Senado só publica os gastos da cota a partir de 2008."))
    : bloco("custo", "Quanto gasta?", {},
      cobGastos !== "parcial" && total && m.cota_mensal != null
        ? [numeroGrande(reais(m.cota_mensal), "por mês"), uso && nota(`${uso}, que é ${reais(comum.cota_mensal)}.`)]
        : nota(cobGastos === "parcial" ? (total > 0 ? `${fmtBRL(total)} de cota nos anos publicados.` : SEM_DADO_OFICIAL) : !total ? "Não usou a cota no período." : "Ficou pouco tempo no cargo para calcular a média."),
      cobGastos === "parcial"
        ? p("O Senado só publica os gastos da cota a partir de 2008. Sem todos os anos do mandato, não calculamos a média mensal.")
        : p("É a cota, que paga despesas do mandato, como passagens, escritório e divulgação. O limite muda de um estado para outro. O salário do senador e o da equipe não entram nessa conta."),
      foraDaCota(s, recursos),
      fonte());

  const pesquisar = bloco("pesquisar", "Para pesquisar a fundo", { largo: true }, caminhos([
    [() => abrir("votos"), "Como votou", "Todas as votações abertas, com busca"],
    !semProjetos && [() => abrir("propostas"), "Todas as propostas", "O que assinou e o que analisou"],
    total > 0 && [() => abrir("gastos"), "Em que gastou", "Gastos da cota por tipo e por ano"],
    [s.pagina, "Conferir na página do Senado", "De onde vêm os dados"],
  ]));
  const contato = !encerrado && s.no_cargo && blocoContato({ telefone: s.telefone, email: s.email, fonte: "Fonte: Senado Federal." });
  return h("div", { class: "perguntas" }, aparece, lado, votou, trabalho, gasto, blocoEquipe(s, recursos), blocoEmendas(emendas?.senadores[s.id], emendas, s, "senador"), eleicoes, ligacoes, blocoSuplentes(s, comPerfil, encerrado), contato, pesquisar);
}

/** Lista com busca, contagem e "Mostrar mais". `linha` devolve um elemento por item. */
function listaComBusca({ itens, texto, linha, nota, nomes: [um, varios], filtro, dica }) {
  const busca = h("input", { type: "search", class: "pt-busca", placeholder: dica, "aria-label": dica });
  const status = h("p", { class: "lista-status", role: "status" });
  const area = h("div", { class: "pt-linhas" });
  const mais = h("button", { type: "button", class: "btn-outline btn-sm pt-mais", hidden: true });
  let limite;
  let achados;
  function mostrar() {
    area.replaceChildren(...achados.slice(0, limite).map(linha));
    mais.hidden = achados.length <= limite;
    mais.textContent = `Mostrar mais (faltam ${fmtInt(achados.length - limite)})`;
  }
  function filtrar() {
    const termos = norm(busca.value).split(/\s+/).filter(Boolean);
    achados = itens.filter((x) => (!filtro || filtro.passa(x)) && termos.every((t) => norm(texto(x)).includes(t)));
    limite = 20;
    status.textContent = achados.length ? `${fmtInt(achados.length)} ${achados.length === 1 ? um : varios}` : "Nada encontrado. Tente outra palavra ou retire um filtro.";
    mostrar();
  }
  mais.addEventListener("click", () => {
    const primeiroNovo = limite;
    limite += 40;
    mostrar();
    area.children[primeiroNovo]?.focus(); // o botão pode sumir: o foco segue para o que apareceu
  });
  busca.addEventListener("input", filtrar);
  filtro?.aoMudar(filtrar);
  filtrar();
  return h("div", { class: "pt-votos" }, busca, filtro?.controles, h("p", { class: "pt-nota" }, nota), status, area, mais);
}

function filtroDeOpcoes(opcoes, passa) {
  let atual = "";
  let avisar = () => {};
  const botoes = opcoes.map(([valor, nome]) => h("button", { type: "button", class: "pt-chip", "aria-pressed": String(valor === atual), onclick: (e) => {
    atual = valor;
    for (const b of botoes) b.setAttribute("aria-pressed", String(b === e.currentTarget));
    avisar();
  } }, nome));
  return { controles: h("div", { class: "pt-filtros" }, botoes), passa: (x) => passa(x, atual), aoMudar: (f) => (avisar = f) };
}

const linhaDe = (url, ...filhos) => h(url ? "a" : "div", { class: "pt-linha", href: url, target: url ? "_blank" : null, rel: url ? "noopener" : null, tabindex: url ? null : "-1" }, ...filhos);

function linhaVoto({ v, voto }, simples = false) {
  const [sim, nao] = v.placar;
  const partes = [
    v.id?.replace(" ", "\u00a0"), // votações de 1991 a 1995 vêm sem número de proposta
    `${v.aprovada == null ? "Resultado" : v.aprovada ? "Aprovado" : "Rejeitado"}, ${sim}\u00a0a\u00a0${nao}`,
    v.gov && `Governo orientou ${VOTO[v.gov]}`,
  ].filter(Boolean);
  return linhaDe(v.url,
    h("span", { class: `pauta-voto-pill ${classeVoto(voto)}` }, VOTO[voto]),
    h("span", { class: "pt-linha-titulo" }, tituloSimples(v.ementa, 160).titulo || v.id || v.o_que),
    h("span", { class: "pt-linha-data" }, fmtData(v.data)),
    h("span", { class: "pt-linha-meta" }, simples ? `${v.aprovada == null ? "Sem resultado publicado" : v.aprovada ? "Passou" : "Não passou"}.` : `${partes.join(". ")}. O que foi votado: ${v.o_que.replace(/^Votação nominal (d[aeo]s? )?/i, "").replace(/\.$/, "")}.`));
}

const votosPublicos = (s, votacoes) => votacoes.map((v, i) => ({ v, voto: s.votos[i] })).filter((x) => x.voto !== "." && x.voto !== "L");

function abaVotos(s, votacoes) {
  return listaComBusca({
    itens: votosPublicos(s, votacoes), linha: linhaVoto, texto: ({ v }) => `${v.id || ""} ${v.ementa} ${v.o_que}`, nomes: ["votação", "votações"], dica: "Buscar por assunto ou número",
    nota: "Só as votações abertas do Plenário do Senado, em que o voto de cada um é público. Cada linha abre a página do Senado.",
    filtro: filtroDeOpcoes([["", "Todos"], ["sim", "Sim"], ["nao", "Não"], ["outro", "Outros"]], (x, f) => !f || classeVoto(x.voto) === f),
  });
}

function abaPropostas(s) {
  const itens = [...s.projetos.map((x) => ({ ...x, tipo: "autor" })), ...s.relatorias.map((x) => ({ ...x, tipo: "relator" }))].sort((a, b) => b.data.localeCompare(a.data));
  const rotulo = (x) => (x.tipo === "relator" ? "Relatou" : x.principal ? "Propôs" : "Assinou junto");
  return listaComBusca({
    itens, texto: (x) => `${x.id} ${x.ementa}`, nomes: ["proposta", "propostas"], dica: "Ex.: escola, imposto, saúde",
    nota: "Na relatoria, a data é a da escolha mais recente. Cada linha abre a página do Senado.",
    filtro: filtroDeOpcoes([["", "Todas"], ["autor", "Assinou"], ["relator", "Relatou"], ["lei", "Viraram lei"]], (x, f) => !f || (f === "lei" ? Boolean(x.lei) : x.tipo === f)),
    linha: (x) => linhaDe(x.url,
      h("span", { class: "linha-papel" }, rotulo(x)),
      h("span", { class: "pt-linha-titulo" }, tituloSimples(x.ementa, 160).titulo || x.id),
      h("span", { class: "pt-linha-data" }, fmtData(x.data)),
      h("span", { class: "pt-linha-meta" }, [x.id.replace(" ", "\u00a0"), x.onde, x.lei && `Virou lei: ${x.lei}`].filter(Boolean).join(". ") + ".")),
  });
}

function abaGastos(s, meta) {
  const cobGastos = meta.cobertura?.gastos || (meta.cota_ate ? "completo" : "nao_publicado");
  if (cobGastos === "nao_publicado") return dadoNaoPublicado("O Senado só publica os gastos da cota a partir de 2008.");
  const total = s.gastos.reduce((soma, [, x]) => soma + x, 0);
  if (!total) return h("p", null, cobGastos === "parcial" ? SEM_DADO_OFICIAL : "Não há gastos com a cota registrados neste período.");
  const [ano, mes] = meta.cota_ate.split("-");
  return h("div", { class: "senado-gastos" },
    h("p", null, "Total gasto com a cota desde fevereiro de ", String(2023 + 4 * (meta.legislatura - 57)), ": ", h("strong", null, fmtBRL(total)),
      `. ${s.m.cota_mensal == null ? "" : `Média de ${fmtBRL(s.m.cota_mensal)} por mês (o comum: ${fmtBRL(meta.comum.cota_mensal)}). `}Notas publicadas até ${mes}/${ano}.`),
    criarTabela({
      compacta: true, legenda: "Em que gastou a cota",
      colunas: [{ rot: "Tipo de gasto" }, { rot: "Valor", num: true }, { rot: "Parte do total", num: true }],
      linhas: s.gastos.map(([nome, x]) => [nome, fmtBRL(x), x > 0 && x / total < 0.005 ? "menos de 1%" : fmtPct0((100 * x) / total)]),
    }),
    h("section", { class: "cota-grafico" },
      h("h3", null, "Gasto da cota por ano"),
      barras([...s.gastos_ano].reverse().map(([a, x]) => [String(a), x]), Math.max(...s.gastos_ano.map(([, x]) => x), 1))));
}

export async function paginaSenador(id) {
  const lista = await lerSenadores();
  if (!lista.length) return semSenado("Senador não encontrado", "Não temos dados do Senado para este mandato.");
  if (!lista.some((s) => String(s.id) === id)) return semSenado("Senador não encontrado", "Esta pessoa não ocupou o cargo no período que o site mostra.", true);
  const [bruto, votacoes, meta, { atual, arquivada }] = await Promise.all([
    getJSON(`data/senado/senadores/${id}.json`), getJSON("data/senado/votacoes.json"), getJSON("data/senado/meta.json"), legislaturas(),
  ]);
  const s = comFoto(bruto);
  const [doTse, ligacoes, credito, emendas, recursos] = await Promise.all([
    buscarDado("data/senado/tse.json").then((r) => (r.ok ? r.json() : null)).catch(() => null), // o mesmo arquivo serve a todos os mandatos
    lerLigacoes().then((l) => blocoLigacoes(l[`senador/${id}`])),
    buscarDado("data/senado/fotos.json").then((r) => (r.ok ? r.json() : null)).then((trocas) => trocas && creditoDoSenador(trocas[id])).catch(() => null),
    getJSON("data/senado/emendas.json").catch(() => null),
    getJSON("data/senado/recursos.json").then((r) => (r.legislatura === meta.legislatura ? r : null)).catch(() => null),
  ]);
  const eleicoes = doTse && blocoEleicoesSenador(doTse.senadores[id], Number(s.mandato[0].slice(0, 4)) - 1);
  const nesta = meta.legislatura;
  const [outros, partidos] = await Promise.all([outrosMandatos(id, CARGOS.senador.rota, CARGOS.senador.pasta), linhaDosPartidos("senador", id, nesta)]);
  const encerrado = arquivada || mandatoAcabou(atual);
  const comPerfil = new Set(lista.map((x) => x.id));

  const corpo = corpoDoPerfil({
    atalhos: [["presenca", "Presença"], ["governo", "Governo"], ["votos", "Votos"], ["projetos", "Projetos"], ["custo", "Custo"], ["equipe", "Equipe"], ["emendas", "Dinheiro enviado"], ["eleicao", "Eleição"], ["contato", "Contato"]],
    resumo: (abrir) => perguntas(s, votacoes, lista, meta, abrir, encerrado, comPerfil, { eleicoes, ligacoes, emendas, recursos }),
    telas: {
      votos: ["Como votou", () => abaVotos(s, votacoes)],
      propostas: ["Todas as propostas", () => abaPropostas(s)],
      gastos: ["Em que gastou", () => abaGastos(s, meta)],
    },
  });

  const anos = s.mandato.map((d) => d.slice(0, 4)).join(" a ");
  return h("div", { class: "container section-pad perfil", "data-nome": s.nome },
    h("div", { class: "profile-hero" },
      voltarAoEstado(s.uf),
      h("div", { class: "profile-top-mobile" },
        h("div", { class: "profile-portrait" }, imgDeputado(s)),
        h("div", { style: "min-inline-size:0;" },
          h("h1", { class: "titulo-lg" }, s.nome),
          h("p", { class: "perfil-partido" }, `Senado Federal, ${partidoDe(s)}, ${s.uf}`),
          h("p", { class: "quiz-meta", style: "margin:0.35rem 0 0;" },
            s.suplente ? `Vaga de ${s.suplente_de}, mandato de ${anos}.` : `Mandato de ${anos}.`),
          partidos,
          credito && h("p", { class: "foto-credito" }, credito))),
      avisoSituacao({ ...s, cargo: "senador", noCargo: s.no_cargo }, { encerrado, comPerfil }),
      h("div", { class: "perfil-acoes" },
        h("a", { class: "btn-dark btn-sm", href: `#/comparar?cargo=senador&a=${id}` }, "Comparar com outro"),
        botaoSeguir({ ...s, cargo: "senador" }))),
    outros.length > 0 && h("p", { class: "quiz-meta" }, "Outro mandato: ", outros.map((o, i) => [i > 0 && ", ", h("a", { class: "link", href: o.href }, o.periodo)]), ". ",
      h("a", { class: "link", href: compararMandatos("senador", id, nesta, outros[0].n) }, "Comparar os dois mandatos")),
    h("p", { class: "notice-banner", role: "note" }, `Os números contam desde fevereiro de ${2023 + 4 * (meta.legislatura - 57)}${s.dias ? `, ${fmtInt(s.dias)} dias no cargo` : ". O Senado não publica as datas de entrada e saída desta pessoa"}.`),
    corpo);
}
