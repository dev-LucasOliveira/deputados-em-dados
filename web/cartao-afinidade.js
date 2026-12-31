// Cartão de resultado do teste de afinidade, usado no site e na prévia do link (api/).
// Não importa app.js: a API lê este arquivo no servidor, então nada de DOM fora das funções.

import { botaoCompartilhar } from "./compartilhar.js";

// Mesma ordem dos rótulos de calcularAfinidade (app.js): o link guarda só a posição.
const PERFIS = ["Campo Progressista / Esquerda", "Centro-Esquerda", "Centro / Independente", "Centro-Direita", "Campo Conservador / Direita"];

export function montarCartao(res, ehConhecido) {
  const item = (m) => [Number(m.dep.id), Math.round(m.pct)];
  const top = res.matches.slice(0, 3);
  const outros = res.matches.slice(3).filter((m) => ehConhecido(m.dep));
  return {
    perfil: Math.max(0, PERFIS.indexOf(res.perfilRotulo)),
    itens: top.map(item),
    conhecidos: outros.length >= 2 ? [item(outros[0]), item(outros.at(-1))] : [],
  };
}

// Formato: perfil.id-pct.id-pct.id-pct.c.id-pct.id-pct (só o resultado, nunca as respostas).
export function codificar({ perfil, itens, conhecidos }) {
  const pares = (lista) => lista.map(([id, pct]) => `.${id}-${pct}`).join("");
  return `${perfil}${pares(itens)}${conhecidos.length ? `.c${pares(conhecidos)}` : ""}`;
}

export function decodificar(str) {
  const m = /^([0-4])((?:\.\d{1,9}-\d{1,3}){1,3})(?:\.c((?:\.\d{1,9}-\d{1,3}){2}))?$/.exec(str || "");
  if (!m) return null;
  const pares = (trecho = "") => trecho.split(".").filter(Boolean).map((p) => p.split("-").map(Number));
  const cartao = { perfil: Number(m[1]), itens: pares(m[2]), conhecidos: pares(m[3]) };
  return [...cartao.itens, ...cartao.conhecidos].every(([, pct]) => pct <= 100) ? cartao : null;
}

function el(tag, classe, ...filhos) {
  const no = document.createElement(tag);
  if (classe) no.className = classe;
  no.append(...filhos.filter((f) => f != null && f !== false));
  return no;
}

function foto(d) {
  const img = el("img", "cartao-foto");
  img.src = d.urlFoto;
  img.alt = `Foto oficial de ${d.nome}`;
  let reserva = d.urlFotoReserva;
  img.addEventListener("error", () => {
    if (reserva) img.src = reserva;
    else img.style.opacity = "0";
    reserva = "";
  });
  return img;
}

// porId: índice dos deputados do mandato aberto. Todos os ids do cartão precisam estar nele.
export function renderCartao(cartao, porId, { recebido = false } = {}) {
  const [[idPrimeiro, pctPrimeiro], ...resto] = cartao.itens;
  const primeiro = porId.get(idPrimeiro);
  const sigla = (d) => `${d.siglaPartido}, ${d.siglaUf}`;
  const linha = (rotulo, [id, pct]) => {
    const d = porId.get(id);
    return el("li", "", el("span", "", rotulo ? el("span", "cartao-suave", `${rotulo}: `) : null, `${d.nome}, ${sigla(d)}`), el("strong", "", `${pct}%`));
  };

  return el(
    "div",
    "cartao-afinidade",
    el("p", "cartao-suave", recebido ? "Resultado de quem te mandou este link" : "Meu resultado no teste de afinidade"),
    el(
      "div",
      "cartao-destaque",
      foto(primeiro),
      el("div", "", el("strong", "cartao-nome", primeiro.nome), el("span", "cartao-suave", sigla(primeiro))),
      el("strong", "cartao-pct", `${pctPrimeiro}%`)
    ),
    resto.length ? el("ul", "cartao-linhas", ...resto.map((i) => linha("", i))) : null,
    cartao.conhecidos.length === 2
      ? el(
          "div",
          "cartao-conhecidos",
          el("p", "cartao-suave", "Entre os mais conhecidos"),
          el("ul", "cartao-linhas", linha("Mais parecido", cartao.conhecidos[0]), linha("Mais diferente", cartao.conhecidos[1])),
          el("p", "cartao-suave", "Os conhecidos são uma escolha do site.")
        )
      : null,
    el("p", "cartao-campo", `Campo: ${PERFIS[cartao.perfil].replace(/^Campo /, "")}`),
    el("div", "cartao-rodape", el("strong", "", "República Transparente"), el("span", "", "Votações reais da Câmara"))
  );
}

// Botão "Compartilhar resultado", sempre com retorno visível.
export function compartilharCartao(cartao, porId, classe = "btn-dark btn-sm") {
  const [id, pct] = cartao.itens[0];
  return botaoCompartilhar({
    rotulo: "Compartilhar resultado",
    titulo: "Meu resultado no teste de afinidade",
    texto: `Fiz o teste de afinidade do República Transparente: quem mais vota como eu na Câmara é ${porId.get(id).nome} (${pct}%). Faça o seu:`,
    url: `${location.origin}/afinidade/r/${codificar(cartao)}`,
    rotuloCampo: "Link do resultado",
    nota: "O link leva só o resultado, não as suas respostas.",
    classe,
  });
}
