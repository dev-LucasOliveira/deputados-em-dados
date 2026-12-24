// Formatação de números, sem depender de nenhum outro arquivo.
export const fmtInt = (n) => (n == null ? "—" : Math.round(n).toLocaleString("pt-BR"));
export const fmtDec = (n) => (n == null ? "—" : n.toLocaleString("pt-BR", { maximumFractionDigits: 1 }));
export const fmtPct = (n) => (n == null ? "—" : `${n.toLocaleString("pt-BR", { maximumFractionDigits: 1 })}%`);
export const fmtPct0 = (n) => (n == null ? "—" : `${Math.round(n)}%`);
export const fmtBRL = (n) => (n == null ? "—" : n.toLocaleString("pt-BR", { style: "currency", currency: "BRL", maximumFractionDigits: 0 }));
