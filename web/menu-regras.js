// Qual item da lista do menu corresponde à tela aberta. Sem DOM.

// Telas que mostram o conteúdo de um item sem ter o endereço dele: perfis, endereços antigos e a escolha inicial.
function comoNoMenu(caminho, q) {
  const [rota, , cargoDaEleicao] = caminho.split("/").filter(Boolean);
  if (rota === "deputado" || rota === "deputados") return ["/politicos", { cargo: "deputado" }];
  if (rota === "senador" || rota === "senadores") return ["/politicos", { cargo: "senador" }];
  if (rota === "eleito") return ["/politicos", { cargo: cargoDaEleicao }];
  if (rota === "estado") return ["/#estados", {}];
  if (rota === "rankings" && !q.cargo) return [caminho, { ...q, cargo: "deputado" }];
  if (rota === "jogos" && !q.modo) return [caminho, { ...q, modo: "trivia" }];
  return [caminho, q];
}

const separar = (endereco) => {
  const [caminho, busca] = endereco.split("?");
  return [caminho, Object.fromEntries(new URLSearchParams(busca))];
};

/** Posição, em `links`, do item da tela (`#/trocas`, `#estados`), ou -1. Vence o que combina em mais detalhes. */
export function itemAtual(tela, links) {
  const [caminho, q] = comoNoMenu(...separar(tela.startsWith("#/") ? tela.slice(1) : `/${tela}`));
  let melhor = -1;
  let pontos = -1;
  links.forEach((href, i) => {
    // O mandato guardado (?leg=55) vem antes do "#" e vale para o menu inteiro.
    const [rota, pede] = separar(href.replace(/^\/\?leg=\d+#/, "/#"));
    delete pede.leg;
    const nomes = Object.keys(pede);
    if (rota !== caminho || nomes.length <= pontos || nomes.some((n) => pede[n] !== q[n])) return;
    melhor = i;
    pontos = nomes.length;
  });
  return melhor;
}
