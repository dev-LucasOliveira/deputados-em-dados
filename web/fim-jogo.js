// Tela final dos jogos: placar, recorde neste aparelho, compartilhar e próximo jogo.
// Não importa app.js: quem chama passa os endereços prontos.

import { botaoCompartilhar } from "./compartilhar.js";

function el(tag, attrs = {}, ...filhos) {
  const no = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) no.setAttribute(k, v);
  no.append(...filhos.filter((f) => f != null && f !== false));
  return no;
}

export const linkProximoJogo = ({ href, titulo }) => el("a", { class: "link", href }, `Próximo jogo: ${titulo}`);

// Guarda só o melhor número de acertos. Sem localStorage (modo privado), não mostra recorde.
function guardarRecorde(id, acertos, total) {
  try {
    const chave = `rt-recorde-${id}`;
    const antes = JSON.parse(localStorage.getItem(chave));
    if (antes && acertos <= antes.acertos) return `Seu recorde: ${antes.acertos} de ${antes.total}`;
    localStorage.setItem(chave, JSON.stringify({ acertos, total }));
    return antes ? "Novo recorde" : `Seu recorde: ${acertos} de ${total}`;
  } catch {
    return null;
  }
}

const reacaoPorFaixa = (acertos, total) => (acertos === total ? "Acertou todas." : acertos * 2 >= total ? "Metade ou mais." : "Dá para melhorar na próxima.");

export function fimDeJogo({ id, nome, linha, placar, detalhe, textoCompartilhar, url, proximo, afinidade, deNovo, rotuloDeNovo }) {
  const recorde = guardarRecorde(id, ...placar);
  const repetir = el("button", { type: "button", class: "btn-dark" }, rotuloDeNovo);
  repetir.addEventListener("click", deNovo);

  return el(
    "div",
    { class: "fim-jogo" },
    el("p", { class: "rotulo" }, "Fim de jogo"),
    el("h2", { class: "titulo-lg" }, linha),
    el("p", {}, reacaoPorFaixa(...placar)),
    detalhe && el("p", {}, detalhe),
    recorde && el("div", {}, el("p", { class: "fim-recorde" }, recorde), el("p", { class: "cartao-suave" }, "O recorde fica só neste aparelho.")),
    botaoCompartilhar({ titulo: `${nome}, República Transparente`, texto: textoCompartilhar, url, classe: "btn-outline" }),
    repetir,
    el("div", { class: "fim-links" }, linkProximoJogo(proximo), afinidade && el("a", { class: "link", href: afinidade }, "Como você votaria"), el("a", { class: "link", href: "/pensa" }, "O que você pensa"))
  );
}
