// Contas do teste "O que você pensa". Puras, sem DOM: testáveis em Node.
// Respostas: {idDaAfirmação: -2 a 2}. Posição de um tema: de -100 (1º polo) a 100 (2º polo).
import { AFIRMACOES, EIXOS, VOTOS_POR_EIXO } from "./pensa-dados.js";

export const NIVEIS = [24, 48, 96];
// Valor de base do desvio, na escala das respostas. Evita margem zero com poucas respostas iguais;
// escolhido por simulação para a margem conter a posição verdadeira em 80% a 90% das vezes.
export const PRIOR = 1.1;
// Grupos do rótulo (escolha do site). Liberdade e regra é o eixo do Estado; ambiente e Brasília x cidades só nas barras.
export const PESO_COSTUMES = { costumes: 1, religiao: 1, seguranca: 1 };
export const PESO_ECONOMIA = { economia: 1, impostos: 1 };

const porEixo = new Map(EIXOS.map((e) => [e.id, AFIRMACOES.filter((a) => a.eixo === e.id)]));
const porId = new Map(AFIRMACOES.map((a) => [a.id, a]));
export const afirmacao = (id) => porId.get(id);
const limitar = (v) => Math.max(-100, Math.min(100, v));

// margem = 100 × dp / (2 × √k), com dp = √(variância das respostas + PRIOR²).
export function posicaoDoEixo(valores, prior = PRIOR) {
  const k = valores.length;
  if (!k) return null;
  const media = valores.reduce((s, x) => s + x, 0) / k;
  const dp = Math.sqrt(valores.reduce((s, x) => s + (x - media) ** 2, 0) / k + prior ** 2);
  return { valor: limitar((100 * media) / 2), margem: Math.min(100, (100 * dp) / (2 * Math.sqrt(k))), k };
}

// Respostas de um tema já viradas para o lado do 2º polo, cada uma com a sua afirmação.
const doEixo = (respostas, eixo) => porEixo.get(eixo).filter((a) => respostas[a.id] != null)
  .map((a) => ({ afirmacao: a, resposta: respostas[a.id], x: respostas[a.id] * a.polo }));

export function posicoes(respostas, prior = PRIOR) {
  return Object.fromEntries(EIXOS.map((e) => [e.id, posicaoDoEixo(doEixo(respostas, e.id).map((r) => r.x), prior)]));
}

export const maiuscula = (s) => s.charAt(0).toUpperCase() + s.slice(1);

// ---------- Faixa de um tema ----------
// Abaixo disto, para qualquer lado, a posição está no meio.
export const FAIXA_DO_MEIO = 15;
export const faixa = (v) => (v < -50 ? 0 : v <= -FAIXA_DO_MEIO ? 1 : v < FAIXA_DO_MEIO ? 2 : v <= 50 ? 3 : 4);

export function textoDaFaixa(eixo, { valor, margem }) {
  const nome = (f) => (f === 2 ? "o equilíbrio" : eixo.frases[f < 2 ? f : f - 1]);
  const baixo = faixa(valor - margem);
  const alto = faixa(valor + margem);
  if (baixo !== alto) return `Entre ${nome(baixo)} e ${nome(alto)}`;
  return baixo === 2 ? `Equilibrado entre ${eixo.neg} e ${eixo.pos}` : maiuscula(nome(baixo));
}

// ---------- Rótulos ----------
function media(pos, pesos) {
  const usados = Object.entries(pesos).filter(([id]) => pos[id]);
  const soma = usados.reduce((s, [, w]) => s + w, 0);
  if (!soma) return null;
  return {
    valor: usados.reduce((s, [id, w]) => s + w * pos[id].valor, 0) / soma,
    margem: Math.sqrt(usados.reduce((s, [id, w]) => s + (w * pos[id].margem) ** 2, 0)) / soma,
  };
}
export const geral = (pos) => ({ economia: media(pos, PESO_ECONOMIA), costumes: media(pos, PESO_COSTUMES) });

// Cinco faixas para os rótulos menores. Cortes de Bolognesi, Ribeiro e Codato (2023), com os dois extremos juntos:
// na régua de 0 a 10, até 3 / até 4,5 / até 5,5 / até 7 / acima; aqui, nota = 5 + posição / 20.
export const NOMES = ["Esquerda", "Centro-esquerda", "Centro", "Centro-direita", "Direita"];
const NOMES_COSTUMES = ["progressista", "mais progressista", "no meio", "mais conservador", "conservador"];
export const casa = (v) => (v <= -40 ? 0 : v < -10 ? 1 : v <= 10 ? 2 : v <= 40 ? 3 : 4);
function rotulo(nomes, { valor, margem }) {
  const baixo = casa(valor - margem);
  const alto = casa(valor + margem);
  return baixo === alto ? nomes[baixo] : `entre ${nomes[baixo]} e ${nomes[alto]}`;
}
// Na tela e no cartão a economia usa as palavras do eixo: esquerda e direita ficam só no rótulo principal.
const NOMES_ECONOMIA = ["mais Estado", "um pouco mais Estado", "equilíbrio", "um pouco mais mercado", "mais mercado"];
// De um "um pouco" ao outro a faixa por extenso não cabe no quadro do cartão.
const LONGA = `entre ${NOMES_ECONOMIA[1]} e ${NOMES_ECONOMIA[3]}`;
export const rotuloEconomia = (p) => `Na economia: ${rotulo(NOMES_ECONOMIA, p).replace(LONGA, "perto do equilíbrio")}.`;
export const rotuloCostumes = (p) => `Nos costumes: ${rotulo(NOMES_COSTUMES, p)}.`;
export const rotuloEstado = ({ valor }) => `Sobre as regras: ${valor < -10 ? "prefere mais autonomia" : valor > 10 ? "prefere mais controle" : "equilibrado"}.`;

// Rótulo principal: um nome só. Os quatro cantos seguem Lefkofridi, Wagner e Willmann (2014), mais o Centro; os nomes são escolha do site, pelo uso comum no Brasil, e não vêm do estudo. Os dois eixos não se somam.
// Os nomes vivem só aqui: para renomear, basta trocar o texto. Chave = economia e costumes.
export const QUADRANTES = {
  centro: "Centro",
  esqProg: "Esquerda progressista",
  dirCons: "Direita conservadora",
  dirLib: "Direita liberal",
  dirNac: "Direita nacionalista",
};
export const ROTULOS = Object.values(QUADRANTES);
export const FAIXA_DO_CENTRO = 30;
// Incerteza que ainda faz a tela citar o nome vizinho.
const CENTRAL = 10;

// Traço do terceiro eixo, em qualquer quadrante (base: Iyer e colegas, 2012). No eixo Liberdade e regra, liberdade é negativo.
export function tracoDoEstado({ valor }) {
  if (valor <= -40) return "Traço libertário: quer menos Estado em tudo.";
  return valor >= 40 ? "Quer um Estado mais presente em tudo." : null;
}

// Costumes conservador é sempre direita; progressista ou no meio, a economia decide. Sem lado na economia, null.
function quadrante(econ, cost) {
  if (cost >= FAIXA_DO_MEIO) return econ <= -FAIXA_DO_MEIO ? QUADRANTES.dirNac : QUADRANTES.dirCons;
  if (zero(econ)) return null;
  return econ < 0 ? QUADRANTES.esqProg : QUADRANTES.dirLib;
}
const zero = (v) => Math.abs(v) < 1e-9;

export function rotuloPrincipal(pos) {
  const { economia, costumes } = geral(pos);
  const e = economia.valor;
  const c = costumes.valor;
  const meio = Math.abs(e) < FAIXA_DO_CENTRO && Math.abs(c) < FAIXA_DO_CENTRO;
  const nome = meio ? null : quadrante(e, c);
  if (!nome) {
    const temas = [...Object.keys(PESO_ECONOMIA), ...Object.keys(PESO_COSTUMES)].map((id) => pos[id]).filter(Boolean).map((p) => p.valor);
    const linha = Math.min(...temas) <= -40 && Math.max(...temas) >= 40 ? "Centro na média, mas com posições fortes dos dois lados."
      : temas.filter((v) => Math.abs(v) < FAIXA_DO_MEIO).length * 2 > temas.length ? "Centro porque suas respostas ficam no meio na maioria dos temas."
        : "Centro na média dos temas de economia e costumes.";
    return { nome: QUADRANTES.centro, linhas: [linha], vizinho: null };
  }
  // Vizinho: o nome que sairia do outro lado do eixo incerto (na zona central ou com o trecho cruzando o zero).
  const incerto = [["e", economia], ["c", costumes]]
    .filter(([, p]) => Math.abs(p.valor) <= CENTRAL || Math.abs(p.valor) < p.margem)
    .sort((a, b) => Math.abs(a[1].valor) - Math.abs(b[1].valor));
  const vizinho = incerto.map(([eixo]) => quadrante(eixo === "e" ? -e : e, eixo === "c" ? -c : c)).find((v) => v && v !== nome) ?? null;
  return { nome, linhas: [], vizinho };
}

// Meio de cada faixa, para comparar com onde a pessoa disse que se coloca.
const MEIO = [-70, -25, 0, 25, 70];
export const SEM_REGUA = "24% dos brasileiros não se colocam na régua de esquerda e direita (LAPOP 2008; Zechmeister e Corral, 2010).";
/** Linha sobre a autoposição (`eu` = índice em NOMES), comparada com o eixo da economia. Sem resposta, null. */
export function linhaDaAutoposicao(eu, pos) {
  if (NOMES[eu] == null) return null;
  const i = casa(geral(pos).economia.valor);
  if (eu === i) return "Na economia, é onde você disse que se coloca.";
  const lado = Math.sign(i - eu);
  const temas = Object.keys(PESO_ECONOMIA)
    .filter((id) => pos[id] && (pos[id].valor - MEIO[eu]) * lado > 0)
    .sort((a, b) => (pos[b].valor - pos[a].valor) * lado)
    .map((id) => `“${EIXOS.find((x) => x.id === id).nome}”`);
  const puxadas = temas.length ? `, puxadas ${temas.length > 1 ? "pelos temas" : "pelo tema"} ${temas.join(" e ")}` : "";
  return `Você se colocou em ${NOMES[eu]}. Na economia, suas respostas ficaram mais perto de ${NOMES[i]}${puxadas}. ${SEM_REGUA}`;
}

/** Até `n` frases do que a pessoa defendeu: respostas mais fortes, temas diferentes, marcados antes. */
export function retrato(respostas, temas = [], n = 3) {
  const lista = EIXOS.flatMap((e) => doEixo(respostas, e.id).filter((r) => r.resposta).map((r, i) => ({ ...r, i })))
    .sort((a, b) => Math.abs(b.resposta) - Math.abs(a.resposta) || temas.includes(b.afirmacao.eixo) - temas.includes(a.afirmacao.eixo) || a.i - b.i);
  const usados = new Set();
  return lista.filter((r) => !usados.has(r.afirmacao.eixo) && usados.add(r.afirmacao.eixo)).slice(0, n)
    .map((r) => (r.resposta > 0 ? r.afirmacao.seSim : r.afirmacao.seNao));
}

// ---------- Ordem das perguntas ----------
// Intercala os temas: uma volta por vez, na ordem de EIXOS, sem repetir o tema em seguida quando há outro.
function intercalar(listas, anterior = "") {
  const filas = listas.map((l) => l.slice()).filter((l) => l.length);
  const saida = [];
  let ultimo = anterior;
  while (filas.some((f) => f.length)) {
    const restam = filas.filter((f) => f.length);
    const maior = Math.max(...restam.map((f) => f.length));
    const fila = restam.find((f) => f.length === maior && porId.get(f[0]).eixo !== ultimo)
      || restam.find((f) => porId.get(f[0]).eixo !== ultimo) || restam[0];
    ultimo = porId.get(fila[0]).eixo;
    saida.push(fila.shift());
  }
  return saida;
}

export const primeirasPerguntas = () => intercalar(EIXOS.map((e) => porEixo.get(e.id).slice(0, 3).map((a) => a.id)));

// Próximo bloco. De 24 para 48: uma a cada tema (fecham 4, dois de cada lado) e o resto em pares para os
// temas de margem maior. De 48 em diante: tudo o que falta, começando pelos temas de margem maior.
export function proximasPerguntas(fila, respostas) {
  const pos = posicoes(respostas);
  const ja = new Set(fila);
  const temas = EIXOS.map((e) => ({ id: e.id, livres: porEixo.get(e.id).filter((a) => !ja.has(a.id)).map((a) => a.id), margem: pos[e.id]?.margem ?? 100, k: pos[e.id]?.k ?? 0, n: 0 }))
    .filter((t) => t.livres.length)
    .sort((a, b) => b.margem - a.margem);
  const total = temas.reduce((s, t) => s + t.livres.length, 0);
  if (fila.length >= 48) return intercalar(temas.map((t) => t.livres), porId.get(fila.at(-1))?.eixo);
  let vagas = Math.min(48 - fila.length, total);
  for (const t of temas) {
    if (!vagas) break;
    t.n = 1;
    vagas--;
  }
  // Margem prevista depois de n perguntas a mais: encolhe com a raiz do total.
  const prevista = (t) => t.margem * Math.sqrt(t.k / (t.k + t.n));
  while (vagas) {
    const t = temas.filter((x) => x.n < x.livres.length).sort((a, b) => prevista(b) - prevista(a))[0];
    const passo = Math.min(2, vagas, t.livres.length - t.n);
    t.n += passo;
    vagas -= passo;
  }
  return intercalar(temas.map((t) => t.livres.slice(0, t.n)), porId.get(fila.at(-1))?.eixo);
}

// ---------- Por que deu isso ----------
export function motivos(respostas, eixo, n = 3) {
  const lista = doEixo(respostas, eixo);
  const lado = Math.sign(lista.reduce((s, r) => s + r.x, 0));
  return lista.sort((a, b) => (lado ? b.x * lado - a.x * lado : Math.abs(b.x) - Math.abs(a.x))).slice(0, n);
}

// Concordou com os dois polos em pelo menos 2 pares: devolve uma frase de cada lado.
export function contradicao(respostas, eixo) {
  const concordou = doEixo(respostas, eixo).filter((r) => r.resposta > 0).sort((a, b) => b.resposta - a.resposta);
  const lados = [-1, 1].map((polo) => concordou.filter((r) => r.afirmacao.polo === polo));
  return Math.min(lados[0].length, lados[1].length) >= 2 ? [lados[0][0], lados[1][0]] : null;
}

// ---------- Ligação com os votos ----------
export const MIN_POR_EIXO = 4;

/** Temas com votações ligadas suficientes: {eixos: {id: [[índice da pauta, lado do Sim]]}, votacoes}. */
export function eixosComVotos(pautas) {
  const eixos = {};
  pautas.forEach((p, k) => {
    const v = VOTOS_POR_EIXO[p.cod];
    if (v) (eixos[v[0]] ||= []).push([k, v[1]]);
  });
  for (const [id, lista] of Object.entries(eixos)) if (lista.length < MIN_POR_EIXO) delete eixos[id];
  return { eixos, votacoes: Object.values(eixos).reduce((s, l) => s + l.length, 0) };
}

export function posicaoDeVotos(seq, ligacoes) {
  let soma = 0;
  let n = 0;
  for (const [k, lado] of ligacoes) {
    const voto = seq[k];
    if (voto !== "S" && voto !== "N") continue;
    soma += voto === "S" ? lado : -lado;
    n++;
  }
  return n >= MIN_POR_EIXO ? (100 * soma) / n : null;
}

const peso = (id, temas) => (temas.includes(id) ? 2 : 1);

/** Deputados do mais próximo ao mais distante: {id, pct}. Exige 3 de cada 4 temas ligados. */
export function compatibilidade(pos, votos, pautas, temas = []) {
  const { eixos } = eixosComVotos(pautas);
  const ids = Object.keys(eixos).filter((id) => pos[id]);
  if (!ids.length) return [];
  const minimo = Math.ceil(ids.length * 0.75);
  const saida = [];
  for (const [id, seq] of votos) {
    let dist = 0;
    let soma = 0;
    let n = 0;
    for (const e of ids) {
      const v = posicaoDeVotos(seq, eixos[e]);
      if (v == null) continue;
      dist += peso(e, temas) * Math.abs(pos[e].valor - v);
      soma += peso(e, temas);
      n++;
    }
    if (n >= minimo) saida.push({ id, pct: 100 - dist / soma / 2 });
  }
  return saida.sort((a, b) => b.pct - a.pct);
}

/** Média por partido, só com 5 deputados ou mais. */
export function porPartido(lista, siglaDe, minimo = 5) {
  const grupos = new Map();
  for (const m of lista) {
    const sigla = siglaDe(m);
    if (!sigla) continue;
    const g = grupos.get(sigla) || { sigla, soma: 0, n: 0 };
    g.soma += m.pct;
    g.n++;
    grupos.set(sigla, g);
  }
  return [...grupos.values()].filter((g) => g.n >= minimo).map((g) => ({ sigla: g.sigla, n: g.n, pct: g.soma / g.n })).sort((a, b) => b.pct - a.pct);
}

// Pesos das duas direções da bússola para figuras e políticos: cada tema escolhido aumenta a direção a que pertence.
export function pesosDaBussola(temas) {
  const fator = (pesos) => {
    const total = Object.values(pesos).reduce((s, w) => s + w, 0);
    return 1 + Object.entries(pesos).reduce((s, [id, w]) => s + (temas.includes(id) ? w : 0), 0) / total;
  };
  return [fator(PESO_ECONOMIA), fator(PESO_COSTUMES)];
}

// Teoria direcional do voto: as pessoas reagem primeiro ao lado da questão, depois à distância
// (Rabinowitz e Macdonald, "A Directional Theory of Issue Voting", American Political Science Review, 1989).
export const PESO_LADO_OPOSTO = 1.5;

/** Distância na bússola e proximidade em %, de 0 a 99 (é estimativa, nunca 100). `usuario` e `pessoa`: {econ, cost}. */
export function proximidade(usuario, pessoa, [we, wc] = [1, 1]) {
  const diferenca = (a, b) => {
    const opostos = a * b < 0 && Math.abs(a) >= FAIXA_DO_MEIO && Math.abs(b) >= FAIXA_DO_MEIO;
    return (a - b) * (opostos ? PESO_LADO_OPOSTO : 1);
  };
  const distancia = Math.sqrt((we * diferenca(usuario.econ, pessoa.econ) ** 2 + wc * diferenca(usuario.cost, pessoa.cost) ** 2) / (we + wc));
  return { distancia, pct: Math.max(0, Math.min(99, Math.round(100 - distancia / 2))) };
}

/** A pessoa em destaque: a de maior `pct` entre as listas, já ordenadas (empate: a figura histórica). */
export function principalDe([figura], [politico]) {
  const tipo = figura && (!politico || figura.pct >= politico.pct) ? "figura" : "politico";
  const p = tipo === "figura" ? figura : politico;
  return p ? { nome: p.nome, quem: p.quem, foto: p.foto, pct: p.pct, tipo } : null;
}

// ---------- Link e cartão ----------
export const codificar = (pos) => EIXOS.map((e) => `${Math.round(pos[e.id].valor)}~${Math.round(pos[e.id].margem)}`).join("_");
export function decodificar(texto) {
  const partes = String(texto || "").split("_");
  if (partes.length !== EIXOS.length) return null;
  const pos = {};
  for (const [i, e] of EIXOS.entries()) {
    const m = /^(-?\d{1,3})~(\d{1,3})$/.exec(partes[i]);
    if (!m || Math.abs(m[1]) > 100 || Number(m[2]) > 100) return null;
    pos[e.id] = { valor: Number(m[1]), margem: Number(m[2]) };
  }
  return pos;
}

/** Barra do cartão: polo para onde a pessoa pende e a força, de 50% a 100%. */
export function pendor(eixo, { valor }) {
  if (Math.abs(valor) < FAIXA_DO_MEIO) return { polo: "Equilibrado", pct: null };
  return { polo: valor < 0 ? eixo.neg : eixo.pos, pct: Math.round(50 + Math.abs(valor) / 2) };
}
