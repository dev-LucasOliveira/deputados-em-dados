import { buscarDado } from "./dados.js";
// Aviso no topo quando uma fonte oficial parou de responder à coleta. Dados de collector/estado.py.
// Sem o arquivo, nada aparece.
const DIAS_VELHO = 15; // a coleta é semanal

const data = (iso) => iso.slice(0, 10).split("-").reverse().join("/");

buscarDado("data/estado.json").then((r) => (r.ok ? r.json() : null)).then((e) => {
  if (!e?.gerado_em) return;
  const partes = (e.falhas || []).map((nome) => `${nome}${e.fontes?.[nome] ? ` (última atualização em ${data(e.fontes[nome])})` : ""}`);
  const velho = Date.now() - new Date(e.gerado_em) > DIAS_VELHO * 864e5;
  if (!partes.length && !velho) return;
  const faixa = document.createElement("p");
  faixa.className = "leg-faixa";
  faixa.setAttribute("role", "note");
  faixa.textContent = partes.length
    ? `Parte dos dados pode estar desatualizada. Não conseguimos atualizar: ${partes.join("; ")}.`
    : `Os dados podem estar desatualizados. A última atualização foi em ${data(e.gerado_em)}.`;
  document.getElementById("app").before(faixa);
}).catch(() => {});
