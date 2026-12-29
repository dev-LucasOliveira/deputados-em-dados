// Qual legislatura está na tela. A atual fica em data/; as encerradas, em data/{n}/.
// `?leg=57` escolhe uma encerrada e acompanha a navegação (rotas.js).
import { real, telaAgora } from "./rotas.js";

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

/** Endereço do arquivo no mandato `n`, sem olhar o que está em tela. */
export const arquivoDe = (url, n) => base.then(({ atual }) => (n === atual ? url : url.replace(/^data\//, `data/${n}/`)));

export const periodoDe = (n) => `${2023 + 4 * (n - 57)}–${2027 + 4 * (n - 57)}`;

export const periodoPorExtenso = (n) => periodoDe(n).replace("–", " a ");

/** Link do comparador com a mesma pessoa em dois mandatos. */
export const compararMandatos = (cargo, id, n, outro) => `#/comparar?cargo=${cargo}&a=${id}.${n}&b=${id}.${outro}`;

/** Endereço da tela no mandato `n`; sem `hash`, a que está aberta. */
export const enderecoDe = (n, atual, hash = telaAgora()) => real(hash, n === atual ? "" : n);

// O mandato acaba em 31 de janeiro, mas os dados só trocam em maio (collector/legislatura.py).
export function mandatoAcabou(n) {
  const hoje = new Date().toLocaleDateString("en-CA", { timeZone: "America/Sao_Paulo" });
  return hoje >= `${2027 + 4 * (n - 57)}-02-01`;
}

/** Aviso de gasto da cota que ainda pode subir no mandato `n`; null passados 90 dias do fim (Ato da Mesa 43/2009, art. 4º, § 12). */
export const avisoGastoRecente = (n) =>
  Date.now() < Date.UTC(2027 + 4 * (n - 57), 0, 31 + 90) ? "Os gastos dos últimos meses ainda podem subir: o deputado tem até 90 dias para entregar as notas." : null;

function mostrarFaixa(...partes) {
  const faixa = document.createElement("p");
  faixa.className = "leg-faixa";
  faixa.append(...partes);
  document.getElementById("app").before(faixa);
}

base.then(({ atual, arquivada }) => {
  if (!arquivada && mandatoAcabou(atual)) {
    mostrarFaixa(`O mandato ${periodoDe(atual)} terminou em 31 de janeiro. Os números dos novos deputados e senadores entram a partir de maio, quando já há votações para contar.`);
  }
  if (!arquivada) return;
  const voltar = document.createElement("a");
  voltar.href = enderecoDe(atual, atual, "#/");
  voltar.textContent = "Voltar para o atual";
  mostrarFaixa(`Você está vendo o mandato ${periodoDe(arquivada)}, já encerrado. `, voltar);
}).catch(() => {}); // sem meta.json, a própria página mostra o erro

/** Seletor de mandato para listas e página do estado; null enquanto não há mandato guardado. */
export async function escolhaDeMandato() {
  const { atual, anteriores, arquivada } = await base;
  if (!anteriores.length) return null;
  const seletor = document.createElement("select");
  for (const n of [atual, ...[...anteriores].reverse()]) seletor.add(new Option(`${periodoPorExtenso(n)}${n === atual && !mandatoAcabou(n) ? " (atual)" : ""}`, n, false, n === (arquivada || atual)));
  seletor.addEventListener("change", () => location.assign(enderecoDe(Number(seletor.value), atual)));
  const rotulo = document.createElement("label");
  rotulo.className = "mandato-escolha";
  const nome = document.createElement("span");
  nome.textContent = "Período";
  rotulo.append(nome, seletor);
  return rotulo;
}

/** Outros mandatos em que a mesma pessoa aparece no mesmo cargo, para o perfil só oferecer link que existe. */
export async function outrosMandatos(id, rota, pasta) {
  const { atual, anteriores, arquivada } = await base;
  const outros = [atual, ...anteriores].filter((n) => n !== (arquivada || atual));
  const tem = await Promise.all(outros.map((n) =>
    fetch(`data/${n === atual ? "" : `${n}/`}${pasta}/${id}.json`, { method: "HEAD" }).then((r) => r.ok, () => false)));
  return outros.filter((_, i) => tem[i]).map((n) => ({ n, periodo: periodoPorExtenso(n), href: enderecoDe(n, atual, `#/${rota}/${id}`) }));
}
