// Página "Perguntas frequentes" (#/perguntas-frequentes).
import { buscarDado } from "./dados.js";
import { blocosPerguntas, TITULO_PERGUNTAS } from "./perguntas-frequentes-regras.js";
import { paginaTexto } from "./texto-fixo.js";

const ler = (arquivo) => buscarDado(`data/${arquivo}`).then((r) => { if (!r.ok) throw new Error(`${arquivo}: HTTP ${r.status}`); return r.json(); });

export async function paginaPerguntas() {
  return paginaTexto(TITULO_PERGUNTAS, blocosPerguntas(...await Promise.all([ler("custo.json"), ler("meta.json")])));
}
