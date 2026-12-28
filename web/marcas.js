// As marcas de voto: Sim é círculo cheio, Não é quadrado, sem voto ou abstenção é só contorno.
// Uma marca por deputado na meia-lua do início; uma marca por votação no mapa do perfil.
import { diaLegivel, h, lerDep, seletorDeputado } from "./pautas.js";
import { tituloSimples } from "./pautas-regras.js";
import { meiaLua } from "./visual.js";

const TIPO = { S: "sim", N: "nao" };
const FEZ = {
  S: "votou Sim", N: "votou Não", A: "registrou abstenção", O: "ficou em obstrução",
  P: "presidia a sessão e não votou", "-": "não votou",
};
const num = (n) => n.toLocaleString("pt-BR");

// Termos que aparecem nas propostas e pouca gente conhece: a explicação entra sozinha quando o texto usa um deles.
const TERMOS = [
  [/emendas? parlamentar/i, "Emenda parlamentar", "é a parte do dinheiro público que cada deputado e senador escolhe para onde vai."],
  [/medida provis[óo]ria/i, "Medida provisória", "é uma regra criada pelo presidente que vale na hora, mas cai se o Congresso não aprovar."],
  [/altera a constitui[çc][ãa]o|emenda constitucional|emenda à constitui|^PEC /i, "Emenda à Constituição", "muda a lei mais importante do país e precisa do voto de 308 dos 513 deputados."],
  [/or[çc]ament[áa]ri/i, "Orçamento", "é a lei que diz quanto o governo pode gastar no ano e com o quê."],
  [/cr[ée]dito (extraordin|suplementar|especial)/i, "Crédito extra", "é dinheiro que não estava previsto no orçamento do ano."],
  [/hediondo/i, "Crime hediondo", "é o que a lei trata como muito grave: não tem fiança e a pena é mais dura."],
  [/licita[çc]/i, "Licitação", "é a disputa entre empresas para vender ou prestar serviço ao governo."],
  [/tribut[áa]ri|tributos?\b/i, "Tributo", "é o nome geral dos impostos e das taxas."],
  [/inelegib|inelegíve/i, "Inelegível", "é quem fica proibido de se candidatar."],
];
const dicaDe = (texto) => TERMOS.find(([regra]) => regra.test(texto));

/** Votação escolhida por collector/painel.py, em meia-lua. `deps`: Map de id para deputado. */
export function painelVotacao(p, deps) {
  const conta = (v) => p.votos.filter(([, x]) => x === v).length;
  const [sim, nao] = [conta("S"), conta("N")];
  const resto = p.votos.length - sim - nao;
  const votoDe = new Map(p.votos);
  const nomeDe = (id) => deps.get(id)?.nome || "";
  const votos = [...p.votos].sort((a, b) => nomeDe(a[0]).localeCompare(nomeDe(b[0]), "pt-BR")).map(([id, v]) => {
    const d = deps.get(id);
    return [id, v, d && `${d.nome} (${d.siglaPartido}/${d.siglaUf}) ${FEZ[v]}`];
  });
  const { el, marcas } = meiaLua(votos, `${num(sim)} votaram Sim, ${num(nao)} votaram Não, ${num(resto)} sem voto ou abstenção.`);

  const resposta = h("p", { class: "painel-resposta", "aria-live": "polite" });
  const destacar = () => {
    for (const m of marcas.values()) m.classList.remove("on");
    const dep = lerDep();
    if (!dep) return resposta.replaceChildren();
    const id = Number(dep.id);
    const marca = marcas.get(id);
    if (marca) {
      marca.classList.add("on");
      el.append(marca); // por cima das vizinhas
    }
    resposta.replaceChildren(votoDe.has(id) ? `${dep.nome} ${FEZ[votoDe.get(id)]}. Veja a marca maior.` : `${dep.nome} não estava no cargo neste dia.`);
  };
  const seletor = seletorDeputado(destacar);
  destacar();

  const dica = dicaDe(`${p.cod} ${p.ementa}`);
  return h("section", { class: "container painel lado-a-lado", "aria-labelledby": "painel-titulo" },
    h("div", null,
      h("p", { class: "painel-quando" }, `Última votação importante da Câmara, ${diaLegivel(p.data)}`),
      h("h2", { id: "painel-titulo", class: "titulo-bloco" }, h("a", { href: `#/proposta/${p.idProp}` }, manchete(p.ementa) || p.cod)),
      dica && h("p", { class: "dica" }, h("strong", null, dica[1]), ` ${dica[2]}`),
      h("a", { class: "link", href: `#/proposta/${p.idProp}` }, `Entenda a proposta ${p.cod}`)),
    h("div", null,
      el,
      h("p", { class: "placar" }, h("strong", null, p.aprovacao === 0 ? "Não passou" : "Passou"), h("span", null, `${num(sim)} a favor, ${num(nao)} contra`)),
      h("ul", { class: "mapa-legenda", "aria-hidden": "true" },
        h("li", { class: "voto-S" }, `Sim, ${num(sim)}`), h("li", { class: "voto-N" }, `Não, ${num(nao)}`), h("li", { class: "voto-A" }, `Sem voto ou abstenção, ${num(resto)}`)),
      seletor, resposta));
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
