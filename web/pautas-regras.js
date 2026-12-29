import { fmtInt } from "./formato.js";

// Regras fixas que traduzem o procedimento da Câmara para português comum.
// Funções puras, sem DOM e sem rede.

export const norm = (s) => (s || "").normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase();

const maiuscula = (s) => (s ? s[0].toUpperCase() + s.slice(1) : s);

function encurtar(s, max) {
  if (s.length <= max) return s;
  const corte = s.slice(0, max);
  return `${corte.slice(0, corte.lastIndexOf(" ")).replace(/[,;:.]$/, "")}…`;
}

// ", de 25 de julho de 1990" em qualquer ponto; ", de 1997" só logo depois do número da lei.
const DATA_POR_EXTENSO = /, de \d{1,2}[ºo°]? (?:de )?(?:janeiro|fevereiro|março|abril|maio|junho|julho|agosto|setembro|outubro|novembro|dezembro) de (?:19|20)\d{2}/gi;

/** Corta o que só interessa a quem vai ler o texto oficial: datas de lei, siglas e a lista de outras leis alteradas. */
function enxugar(s) {
  return s
    .replace(DATA_POR_EXTENSO, "")
    .replace(/(\bn[ºo°.]* ?[\d.-]+), de (?:19|20)\d{2}\b/g, "$1")
    .replace(/(?:;|,| e)\s*(?:e )?(?:altera(?:ndo)?|revoga(?:ndo)?|modifica(?:ndo)?|acrescenta(?:ndo)?) (?:(?:a|as|o|os) )?(?:[Ll]eis?\b|[Dd]ecretos?\b|[Cc]ódigo|arts?\.|artigos?\b|dispositivos?\b|Consolidação|Medida|Constituição).*$/, "")
    .replace(/;\s*e dá .*$/i, "")
    .replace(/,? (?:estabelecendo|fornecendo|definindo) .*$/, "")
    .replace(/ \([A-Z][A-Za-z]{2,}\)/g, "")
    .replace(/ [–-] (?:[A-Z][A-Za-z]*[A-Z][A-Za-z]* ?)+(?:[–-])?(?=[,;.]|$| [a-z])/g, "")
    .trim()
    .replace(/[;,.]$/, "");
}

// Ementas antigas vêm todas em maiúsculas. Baixamos a caixa e devolvemos só o que é seguro: siglas e nomes frequentes.
const SIGLAS_EMENTA = /(?<!\p{L})(?:pis|pasep|cofins|inss|fgts|icms|ipi|iss|iof|cpmf|bndes|sus|tse|stf|stj|tst|tcu|clt|onu|unesco|oit|fust|sudene|sudam|ii|iii|iv|vi|vii|viii|ix|xi|xii)(?!\p{L})/gu;
const NOMES_EMENTA = ["República Federativa do Brasil", "Congresso Nacional", "Constituição Federal", "Constituição", "Senado Federal", "Câmara dos Deputados", "Distrito Federal", "Poder Executivo", "Poder Judiciário", "Ministério Público", "Presidência da República", "Presidente da República", "Previdência Social", "Banco Central", "Nações Unidas", "América Latina", "Mercosul", "Amazônia", "Brasil", "União"];
function semCaixaAlta(t) {
  const letras = t.match(/\p{L}/gu) || [];
  if (letras.length < 12 || letras.filter((l) => l !== l.toLowerCase()).length < letras.length * 0.7) return t;
  let s = t.toLocaleLowerCase("pt-BR").replace(SIGLAS_EMENTA, (x) => x.toUpperCase());
  for (const n of NOMES_EMENTA) s = s.replace(new RegExp(`(?<!\\p{L})${n}(?!\\p{L})`, "giu"), n);
  return maiuscula(s);
}

/** Título a partir da ementa oficial: troca fórmulas e corta detalhes, sem reinterpretar o conteúdo. */
export function tituloSimples(ementa, max = 150) {
  // Quando a ementa foi reescrita, vale só a versão nova.
  const texto = semCaixaAlta((ementa || "")
    .replace(/^[\s\S]*NOVA EMENTA(?: DA REDAÇÃO(?: FINAL)?)?:/i, "").trim())
    .replace(/\s+/g, " ")
    .replace(/,? e d[áa] outras provid[êe]ncias\.?/i, "")
    .trim()
    .replace(/\.$/, "");
  if (!texto) return { titulo: "", altera: null };

  let m = texto.match(/^Submete [àa] (?:consideração|apreciação).*?o texto d[oa]s? (.+?)(?:, (?:assinad|celebrad|firmad|adotad|concluíd).*)?\.?$/i);
  if (m) return { titulo: encurtar(/^Acordo /i.test(m[1]) ? m[1].replace(/^Acordo/i, "Acordo internacional") : `Acordo internacional: ${maiuscula(m[1])}`, max), altera: null };

  m = texto.match(/^Aprova o texto d[oa]s? (.+?)(?:, (?:assinad|celebrad|firmad|adotad|concluíd).*)?\.?$/i);
  if (m) return { titulo: encurtar(/^Acordo /i.test(m[1]) ? m[1].replace(/^Acordo/i, "Acordo internacional") : `Acordo internacional: ${maiuscula(m[1])}`, max), altera: null };

  // "Altera a Lei nº X (Nome), para fazer Y" → "Fazer Y" + "Altera: Nome"
  m = texto.match(/^(?:Altera|Acrescenta|Modifica|Inclui)\b.*?(?:,\s*|\s+)(?:[Pp]ara|a fim de|com o (?:intuito|objetivo) de)\s+([a-zç]+(?:ar|er|ir|or)\b.*)$/);
  if (m) {
    const antes = texto.slice(0, texto.length - m[1].length);
    const nome = antes.match(/\(((?:Código|Estatuto|Lei|Consolidação|Marco)[^)]*)\)/);
    const assunto = enxugar(m[1]).replace(/^dispor sobre/, "regras sobre");
    const numero = antes.match(/\bLei(?: Complementar)? n[ºo°.]* ?[\d.]+/);
    const lei = nome ? nome[1] : /Constituição/.test(antes) ? "Constituição Federal" : numero ? numero[0] : null;
    return { titulo: encurtar(maiuscula(assunto), max), altera: lei };
  }

  // "Altera a Lei nº X, que dispõe sobre Y" → "Muda as regras sobre Y"
  m = texto.match(/^(?:Altera|Modifica)\b.*?\bque (?:dispõe sobre|regula(?:menta)?) (.+)$/);
  if (m) return { titulo: encurtar(`Muda as regras sobre ${enxugar(m[1].replace(/,? (?:para|a fim de) .*$/, ""))}`, max), altera: null };

  const trocado = enxugar(texto)
    .replace(/^Institui\b/i, "Cria")
    .replace(/^Dispõe(?:,[^,]+,)? sobre\b/i, "Regras sobre")
    .replace(/^Susta os efeitos d/i, "Cancela os efeitos d")
    .replace(/^Regras sobre (?:a )?criação (d[eoa]s?) /, (_, de) => `Cria ${de === "de" ? "" : `${de.slice(1)} `}`)
    .replace(/^Regras sobre (normas|regras|diretrizes|medidas)\b/, (_, p) => maiuscula(p));
  return { titulo: encurtar(trocado, max), altera: null };
}

const TIPOS = [
  ["PEC", /(?:\bPEC|proposta de emenda (?:à|a) constituição)/],
  ["PLP", /(?:\bPLP|projeto de lei complementar)/],
  ["PDL", /(?:\bPDL|projeto de decreto legislativo)/],
  ["PRC", /(?:\bPRC|projeto de resolução)/],
  ["MPV", /(?:\bMPV|medida provisória)/],
  ["PL", /(?:\bPL\b|projeto de lei)/],
  ["MSC", /(?:\bMSC|mensagem)/],
];
export const TIPOS_MATERIA = TIPOS.map(([sigla]) => sigla);

/** Primeira matéria citada por extenso num texto: "PL nº 5294 de 2025", "… nº 26, de 2026", "PL 6147/2026". */
export function citacao(texto) {
  let melhor = null;
  for (const [sigla, nome] of TIPOS) {
    const re = new RegExp(`${nome.source}\\s*(?:\\([A-Z]+\\)\\s*)?(?:n[.ºo°]*\\s*)?([\\d.]+)\\s*(?:/|,?\\s*de\\s+)(\\d{4})`, "i");
    const m = (texto || "").match(re);
    if (m && (!melhor || m.index < melhor.index)) {
      melhor = { index: m.index, sigla, numero: Number(m[1].replace(/\./g, "")), ano: Number(m[2]) };
    }
  }
  return melhor;
}

export const chaveMateria = (p) => `${p.sigla} ${p.numero}/${p.ano}`;

/**
 * Classifica uma votação. `peso` decide qual votação representa o assunto.
 * `ap` é o campo `aprovacao` da API (1, 0 ou null).
 */
export function classificar(descricao, ap) {
  const d = norm(descricao);
  const rejeitado = ap === 0 || d.startsWith("rejeitad");
  const r = (tipo, peso, rotulo, tom, frase) => ({ tipo, peso, rotulo, tom, frase });

  // Votação antiga: a Câmara guardou o voto de cada um e o que foi votado, mas não se passou.
  if (ap == null && !/aprovad|rejeitad|mantid|suprimid/.test(d)) {
    const texto = String(descricao || "").trim().replace(/[.\s]+$/, "");
    const peso = /urgencia/.test(d) ? 5 : /destaque|dvs|emenda|requerimento|recurso|questao/.test(d) ? 2 : /projeto|substitutivo|proposta|turno|medida provisoria|redacao/.test(d) ? 7 : 0;
    return r("sem-resultado", peso, "", "neutro", texto ? `Foi votado: ${texto.charAt(0).toLowerCase()}${texto.slice(1)}` : "A Câmara não diz o que foi votado");
  }
  if (/requerimento de urgencia|solicita urgencia/.test(d)) {
    return rejeitado
      ? r("urgencia", 5, "Pressa negada", "nao", "Rejeitaram o pedido de urgência")
      : r("urgencia", 5, "Vai andar mais rápido", "info", "Aprovaram o pedido de urgência");
  }
  if (/^(mantid|suprimid)[oa]/.test(d)) {
    const caiu = d.startsWith("suprimid");
    return r("destaque", 1, "", "neutro", caiu ? "Retiraram um trecho do texto" : "Tentaram retirar um trecho, mas ele ficou");
  }
  if (/redacao final/.test(d)) return r("redacao", 6, "Aprovado na Câmara", "sim", "Confirmaram a redação final");
  // Pedidos sobre o andamento da sessão vêm antes: eles citam o projeto, mas não o votam.
  if (/^(aprovad|rejeitad)[oa] o requerimento/.test(d)) {
    return r("rito", 0, "", "neutro", rejeitado ? "Rejeitaram um pedido sobre o andamento" : "Aprovaram um pedido sobre o andamento");
  }
  if (/emendas? do senado/.test(d)) {
    return r("senado", 7, "Mudanças do Senado votadas", "info", rejeitado ? "Rejeitaram mudanças feitas pelo Senado" : "Aceitaram mudanças feitas pelo Senado");
  }
  if (/em primeiro turno/.test(d)) {
    return rejeitado
      ? r("merito", 9, "Rejeitado", "nao", "Rejeitaram em 1º turno")
      : r("turno1", 8, "Passou no 1º turno", "info", "Aprovaram em 1º turno");
  }
  if (/em segundo turno/.test(d)) {
    return rejeitado
      ? r("merito", 9, "Rejeitado", "nao", "Rejeitaram em 2º turno")
      : r("merito", 9, "Aprovado na Câmara", "sim", "Aprovaram em 2º turno");
  }
  if (/^(aprovad|rejeitad)[oa] (o |a )?(projeto|substitutivo|subemenda substitutiva|medida provisoria|proposta de emenda)/.test(d)) {
    return rejeitado
      ? r("merito", 8, "Rejeitado", "nao", "Rejeitaram o texto")
      : r("merito", 8, "Aprovado na Câmara", "sim", "Aprovaram o texto");
  }
  if (/emenda/.test(d)) {
    return r("emenda", 2, "", "neutro", rejeitado ? "Rejeitaram uma proposta de mudança" : "Aprovaram uma mudança no texto");
  }
  return r("rito", 0, "", "neutro", "Votaram um passo interno da sessão");
}

/** Frase sobre o que acontece depois. Prefere a situação atual informada pela Câmara. */
export function proximoPasso(sigla, tipo, situacao) {
  const s = norm(situacao);
  if (s.includes("transformad")) return "Já virou lei.";
  if (s.includes("sancao")) return "Falta o presidente assinar (sanção) ou vetar.";
  if (s.includes("senado")) return "Agora está com o Senado.";
  if (s.includes("arquivad")) return "Foi arquivado.";

  if (tipo === "urgencia") return "Pode ser votado direto pelo Plenário, sem esperar todas as comissões. Ainda não é lei.";
  if (tipo === "turno1") return "Ainda precisa de um 2º turno de votação na Câmara.";
  if (tipo === "merito" || tipo === "redacao") {
    if (sigla === "PEC") return "Mudança na Constituição precisa passar também pelo Senado. Não vai para o presidente.";
    if (sigla === "PDL") return "Precisa passar também pelo Senado. Não vai para o presidente.";
    if (sigla === "PRC") return "É regra interna da Câmara: não vai ao Senado nem ao presidente.";
    return "Segue para o Senado ou para o presidente, dependendo de onde o projeto começou.";
  }
  return null;
}

/** Em que pé está um item que aparece na pauta. */
export function statusPauta(topico) {
  const t = norm(topico);
  if (t.includes("redac")) return { ordem: 3, rotulo: "Falta só confirmar o texto" };
  if (t.includes("urgencia")) return { ordem: 2, rotulo: "Vão decidir se tem pressa" };
  return { ordem: 1, rotulo: "Pode ser votado" };
}

export function isDeliberativo(ev) {
  const tipo = norm(ev.descricaoTipo);
  if (tipo.includes("nao deliberativa")) return false;
  return tipo.includes("deliberativa");
}

export const isPlenario = (ev) => (ev.orgaos || []).some((o) => o.sigla === "PLEN" || o.sigla === "CN");

/** [sim, não] de uma votação da Câmara: campo próprio nas antigas, no texto das outras; undefined se não houver. */
export const placarDe = (v) => v.placar || v.descricao.match(/sim: (\d+); n[ãa]o: (\d+)/i)?.slice(1).map(Number);

// ---------- Tela "Agora na Câmara" (pautas.js e api/pagina.mjs) ----------
// A data "de hoje" é a de Brasília, não a UTC.
export const diaIso = (offset = 0) =>
  new Date(Date.now() + offset * 86_400_000).toLocaleDateString("en-CA", { timeZone: "America/Sao_Paulo" });
export function diaLegivel(iso) {
  const dia = iso.slice(0, 10);
  const data = new Date(`${dia}T12:00:00`);
  const semana = data.toLocaleDateString("pt-BR", { weekday: "long" }).replace("-feira", "");
  const curta = `${dia.slice(8, 10)}/${dia.slice(5, 7)}`;
  if (dia === diaIso()) return `hoje, ${curta}`;
  if (dia === diaIso(1)) return `amanhã, ${curta}`;
  return `${semana}, ${curta}`;
}

export const horaDe = (iso) => (iso && iso.length > 11 ? iso.slice(11, 16).replace(":", "h") : "");

export const diaHora = (iso) => [diaLegivel(iso), horaDe(iso)].filter(Boolean).join(", às ");

const situacaoEvento = (ev) => norm(ev.situacao);
export const aoVivo = (ev) => situacaoEvento(ev).includes("andamento");
export const terminou = (ev) => /encerrad|cancelad/.test(situacaoEvento(ev));

export function assuntosDaPauta(itens) {
  const porId = new Map();
  for (const item of itens) {
    const rel = item.proposicaoRelacionada_;
    const prop = rel?.ementa ? rel : item.proposicao_;
    if (!prop?.id) continue;
    const status = statusPauta(item.topico);
    const atual = porId.get(prop.id);
    if (!atual || status.ordem < atual.status.ordem) porId.set(prop.id, { prop, status });
  }
  return [...porId.values()].sort((a, b) => a.status.ordem - b.status.ordem);
}

export function agrupar(votacoes) {
  const grupos = new Map();
  for (const v of votacoes) {
    if (v.siglaOrgao !== "PLEN") continue;
    const idBase = String(v.id).split("-")[0];
    if (!grupos.has(idBase)) grupos.set(idBase, { idBase, votos: [] });
    grupos.get(idBase).votos.push({ ...v, info: classificar(v.descricao, v.aprovacao) });
  }
  return [...grupos.values()];
}

async function buscarMateria(get, ref, afetadas) {
  // Antes de 2019, o projeto de decreto legislativo tinha a sigla PDC.
  const siglas = ref.sigla === "PDL" ? ["PDL", "PDC"] : [ref.sigla];
  const igual = (p) => siglas.includes(p.siglaTipo) && Number(p.numero) === ref.numero && Number(p.ano) === ref.ano;
  let achada = (afetadas || []).find(igual);
  for (const sigla of siglas) {
    if (achada) break;
    achada = (await get(`/proposicoes?siglaTipo=${sigla}&numero=${ref.numero}&ano=${ref.ano}`))?.[0];
  }
  return achada ? get(`/proposicoes/${achada.id}`) : null;
}

/**
 * Descobre de qual projeto trata um grupo de votações.
 * O número citado no texto da votação manda: o vínculo `proposicoesAfetadas`
 * da API às vezes aponta para outra proposta.
 */
export async function resolverAssunto(get, grupo) {
  const citada = grupo.votos.map((v) => citacao(v.descricao)).find(Boolean);
  const alvo = [...grupo.votos].sort((a, b) => b.info.peso - a.info.peso)[0];
  const det = await get(`/votacoes/${encodeURIComponent(alvo.id)}`);

  let ref = citada;
  if (!ref) {
    const base = await get(`/proposicoes/${grupo.idBase}`).catch(() => null);
    if (base && TIPOS_MATERIA.includes(base.siglaTipo)) {
      return { ref: { sigla: base.siglaTipo, numero: base.numero, ano: base.ano }, prop: base };
    }
    ref = citacao(base?.ementa);
  }
  if (!ref) return null;
  return { ref, prop: await buscarMateria(get, ref, det?.proposicoesAfetadas) };
}

export const principalDe = (votos) => [...votos].sort((x, y) => y.info.peso - x.info.peso || y.dataHoraRegistro.localeCompare(x.dataHoraRegistro))[0];
export const maisRecente = (a, b) => b.data.slice(0, 10).localeCompare(a.data.slice(0, 10)) || b.principal.info.peso - a.principal.info.peso;
export const foraDaLista = (n) => (n > 1 ? `Fora da lista: ${n} votações internas ou sem projeto identificado.` : "Fora da lista: 1 votação interna ou sem projeto identificado.");

export function contagemDeVotos(votos) {
  const n = { sim: 0, nao: 0, outros: 0 };
  for (const v of votos) {
    const t = norm(v.tipoVoto);
    n[t === "sim" ? "sim" : t === "nao" ? "nao" : "outros"]++;
  }
  return n;
}

export const resumoDaAgenda = (vivo, primeira) => (vivo
  ? "Os deputados estão votando agora."
  : primeira
    ? `Próxima votação de todos os deputados: ${diaLegivel(primeira.dataHoraInicio)}, às ${horaDe(primeira.dataHoraInicio)}.`
    : "Não há votação de todos os deputados marcada para os próximos 14 dias.");

// ---------- "Já votadas": as duas Casas (acervo.js e api/) ----------
export const TITULO_DO_ACERVO = "O que o Congresso já votou";
export const resumoDoAcervo = (totais) => (totais
  ? `A base tem ${fmtInt(totais.votacoes.deputado + totais.votacoes.senador)} votações da Câmara e do Senado desde ${totais.votacoes_desde}. Procure por assunto ou escolha o período.`
  : "Procure por assunto ou escolha o período.");
export const DECIDE_NO_SENADO = /^votação (nominal )?(d[aoe]s? )?(projetos?|propostas?|substitutivo|medida|plp?|pec|mpv|pdl|pls|plc|prs)\b/i;
const SENADO_DE_LADO = /destac|requerimento|urgência/i;

/** Uma entrada por proposta: a votação que mais decide representa o assunto; no empate, a mais recente. */
function porProposta(votos) {
  const propostas = new Map();
  for (const v of votos) {
    const p = propostas.get(v.chave);
    if (!p) propostas.set(v.chave, { ...v, quantas: 1 });
    else propostas.set(v.chave, { ...(v.peso > p.peso || (v.peso === p.peso && v.data > p.data) ? v : p), quantas: p.quantas + 1 });
  }
  return [...propostas.values()];
}

const comTitulo = (ementa, cod, extra = "") => ({
  titulo: tituloSimples(ementa).titulo || cod,
  // "PEC 45" e "PEC 45/2019" acham a mesma proposta.
  busca: norm(`${cod} ${ementa} ${extra}`),
});

/** `href(id)`: o endereço da proposta, para quem chama. */
export function acervoDaCamara(vots, materias, href) {
  return porProposta(vots.flatMap((v) => {
    const m = materias[v.id.split("-")[0]];
    if (!m?.[4]) return []; // sem a ementa, não há como dizer do que se trata
    const [sigla, numero, ano, id, ementa, termos] = m;
    const cod = chaveMateria({ sigla, numero, ano });
    const { peso, frase } = classificar(v.descricao, v.aprovacao);
    return [{ chave: cod, cod, casa: "Câmara", data: v.data, peso, frase, placar: placarDe(v), href: id ? href(id) : null, ementa, termos }];
  })).map((p) => ({ ...p, ...comTitulo(p.ementa, p.cod, p.termos) }));
}

export function acervoDoSenado(vots) {
  return porProposta(vots.flatMap((v) => {
    if (!v.id || !v.ementa) return [];
    const decide = DECIDE_NO_SENADO.test(v.o_que) && !SENADO_DE_LADO.test(v.o_que);
    const frase = decide ? (v.aprovada ? "Aprovaram o texto" : "Rejeitaram o texto") : v.aprovada ? "Aprovaram uma parte ou um pedido" : "Rejeitaram uma parte ou um pedido";
    const cod = v.id.replace(/ \(.*$/, ""); // "PEC 32/2022 (fase 2)" é a mesma proposta
    return [{ chave: cod, cod, casa: "Senado", data: v.data, peso: decide ? 8 : 1, frase: v.aprovada == null ? "O Senado não diz o resultado" : frase, placar: v.placar, href: v.url, fora: true, ementa: v.ementa }];
  })).map((p) => ({ ...p, ...comTitulo(p.ementa, p.cod) }));
}

export const dataCurta = (d) => `${d.slice(8, 10)}/${d.slice(5, 7)}/${d.slice(0, 4)}`;

/** A segunda linha de cada proposta. */
export function detalheDoAcervo(p) {
  const outras = p.quantas - 1;
  return [
    p.cod.replace(" ", "\u00a0"),
    `${p.frase}${p.placar ? `, ${p.placar[0]}\u00a0a\u00a0${p.placar[1]}` : ""}`,
    outras > 0 && `Teve mais ${fmtInt(outras)} ${outras === 1 ? "votação" : "votações"}`,
    p.fora && p.href && "Abre a página do Senado",
  ].filter(Boolean).join(". ") + ".";
}

/** `quando`: "de 2023 a 2027" ou "desde 1995". */
export const contagemDoAcervo = (n, quando) => (n
  ? `${fmtInt(n)} ${n === 1 ? "proposta votada" : "propostas votadas"} ${quando}`
  : `Nenhuma proposta votada ${quando} com esses filtros.`);
