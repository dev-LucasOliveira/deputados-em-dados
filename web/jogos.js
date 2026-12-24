// Quem entra nos jogos (#/jogos): cargo e período escolhidos antes de jogar.
// "Mesa" é um cargo em um mandato, por exemplo os senadores de 2019 a 2023. Cada pergunta usa uma
// mesa só: nunca compara cargos nem períodos diferentes. Cargo novo em CARGOS precisa de MEDIDAS aqui.
// app.js e este arquivo se importam: nada daqui pode usar app.js antes de uma página abrir.
import { h } from "./pautas.js";
import { chaveMateria, classificar, tituloSimples } from "./pautas-regras.js";
import { enderecoDe, legislaturas, mandatoAcabou, periodoPorExtenso } from "./legislatura.js";
import { CARGOS, lerPessoas, linkDe, partidoDe, ufDe } from "./politicos.js";
import { elencoDosJogos, temConhecidos } from "./conhecidos.js";
import { baseCamara, fmtBRL, fmtData, fmtDec, fmtInt, fmtPct, getJSON, NOME_UF, textoLeis } from "./app.js";

export const sortear = (lista) => lista[Math.floor(Math.random() * lista.length)];
export const embaralhar = (lista) => lista.map((x) => [Math.random(), x]).sort((a, b) => a[0] - b[0]).map(([, x]) => x);

// ---------- Números que viram pergunta ----------
// `quem` completa "Quem ...?"; `menor`: vence o menor número; `dif`: distância mínima no duelo;
// `tema`: a mesma medida no Painel 10 (a ordem dos temas faz parte do link de uma rodada).
const projetos = (v) => `${fmtInt(v)} ${v === 1 ? "projeto" : "projetos"}`;
const leis = (v) => `${fmtInt(v)} ${v === 1 ? "lei" : "leis"}`;

const MEDIDAS = {
  deputado(desde, pessoas) {
    const teto = pessoas.some((d) => d.m.cota_teto_pct != null);
    return [
      { k: "leis_principal", rot: "Leis", quem: "é primeiro autor de mais leis", dif: 0, txt: textoLeis,
        tema: { id: "leis", rot: "Leis como 1º autor", titulo: "De quantas leis cada um é o primeiro autor?", sub: "Propostas que viraram lei em que o deputado assina primeiro. Ao revelar, aparecem também as que só assinou junto.", fmt: (d) => `${leis(d.m.leis_principal)} (+${fmtInt(d.m.leis_coautor)} em conjunto)` } },
      { k: teto ? "cota_teto_pct" : "cota_mensal", rot: "Uso da cota parlamentar", menor: true, dif: teto ? 5 : 1000,
        quem: teto ? "usou a menor parte do limite da cota do seu estado" : "teve a menor média mensal de gasto da cota",
        txt: (d) => (teto ? `${fmtPct(d.m.cota_teto_pct)} do limite (${fmtBRL(d.m.cota_mensal)}/mês)` : `${fmtBRL(d.m.cota_mensal)}/mês`),
        tema: { id: "cota_mensal", rot: "Uso da cota", titulo: teto ? "Quanto do limite da cota eles usam?" : "Quanto gastam da cota por mês?", sub: teto ? "Parte usada do limite do estado de cada um, nos dias em exercício." : "Média mensal da Cota Parlamentar, nos meses em exercício.", fmt: (d) => (teto ? fmtPct(d.m.cota_teto_pct) : fmtBRL(d.m.cota_mensal)) } },
      { k: "presenca_plenario", rot: "Presença no Plenário", quem: "registrou a maior presença nas sessões de votação do Plenário", dif: 5, txt: (d) => fmtPct(d.m.presenca_plenario),
        tema: { id: "presenca", rot: "Presença no Plenário", titulo: "Qual a presença deles nas sessões?", sub: "De cada 100 sessões de votação do Plenário, em quantas esteve presente." } },
      { k: "projetos_peso", rot: "Projetos apresentados", quem: "apresentou mais projetos de lei ou de mudança na Constituição", dif: 5, txt: (d) => projetos(d.m.projetos_peso),
        tema: { id: "projetos", rot: "Projetos", titulo: "Quantos projetos apresentaram?", sub: `Projetos de lei e de mudança na Constituição assinados desde ${desde}.` } },
      { k: "participacao_votos", rot: "Participação em votações", quem: "participou de mais votações do Plenário", dif: 5, txt: (d) => fmtPct(d.m.participacao_votos),
        tema: { id: "votos", rot: "Participação em votações", titulo: "Em que parte das votações eles votaram?", sub: "De cada 100 votações do Plenário, em quantas votou." } },
      { k: "alinhamento_governo", rot: "Votos com o governo", quem: "votou mais vezes como o governo pediu", dif: 5, txt: (d) => fmtPct(d.m.alinhamento_governo),
        tema: { id: "governo", rot: "Votos com o governo", titulo: "Quanto eles votam com o governo?", sub: "De cada 100 votos Sim ou Não, quantos foram iguais ao que o governo pediu." } },
      { k: "cota_total", soTema: true, txt: (d) => fmtBRL(d.m.cota_total),
        tema: { id: "cota_total", rot: "Cota no mandato todo", titulo: `Quanto gastaram da cota desde ${desde}?`, sub: "Tudo o que gastaram da cota no mandato, já com os descontos." } },
      { k: "alinhamento_partido", rot: "Votos com o partido", quem: "votou mais vezes como o próprio partido pediu", dif: 5, txt: (d) => fmtPct(d.m.alinhamento_partido) },
      { k: "projetos_peso_por_ano", rot: "Projetos por ano de mandato", quem: "apresentou mais projetos por ano de mandato", dif: 5, txt: (d) => `${fmtDec(d.m.projetos_peso_por_ano)} por ano` },
    ];
  },
  senador(desde) {
    return [
      { k: "leis_principal", rot: "Leis", quem: "é primeiro autor de mais leis", dif: 0, txt: (s) => `1º autor de ${fmtInt(s.m.leis_principal)}, de ${leis(s.m.leis)} que assinou`,
        tema: { id: "leis", rot: "Leis como 1º autor", titulo: "De quantas leis cada um é o primeiro autor?", sub: "Propostas que viraram lei em que o senador assina primeiro.", fmt: (s) => leis(s.m.leis_principal) } },
      { k: "cota_mensal", rot: "Gasto da cota por mês", menor: true, dif: 1000, quem: "teve a menor média mensal de gasto da cota", txt: (s) => `${fmtBRL(s.m.cota_mensal)}/mês`,
        tema: { id: "cota_mensal", rot: "Uso da cota", titulo: "Quanto gastam da cota por mês?", sub: "Média mensal. A cota paga passagens, escritório e divulgação, e o limite muda conforme o estado.", fmt: (s) => fmtBRL(s.m.cota_mensal) } },
      { k: "projetos", rot: "Projetos de lei que assinou", quem: "assinou mais projetos de lei", dif: 5, txt: (s) => projetos(s.m.projetos),
        tema: { id: "projetos", rot: "Projetos", titulo: "Quantos projetos de lei assinaram?", sub: `Projetos de lei assinados desde ${desde}, sozinho ou com colegas.` } },
      { k: "votou_pct", rot: "Participação em votações", quem: "participou de mais votações do Plenário", dif: 5, txt: (s) => fmtPct(s.m.votou_pct),
        tema: { id: "votos", rot: "Participação em votações", titulo: "Em que parte das votações eles votaram?", sub: "De cada 100 votações do Plenário, em quantas votou, contando as secretas." } },
      { k: "governo_pct", rot: "Votos com o governo", quem: "votou mais vezes como o governo pediu", dif: 5, txt: (s) => fmtPct(s.m.governo_pct),
        tema: { id: "governo", rot: "Votos com o governo", titulo: "Quanto eles votam com o governo?", sub: "De cada 100 votos Sim ou Não, quantos foram iguais ao que o governo pediu." } },
      { k: "relatorias", rot: "Propostas que relatou", quem: "foi relator de mais propostas", dif: 5, txt: (s) => `${fmtInt(s.m.relatorias)} ${s.m.relatorias === 1 ? "proposta" : "propostas"}`,
        tema: { id: "relatorias", rot: "Propostas que relatou", titulo: "De quantas propostas cada um foi relator?", sub: "O relator estuda a proposta e recomenda aprovar, mudar ou rejeitar." } },
    ];
  },
};

// ---------- Mesas ----------
async function montarMesa(cargo, n, { emTela, atual, minDias, ativos }) {
  // Os deputados do mandato em tela vêm na ordem do arquivo: o link de uma rodada antiga depende dela.
  const lista = cargo === "deputado" && emTela
    ? ativos.map((d) => ({ ...d, cargo, dias: d.m.dias }))
    : (await lerPessoas(cargo, n)).map((p) => ({ ...p, siglaPartido: partidoDe(p), siglaUf: ufDe(p) }));
  if (!lista.length) return null;
  const maximo = lista.reduce((max, p) => Math.max(max, p.dias), 0);
  const corte = (dias) => (emTela ? minDias(dias) : Math.min(dias, maximo / 2));
  const medidas = MEDIDAS[cargo](2023 + 4 * (n - 57), lista).filter((m) => lista.some((p) => p.m[m.k] != null));
  const mesa = {
    cargo, n, emTela, medidas,
    ...CARGOS[cargo],
    passado: n !== atual || mandatoAcabou(n),
    rotulo: `${CARGOS[cargo].titulo}, ${periodoPorExtenso(n)}`,
    lugar: `${CARGOS[cargo].casa}, ${periodoPorExtenso(n)}`,
    lista,
    conhecidos: cargo === "deputado" && temConhecidos(lista),
    com: (dias) => lista.filter((p) => p.dias >= corte(dias)),
    /** Quem aparece nas perguntas: os mais conhecidos, onde há a lista; senão, todos. */
    elenco: (dias = 700, serve = () => true) => {
      const daqui = lista.filter((p) => p.dias >= corte(dias) && serve(p));
      return cargo === "deputado" ? elencoDosJogos(daqui) : daqui;
    },
    perfil: (p) => enderecoDe(n, atual, linkDe(p)),
    comparar: (a, b) => `#/comparar?cargo=${cargo}&a=${a.id}.${n}&b=${b.id}.${n}`,
  };
  let votacoes;
  mesa.votacoes = () => (votacoes ??= lerVotacoes(mesa).catch(() => []));
  return mesa;
}

/** Mesas da escolha; as sem dados ficam de fora. `todosPeriodos` soma os mandatos guardados. */
export async function montarMesas({ cargo, todosPeriodos }) {
  const [{ indice, minDias }, { atual, anteriores, arquivada }] = await Promise.all([baseCamara(), legislaturas()]);
  const tela = arquivada || atual;
  const ativos = indice.filter((d) => d.m.dias >= minDias(365));
  const periodos = todosPeriodos ? [tela, ...[atual, ...anteriores].filter((n) => n !== tela)] : [tela];
  const cargos = CARGOS[cargo] ? [cargo] : Object.keys(CARGOS);
  const mesas = await Promise.all(periodos.flatMap((n) => cargos.map((c) => montarMesa(c, n, { emTela: n === tela, atual, minDias, ativos }).catch(() => null))));
  return mesas.filter(Boolean);
}

// ---------- Votações que decidiram um texto ----------
const DECIDE_NO_SENADO = /^votação (nominal )?(d[aoe]s? )?(projetos?|propostas?|substitutivo|medida|plp?|pec|mpv|pdl|pls|plc|prs)\b/i;

/** [{ idx, cod, data, titulo, placar: [sim, não], gov }], uma por proposta; `idx` é a posição no arquivo. */
async function lerVotacoes({ cargo, n }) {
  const porProposta = new Map();
  const juntar = (v) => {
    const antes = porProposta.get(v.cod);
    if (v.titulo && v.placar[0] + v.placar[1] > 0 && !(antes && antes.data >= v.data)) porProposta.set(v.cod, v);
  };
  if (cargo === "senador") {
    (await getJSON("data/senado/votacoes.json", n)).forEach((v, idx) => {
      if (!v.placar || !DECIDE_NO_SENADO.test(v.o_que) || /destac|requerimento|urgência/i.test(v.o_que)) return;
      juntar({ idx, cod: v.id, data: v.data, titulo: tituloSimples(v.ementa).titulo, placar: v.placar, gov: { S: "Sim", N: "Não" }[v.gov] });
    });
  } else {
    const [votacoes, materias] = await Promise.all([getJSON("data/votacoes.json", n), getJSON("data/materias.json", n)]);
    votacoes.forEach((v, idx) => {
      const materia = materias[v.id.split("-")[0]];
      const placar = v.descricao.match(/sim: (\d+); não: (\d+)/i);
      if (!materia?.[4] || !placar || classificar(v.descricao, v.aprovacao).peso < 8) return;
      const [sigla, numero, ano, , ementa] = materia;
      juntar({ idx, cod: chaveMateria({ sigla, numero, ano }), data: v.data, titulo: tituloSimples(ementa).titulo, placar: [Number(placar[1]), Number(placar[2])], gov: v.gov });
    });
  }
  return [...porProposta.values()];
}

/** Votos de até 24 pessoas da mesa, para as perguntas "como votou". Chega depois; até lá, ficam as outras perguntas. */
export async function lerVotos(mesa) {
  const pasta = mesa.cargo === "senador" ? "data/senado/senadores" : "data/deputados";
  const [votacoes, ...pessoas] = await Promise.all([
    mesa.votacoes(),
    ...embaralhar(mesa.elenco()).slice(0, 24).map((p) => getJSON(`${pasta}/${p.id}.json`, mesa.n).then((det) => {
      const votos = typeof det.votos === "string" ? det.votos : new Map(det.votos);
      return { p, voto: (idx) => (typeof votos === "string" ? votos[idx] : votos.get(idx)) };
    }).catch(() => null)),
  ]);
  // Só votações divididas: onde quase todos votaram igual, a pergunta não teria graça.
  mesa.votos = { pessoas: pessoas.filter(Boolean), votacoes: votacoes.filter((v) => Math.min(...v.placar.slice(0, 2)) * 5 >= v.placar[0] + v.placar[1]) };
}

// ---------- Perguntas que valem para qualquer mesa ----------
const nomeCom = (p) => `${p.nome} (${p.siglaPartido}-${p.siglaUf})`;
const comPlacar = (v) => `O placar foi de ${fmtInt(v.placar[0])} votos Sim e ${fmtInt(v.placar[1])} votos Não.`;

const FORMATOS = {
  partido(mesa, elenco) {
    const p = sortear(elenco);
    const op = embaralhar([p.siglaPartido, ...embaralhar([...new Set(mesa.lista.map((x) => x.siglaPartido))].filter((s) => s !== p.siglaPartido && s !== "Sem partido")).slice(0, 3)]);
    if (op.length < 4 || p.siglaPartido === "Sem partido") return null;
    return { cat: "Partido", p: `Qual ${mesa.passado ? "era" : "é"} o partido de ${p.nome} (${p.siglaUf})?`, op, c: op.indexOf(p.siglaPartido), dep: p,
      exp: `Nos registros de ${mesa.lugar}, ${p.nome} aparece no ${p.siglaPartido}.` };
  },
  estado(mesa, elenco) {
    const p = sortear(elenco);
    const op = embaralhar([p.siglaUf, ...embaralhar(Object.keys(NOME_UF).filter((u) => u !== p.siglaUf)).slice(0, 3)]);
    return { cat: "Estado", p: `Qual estado ${p.nome} (${p.siglaPartido}) ${mesa.passado ? "representava" : "representa"}?`, op: op.map((u) => NOME_UF[u]), c: op.indexOf(p.siglaUf), dep: p,
      exp: `${p.nome} ${mesa.passado ? "era" : "é"} ${mesa.um}. Estado: ${NOME_UF[p.siglaUf]}.` };
  },
  doEstado(mesa, elenco) {
    const p = sortear(elenco);
    const outros = embaralhar(elenco.filter((x) => x.siglaUf !== p.siglaUf)).slice(0, 3);
    if (outros.length < 3) return null;
    const grupo = embaralhar([p, ...outros]);
    return { cat: "Estado", p: `Qual destes ${mesa.varios} ${mesa.passado ? "representava" : "representa"} este estado: ${NOME_UF[p.siglaUf]}?`, op: grupo.map((x) => `${x.nome} (${x.siglaPartido})`), c: grupo.indexOf(p),
      exp: `${grupo.map((x) => `${x.nome}: ${NOME_UF[x.siglaUf]}`).join("; ")}.` };
  },
  numero(mesa, elenco) {
    const m = sortear(mesa.medidas.filter((x) => !x.soTema));
    const grupo = embaralhar(elenco.filter((p) => p.m[m.k] != null)).slice(0, 4);
    const [um, dois] = grupo.slice().sort((a, b) => (m.menor ? a.m[m.k] - b.m[m.k] : b.m[m.k] - a.m[m.k]));
    if (grupo.length < 4 || fmtDec(um.m[m.k]) === fmtDec(dois.m[m.k])) return null; // empate não tem resposta certa
    return { cat: "Números do mandato", p: `Entre estes quatro ${mesa.varios}, quem ${m.quem}?`, op: grupo.map(nomeCom), c: grupo.indexOf(um),
      exp: `${grupo.map((p) => `${p.nome}: ${m.txt(p)}`).join("; ")}.` };
  },
  // "Quem era senador de 2019 a 2023?": os outros três tiveram o mesmo cargo, mas em outro período.
  estavaLa(mesa, elenco, mesas) {
    const daqui = new Set(mesa.lista.map((p) => String(p.id)));
    const de = mesas.filter((x) => x.cargo === mesa.cargo && x.n !== mesa.n);
    const outros = embaralhar(de.flatMap((x) => x.elenco()).filter((p) => !daqui.has(String(p.id)))).slice(0, 3);
    if (outros.length < 3) return null;
    // Vale a lista toda: entre os mais conhecidos quase todos ficaram mais de um mandato.
    const la = new Set(de.flatMap((x) => x.lista.map((p) => String(p.id))));
    const so = mesa.com(700).filter((p) => !la.has(String(p.id)));
    const p = sortear(so.length ? so : elenco);
    const grupo = embaralhar([p, ...outros]);
    return { cat: "Quem estava lá", semMesa: true, p: `Qual destes foi ${mesa.um} de ${periodoPorExtenso(mesa.n)}?`, op: grupo.map((x) => `${x.nome} (${x.siglaUf})`), c: grupo.indexOf(p), dep: null,
      exp: `${p.nome} foi ${mesa.um} de ${periodoPorExtenso(mesa.n)}. Os outros três tiveram o mesmo cargo, mas em outro período.` };
  },
  comoVotou(mesa) {
    if (!mesa.votos?.votacoes.length) return null;
    const v = sortear(mesa.votos.votacoes);
    const quem = sortear(mesa.votos.pessoas.filter((x) => "SN".includes(x.voto(v.idx) || "?")));
    if (!quem) return null;
    const op = ["Votou Sim", "Votou Não"];
    const c = quem.voto(v.idx) === "S" ? 0 : 1;
    return { cat: "Votação", p: `Como ${nomeCom(quem.p)} votou em "${v.titulo}" (${v.cod})?`, op, c, dep: quem.p, exp: `${quem.p.nome} votou ${c ? "Não" : "Sim"} em ${fmtData(v.data)}. ${comPlacar(v)}` };
  },
  quemVotou(mesa) {
    if (!mesa.votos?.votacoes.length) return null;
    const v = sortear(mesa.votos.votacoes);
    const lado = (voto) => embaralhar(mesa.votos.pessoas.filter((x) => x.voto(v.idx) === voto).map((x) => x.p));
    const [sim, nao] = [lado("S"), lado("N")];
    const alvoSim = nao.length >= 3 && sim.length >= 1 && (sim.length < 3 || !nao.length || Math.random() < 0.5);
    const [um, tres] = alvoSim ? [sim, nao] : [nao, sim];
    if (!um.length || tres.length < 3) return null;
    const grupo = embaralhar([um[0], ...tres.slice(0, 3)]);
    return { cat: "Votação", p: `Qual destes ${mesa.varios} votou ${alvoSim ? "Sim" : "Não"} em "${v.titulo}" (${v.cod})?`, op: grupo.map(nomeCom), c: grupo.indexOf(um[0]),
      exp: `${um[0].nome} votou ${alvoSim ? "Sim" : "Não"} em ${fmtData(v.data)}. Os outros três votaram ${alvoSim ? "Não" : "Sim"}. ${comPlacar(v)}` };
  },
};
const DE_VOTO = ["comoVotou", "quemVotou"];
const DE_PESSOA = ["partido", "estado", "doEstado", "numero", "numero", "estavaLa"];

/** Pergunta sobre a mesa. `votos`: prefere votações, se já chegaram. `repetida(texto)` evita voltar à mesma. */
export function perguntaDaMesa(mesa, mesas, { votos = false, repetida = () => false } = {}) {
  const elenco = mesa.elenco();
  for (let t = 0; t < 40; t++) {
    const formato = sortear(votos && t < 12 && Math.random() < 0.7 ? DE_VOTO : [...DE_VOTO, ...DE_PESSOA]);
    const q = FORMATOS[formato](mesa, elenco, mesas);
    if (q && !repetida(q.p)) return { ...q, mesa };
  }
  return { ...FORMATOS.estado(mesa, elenco), mesa };
}

// ---------- Escolha de cargo e período ----------
/** Dois grupos de botões. `aoMudar({ cargo, todosPeriodos })` roda quando a troca cabe nesta página. */
export async function escolhaDosJogos(escolha, aoMudar, enderecoAgora) {
  const { atual, anteriores, arquivada } = await legislaturas();
  const tela = arquivada || atual;
  const grupo = (id, titulo, opcoes, marcada, aoTocar) => {
    const botoes = opcoes.map(([valor, texto]) => h("button", { type: "button", class: "pt-chip", "aria-pressed": String(valor === marcada), onclick: () => {
      if (botoes.find((b) => b.getAttribute("aria-pressed") === "true") === botoes[opcoes.findIndex(([v]) => v === valor)]) return;
      if (aoTocar(valor) === false) return; // vai abrir o outro mandato
      botoes.forEach((b, i) => b.setAttribute("aria-pressed", String(opcoes[i][0] === valor)));
    } }, texto));
    return h("div", { class: "jogos-escolha-grupo", role: "group", "aria-labelledby": id }, h("span", { id, class: "jogos-escolha-nome" }, titulo), h("div", { class: "pt-filtros" }, botoes));
  };
  const cargos = Object.entries(CARGOS).map(([c, info]) => [c, info.titulo]);
  const periodos = [atual, ...[...anteriores].reverse()].map((n) => [n, periodoPorExtenso(n)]);
  return h("div", { class: "jogos-escolha" },
    grupo("escolha-cargo", "Cargo", [["", "Todos"], ...cargos], escolha.cargo, (cargo) => {
      escolha.cargo = cargo;
      aoMudar();
    }),
    periodos.length > 1 && grupo("escolha-periodo", "Período", [["todos", "Todos"], ...periodos], escolha.todosPeriodos ? "todos" : tela, (valor) => {
      escolha.todosPeriodos = valor === "todos";
      // Cada mandato tem os seus arquivos: outro período abre a página nele, como no resto do site.
      const n = valor === "todos" ? atual : valor;
      if (n === tela) return aoMudar();
      location.assign(enderecoDe(n, atual, enderecoAgora()));
      return false;
    }));
}
