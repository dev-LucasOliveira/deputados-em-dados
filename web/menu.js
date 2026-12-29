// Menu do topo. No computador, cada item abre a sua lista ao passar o mouse ou pelo botão da seta; no celular,
// o botão "Menu" abre um painel e cada lista abre ao toque. Os links moram no index.html, para funcionar também nos buscadores.
import { emCartaz } from "./renovacao-regras.js";

const nav = document.getElementById("site-nav");
const botaoMenu = document.getElementById("abre-menu");
const itens = [...nav.querySelectorAll(".tem-lista")];
const estreito = matchMedia("(max-width: 1019px)");

// Fora da troca de mandato, a página de quem chega e quem sai deixa o menu.
if (!emCartaz()) nav.querySelector('a[href="/renovacao"]')?.parentElement.remove();

const setaDe = (li) => li.querySelector(".abre-lista");
function abrirLista(li, abrir) {
  if (abrir) for (const outro of itens) if (outro !== li) abrirLista(outro, false);
  li.classList.toggle("aberta", abrir);
  setaDe(li).setAttribute("aria-expanded", String(abrir));
  if (abrir && !estreito.matches) alinhar(li);
}
// A lista começa embaixo do nome do item; se não couber até a borda do conteúdo, recua o necessário.
function alinhar(li) {
  const lista = li.querySelector("ul");
  const link = li.querySelector("a");
  const inicio = link.getBoundingClientRect().left + parseFloat(getComputedStyle(link).paddingLeft);
  const ultimo = Math.max(...[...lista.children].map((x) => x.getBoundingClientRect().right));
  const largura = ultimo - lista.firstElementChild.getBoundingClientRect().left;
  const borda = nav.getBoundingClientRect().right;
  lista.style.setProperty("--recuo", `${Math.max(16, Math.min(inicio, borda - largura))}px`);
}
const fecharListas = () => itens.forEach((li) => abrirLista(li, false));

function abrirPainel(abrir) {
  nav.classList.toggle("aberto", abrir);
  document.documentElement.classList.toggle("com-menu", abrir);
  botaoMenu.setAttribute("aria-expanded", String(abrir));
  botaoMenu.lastElementChild.textContent = abrir ? "Fechar" : "Menu";
  for (const el of document.querySelectorAll("#app, .site-footer, .bottom-nav, .skip-link, .comp-barra")) el.inert = abrir;
  if (abrir) {
    nav.scrollTop = 0;
    // Já abre na lista da página em que a pessoa está; no início, na de políticos.
    abrirLista(nav.querySelector('a[aria-current="page"]')?.closest(".tem-lista") || itens[0], true);
  }
}
const painelAberto = () => nav.classList.contains("aberto");

botaoMenu.addEventListener("click", () => abrirPainel(!painelAberto()));

for (const li of itens) {
  let espera;
  const comMouse = (e) => e.pointerType === "mouse" && !estreito.matches;
  li.addEventListener("pointerenter", (e) => {
    if (!comMouse(e)) return;
    clearTimeout(espera);
    // Com outra lista aberta, espera um instante: o mouse pode só estar passando a caminho dela.
    if (itens.some((x) => x !== li && x.classList.contains("aberta"))) espera = setTimeout(() => abrirLista(li, true), 120);
    else abrirLista(li, true);
  });
  // A folga perdoa o mouse que sai por um instante a caminho da lista.
  li.addEventListener("pointerleave", (e) => {
    if (!comMouse(e)) return;
    clearTimeout(espera);
    espera = setTimeout(() => abrirLista(li, false), 160);
  });
  // Com o mouse, a lista já abriu ao passar por cima: o clique na seta não a fecha.
  setaDe(li).addEventListener("click", (e) => abrirLista(li, (e.pointerType === "mouse" && !estreito.matches) || !li.classList.contains("aberta")));
  li.addEventListener("focusout", (e) => { if (!estreito.matches && e.relatedTarget && !li.contains(e.relatedTarget)) abrirLista(li, false); });
}

function fecharTudo() {
  fecharListas();
  if (painelAberto()) abrirPainel(false);
}
document.addEventListener("keydown", (e) => {
  if (e.key !== "Escape") return;
  const aberta = itens.find((li) => li.classList.contains("aberta"));
  if (painelAberto()) botaoMenu.focus();
  else if (aberta?.contains(document.activeElement)) setaDe(aberta).focus();
  fecharTudo();
});
document.addEventListener("pointerdown", (e) => { if (!nav.contains(e.target)) fecharListas(); });
nav.addEventListener("click", (e) => { if (e.target.closest("a")) fecharTudo(); });
window.addEventListener("rota", fecharTudo);
estreito.addEventListener("change", fecharTudo);
