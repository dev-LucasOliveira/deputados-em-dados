// Formatação de números, sem depender de nenhum outro arquivo.
export const fmtInt = (n) => (n == null ? "—" : Math.round(n).toLocaleString("pt-BR"));
export const fmtDec = (n) => (n == null ? "—" : n.toLocaleString("pt-BR", { maximumFractionDigits: 1 }));
export const fmtPct = (n) => (n == null ? "—" : `${n.toLocaleString("pt-BR", { maximumFractionDigits: 1 })}%`);
export const fmtPct0 = (n) => (n == null ? "—" : `${Math.round(n)}%`);
export const fmtBRL = (n) => (n == null ? "—" : n.toLocaleString("pt-BR", { style: "currency", currency: "BRL", maximumFractionDigits: 0 }));
export const nBens = (v) => (v == null ? "—" : v ? fmtBRL(v) : "nada declarado");
const inteiro = (n) => Math.round(n).toLocaleString("pt-BR");
/** "R$ 214 mil", "R$ 3,2 milhões": o valor exato fica no detalhe. */
export function reais(n) {
  if (n >= 999500) return `R$ ${(n / 1e6).toLocaleString("pt-BR", { maximumFractionDigits: 1 })} ${n >= 2e6 ? "milhões" : "milhão"}`;
  return n >= 1000 ? `R$ ${inteiro(n / 1000)} mil` : `R$ ${inteiro(n)}`;
}
export const milhar = (n) => n.toLocaleString("pt-BR", { style: "currency", currency: "BRL", notation: "compact", maximumFractionDigits: 1 });

export const NOME_UF = {
  AC: "Acre", AL: "Alagoas", AM: "Amazonas", AP: "Amapá", BA: "Bahia", CE: "Ceará", DF: "Distrito Federal", ES: "Espírito Santo", GO: "Goiás",
  MA: "Maranhão", MG: "Minas Gerais", MS: "Mato Grosso do Sul", MT: "Mato Grosso", PA: "Pará", PB: "Paraíba", PE: "Pernambuco", PI: "Piauí",
  PR: "Paraná", RJ: "Rio de Janeiro", RN: "Rio Grande do Norte", RO: "Rondônia", RR: "Roraima", RS: "Rio Grande do Sul", SC: "Santa Catarina",
  SE: "Sergipe", SP: "São Paulo", TO: "Tocantins",
};
export const DE_UF = { AC: "do", AL: "de", AM: "do", AP: "do", BA: "da", CE: "do", DF: "do", ES: "do", GO: "de", MA: "do", MG: "de", MS: "de", MT: "de", PA: "do", PB: "da", PE: "de", PI: "do", PR: "do", RJ: "do", RN: "do", RO: "de", RR: "de", RS: "do", SC: "de", SE: "de", SP: "de", TO: "do" };
