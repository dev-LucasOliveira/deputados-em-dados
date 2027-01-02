// Página "Quanto ganha um deputado federal" (#/quanto-ganha-deputado-federal).
import { buscarDado } from "./dados.js";
import { blocosGanhaDeputado, TITULO_GANHA_DEPUTADO } from "./quanto-ganha-deputado-federal-regras.js";
import { paginaTexto } from "./texto-fixo.js";

const ler = (arquivo) => buscarDado(`data/${arquivo}`).then((r) => { if (!r.ok) throw new Error(`${arquivo}: HTTP ${r.status}`); return r.json(); });

export async function paginaGanhaDeputado() {
  return paginaTexto(TITULO_GANHA_DEPUTADO, blocosGanhaDeputado(...await Promise.all([ler("custo.json"), ler("medianas.json")])));
}
