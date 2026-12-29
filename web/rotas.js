// Endereço de cada tela. Dentro do código, uma tela é sempre "#/politicos?cargo=presidente"; no navegador ela
// vira /politicos?cargo=presidente, porque o que vem depois do "#" não chega ao servidor e o link enviado
// no WhatsApp sairia sem prévia (api/previa.mjs). Links antigos com "#" continuam abrindo.
// O mandato guardado (?leg=55) acompanha o endereço; trocar de mandato recarrega a página.

import { canonico } from "./canonico.js";

const lerMandato = () => new URLSearchParams(location.search).get("leg") || "";
const mandato = lerMandato(); // o da página carregada
const ehTela = (hash) => hash.startsWith("#/");

/** Endereço de verdade de uma tela ou de uma parte do início ("#estados"). */
export function real(hash, leg = mandato) {
  if (!ehTela(hash)) return `/${leg ? `?leg=${leg}` : ""}${hash}`;
  const [caminho, busca] = hash.slice(1).split("?");
  const tudo = [busca, leg && `leg=${leg}`].filter(Boolean).join("&");
  return `${caminho}${tudo ? `?${tudo}` : ""}`;
}

/** A tela aberta, no formato do código: "#/..." ou "#estados". */
export function telaAgora() {
  if (location.hash.length > 1 && (ehTela(location.hash) || location.pathname === "/")) return location.hash;
  const busca = location.search.slice(1).split("&").filter((p) => p && !p.startsWith("leg=")).join("&");
  return `#${location.pathname}${busca ? `?${busca}` : ""}`;
}

// Na primeira tela que veio pronta do servidor (api/pagina.mjs), o canonical dele fica.
let doServidor = Boolean(document.getElementById("app")?.hasAttribute("data-pronta"));
export const primeiraTelaPronta = () => { doServidor = false; };

/** Cria ou atualiza o <link rel="canonical"> da tela aberta. */
export async function marcarCanonico() {
  if (doServidor) return;
  const endereco = telaAgora().startsWith("#/") ? telaAgora().slice(1) : "/";
  const pessoa = /^\/(deputado|senador)\/(\d+)/.exec(endereco);
  // `leg` só fica para quem não está no mandato atual.
  let leg = "";
  if (mandato && pessoa) {
    const pasta = pessoa[1] === "senador" ? "senado/senadores" : "deputados";
    if (!(await fetch(`data/${pasta}/${pessoa[2]}.json`, { method: "HEAD" }).then((r) => r.ok, () => false))) leg = mandato;
    if (!telaAgora().startsWith(`#${endereco}`)) return; // já mudou de tela
  }
  let link = document.querySelector('link[rel="canonical"]');
  if (!link) document.head.append((link = Object.assign(document.createElement("link"), { rel: "canonical" })));
  link.href = canonico(endereco, { leg });
}

const avisar = () => window.dispatchEvent(new Event("rota"));

/** Abre outra tela do mesmo mandato. */
export function ir(hash) {
  const novo = real(hash);
  if (novo !== `${location.pathname}${location.search}${location.hash}`) history.pushState(null, "", novo);
  avisar();
}

/** Muda só o endereço, sem abrir nada: filtros, abas e jogos. */
export const trocarEndereco = (hash) => {
  history.replaceState(null, "", real(hash));
  marcarCanonico();
};

/** Um parâmetro da tela aberta. */
export const noEndereco = (nome) => new URLSearchParams(telaAgora().split("?")[1]).get(nome) || "";

/** Muda um parâmetro da tela aberta, sem abrir nada; vazio tira. `novaEntrada`: o "voltar" do navegador desfaz. */
export function marcarNoEndereco(nome, valor, { novaEntrada = false } = {}) {
  const [caminho, busca] = telaAgora().split("?");
  const p = new URLSearchParams(busca);
  if (valor) p.set(nome, valor);
  else p.delete(nome);
  const hash = `${caminho}${p.size ? `?${p}` : ""}`;
  if (novaEntrada) history.pushState(null, "", real(hash));
  else trocarEndereco(hash);
}

// Endereço antigo, com "#": vira o de verdade sem recarregar.
const arrumar = () => { if (ehTela(location.hash)) trocarEndereco(location.hash); };
arrumar();

// Menu e rodapé vêm prontos no HTML: num mandato guardado, levam o mandato junto.
if (mandato) for (const a of document.querySelectorAll('a[href^="/"]')) a.setAttribute("href", real(`#${a.getAttribute("href")}`));

window.addEventListener("popstate", () => {
  if (lerMandato() !== mandato) return location.reload();
  arrumar();
  avisar();
});

// Clique comum em link do site troca a tela sem recarregar; nova aba, outro mandato e links de fora seguem o navegador.
document.addEventListener("click", (e) => {
  if (e.defaultPrevented || e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
  const a = e.target.closest?.("a[href]");
  if (!a || a.target || a.hasAttribute("download") || a.origin !== location.origin) return;
  const cru = a.getAttribute("href");
  if (cru.startsWith("#")) {
    e.preventDefault();
    return ir(cru);
  }
  if ((new URLSearchParams(a.search).get("leg") || "") !== mandato || /^\/(api|data)\//.test(a.pathname)) return;
  e.preventDefault();
  const busca = a.search.slice(1).split("&").filter((p) => p && !p.startsWith("leg=")).join("&");
  ir(a.hash.length > 1 ? a.hash : `#${a.pathname}${busca ? `?${busca}` : ""}`);
});
