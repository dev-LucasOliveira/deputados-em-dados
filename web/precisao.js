// Precisão de cada tamanho de teste, em %. Único lugar dos números: tela e metodologia leem daqui.
// Medidos em 01/01/2027 por precisao-pensa.mjs (fora do repositório). Refazer se mudarem frases, contas ou votações.
// Sem imports: metodologia.js também roda no servidor, sem DOM. Quem monta a tela passa o `h`.

// "O que você pensa": simulação com 20 mil pessoas, ruído 0,9. 24 e 48 (24+24, como o site continua):
// % com o mesmo rótulo principal do teste de 96. 96: % com o mesmo rótulo da posição verdadeira.
export const PRECISAO_PENSA = { 24: 71, 48: 82, 96: 83 };

// "Como você votaria": votos reais, 44 votações. % em que o partido mais próximo com N votações
// está entre os 3 primeiros partidos do teste de 44. O completo é a referência e não tem número.
export const PRECISAO_VOTARIA = { 12: 81, 25: 93 };

const frase = {
  pensa: (total, n) => (total === 96 ? `Em ${n} de cada 100 casos, o teste completo acerta o resultado.` : `Em ${n} de cada 100 casos, o resultado deste tamanho é o mesmo do teste completo.`),
  votaria: (total, n) => `Em ${n} de cada 100 casos, o partido mais próximo aqui está entre os 3 primeiros do teste completo.`,
};

export const textoDaPrecisao = (teste, total, completo) => {
  const n = (teste === "pensa" ? PRECISAO_PENSA : PRECISAO_VOTARIA)[total];
  if (n != null) return `Precisão: ${n}%`;
  return teste === "votaria" && completo ? "Precisão: o mais preciso" : null;
};

/** Número grande e um "Entenda" com a frase. Sem número para o tamanho, nada. */
export function blocoPrecisao(h, teste, total, completo = false) {
  const texto = textoDaPrecisao(teste, total, completo);
  if (!texto) return null;
  const n = (teste === "pensa" ? PRECISAO_PENSA : PRECISAO_VOTARIA)[total];
  return h("div", { class: "precisao" },
    h("p", { class: "precisao-num" }, texto),
    n != null && h("details", {}, h("summary", {}, "Entenda"), h("p", {}, frase[teste](total, n))));
}
