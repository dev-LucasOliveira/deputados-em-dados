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
