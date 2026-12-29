// Leitura da API da Câmara para todas as funções (camara.mjs, pagina.mjs e as prévias). Poupa a Câmara e o plano
// grátis: leituras iguais são uma só, a última resposta boa fica guardada e serve quando a Câmara cai.
import { getCache } from "@vercel/functions";
import {
  agrupar, aoVivo, assuntosDaPauta, citacao, classificar, diaIso, isDeliberativo, isPlenario, principalDe,
  resolverAssunto, chaveMateria, terminou, TIPOS_MATERIA,
} from "../web/pautas-regras.js";

const CAMARA = "https://dadosabertos.camara.leg.br/api/v2";
const SIMULTANEAS = 4;
const PRAZO = 6000;
const PRAZO_COM_COPIA = 3500; // havendo cópia, ninguém espera mais que isso
const PRAZO_TELA = 9000; // limite de uma tela, ou de uma leitura sem cópia, contando a fila
const GUARDAR = 7 * 86_400; // s: quanto a cópia sobrevive com a Câmara fora do ar
const MAIOR_ITEM = 2 * 1024 * 1024; // limite do Runtime Cache

// ---------- Lista do que se pode pedir ----------
const dia = (iso, soma) => new Date(Date.parse(`${iso}T12:00:00Z`) + soma * 86_400_000).toISOString().slice(0, 10);
const igual = (v) => (x) => x === v;
const numero = (re) => (x) => re.test(x);
const AGENDA = {
  // Só ontem, hoje ou amanhã: data qualquer criaria uma entrada nova no cache a cada pedido.
  dataInicio: (x) => [-1, 0, 1].some((n) => diaIso(n) === x),
  dataFim: (x, q) => x === dia(q.get("dataInicio"), 14),
  itens: igual("100"), ordem: igual("ASC"), ordenarPor: igual("dataHoraInicio"),
};
const ULTIMAS = { itens: igual("100"), ordem: igual("DESC"), ordenarPor: igual("dataHoraRegistro") };
const POR_ID = { id: numero(/^\d{1,9}(,\d{1,9}){0,99}$/), itens: igual("100") };
const POR_NUMERO = { siglaTipo: (x) => TIPOS_MATERIA.includes(x) || x === "PDC", numero: numero(/^[1-9]\d{0,5}$/), ano: numero(/^(19|20)\d\d$/) };
const ROTAS = [
  [/^\/eventos$/, [AGENDA]],
  [/^\/eventos\/\d{1,9}\/pauta$/, [{}]],
  [/^\/votacoes$/, [ULTIMAS]],
  [/^\/votacoes\/\d{1,9}(-\d{1,4})?(\/votos)?$/, [{}]],
  [/^\/proposicoes$/, [POR_ID, POR_NUMERO]],
  [/^\/proposicoes\/\d{1,9}(\/(autores|temas|tramitacoes|votacoes))?$/, [{}]],
];

/** O caminho com os parâmetros em ordem fixa, ou null se não está na lista. */
export function normalizar(caminho) {
  if (typeof caminho !== "string" || caminho.length > 1200 || caminho.includes("#")) return null;
  const corte = caminho.indexOf("?");
  const rota = corte < 0 ? caminho : caminho.slice(0, corte);
  const q = new URLSearchParams(corte < 0 ? "" : caminho.slice(corte + 1));
  const [, formas] = ROTAS.find(([re]) => re.test(rota)) || [];
  const nomes = [...q.keys()];
  const forma = formas?.find((f) => nomes.length === Object.keys(f).length && Object.entries(f).every(([k, vale]) => q.has(k) && vale(q.get(k), q)));
  if (!forma || (corte >= 0 && !nomes.length)) return null;
  const partes = Object.keys(forma).map((k) => `${k}=${q.get(k)}`);
  return partes.length ? `${rota}?${partes.join("&")}` : rota;
}

/** Por quantos segundos a resposta vale como atual. */
export function frescor(caminho, dados) {
  if (/^\/votacoes\/[^/]+\/votos$/.test(caminho)) return dados?.length ? 86_400 : 600;
  if (/^\/eventos\/\d+\/pauta$/.test(caminho)) return 120;
  if (/^\/(eventos|votacoes)\?/.test(caminho)) return 60;
  if (/\/(autores|temas)$/.test(caminho)) return 86_400; // quase nunca mudam
  return 600;
}

// ---------- Cache entre instâncias ----------
let remoto;
// Sem Runtime Cache (máquina local, cota esgotada ou lento) a leitura segue direto na Câmara.
async function noCache(usar) {
  let relogio;
  try {
    remoto ||= getCache({ namespace: "camara" });
    return await Promise.race([usar(remoto), new Promise((ok) => { relogio = setTimeout(ok, 1000, null); })]);
  } catch {
    return null;
  } finally {
    clearTimeout(relogio);
  }
}

// ---------- Câmara ----------
let livres = SIMULTANEAS;
const fila = [];
let pausaAte = 0; // Retry-After longo ou Câmara muda: ninguém pergunta de novo antes disso
let mudas = 0; // leituras seguidas que estouraram o prazo
const falha = (texto, extra) => Object.assign(new Error(texto), extra);
const espera = (ms) => new Promise((ok) => setTimeout(ok, ms));
/** O resultado da promessa ou, passado o prazo, `senao`. */
function noPrazo(promessa, ms, senao) {
  let relogio;
  return Promise.race([promessa, new Promise((ok) => { relogio = setTimeout(ok, ms, senao); })]).finally(() => clearTimeout(relogio));
}

async function umaVez(caminho) {
  const r = await fetch(`${CAMARA}${caminho}`, { headers: { Accept: "application/json", "User-Agent": "Mozilla/5.0 (compatible; dados-abertos)" }, signal: AbortSignal.timeout(PRAZO) });
  if (r.status === 404 || r.status === 400) throw falha(`404 Câmara ${caminho}`, { naoExiste: true });
  if (!r.ok) {
    const depois = Number(r.headers.get("retry-after")) || 0;
    if (depois > 3) pausaAte = Date.now() + Math.min(depois, 60) * 1000;
    throw falha(`${r.status} Câmara ${caminho}`, { depois });
  }
  const { dados } = await r.json();
  if (dados === undefined || dados === null) throw falha(`Câmara sem dados em ${caminho}`);
  return dados;
}

async function naCamara(caminho) {
  if (livres > 0) livres--;
  else await new Promise((seguir) => fila.push(seguir));
  try {
    for (let tentativa = 0; ; tentativa++) {
      if (Date.now() < pausaAte) throw falha(`Câmara pediu para esperar (${caminho})`);
      try {
        const dados = await umaVez(caminho);
        mudas = 0;
        return dados;
      } catch (e) {
        if (e.name === "TimeoutError") {
          // Duas seguidas sem resposta: a fila inteira falha já, em vez de cada uma gastar o seu prazo.
          if (++mudas >= 2) pausaAte = Date.now() + 30_000;
          throw e;
        }
        if (e.naoExiste || tentativa >= 1 || e.depois > 3) throw e; // espera longa: não segura a função
        await espera(e.depois ? e.depois * 1000 : 700);
      }
    }
  } finally {
    const proxima = fila.shift();
    if (proxima) proxima();
    else livres++;
  }
}

const emAndamento = new Map();
/** { dados, quando, velha }. `quando` é a hora em que a Câmara respondeu; `velha`, que ela falhou agora. */
export function ler(caminho) {
  if (!emAndamento.has(caminho)) {
    emAndamento.set(caminho, (async () => {
      const guardada = await noCache((c) => c.get(caminho));
      if (guardada && Date.now() - guardada.quando < frescor(caminho, guardada.dados) * 1000) return { ...guardada, velha: false };
      const buscar = async () => {
        const dados = await naCamara(caminho);
        const nova = { quando: Date.now(), dados };
        // O grátis dá 200 mil gravações por mês: a leitura de 60 s só regrava a cópia a cada 10 min.
        const recente = guardada && nova.quando - guardada.quando < 600_000;
        if (!recente && Buffer.byteLength(JSON.stringify(nova)) <= MAIOR_ITEM) await noCache((c) => c.set(caminho, nova, { ttl: GUARDAR }));
        return { ...nova, velha: false };
      };
      if (!guardada) {
        const nova = await noPrazo(buscar(), PRAZO_TELA, null);
        if (!nova) throw falha(`Câmara demorou demais em ${caminho}`);
        return nova;
      }
      const copia = { ...guardada, velha: true };
      return noPrazo(buscar().catch((e) => {
        if (e.naoExiste) throw e;
        return copia;
      }), PRAZO_COM_COPIA, copia);
    })().finally(() => emAndamento.delete(caminho)));
  }
  return emAndamento.get(caminho);
}

/** Cópia com mais de 10 min não sustenta "ao vivo": o evento volta a aparecer só como marcado. */
export const semAoVivoVelho = (eventos, quando) => (Date.now() - quando > 600_000 ? eventos.map((e) => (aoVivo(e) ? { ...e, situacao: "" } : e)) : eventos);

// ---------- Telas num pedido só ----------
// Repetem as leituras que pautas.js e proposta.js fazem ao abrir; o que faltar o navegador pede por ?c=.
const opcional = (promessa) => promessa.catch(() => null);

async function telaPautas(get) {
  await Promise.all([
    (async () => {
      const agenda = await get(`/eventos?dataInicio=${diaIso()}&dataFim=${diaIso(14)}&itens=100&ordem=ASC&ordenarPor=dataHoraInicio`);
      const plenario = agenda.filter((e) => isDeliberativo(e) && !terminou(e) && isPlenario(e)).sort((a, b) => a.dataHoraInicio.localeCompare(b.dataHoraInicio));
      const primeira = plenario.find(aoVivo) || plenario[0];
      if (primeira) assuntosDaPauta((await get(`/eventos/${primeira.id}/pauta`)) || []);
    })(),
    (async () => {
      const grupos = agrupar((await get("/votacoes?itens=100&ordem=DESC&ordenarPor=dataHoraRegistro")) || []).slice(0, 8);
      const assuntos = new Map();
      for (const [i, r] of (await Promise.all(grupos.map((g) => opcional(resolverAssunto(get, g))))).entries()) {
        if (r) assuntos.set(chaveMateria(r.ref), [...(assuntos.get(chaveMateria(r.ref)) || []), ...grupos[i].votos]);
      }
      await Promise.all([...assuntos.values()].map((votos) => opcional(get(`/votacoes/${principalDe(votos).id}/votos`))));
    })(),
  ].map(opcional));
}

async function telaProposta(get, id) {
  const prop = await get(`/proposicoes/${id}`);
  const [proprias, recentes] = await Promise.all([
    opcional(get(`/proposicoes/${id}/votacoes`)),
    opcional(get("/votacoes?itens=100&ordem=DESC&ordenarPor=dataHoraRegistro")),
    ...["autores", "temas", "tramitacoes"].map((x) => opcional(get(`/proposicoes/${id}/${x}`))),
  ]);
  if (!proprias) return;
  const mesma = (c) => !c || (c.numero === Number(prop.numero) && c.ano === Number(prop.ano) && c.sigla === prop.siglaTipo.replace("PDC", "PDL"));
  const base = (v) => String(v.id).split("-")[0];
  const citadas = new Set((recentes || []).filter((v) => { const c = citacao(v.descricao); return c && mesma(c); }).map(base));
  const porId = new Map([...proprias, ...(recentes || []).filter((v) => citadas.has(base(v)))].map((v) => [v.id, v]));
  const candidatas = [...porId.values()].filter((v) => v.siglaOrgao === "PLEN" && mesma(citacao(v.descricao)))
    .map((v) => ({ ...v, peso: classificar(v.descricao, v.aprovacao).peso }))
    .sort((a, b) => b.peso - a.peso || b.dataHoraRegistro.localeCompare(a.dataHoraRegistro)).slice(0, 4);
  for (const v of candidatas) {
    if ((await opcional(get(`/votacoes/${encodeURIComponent(v.id)}/votos`)))?.length) break;
  }
}

/** { mapa: {caminho: dados}, quando: {caminho: hora}, velhas: [caminho], faltou }. */
export async function lerTela(nome, id) {
  const tela = { mapa: {}, quando: {}, velhas: [], faltou: false };
  let erro;
  const get = async (caminho) => {
    try {
      const r = await ler(caminho);
      tela.mapa[caminho] = r.dados;
      tela.quando[caminho] = r.quando;
      if (r.velha) tela.velhas.push(caminho);
      return r.dados;
    } catch (e) {
      tela.faltou = true;
      erro = e;
      throw e;
    }
  };
  const inteira = await noPrazo(opcional((nome === "pautas" ? telaPautas : telaProposta)(get, id)).then(() => true), PRAZO_TELA, false);
  if (!inteira) tela.faltou = true;
  if (!Object.keys(tela.mapa).length) throw erro || new Error("tela sem dados");
  return tela;
}
