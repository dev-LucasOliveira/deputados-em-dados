// Quem chega, quem fica e quem sai do Congresso na troca de mandato, dos dados de collector/renovacao.py. Sem DOM: a tela
// (renovacao.js), a página dos buscadores e a prévia dos links (api/) usam as mesmas palavras.
import { legivel, siglaLegivel } from "./eleitos-regras.js";
import { fmtInt } from "./formato.js";

export const ARQUIVO = "renovacao.json";
export const CASAS = {
  deputado: { nome: "Câmara", na: "na Câmara", varios: "deputados", vagas: 513 },
  senador: { nome: "Senado", na: "no Senado", varios: "senadores", vagas: 81 },
};
export const GRUPOS = { chegam: "Chegam", ficam: "Ficam", saem: "Saem" };

/** Entre o resultado da eleição geral e três meses depois da posse, o início leva para esta página. */
export function emCartaz(hoje = new Date()) {
  const [ano, mes, dia] = [hoje.getFullYear() % 4, hoje.getMonth() + 1, hoje.getDate()];
  return (ano === 2 && (mes === 12 || (mes === 11 && dia > 6))) || (ano === 3 && mes < 5);
}

const anoDe = (iso) => Number(iso.slice(0, 4));
const jaFoi = (d) => new Date() >= new Date(`${d.posse}T00:00:00`);
const maiuscula = (t) => t.charAt(0).toUpperCase() + t.slice(1);
const periodo = (leg) => `${2023 + 4 * (leg - 57)} a ${2027 + 4 * (leg - 57)}`;

/** Título e abertura da página. */
export function textos(d) {
  const passou = jaFoi(d);
  return {
    titulo: `Quem ${passou ? "chegou e quem saiu" : "chega e quem sai"} do Congresso em ${anoDe(d.posse)}`,
    tituloAba: `Reeleitos e novos no Congresso em ${anoDe(d.posse)}: quem ${passou ? "chegou e quem saiu" : "chega e quem sai"}`,
    abertura: `A turma eleita em ${d.eleicao} ${passou ? "tomou" : "toma"} posse em 1º de fevereiro de ${anoDe(d.posse)}.`,
    quando: `Comparamos quem foi eleito com quem estava no cargo em ${d.retrato.split("-").reverse().join("/")}. Fontes: TSE, Câmara e Senado.`,
  };
}

/** "Na Câmara, 303 deputados reeleitos e 210 que chegam." No Senado, quem está no meio do mandato vai à parte. */
export function fraseReeleitos(d, casa) {
  const { ficam, chegam, seguem } = d.casas[casa];
  const { na, varios } = CASAS[casa];
  const novos = `${fmtInt(chegam.length)} que ${jaFoi(d) ? "chegaram" : "chegam"}`;
  return `${maiuscula(na)}, ${fmtInt(ficam.length)} ${varios} reeleitos${seguem.length ? `, ${novos} e ${fmtInt(seguem.length)} no meio do mandato` : ` e ${novos}`}.`;
}

/** Por onde a pessoa que chega já passou no Congresso. */
function passagem([cargo, , leg, noCargo], d) {
  const onde = CASAS[cargo].na;
  if (noCargo) return `Vem d${cargo === "deputado" ? "a Câmara" : "o Senado"}`;
  return leg === d.leg ? `Já passou pel${cargo === "deputado" ? "a Câmara" : "o Senado"} neste mandato` : `Esteve ${onde} no mandato de ${periodo(leg)}`;
}

/** O que a eleição deu para quem sai. */
function resultado(foi, eleicao) {
  if (!foi) return `Não concorreu em ${eleicao}`;
  const [cargo, venceu] = foi;
  if (venceu == null) return `Candidatura a ${cargo} sem resultado válido`;
  return venceu ? `Venceu para ${cargo}` : `Concorreu a ${cargo} e não venceu`;
}

export const fotosDe = (casa, id) => (casa === "deputado" ? [`https://www.camara.leg.br/internet/deputado/bandep/${id}.jpg`] : [`data/senado/fotos/${id}.webp`, `https://legis.senado.leg.br/senadores/fotos-oficiais/${id}`]);

/** { chegam, ficam, saem, partes, frase, nota } de uma casa. Pessoa: { nome, partido, uf, fotos, detalhe, etiqueta, perfil: [cargo, id, mandato] }. */
export function daCasa(d, casa) {
  const c = d.casas[casa];
  const pessoa = (p) => ({ nome: legivel(p.nome), partido: siglaLegivel(p.partido), uf: p.uf });
  const deHoje = (p) => ({ ...pessoa(p), nome: p.nome, fotos: fotosDe(casa, p.id), perfil: [casa, p.id, d.leg] });
  const chegam = c.chegam.map((p) => ({
    ...pessoa(p), fotos: p.foto ? [`data/renovacao/fotos/${d.eleicao}/${p.sq}.webp`] : [], detalhe: p.profissao && maiuscula(p.profissao),
    etiqueta: p.perfil && passagem(p.perfil, d), perfil: p.perfil && p.perfil.slice(0, 3),
  }));
  const reeleitos = c.ficam.map((p) => ({ ...deHoje(p), etiqueta: c.seguem.length ? "Reeleição" : null }));
  const seguem = c.seguem.map((p) => ({ ...deHoje(p), etiqueta: `Mandato vai até ${anoDe(p.ate)}` }));
  const ficam = [...reeleitos, ...seguem].sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR"));
  const saem = c.saem.map((p) => ({ ...deHoje(p), etiqueta: resultado(p.foi, d.eleicao) }));
  const vagas = c.saem.filter((p) => p.vaga);
  const { na, vagas: total } = CASAS[casa];
  const inedito = chegam.filter((p) => !p.perfil).length;
  return {
    chegam, ficam, saem,
    partes: [["Chegam", chegam.length], ["Ficam", ficam.length], vagas.length && ["Suplentes que assumem", vagas.length]].filter(Boolean),
    frase: `${fmtInt(chegam.length)} das ${fmtInt(total)} vagas ${na} vão para quem não estava lá. Dessas pessoas, ${fmtInt(inedito)} não passaram pelo Congresso desde 1991.`,
    nota: vagas.length > 0 && `${vagas.map((p) => `${p.nome} (${p.uf}) deixa a vaga para ${p.suplente}, 1º suplente`).join(". ")}. ${vagas.length > 1 ? "Os dois mandatos vão" : "O mandato vai"} até ${anoDe(vagas[0].ate)}.`,
  };
}

/** O que a lista mostra, em uma frase. */
export const EXPLICA = {
  chegam: "Venceram a eleição e não estavam no cargo. A ocupação é a que cada pessoa informou ao TSE.",
  ficam: { deputado: "Estavam no cargo e venceram de novo.", senador: "Venceram de novo ou estão no meio do mandato, que dura oito anos." },
  saem: "Estavam no cargo e não continuam na mesma casa.",
};
export const explica = (grupo, casa) => EXPLICA[grupo][casa] || EXPLICA[grupo];
