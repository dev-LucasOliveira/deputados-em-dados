// Página "Quanto ganha um senador" (#/quanto-ganha-senador).
import { buscarDado } from "./dados.js";
import { blocosGanhaSenador, TITULO_GANHA_SENADOR } from "./quanto-ganha-senador-regras.js";
import { paginaTexto } from "./texto-fixo.js";

const ler = (arquivo) => buscarDado(`data/${arquivo}`).then((r) => { if (!r.ok) throw new Error(`${arquivo}: HTTP ${r.status}`); return r.json(); });

export async function paginaGanhaSenador() {
  return paginaTexto(TITULO_GANHA_SENADOR, blocosGanhaSenador(...await Promise.all([ler("custo.json"), ler("senado/meta.json")])));
}
