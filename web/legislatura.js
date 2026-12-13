// Qual legislatura está na tela. A atual fica em data/; as encerradas, em data/{n}/.
// `?leg=57` escolhe uma encerrada e sobrevive à navegação, que só muda o "#".
const pedida = Number(new URLSearchParams(location.search).get("leg"));

const base = fetch("data/meta.json").then(async (r) => {
  if (!r.ok) throw new Error(`data/meta.json: HTTP ${r.status}`);
  const atual = await r.json();
  const anteriores = atual.anteriores || [];
  return { atual: atual.legislatura, anteriores, arquivada: anteriores.includes(pedida) ? pedida : null };
});

export const legislaturas = () => base;

export async function caminho(url) {
  const { arquivada } = await base;
  return arquivada ? url.replace(/^data\//, `data/${arquivada}/`) : url;
}

export const periodoDe = (n) => `${2023 + 4 * (n - 57)}–${2027 + 4 * (n - 57)}`;

export function enderecoDe(n, atual, hash = location.hash) {
  return `${location.pathname}${n === atual ? "" : `?leg=${n}`}${hash}`;
}

// Só há o que escolher depois que existe uma legislatura encerrada guardada.
base.then(({ atual, anteriores, arquivada }) => {
  const rotulo = document.getElementById("leg-topo");
  if (!anteriores.length) return;
  const seletor = document.createElement("select");
  seletor.className = "leg-seletor";
  seletor.setAttribute("aria-label", "Legislatura");
  for (const n of [atual, ...[...anteriores].reverse()]) {
    seletor.add(new Option(`${periodoDe(n)} · ${n}ª Legislatura`, n, false, n === (arquivada || atual)));
  }
  seletor.addEventListener("change", () => location.assign(enderecoDe(Number(seletor.value), atual)));
  rotulo.replaceWith(seletor);

  if (!arquivada) return;
  const faixa = document.createElement("p");
  faixa.className = "leg-faixa";
  const voltar = document.createElement("a");
  voltar.href = enderecoDe(atual, atual, "#/");
  voltar.textContent = "Voltar para a atual";
  faixa.append(`Você está vendo a Legislatura ${arquivada} (${periodoDe(arquivada)}), já encerrada. `, voltar);
  document.getElementById("app").before(faixa);
}).catch(() => {}); // sem meta.json, a própria página mostra o erro
