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

// Janela partidária de 2026 (datas do TSE). O registro na Câmara pode sair depois: conta até 30 de abril.
export const FONTE_JANELA = "https://www.tse.jus.br/comunicacao/noticias/2026/Marco/eleicoes-2026-janela-partidaria-termina-nesta-sexta-feira-3";
const JANELA = { legislatura: 57, inicio: "2026-03-05", registro: "2026-04-30" };
/** Frase sobre os deputados na janela; vazia em outro mandato ou sem nenhum registro. */
export function fraseJanela(d) {
  if (d.legislatura !== JANELA.legislatura) return "";
  const n = new Set(d.casas.deputado.filter((x) => x.data >= JANELA.inicio && x.data <= JANELA.registro).map((x) => x.id)).size;
  if (!n) return "";
  return `A janela partidária de 2026 foi de 5 de março a 3 de abril, período em que deputados podiam trocar de partido sem perder o mandato. De 5 de março a 30 de abril, a Câmara registrou a troca de ${fmtInt(n)} ${n === 1 ? "deputado" : "deputados"}. A conta passa de 3 de abril porque o registro pode sair dias depois.`;
}
/** Título da aba, dos buscadores e da prévia; o título grande da página continua o mesmo. */
export const tituloTrocas = (d) => (fraseJanela(d) ? `${TITULO_TROCAS}: janela partidária de 2026` : TITULO_TROCAS);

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
