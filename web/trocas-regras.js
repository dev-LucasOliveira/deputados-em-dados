// Mudanças de partido registradas pela Câmara e pelo Senado, dos dados de collector/trocas.py. Sem DOM: a tela (trocas.js),
// a página dos buscadores e a prévia dos links (api/) usam as mesmas palavras.
import { siglaLegivel } from "./eleitos-regras.js";
import { fmtInt } from "./formato.js";
import { dataCurta } from "./pautas-regras.js";

export const ARQUIVO_TROCAS = "trocas.json";
export const CASAS_TROCAS = {
  deputado: { nome: "Câmara", de: "da Câmara", um: "deputado", varios: "deputados" },
  senador: { nome: "Senado", de: "do Senado", um: "senador", varios: "senadores" },
};
export const TITULO_TROCAS = "Quem mudou de partido";
export const NOTA_TROCAS = "A lista também traz quem mudou porque o partido se juntou a outro. O registro oficial não diz o motivo.";

const legivel = (s) => (s === "Sem partido" ? s : siglaLegivel(s));
/** "De PSC para PODE", "Saiu do PL e ficou sem partido", "Estava sem partido e entrou no PP". */
export function frase({ de, para }) {
  if (para === "Sem partido") return `Saiu do ${legivel(de)} e ficou sem partido`;
  if (de === "Sem partido") return `Estava sem partido e entrou no ${legivel(para)}`;
  return `Do ${legivel(de)} para o ${legivel(para)}`;
}
export const aberturaTrocas = (d) => `Mudanças de partido de deputados e senadores desde fevereiro de ${d.desde.slice(0, 4)}, com a data do registro oficial.`;

/** { linhas, resumo } de uma casa, da mais nova para a mais antiga; `uf` vazio traz todos os estados. */
export function daCasaTrocas(d, casa, uf = "") {
  const linhas = d.casas[casa].filter((x) => !uf || x.uf === uf);
  const pessoas = new Set(linhas.map((x) => x.id)).size;
  const { um, varios } = CASAS_TROCAS[casa];
  return { linhas, resumo: linhas.length ? `${fmtInt(linhas.length)} ${linhas.length === 1 ? "mudança" : "mudanças"}, de ${fmtInt(pessoas)} ${pessoas === 1 ? um : varios}.` : "Nenhuma mudança registrada." };
}

/** A linha do perfil: "Partidos neste mandato: PSC até 24/05/2023, PSD até 29/04/2026, depois PODE". Vazio para quem não mudou. */
export function partidosDoMandato(d, casa, id, leg) {
  if (d?.legislatura !== leg) return "";
  const dele = d.casas[casa].filter((x) => String(x.id) === String(id)).reverse();
  if (!dele.length) return "";
  return `Partidos neste mandato: ${dele.map((x) => `${legivel(x.de)} até ${dataCurta(x.data)}`).join(", ")}, depois ${legivel(dele.at(-1).para)}.`;
}
