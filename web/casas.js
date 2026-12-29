// Projetos e leis de deputados estaduais e vereadores, dos dados de collector/casas.py. Só onde a casa publica por autor.
// Os números valem só dentro da mesma casa: cada uma conta do seu jeito. app.js importa quem importa este arquivo: nada daqui roda antes de uma página abrir.
import { h, linkFora } from "./pautas.js";
import { fmtData } from "./app.js";
import { fmtInt } from "./formato.js";
import { anosNoGoverno, pontosNoTempo } from "./carreira.js";
import { jaComecou, posseDe } from "./eleitos-dados.js";
import { bloco, detalhes } from "./perfil.js";
import { cartaoNoTempo, folhas, numeroGrande } from "./visual.js";

const CASAS = {
  "estadual-MG": { nome: "Assembleia Legislativa de Minas Gerais", curto: "na Assembleia de Minas Gerais", desde: 2014, da: "da Assembleia" },
  // Só no perfil: o comparador ainda não trata casa sem número de leis.
  "estadual-AC": { nome: "Assembleia Legislativa do Acre", curto: "na Assembleia do Acre", desde: 2018, da: "da Assembleia", soPerfil: true },
  "estadual-AL": { nome: "Assembleia Legislativa de Alagoas", curto: "na Assembleia de Alagoas", desde: 2014, da: "da Assembleia", soPerfil: true },
  "estadual-AM": { nome: "Assembleia Legislativa do Amazonas", curto: "na Assembleia do Amazonas", desde: 2018, da: "da Assembleia", soPerfil: true },
  "estadual-PB": { nome: "Assembleia Legislativa da Paraíba", curto: "na Assembleia da Paraíba", desde: 2014, da: "da Assembleia", soPerfil: true },
  "estadual-PI": { nome: "Assembleia Legislativa do Piauí", curto: "na Assembleia do Piauí", desde: 2014, da: "da Assembleia", soPerfil: true },
  "estadual-RO": { nome: "Assembleia Legislativa de Rondônia", curto: "na Assembleia de Rondônia", desde: 2018, da: "da Assembleia", soPerfil: true },
  "estadual-RR": { nome: "Assembleia Legislativa de Roraima", curto: "na Assembleia de Roraima", desde: 2014, da: "da Assembleia", soPerfil: true },
  "estadual-TO": { nome: "Assembleia Legislativa do Tocantins", curto: "na Assembleia do Tocantins", desde: 2022, da: "da Assembleia", soPerfil: true },
  "vereador-SP": { nome: "Câmara Municipal de São Paulo", curto: "na Câmara Municipal de São Paulo", desde: 2016, da: "da Câmara Municipal", cidade: "SÃO PAULO" },
};
const daPessoa = (cargo, p, noPerfil = false) => {
  const casa = CASAS[`${cargo}-${p.uf}`];
  return casa && (noPerfil || !casa.soPerfil) && (!casa.cidade || String(p.municipio).toLocaleUpperCase("pt-BR") === casa.cidade) ? casa : null;
};

const guardados = new Map();
/** {casa, n, comum, ate, pessoa} da eleição, ou null quando a casa não publica, a eleição é antiga ou o arquivo não abre. */
export async function lerCasa(cargo, p, ano, noPerfil = false) {
  const casa = daPessoa(cargo, p, noPerfil);
  if (!casa || ano < casa.desde || !jaComecou(cargo, ano)) return null;
  const arquivo = `data/casas/${cargo}-${p.uf}-${ano}.json`;
  if (!guardados.has(arquivo)) guardados.set(arquivo, fetch(arquivo).then((r) => (r.ok ? r.json() : null)).catch(() => null));
  const d = await guardados.get(arquivo);
  return d && { casa, ano, comum: d.comum, ate: d.ate, pessoa: d.pessoas[String(p.id).split("-").pop()] || null };
}

const outras = (x) => x.leis - x.homenagens;
const CONTA = "Conta todo projeto de lei que a pessoa assinou durante o mandato, sozinha ou com outros. Quantidade não mede qualidade.";
const SAIU = "Quem passou parte do mandato fora do cargo, como secretário por exemplo, tende a ter menos.";
const emAndamento = (ano) => new Date().getFullYear() <= ano + 4;
const TEMPO = "Um projeto pode levar anos para virar lei: o mandato mais recente ainda pode ganhar outras.";

function umMandato(c, varios) {
  const { pessoa: x, comum, ano } = c;
  const periodo = `${ano + 1} a ${ano + 4}`;
  if (!x) return [varios && h("h3", null, periodo), h("p", null, `Não achamos esta pessoa com certeza na lista ${c.casa.da} deste mandato. O nome pode ser outro, ou ela pode não ter assumido.`)];
  // Zero no registro da casa pode ser falta de registro: não vira número.
  if (c.casa.soPerfil && !x.projetos) return [varios && h("h3", null, periodo), h("p", null, `Não encontramos projeto de lei no nome desta pessoa nos registros ${c.casa.da}. Quem preside a casa, por exemplo, costuma apresentar poucos.`)];
  if (x.leis == null) {
    return [
      varios && h("h3", null, periodo),
      numeroGrande(fmtInt(x.projetos), x.projetos === 1 ? "projeto de lei assinado" : "projetos de lei assinados"),
      h("p", null, `O comum na casa é ${fmtInt(comum.projetos)}. Falta o dado de quantos viraram lei: a Assembleia não publica essa informação completa deste mandato.`),
    ];
  }
  return [
    varios && h("h3", null, periodo),
    x.leis ? numeroGrande(fmtInt(x.leis), x.leis === 1 ? "projeto seu virou lei" : "projetos seus viraram lei") : h("p", { class: "pergunta-resposta" }, "Nenhum projeto seu virou lei."),
    folhas(x.projetos, x.leis),
    h("p", null, x.projetos != null && `Assinou ${fmtInt(x.projetos)} projetos de lei; o comum na casa é ${fmtInt(comum.projetos)}. `, `O comum são ${fmtInt(comum.leis)} leis.`),
    x.homenagens > 0 && h("p", null, `${x.homenagens === x.leis ? (x.leis === 1 ? "Ela" : "Todas") : `Das ${fmtInt(x.leis)} leis, ${fmtInt(x.homenagens)}`} ${x.homenagens === 1
      ? "dá nome a um lugar, cria data ou evento ou reconhece uma entidade" : "dão nome a lugares, criam datas ou eventos ou reconhecem entidades"}.`),
    x.lista.length > 0 && detalhes(outras(x) > x.lista.length ? `Ver as ${x.lista.length} mais recentes entre as outras ${fmtInt(outras(x))}` : x.homenagens ? `Ver ${x.lista.length > 1 ? `as outras ${x.lista.length}` : "a outra"}` : "Ver as leis",
      h("ul", null, x.lista.map(([lei, quando, ementa, link]) => h("li", null,
        lei && link ? linkFora(link, lei) : lei || "Lei", quando && ` (${quando.length > 4 ? fmtData(quando) : quando})`, `: ${ementa}`)))),
  ];
}

/** Um trecho por mandato da pessoa na casa, do mais novo ao mais antigo; null onde a casa não publica. */
export function blocoCasa(casas) {
  const lidas = casas.filter(Boolean).sort((a, b) => b.ano - a.ano);
  if (!lidas.length) return null;
  return bloco("leis", "Que leis ajudou a fazer?", {},
    lidas.map((c) => umMandato(c, lidas.length > 1)),
    h("p", null, `${CONTA} ${SAIU}${lidas.some((c) => emAndamento(c.ano)) ? ` ${TEMPO}` : ""}`),
    h("p", { class: "pergunta-fonte" }, `Fonte: ${lidas[0].casa.nome}, até ${fmtData(lidas[0].ate)}.`));
}

/** O que dizer quando não dá para comparar os trabalhos: `a` e `b` são as casas de cada um, ou nada. Null quando dá. */
function avisoDeFora(cargo, a, b) {
  const onde = cargo === "estadual" ? "de Minas Gerais, desde a eleição de 2014" : "da cidade de São Paulo, desde a eleição de 2016";
  if (!a && !b) return `Não existe uma fonte única no país com o que cada um fez no cargo. Por enquanto, temos projetos e leis só ${cargo === "estadual" ? "dos deputados" : "dos vereadores"} ${onde}.`;
  return a === b ? null : `Projetos e leis só aparecem quando os dois são ${onde}: cada casa conta do seu jeito.`;
}

/** No comparador: barras quando os dois são da mesma casa. Senão, só o aviso do que falta. */
export function compararCasas(cargo, lados, casas) {
  if (!["estadual", "vereador"].includes(cargo)) return null;
  const [a, b] = casas;
  const nada = (aviso) => ({ linhas: [], avisos: [aviso] });
  const deFora = avisoDeFora(cargo, a?.casa, b?.casa);
  if (deFora) return nada(deFora);
  if (!a.pessoa || !b.pessoa) return nada(`Não achamos ${[a, b].map((c, i) => !c.pessoa && lados[i].d.nome).filter(Boolean).join(" nem ")} com certeza na lista ${a.casa.da}. Por isso não dá para comparar projetos e leis.`);
  const medida = (rot, ver, comum) => [rot, fmtInt, false, casas.map((c) => ver(c.pessoa)), casas.map((c) => comum(c))];
  return {
    titulo: `O que fizeram ${a.casa.curto}`,
    avisos: [a.ano !== b.ano && casas.some((c) => emAndamento(c.ano)) && `São mandatos diferentes. ${TEMPO}`].filter(Boolean),
    linhas: [
      a.pessoa.projetos != null && b.pessoa.projetos != null && medida("Projetos de lei que assinou", (x) => x.projetos, (c) => c.comum.projetos),
      medida("Projetos que viraram lei", (x) => x.leis, (c) => c.comum.leis),
      medida("Leis sem contar nomes de lugares, datas e homenagens", outras, () => null),
    ].filter(Boolean),
    fonte: h("p", { class: "quiz-meta" }, `${CONTA} ${SAIU} Fonte: ${a.casa.nome}, até ${fmtData(a.ate)}.`),
  };
}

/** Quantos anos do mandato já passaram até a data dos dados: o que está em curso conta só a parte dele. */
const anosPassados = (cargo, ano, ate) => (Math.min(new Date(`${ate}T00:00:00`), posseDe(cargo, ano + 4)) - posseDe(cargo, ano)) / (365.25 * 864e5);

/** A carreira toda na mesma casa: { avisos, linhas: [[rótulo, somas]], cartoes, fonte }. `lados` = [{ nome, p, mandatos: [{ n, p }], casas }], com `casas` na ordem dos mandatos. */
export function carreiraNasCasas(cargo, lados) {
  const [casa, outra] = lados.map((l) => daPessoa(cargo, l.p));
  const deFora = avisoDeFora(cargo, casa, outra);
  if (deFora) return { avisos: [deFora], linhas: [] };
  const todas = [["Projetos de lei que assinou", (x) => x.projetos], ["Projetos que viraram lei", (x) => x.leis], ["Leis sem contar nomes de lugares, datas e homenagens", outras]]
    .map(([rot, ver]) => [rot, ver, lados.map((l) => {
      const com = l.mandatos.map((m, i) => ({ m, c: l.casas[i] })).filter(({ c }) => c?.pessoa && ver(c.pessoa) != null);
      if (!com.length) return null;
      const valor = com.reduce((t, { c }) => t + ver(c.pessoa), 0);
      const anos = com.reduce((t, { m, c }) => t + anosPassados(cargo, m.n, c.ate), 0);
      return { valor, porAno: anos >= 1 ? valor / anos : null, de: com.map(({ m, c }) => ({ ...m, g: { fim: `${m.n + 4}-12-31`, ate: c.ate } })) }; // com `g`, o mandato em curso sai como "a hoje"
    })]);
  const feitas = todas.filter(([, , somas]) => somas.some(Boolean));
  const somaDe = (k, i) => todas[k][2][i];
  const lidas = lados.flatMap((l) => l.casas).filter(Boolean);
  const avisos = [
    lados.some((l) => l.mandatos.some((m) => m.n < casa.desde)) && `Os dados ${casa.da} começam no mandato de ${casa.desde + 1}: o que veio antes fica sem dado.`,
    ...lados.map((l) => {
      const sem = l.mandatos.filter((_, i) => l.casas[i] && !l.casas[i].pessoa);
      return sem.length > 0 && `Não achamos ${l.nome} com certeza na lista ${casa.da} de ${anosNoGoverno(sem)}. O nome pode ser outro, ou a pessoa pode não ter assumido.`;
    }),
  ].filter(Boolean);
  const porAno = (v) => `${v.toLocaleString("pt-BR", { maximumFractionDigits: v < 1 ? 2 : 1 })} por ano`; // 0,04 não pode virar "0 por ano"
  const cartao = (textos, k, ver) => cartaoNoTempo({ ...textos, fmt: fmtInt,
    resumo: lados.map((l, i) => {
      const s = somaDe(k, i);
      const resto = k === 1 && somaDe(2, i);
      return s ? [l.nome, fmtInt(s.valor), [[k ? "leis" : "projetos", s.porAno > 0 && porAno(s.porAno), s.de.length < l.mandatos.length && `só ${anosNoGoverno(s.de)}`].filter(Boolean).join(", "), resto && `${fmtInt(resto.valor)} sem contar nomes de lugares, datas e homenagens`]] : [l.nome, "sem dado"];
    }),
    pontos: pontosNoTempo(lados, (_, i, j) => {
      const c = lados[i].casas[j];
      return c?.pessoa && ver(c.pessoa, c);
    }) });
  return {
    avisos,
    linhas: feitas.map(([rot, , somas]) => [rot, somas]),
    cartoes: feitas.length > 0 && h("div", { class: "no-tempo-grade" }, [
      cartao({ pergunta: "Quantos projetos de lei assinou?", medida: "Sozinho ou com outros, na mesma casa" }, 0, (x, c) => x.projetos != null && { valores: [x.projetos], numero: `${fmtInt(x.projetos)} ${x.projetos === 1 ? "projeto" : "projetos"}`,
        frase: `O comum na casa, neste mandato, é ${fmtInt(c.comum.projetos)}.` }),
      cartao({ pergunta: "Quantos projetos viraram lei?", medida: "Leis que a pessoa ajudou a fazer", legenda: "Em cada mandato, a coluna clara são todas as leis. A escura deixa de fora nomes de lugares, datas e homenagens." }, 1, (x, c) => ({ valores: [x.leis, outras(x)], numero: `${fmtInt(x.leis)} ${x.leis === 1 ? "lei" : "leis"}`,
        frase: `O comum na casa, neste mandato, é ${fmtInt(c.comum.leis)}.${x.leis ? ` Das ${x.leis === 1 ? "leis da pessoa" : `${fmtInt(x.leis)} da pessoa`}, sem contar nomes de lugares, datas e homenagens, ${outras(x) === 1 ? "sobra 1" : outras(x) ? `sobram ${fmtInt(outras(x))}` : "não sobra nenhuma"}.` : ""}` })),
    ]),
    fonte: lidas.length > 0 && h("p", { class: "quiz-meta" }, `${CONTA} ${SAIU}${lidas.some((c) => emAndamento(c.ano)) ? ` ${TEMPO}` : ""} Fonte: ${casa.nome}, até ${fmtData(lidas.map((c) => c.ate).sort().at(-1))}.`),
  };
}
