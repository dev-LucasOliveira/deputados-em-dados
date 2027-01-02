// Página "Glossário" (#/glossario).
import { blocosGlossario, TITULO_GLOSSARIO } from "./glossario-regras.js";
import { paginaTexto } from "./texto-fixo.js";

export const paginaGlossario = () => paginaTexto(TITULO_GLOSSARIO, blocosGlossario());
