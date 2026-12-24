// As marcas de voto: Sim é círculo cheio, Não é quadrado, sem voto ou abstenção é só contorno.
// Uma marca por deputado no painel do início; uma marca por votação no mapa do perfil.
import { diaLegivel, h, lerDep, seletorDeputado } from "./pautas.js";
import { tituloSimples } from "./pautas-regras.js";

const TIPO = { S: "sim", N: "nao" };
const FEZ = {
  S: "votou Sim", N: "votou Não", A: "registrou abstenção", O: "ficou em obstrução",
  P: "presidia a sessão e não votou", "-": "não votou",
};
const num = (n) => n.toLocaleString("pt-BR");

/** Painel da votação escolhida por collector/painel.py. `deps`: Map de id para deputado. */
export function painelVotacao(p, deps) {
  const grupos = { sim: [], nao: [], resto: [] };
  const votoDe = new Map(p.votos);
  const marcaDe = new Map();
  const nomeDe = (id) => deps.get(id)?.nome || "";
  for (const [id, v] of [...p.votos].sort((a, b) => nomeDe(a[0]).localeCompare(nomeDe(b[0]), "pt-BR"))) {
    const d = deps.get(id);
    const marca = h("span", { class: "marca", title: d ? `${d.nome} (${d.siglaPartido}/${d.siglaUf}) ${FEZ[v]}` : null });
    marcaDe.set(id, marca);
    grupos[TIPO[v] || "resto"].push(marca);
  }
  const grupo = (tipo, rotulo) =>
    h("div", { class: `painel-grupo ${tipo}` },
      h("p", null, h("strong", null, num(grupos[tipo].length)), ` ${rotulo}`),
      h("div", { class: "marcas", "aria-hidden": "true" }, grupos[tipo]));

  const resposta = h("p", { class: "painel-resposta", "aria-live": "polite" });
  const destacar = () => {
    for (const m of marcaDe.values()) m.classList.remove("on");
    const dep = lerDep();
    if (!dep) return resposta.replaceChildren();
    const id = Number(dep.id);
    marcaDe.get(id)?.classList.add("on");
    resposta.replaceChildren(
      votoDe.has(id)
        ? `${dep.nome} ${FEZ[votoDe.get(id)]}. Veja a marca maior no painel.`
        : `${dep.nome} não estava no cargo neste dia.`
    );
  };
  const seletor = seletorDeputado(destacar);
  destacar();

  return h("section", { class: "container painel", "aria-labelledby": "painel-titulo" },
    h("div", { class: "painel-topo" },
      h("div", null,
        h("p", { class: "painel-quando" }, `Votação da Câmara, ${diaLegivel(p.data)}: ${p.aprovacao === 0 ? "texto rejeitado" : "texto aprovado"}`),
        h("h2", { id: "painel-titulo", class: "titulo-md" }, h("a", { href: `#/proposta/${p.idProp}` }, manchete(p.ementa) || p.cod)),
        h("p", { class: "painel-nota" }, `${p.cod}. Cada marca é um deputado.`)),
      h("div", null, seletor, resposta)),
    h("div", { class: "painel-grupos" },
      grupo("sim", "votaram Sim"), grupo("nao", "votaram Não"), grupo("resto", "sem voto ou abstenção")));
}

/** Título do painel: se for longo, para no fim de um trecho, e não no meio de uma ideia. */
function manchete(ementa) {
  const t = tituloSimples(ementa, 400).titulo;
  if (t.length <= 120) return t;
  const cortes = [...t.slice(0, 120).matchAll(/[,;]? e (?=\S+(?:ar|er|ir)\b)|[,;] /g)].map((m) => m.index).filter((i) => i >= 45);
  return cortes.length ? `${t.slice(0, cortes.at(-1))}…` : tituloSimples(ementa, 120).titulo;
}

/** Um voto por votação ocorrida enquanto estava no cargo: "S", "N" ou "-". */
export function sequenciaDeVotos(votos, fora, total) {
  const seq = Array(total).fill("-");
  for (const [a, b] of fora) seq.fill("", a, b + 1);
  for (const [i, v] of votos) seq[i] = TIPO[v] ? v : "-";
  return seq.filter(Boolean);
}

export function mapaVotos(seq) {
  const conta = (v) => seq.filter((x) => x === v).length;
  const [sim, nao, resto] = ["S", "N", "-"].map(conta);
  const tela = h("canvas", { class: "mapa-tela", role: "img", "aria-label": `Votou Sim em ${num(sim)}, Não em ${num(nao)}; sem voto ou abstenção em ${num(resto)}.` });

  function desenhar() {
    const largura = tela.clientWidth;
    if (!largura) return;
    const css = getComputedStyle(tela);
    const cor = (n) => css.getPropertyValue(n).trim();
    const passo = largura < 500 ? 9 : 12;
    const t = passo - 3;
    const colunas = Math.floor(largura / passo);
    const altura = Math.ceil(seq.length / colunas) * passo;
    const escala = devicePixelRatio || 1;
    tela.style.height = `${altura}px`;
    tela.width = largura * escala;
    tela.height = altura * escala;
    const c = tela.getContext("2d");
    c.scale(escala, escala);
    c.strokeStyle = cor("--sem-voto");
    c.lineWidth = 1.1;
    seq.forEach((v, i) => {
      const x = (i % colunas) * passo;
      const y = Math.floor(i / colunas) * passo;
      if (v === "N") {
        c.fillStyle = cor("--nao");
        c.fillRect(x, y, t, t);
        return;
      }
      c.beginPath();
      c.arc(x + t / 2, y + t / 2, v === "S" ? t / 2 : t / 2 - 1, 0, 7);
      if (v === "S") {
        c.fillStyle = cor("--sim");
        c.fill();
      } else c.stroke();
    });
  }
  let anterior = 0;
  new ResizeObserver(() => {
    if (tela.clientWidth === anterior) return;
    anterior = tela.clientWidth;
    requestAnimationFrame(desenhar);
  }).observe(tela);

  return h("section", { class: "mapa", "aria-labelledby": "mapa-titulo" },
    h("h2", { id: "mapa-titulo", class: "pt-sub" }, `Cada voto em ${num(seq.length)} ${seq.length === 1 ? "votação" : "votações"}`),
    h("p", { class: "painel-nota" }, "Cada marca é uma votação do período no cargo, da mais antiga à mais nova."),
    tela,
    h("ul", { class: "mapa-legenda", "aria-hidden": "true" },
      h("li", { class: "voto-S" }, `Sim, ${num(sim)}`), h("li", { class: "voto-N" }, `Não, ${num(nao)}`), h("li", { class: "voto-A" }, `Sem voto ou abstenção, ${num(resto)}`)));
}
