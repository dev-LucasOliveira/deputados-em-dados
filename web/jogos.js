// Quem entra nos jogos (#/jogos): cargo e período escolhidos antes de jogar.
// "Mesa" é um cargo em um mandato, por exemplo os senadores de 2019 a 2023. Cada pergunta usa uma
// mesa só: nunca compara cargos nem períodos diferentes. Cargo novo em CARGOS precisa de `medidasJogos`.
// app.js e este arquivo se importam: nada daqui pode usar app.js antes de uma página abrir.
import { h } from "./pautas.js";
import { CARGOS, fmtDec } from "./cargos.js";
import { anoDaEleicao, cargosComDados, ehTse, eleicaoEmTela, eleicoesDe, nomePeriodo } from "./eleitos-dados.js";
import { enderecoDe, legislaturas, mandatoAcabou, periodoPorExtenso } from "./legislatura.js";
import { lerPessoas, linkDe, partidoDe, ufDe } from "./politicos.js";
import { baseCamara, fmtData, fmtInt, NOME_UF } from "./app.js";

export const sortear = (lista) => lista[Math.floor(Math.random() * lista.length)];
export const embaralhar = (lista) => lista.map((x) => [Math.random(), x]).sort((a, b) => a[0] - b[0]).map(([, x]) => x);

const SEM_SIGLA = ["Sem partido", "Partido não informado"];

// ---------- Mesas ----------
/** Medida em que todos empatam (ou que a fonte não publica) não vira pergunta. */
function varia(lista, { k, dif = 0 }) {
  const valores = lista.map((p) => p.m[k]).filter((v) => v != null);
  return valores.length > 1 && valores.reduce((a, v) => Math.max(a, v)) - valores.reduce((a, v) => Math.min(a, v)) > dif;
}

async function montarMesa(cargo, n, { emTela, atual, minDias, ativos }) {
  const info = CARGOS[cargo];
  // O cargo principal do mandato em tela vem na ordem do arquivo: o link de uma rodada antiga depende dela.
  const lista = info.padrao && emTela
    ? ativos.map((d) => ({ ...d, cargo, dias: d.m.dias }))
    : (await lerPessoas(cargo, n)).map((p) => ({ ...p, siglaPartido: partidoDe(p), siglaUf: ufDe(p) }));
  if (!lista.length) return null;
  const maximo = lista.reduce((max, p) => Math.max(max, p.dias), 0);
  const corte = (dias) => (emTela ? minDias(dias) : Math.min(dias, maximo / 2));
  const { tse } = info;
  const medidas = (info.medidasJogos ? info.medidasJogos(tse ? n : 2023 + 4 * (n - 57), lista) : []).filter((m) => varia(lista, m));
  const mesa = {
    cargo, n, emTela, medidas,
    ...info,
    passado: tse || n !== atual || mandatoAcabou(n),
    rotulo: `${info.titulo}, ${nomePeriodo(cargo, n)}`,
    lugar: tse ? `TSE, ${nomePeriodo(cargo, n)} para ${info.um}` : `${info.casa}, ${periodoPorExtenso(n)}`,
    lista,
    conhecidos: Boolean(info.temConhecidosEm?.(lista)),
    com: (dias) => lista.filter((p) => p.dias >= corte(dias)),
    /** Quem aparece nas perguntas: os mais conhecidos, onde há a lista; senão, todos. */
    elenco: (dias = 700, serve = () => true) => {
      const daqui = lista.filter((p) => p.dias >= corte(dias) && serve(p));
      return info.elencoJogos ? info.elencoJogos(daqui) : daqui;
    },
    perfil: (p) => (tse ? p.href : enderecoDe(n, atual, linkDe(p))),
    comparar: (a, b) => `#/comparar?cargo=${cargo}&a=${a.id}.${n}&b=${b.id}.${n}`,
  };
  let votacoes;
  mesa.votacoes = () => (votacoes ??= (info.votacoesDecisivas ? info.votacoesDecisivas(n) : Promise.resolve([])).catch(() => []));
  return mesa;
}

/** Mesas da escolha; as sem dados ficam de fora. `todosPeriodos` soma os mandatos guardados. */
export async function montarMesas({ cargo, todosPeriodos }) {
  const [{ indice, minDias }, { atual, anteriores, arquivada }] = await Promise.all([baseCamara(), legislaturas()]);
  const tela = arquivada || atual;
  const ativos = indice.filter((d) => d.m.dias >= minDias(365));
  const periodos = todosPeriodos ? [tela, ...[atual, ...anteriores].filter((n) => n !== tela)] : [tela];
  const comJogos = await cargosComDados(Object.keys(CARGOS).filter((c) => !CARGOS[c].semJogos));
  const cargos = comJogos.includes(cargo) ? [cargo] : comJogos;
  // Nos cargos do TSE o período é a eleição: a do mandato em tela ou, com "Todos", todas.
  const pares = (await Promise.all(cargos.map(async (c) => {
    if (!ehTse(c)) return periodos.map((n) => [c, n]);
    if (todosPeriodos) return (await eleicoesDe(c)).map((n) => [c, n]);
    return [[c, cargo === c ? await eleicaoEmTela(c) : anoDaEleicao(c, tela)]];
  }))).flat();
  const mesas = await Promise.all(pares.map(([c, n]) => montarMesa(c, n, { emTela: n === tela, atual, minDias, ativos }).catch(() => null)));
  return mesas.filter(Boolean);
}

/** Votos de até 24 pessoas da mesa, para as perguntas "como votou". Chega depois; até lá, ficam as outras perguntas. */
export async function lerVotos(mesa) {
  const info = CARGOS[mesa.cargo];
  const [votacoes, ...pessoas] = await Promise.all([
    mesa.votacoes(),
    ...embaralhar(mesa.elenco()).slice(0, 24).map((p) => info.lerPerfil(p.id, mesa.n).then((det) => {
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
    const op = embaralhar([p.siglaPartido, ...embaralhar([...new Set(mesa.lista.map((x) => x.siglaPartido))].filter((s) => s !== p.siglaPartido && !SEM_SIGLA.includes(s))).slice(0, 3)]);
    if (op.length < 4 || SEM_SIGLA.includes(p.siglaPartido)) return null;
    return { cat: "Partido", p: `Qual ${mesa.passado ? "era" : "é"} o partido de ${p.nome} (${p.siglaUf})?`, op, c: op.indexOf(p.siglaPartido), dep: p,
      exp: `Nos registros de ${mesa.lugar}, ${p.nome} aparece no ${p.siglaPartido}.` };
  },
  estado(mesa, elenco) {
    const p = sortear(elenco);
    const op = embaralhar([p.siglaUf, ...embaralhar(Object.keys(NOME_UF).filter((u) => u !== p.siglaUf)).slice(0, 3)]);
    if (mesa.tse) return { cat: "Estado", p: `Em qual estado ${p.nome} (${p.siglaPartido}) venceu a eleição para ${mesa.um} em ${mesa.n}?`, op: op.map((u) => NOME_UF[u]), c: op.indexOf(p.siglaUf), dep: p,
      exp: `${p.nome} venceu ${p.municipio ? `em ${p.municipio}, ` : ""}${NOME_UF[p.siglaUf]}.` };
    return { cat: "Estado", p: `Qual estado ${p.nome} (${p.siglaPartido}) ${mesa.passado ? "representava" : "representa"}?`, op: op.map((u) => NOME_UF[u]), c: op.indexOf(p.siglaUf), dep: p,
      exp: `${p.nome} ${mesa.passado ? "era" : "é"} ${mesa.um}. Estado: ${NOME_UF[p.siglaUf]}.` };
  },
  doEstado(mesa, elenco) {
    const p = sortear(elenco);
    const outros = embaralhar(elenco.filter((x) => x.siglaUf !== p.siglaUf)).slice(0, 3);
    if (outros.length < 3) return null;
    const grupo = embaralhar([p, ...outros]);
    return { cat: "Estado", p: mesa.tse ? `Qual destes ${mesa.varios} venceu a eleição de ${mesa.n} neste estado: ${NOME_UF[p.siglaUf]}?` : `Qual destes ${mesa.varios} ${mesa.passado ? "representava" : "representa"} este estado: ${NOME_UF[p.siglaUf]}?`, op: grupo.map((x) => `${x.nome} (${x.siglaPartido})`), c: grupo.indexOf(p),
      exp: `${grupo.map((x) => `${x.nome}: ${NOME_UF[x.siglaUf]}`).join("; ")}.` };
  },
  numero(mesa, elenco) {
    const m = sortear(mesa.medidas.filter((x) => !x.soTema));
    if (!m) return null;
    const grupo = embaralhar(elenco.filter((p) => p.m[m.k] != null)).slice(0, 4);
    const [um, dois] = grupo.slice().sort((a, b) => (m.menor ? a.m[m.k] - b.m[m.k] : b.m[m.k] - a.m[m.k]));
    if (grupo.length < 4 || fmtDec(um.m[m.k]) === fmtDec(dois.m[m.k])) return null; // empate não tem resposta certa
    return { cat: mesa.tse ? "Números da eleição" : "Números do mandato", p: `Entre estes quatro ${mesa.varios}, quem ${m.quem}?`, op: grupo.map(nomeCom), c: grupo.indexOf(um),
      exp: `${grupo.map((p) => `${p.nome}: ${m.txt(p)}`).join("; ")}.` };
  },
  // "Quem era senador de 2019 a 2023?": os outros três tiveram o mesmo cargo, mas em outro período.
  estavaLa(mesa, elenco, mesas) {
    const chave = (p) => (mesa.tse ? p.nome : String(p.id)); // no TSE, o número muda a cada eleição
    const daqui = new Set(mesa.lista.map(chave));
    const de = mesas.filter((x) => x.cargo === mesa.cargo && x.n !== mesa.n);
    const outros = embaralhar(de.flatMap((x) => x.elenco()).filter((p) => !daqui.has(chave(p)))).slice(0, 3);
    if (outros.length < 3) return null;
    // Vale a lista toda: entre os mais conhecidos quase todos ficaram mais de um mandato.
    const la = new Set(de.flatMap((x) => x.lista.map(chave)));
    const so = mesa.com(700).filter((p) => !la.has(chave(p)));
    const p = sortear(so.length ? so : elenco);
    const grupo = embaralhar([p, ...outros]);
    return { cat: "Quem estava lá", semMesa: true, p: mesa.tse ? `Qual destes nomes venceu a eleição para ${mesa.um} em ${mesa.n}?` : `Qual destes foi ${mesa.um} de ${periodoPorExtenso(mesa.n)}?`, op: grupo.map((x) => `${x.nome} (${x.siglaUf})`), c: grupo.indexOf(p), dep: null,
      exp: mesa.tse ? `${p.nome} venceu em ${mesa.n}. Os outros três venceram para o mesmo cargo, mas em outra eleição.` : `${p.nome} foi ${mesa.um} de ${periodoPorExtenso(mesa.n)}. Os outros três tiveram o mesmo cargo, mas em outro período.` };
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
/** Botões para o cargo e um campo para o período. `aoMudar({ cargo, todosPeriodos })` roda quando a troca cabe nesta página. */
export async function escolhaDosJogos(escolha, aoMudar, enderecoAgora) {
  const { atual, anteriores, arquivada } = await legislaturas();
  const tela = arquivada || atual;
  const grupo = (id, titulo, opcoes, marcada, aoTocar) => {
    const botoes = opcoes.map(([valor, texto]) => h("button", { type: "button", class: "pt-chip", "aria-pressed": String(valor === marcada), onclick: () => {
      if (botoes.find((b) => b.getAttribute("aria-pressed") === "true") === botoes[opcoes.findIndex(([v]) => v === valor)]) return;
      aoTocar(valor);
      botoes.forEach((b, i) => b.setAttribute("aria-pressed", String(opcoes[i][0] === valor)));
    } }, texto));
    return h("div", { class: "jogos-escolha-grupo", role: "group", "aria-labelledby": id }, h("span", { id, class: "jogos-escolha-nome" }, titulo), h("div", { class: "pt-filtros em-linha" }, botoes));
  };
  const cargos = (await cargosComDados(Object.keys(CARGOS).filter((c) => !CARGOS[c].semJogos))).map((c) => [c, CARGOS[c].titulo]);
  const periodos = [atual, ...[...anteriores].reverse()].map((n) => [n, periodoPorExtenso(n)]);
  return h("div", { class: "jogos-escolha" },
    grupo("escolha-cargo", "Cargo", [["", "Todos"], ...cargos], escolha.cargo, (cargo) => {
      escolha.cargo = cargo;
      aoMudar();
    }),
    periodos.length > 1 && h("label", { class: "mandato-escolha" }, h("span", null, "Período"), h("select", { oninput: (e) => {
      const valor = e.target.value === "todos" ? "todos" : Number(e.target.value);
      escolha.todosPeriodos = valor === "todos";
      // Cada mandato tem os seus arquivos: outro período abre a página nele, como no resto do site.
      const n = valor === "todos" ? atual : valor;
      if (n === tela) return aoMudar();
      location.assign(enderecoDe(n, atual, enderecoAgora()));
    } }, [["todos", "Todos"], ...periodos].map(([valor, texto]) => h("option", { value: valor, selected: valor === (escolha.todosPeriodos ? "todos" : tela) }, texto)))));
}
