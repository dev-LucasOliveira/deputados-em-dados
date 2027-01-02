// Página "Sobre" (#/sobre).
import { blocosSobre, TITULO_SOBRE } from "./sobre-regras.js";
import { paginaTexto } from "./texto-fixo.js";

export const paginaSobre = () => paginaTexto(TITULO_SOBRE, blocosSobre());
