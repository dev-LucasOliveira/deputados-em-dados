// Movimento do site: troca de página, entrada ao rolar e barras que crescem.
// Com "reduzir movimento" ligado no aparelho, nada daqui roda e tudo já aparece no lugar.
const parado = matchMedia("(prefers-reduced-motion: reduce)");

const BARRAS = ".rank-bar-fill, .track-fill-a, .track-fill-b, .trilho > i, .bens-barra, .no-tempo-colunas, .numeros-topo .tem-barra, .dep-card-metrics .tem-barra";
const BLOCOS = ".dep-item, .dep-grid-4 > .dep-card, .rank-row, .uf-cell, .editorial-box, .titulo-lg:not(h1), .hero-rostos > li";

const visor = new IntersectionObserver((entradas) => {
  let i = 0;
  for (const { isIntersecting, target } of entradas) {
    if (!isIntersecting) continue;
    visor.unobserve(target);
    target.style.setProperty("--atraso", `${Math.min(i++ * 35, 420)}ms`);
    target.classList.replace("espera", "entrou");
  }
}, { rootMargin: "0px 0px -4% 0px" });

function preparar(no) {
  if (!(no instanceof Element)) return;
  for (const alvo of [no, ...no.querySelectorAll(`${BARRAS}, ${BLOCOS}`)]) {
    if (!alvo.matches(`${BARRAS}, ${BLOCOS}`) || alvo.classList.contains("espera") || alvo.classList.contains("entrou")) continue;
    alvo.classList.add("espera");
    visor.observe(alvo);
  }
}

/** Tudo o que entrar em `raiz` ganha movimento, também o que chega depois (abas, "mostrar mais"). */
export function ligarMovimento(raiz) {
  if (parado.matches) return;
  new MutationObserver((mudancas) => {
    for (const { addedNodes } of mudancas) addedNodes.forEach(preparar);
  }).observe(raiz, { childList: true, subtree: true });
}

// A foto tocada na lista vira o retrato do perfil.
let fotoTocada = null;
document.addEventListener("click", (e) => {
  fotoTocada = e.target.closest?.("a[href^='/']")?.querySelector(".dep-photo-frame, .rosto") || null;
}, true);

/** Troca a página com transição; resolve quando a página nova já está no documento. */
export async function trocarPagina(trocar) {
  if (parado.matches || !document.startViewTransition || document.hidden) return trocar();
  if (fotoTocada?.isConnected) fotoTocada.style.viewTransitionName = "retrato";
  fotoTocada = null;
  const t = document.startViewTransition(trocar);
  t.ready.catch(() => {}); // aba escondida no meio da troca: a página entra sem transição
  t.finished.catch(() => {});
  await t.updateCallbackDone;
}
