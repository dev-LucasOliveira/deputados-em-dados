// Página "Política de privacidade" (#/privacidade).
import { blocosPrivacidade, TITULO_PRIVACIDADE } from "./privacidade-regras.js";
import { paginaTexto } from "./texto-fixo.js";

export const paginaPrivacidade = () => paginaTexto(TITULO_PRIVACIDADE, blocosPrivacidade());
