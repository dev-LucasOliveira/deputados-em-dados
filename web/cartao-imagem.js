// Cartões de resultado em imagem, desenhados no navegador: um para cada teste.
// "Como você votaria" tem 1080 × 1350; "O que você pensa", 1080 × 1920 (9:16).
// Cores do tema do site; as cores de voto não entram, e a cor do fundo não separa esquerda de direita.
import { h } from "./pautas.js";
import { PRECISAO_PENSA } from "./precisao.js";
import { ZONA_DO_ROSTO, INICIO_DA_FOTO, encaixeDaFoto } from "./cartao-encaixe.js";

const L = 1080;
const A = 1350;
const A_PENSA = 1920;
const ENDERECO = "republicatransparente.com.br";
const FONTE = '"Schibsted Grotesk", system-ui, sans-serif';
// Cartão de "Como você votaria".
const AREIA = { fundo: "#EFE6D6", tinta: "#141414", suave: "#4A4C4D", trilho: "#FFFFFF", barra: "#141414" };
// Cartão de "O que você pensa": o mesmo para todo rótulo, para a cor não separar esquerda de direita.
const PRETO = "#141414";
const BRANCO = "#FFFFFF";
const DOURADO = "#A87A26";
const DOURADO_CLARO = "#D9B870";
const FUNDO = "#F4EEE1";
const TRILHO = "#EAE1CE";
const LINHA = "#E3DACA";
const CINZA = "#6A6358";
const CINZA_NO_PRETO = "#B9B2A5";

const fonte = (ctx, tamanho, peso = 400) => { ctx.font = `${peso} ${tamanho}px ${FONTE}`; };

/** Escreve sem passar de `largura`: diminui a letra até `minimo` e só então corta com reticências. */
function escrever(ctx, texto, x, y, { largura = L - 120, tamanho = 28, peso = 400, minimo = 20, cor, alinhar = "left" } = {}) {
  let t = tamanho;
  fonte(ctx, t, peso);
  while (t > minimo && ctx.measureText(texto).width > largura) fonte(ctx, (t -= 2), peso);
  let s = String(texto);
  if (ctx.measureText(s).width > largura) {
    while (s.length > 1 && ctx.measureText(`${s}…`).width > largura) s = s.slice(0, -1);
    s = `${s.trimEnd()}…`;
  }
  ctx.fillStyle = cor;
  ctx.textAlign = alinhar;
  ctx.fillText(s, x, y);
}

function barra(ctx, x, y, largura, fracao, c, altura = 12) {
  ctx.fillStyle = c.trilho;
  ctx.fillRect(x, y, largura, altura);
  ctx.fillStyle = c.barra;
  ctx.fillRect(x, y, Math.max(0, Math.min(1, fracao)) * largura, altura);
}

// A foto só entra no canvas se o servidor permitir (CORS); sem isso, ficam as iniciais.
function carregar(url) {
  return new Promise((resolver) => {
    const img = new Image();
    const fim = (ok) => { clearTimeout(espera); resolver(ok ? img : null); };
    const espera = setTimeout(() => fim(false), 5000);
    img.crossOrigin = "anonymous";
    img.onload = () => fim(img.naturalWidth > 0);
    img.onerror = () => fim(false);
    img.src = url;
  });
}
// A Câmara não libera as fotos para o canvas (CORS): elas passam pela api/foto-camara.
const SEM_CORS = /\/\/www\.camara\.leg\.br\//;
async function fotoDe(d) {
  if (d.semFoto) return null;
  for (const url of [d.urlFoto, d.urlFotoReserva]) {
    const img = url && (await carregar(SEM_CORS.test(url) ? `/api/foto-camara?id=${d.id}` : url));
    if (img) return img;
  }
  return null;
}

export const iniciaisDe = (nome) => nome.split(/\s+/).filter((p) => p.length > 2).map((p) => p[0]).slice(0, 2).join("").toUpperCase() || nome[0];

function retrato(ctx, img, nome, x, y, w, alt, c, redondo) {
  ctx.save();
  ctx.beginPath();
  if (redondo) ctx.arc(x + w / 2, y + alt / 2, w / 2, 0, Math.PI * 2);
  else ctx.rect(x, y, w, alt);
  ctx.clip();
  if (img) {
    const escala = Math.max(w / img.naturalWidth, alt / img.naturalHeight);
    const [iw, ih] = [img.naturalWidth * escala, img.naturalHeight * escala];
    ctx.drawImage(img, x + (w - iw) / 2, y + (alt - ih) / 4, iw, ih);
  } else {
    ctx.fillStyle = c.trilho;
    ctx.fillRect(x, y, w, alt);
    ctx.textBaseline = "middle";
    escrever(ctx, iniciaisDe(nome), x + w / 2, y + alt / 2, { tamanho: Math.round(w * 0.36), peso: 700, cor: c.tinta, alinhar: "center", largura: w });
    ctx.textBaseline = "alphabetic";
  }
  ctx.restore();
}

async function tela(fundo, altura = A) {
  await Promise.all([400, 500, 600, 700].map((p) => document.fonts?.load(`${p} 32px "Schibsted Grotesk"`, "Ação"))).catch(() => {});
  const canvas = document.createElement("canvas");
  canvas.width = L;
  canvas.height = altura;
  const ctx = canvas.getContext("2d");
  ctx.fillStyle = fundo;
  ctx.fillRect(0, 0, L, altura);
  return { canvas, ctx };
}

function caixa(ctx, x, y, largura, altura, raio, cor) {
  ctx.fillStyle = cor;
  ctx.beginPath();
  ctx.roundRect(x, y, largura, altura, raio);
  ctx.fill();
}

function disco(ctx, x, y, raio, cor) {
  ctx.fillStyle = cor;
  ctx.beginPath();
  ctx.arc(x, y, raio, 0, Math.PI * 2);
  ctx.fill();
}

// Ícones do cartão: traço numa grade de 24 × 24. Círculos e retângulos escritos como caminho.
const ICONES = {
  economia: "M3 9l1.5-5h15L21 9M4 9v11h16V9M3 9h18M9 20v-6h6v6",
  impostos: "M21 12a9 9 0 11-18 0 9 9 0 0118 0zM15 9.5c-.6-1-1.7-1.5-3-1.5-1.7 0-3 .9-3 2.2 0 3 6 1.4 6 4.3 0 1.3-1.3 2.2-3 2.2-1.4 0-2.5-.6-3.1-1.6M12 6v2m0 8.700V18",
  costumes: "M12.5 8a3.5 3.5 0 11-7 0 3.5 3.5 0 017 0zM2.5 20c0-3.6 2.9-6 6.5-6s6.5 2.4 6.5 6M16 4.800a3.5 3.5 0 010 6.4M18 14.5c2.100.8 3.5 2.8 3.5 5.5",
  religiao: "M3 21h18M5 21V10M9.5 21V10M14.5 21V10M19 21V10M2.5 10L12 3l9.5 7z",
  seguranca: "M12 3l8 3v6c0 4.5-3.3 8-8 9-4.7-1-8-4.5-8-9V6zM8.5 12l2.5 2.5 4.5-5",
  liberdade: "M6 11h12a2 2 0 012 2v6a2 2 0 01-2 2H6a2 2 0 01-2-2v-6a2 2 0 012-2zM8 11V7a4 4 0 017.7-1.5",
  ambiente: "M5 19c0-8 5-13 15-14 0 9-4 14-11 14-1.500 0-3-.3-4 0zM5 19c2-4 5-7 9-9",
  poder: "M12 21s-7-6.200-7-11.500a7 7 0 0114 0C19 14.800 12 21 12 21zM14.5 9.500a2.500 2.500 0 11-5 0 2.500 2.500 0 015 0z",
};
const ORDEM = ["economia", "impostos", "costumes", "religiao", "seguranca", "liberdade", "ambiente", "poder"];

// Rosto com as cores da foto; sem foto, círculo preto com as iniciais.
function rosto(ctx, img, nome, x, y, lado) {
  if (img) retrato(ctx, img, nome, x, y, lado, lado, { trilho: TRILHO, tinta: PRETO }, true);
  if (img) return;
  retrato(ctx, null, nome, x, y, lado, lado, { trilho: PRETO, tinta: DOURADO_CLARO }, true);
}

// Réguas no lugar da bússola: uma por eixo, com o nome de cada ponta; a etiqueta "você" vai só na primeira, por espaço.
function regua(ctx, y, titulo, [menos, mais], valor, comVoce) {
  const [x, largura] = [96, 344];
  escrever(ctx, titulo, x, y, { tamanho: 22, peso: 700, cor: PRETO, largura });
  const trilho = y + (comVoce ? 60 : 36);
  caixa(ctx, x, trilho - 7, largura, 14, 7, TRILHO);
  const meio = x + largura / 2;
  const onde = x + 12 + ((valor + 100) / 200) * (largura - 24);
  caixa(ctx, Math.min(meio, onde), trilho - 7, Math.max(Math.abs(onde - meio), 1), 14, 0, DOURADO_CLARO);
  ctx.fillStyle = CINZA;
  ctx.fillRect(meio - 1, trilho - 13, 2, 26);
  ctx.save();
  ctx.shadowColor = "rgba(0, 0, 0, 0.27)";
  ctx.shadowBlur = 8;
  ctx.shadowOffsetY = 3;
  disco(ctx, onde, trilho, 16, DOURADO);
  ctx.restore();
  disco(ctx, onde, trilho, 9.5, BRANCO);
  disco(ctx, onde, trilho, 7, PRETO);
  if (comVoce) {
  fonte(ctx, 17, 700);
  const w = ctx.measureText("você").width + 18;
  const ex = Math.max(x, Math.min(x + largura - w, onde - w / 2));
  caixa(ctx, ex, trilho - 48, w, 24, 12, PRETO);
  escrever(ctx, "você", ex + w / 2, trilho - 30, { tamanho: 17, minimo: 17, peso: 700, cor: BRANCO, alinhar: "center", largura: w });
  }
  const perto = Math.abs(valor) < 15;
  const ponta = (texto, px, alinhar, meu) => escrever(ctx, texto, px, trilho + 34, { tamanho: 20, peso: meu && !perto ? 700 : 500, cor: meu && !perto ? PRETO : CINZA, alinhar, largura: largura / 2 - 8 });
  ponta(menos, x, "left", valor < 0);
  ponta(mais, x + largura, "right", valor > 0);
}

function linhaDoEixo(ctx, t, y) {
  caixa(ctx, 510, y, 38, 38, 11, PRETO);
  ctx.save();
  ctx.translate(519, y + 9);
  ctx.scale(20 / 24, 20 / 24);
  ctx.strokeStyle = DOURADO_CLARO;
  ctx.lineWidth = 1.8;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  ctx.stroke(new Path2D(ICONES[t.id]));
  ctx.restore();
  const meio = t.pct == null;
  escrever(ctx, meio ? t.nome : t.cartao[t.valor < 0 ? 0 : 1], 560, y + 26, { tamanho: 21, minimo: 15, peso: 700, cor: PRETO, largura: 254 });
  caixa(ctx, 826, y + 14, 84, 10, 5, TRILHO);
  caixa(ctx, 826, y + 14, 0.84 * (meio ? 50 : t.pct), 10, 5, DOURADO);
  escrever(ctx, `${meio ? 50 : t.pct}%`, 984, y + 27, { tamanho: 23, peso: 700, cor: PRETO, alinhar: "right", largura: 62 });
}

const LIVRE = "mais liberdade para cada um decidir a própria vida";
const TRADICAO = "mais valor à tradição nos costumes";
export const FRASES = {
  "Esquerda progressista": `Mais Estado na economia e ${LIVRE}.`,
  "Direita conservadora": `Mais valor à tradição nos costumes, sem pedir mais Estado na economia.`,
  "Direita liberal": `Menos Estado na economia e ${LIVRE}.`,
  "Direita nacionalista": `Mais Estado na economia e ${TRADICAO}.`,
};

// A frase sob o rótulo: no Centro, a explicação que a tela já mostra; nos quadrantes, economia e costumes por extenso.
function fraseDoCartao({ nome, linhas }) {
  if (nome === "Centro") return (linhas[0] ?? "").replace(/suas respostas/i, "minhas respostas");
  return FRASES[nome];
}

// "economista e deputado francês" vira "Economista".
const oficio = (quem) => {
  const palavra = quem.replace(/^um dos fundadores/, "fundador").replace(/^primeiro /, "").split(" ")[0];
  return palavra.charAt(0).toUpperCase() + palavra.slice(1);
};

function bloco(ctx, titulo, x, y, largura, altura) {
  caixa(ctx, x, y, largura, altura, 26, BRANCO);
  escrever(ctx, titulo, x + 24, y + 45, { tamanho: 24, peso: 700, cor: PRETO, largura: largura - 48 });
}

// Linha de pessoa dentro de um bloco: faixa areia, rosto, nome e uma linha embaixo.
function linhaDePessoa(ctx, img, nome, sub, { x, y, largura, altura }) {
  caixa(ctx, x, y, largura, altura, 18, FUNDO);
  const meio = y + altura / 2;
  rosto(ctx, img, nome, x + 14, meio - 31, 62);
  const texto = { largura: largura - 104 };
  escrever(ctx, nome, x + 90, meio - 6, { ...texto, tamanho: 23, minimo: 15, peso: 700, cor: PRETO });
  escrever(ctx, sub, x + 90, meio + 21, { ...texto, tamanho: 18, minimo: 14, cor: CINZA });
}

/** Quebra em até duas linhas de no máximo `largura`, na letra atual. */
function quebrar(ctx, texto, largura) {
  const palavras = String(texto).split(" ");
  let primeira = palavras.shift();
  while (palavras.length && ctx.measureText(`${primeira} ${palavras[0]}`).width <= largura) primeira += ` ${palavras.shift()}`;
  return [primeira, palavras.join(" ")].filter(Boolean);
}

// Foto de quem pensa mais parecido: fundo da direita da faixa preta. O rosto (caixa `rosto`, em pixels da foto)
// cabe sempre inteiro em ZONA_DO_ROSTO, à direita do título e fora do degradê que escurece a esquerda.
function fundoDaFoto(ctx, img, altura, rosto) {
  const x = INICIO_DA_FOTO;
  const e = encaixeDaFoto(img.naturalWidth, img.naturalHeight, rosto);
  ctx.save();
  ctx.beginPath();
  ctx.rect(x, 0, L - x, altura);
  ctx.clip();
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(img, e.x, e.y, img.naturalWidth * e.escala, img.naturalHeight * e.escala);
  const degrade = (x0, y0, x1, y1, paradas) => {
    const g = ctx.createLinearGradient(x0, y0, x1, y1);
    for (const [onde, alfa] of paradas) g.addColorStop(onde, `rgba(20, 20, 20, ${alfa})`);
    ctx.fillStyle = g;
    ctx.fillRect(x, 0, L - x, altura);
  };
  degrade(x, 0, ZONA_DO_ROSTO.x0, 0, [[0, 1], [0.4, 0.75], [1, 0]]);
  degrade(0, 0, 0, ZONA_DO_ROSTO.y0, [[0, 0.85], [0.55, 0.5], [1, 0]]);
  degrade(0, ZONA_DO_ROSTO.y1, 0, 720, [[0, 0], [0.55, 0.65], [1, 1]]);
  ctx.restore();
}

// Destaque no canto inferior direito da área da foto, acima dos três quadros.
function destaque(ctx, { nome, pct }) {
  const texto = { alinhar: "right", largura: 600 };
  ctx.save();
  ctx.shadowColor = "rgba(0, 0, 0, 0.8)";
  ctx.shadowBlur = 12;
  escrever(ctx, "Quem pensa mais parecido", L - 72, 642, { ...texto, tamanho: 24, cor: "#E9E2D3" });
  escrever(ctx, nome, L - 72, 692, { ...texto, tamanho: 44, minimo: 26, peso: 700, cor: BRANCO });
  escrever(ctx, `${pct}% de proximidade`, L - 72, 730, { ...texto, tamanho: 28, peso: 700, cor: DOURADO_CLARO });
  ctx.restore();
}

// Alturas do cartão. Com o destaque, o topo aperta para o texto caber acima dos quadros.
const SEM_DESTAQUE = { marca: 111, meu: 218, antes: 267, titulo: [412, 554], centro: 490, frase: 630, quadros: 720, preto: 852, cima: 886, altura: 457, baixo: 1364 };
const COM_DESTAQUE = { marca: 88, meu: 162, antes: 208, titulo: [346, 482], centro: 422, frase: 550, quadros: 756, preto: 872, cima: 894, altura: 445, baixo: 1357 };

/** {nome, linhas, economia, costumes, estado, temas: [{id, nome, cartao, valor, pct}], ponto: {x, y} de -100 a 100, figuras: [{nome, quem, epoca, econ, cost, foto?}], politicos?: [{nome, quem, econ, cost, foto?}], principal?: {nome, quem, foto?, rosto?: [x0, y0, x1, y1] na foto, pct, tipo}, total} */
export async function cartaoPensa(d) {
  const { canvas, ctx } = await tela(FUNDO, A_PENSA);
  const politicos = d.politicos ?? [];
  const pessoas = [...d.figuras, ...politicos];
  const fotos = await Promise.all(pessoas.map((f) => (f.foto ? carregar(f.foto) : null)));
  const fotoPrincipal = d.principal?.foto ? await carregar(d.principal.foto) : null;
  const centro = d.nome === "Centro";
  const v = d.principal ? COM_DESTAQUE : SEM_DESTAQUE;

  ctx.fillStyle = PRETO;
  ctx.fillRect(0, 0, L, v.preto);
  if (fotoPrincipal) fundoDaFoto(ctx, fotoPrincipal, v.preto, d.principal.rosto);
  // Com foto, o título e a frase ficam à esquerda do rosto.
  const livre = fotoPrincipal ? 600 : 936;
  escrever(ctx, "República Transparente", 72, v.marca, { tamanho: 28, peso: 700, cor: BRANCO, largura: 560 });
  escrever(ctx, "O que você pensa", L - 72, v.marca, { tamanho: 28, peso: 500, cor: CINZA_NO_PRETO, alinhar: "right", largura: 340 });
  escrever(ctx, "Meu resultado", 72, v.meu, { tamanho: 28, peso: 600, cor: DOURADO_CLARO });
  escrever(ctx, "Minhas respostas ficam mais perto de", 72, v.antes, { tamanho: 34, cor: CINZA_NO_PRETO, largura: livre });

  ctx.save();
  ctx.letterSpacing = "-7px";
  const titulo = { peso: 700, minimo: 90, largura: livre };
  if (centro) {
    escrever(ctx, d.nome, 72, v.centro, { ...titulo, tamanho: 210, cor: DOURADO_CLARO });
  } else {
    const [primeira, segunda] = d.nome.split(" ");
    escrever(ctx, primeira, 72, v.titulo[0], { ...titulo, tamanho: 158, cor: BRANCO });
    // Quando a segunda linha encolhe para caber ao lado da foto, sobe um pouco para não abrir um vão.
    fonte(ctx, 158, 700);
    const encolhe = ctx.measureText(segunda).width > livre;
    escrever(ctx, segunda, 72, v.titulo[1] - (fotoPrincipal && encolhe ? 18 : 0), { ...titulo, tamanho: 158, cor: DOURADO_CLARO });
  }
  ctx.restore();

  const corpo = fotoPrincipal ? 30 : 32;
  fonte(ctx, corpo);
  quebrar(ctx, fraseDoCartao(d), fotoPrincipal ? livre : 800).forEach((linha, i) => escrever(ctx, linha, 72, v.frase + i * 43, { tamanho: corpo, cor: "#E9E2D3", largura: fotoPrincipal ? livre : 936 }));

  [d.economia, d.costumes, d.estado].forEach((rotulo, i) => {
    const [tema, valor] = rotulo.replace(/\.$/, "").split(": ");
    const x = 72 + i * 316.5;
    caixa(ctx, x, v.quadros, 303, d.principal ? 96 : 102, 22, "#242424");
    escrever(ctx, tema, x + 24, v.quadros + (d.principal ? 36 : 39), { tamanho: 22, cor: CINZA_NO_PRETO, largura: 255 });
    const curto = valor.replace(/^prefere /, "");
    const nova = { peso: 700, cor: DOURADO_CLARO, largura: 255 };
    fonte(ctx, 26, 700);
    if (ctx.measureText(curto).width <= 255) return escrever(ctx, curto, x + 24, v.quadros + (d.principal ? 73 : 77), { ...nova, tamanho: 30, minimo: 26 });
    // Faixa entre duas posições: não cabe numa linha.
    fonte(ctx, 22, 700);
    quebrar(ctx, curto, 255).forEach((linha, n) => escrever(ctx, linha, x + 24, v.quadros + (d.principal ? 60 : 65) + n * (d.principal ? 23 : 24), { ...nova, tamanho: 22, minimo: 16 }));
  });

  if (d.principal) destaque(ctx, d.principal);

  // Quatro blocos em grade 2 × 2.
  bloco(ctx, "Onde eu fico", 72, v.cima, 392, v.altura);
  regua(ctx, v.cima + 82, "Economia", ["mais Estado", "mais mercado"], d.ponto.x, true);
  regua(ctx, v.cima + 226, "Costumes", ["mais liberdade", "mais tradição"], d.ponto.y);
  regua(ctx, v.cima + 346, "Regras", ["mais autonomia", "mais controle"], d.regra ?? 0);

  bloco(ctx, "Para que lado eu pendo", 486, v.cima, 522, v.altura);
  ORDEM.forEach((id, i) => linhaDoEixo(ctx, d.temas.find((t) => t.id === id), v.cima + 65 + i * 47));

  const larguraDasFiguras = politicos.length ? 392 : 936;
  bloco(ctx, "Quem pensava parecido", 72, v.baixo, larguraDasFiguras, 379);
  d.figuras.forEach((f, i) => linhaDePessoa(ctx, fotos[i], f.nome, `${oficio(f.quem)}, ${f.epoca}`, { x: 96, y: v.baixo + 66 + i * 100, largura: larguraDasFiguras - 48, altura: 90 }));

  if (politicos.length) {
    bloco(ctx, "Políticos mais perto", 486, v.baixo, 522, 379);
    politicos.forEach((q, i) => linhaDePessoa(ctx, fotos[d.figuras.length + i], q.nome, q.quem.charAt(0).toUpperCase() + q.quem.slice(1), { x: 510, y: v.baixo + 66 + i * 90, largura: 474, altura: 80 }));
    escrever(ctx, "Posição estimada pelo site, pelo que é público.", 510, v.baixo + 351, { tamanho: 16, cor: CINZA, largura: 474 });
  }

  // Rodapé: anel de precisão (só para os tamanhos medidos), respostas e endereço.
  const precisao = PRECISAO_PENSA[d.total];
  let x = 72;
  if (precisao) {
    disco(ctx, 94, 1822, 22, "#DCD2BD");
    ctx.fillStyle = DOURADO;
    ctx.beginPath();
    ctx.moveTo(94, 1822);
    ctx.arc(94, 1822, 22, -Math.PI / 2, -Math.PI / 2 + (precisao / 100) * Math.PI * 2);
    ctx.fill();
    disco(ctx, 94, 1822, 15, FUNDO);
    x = 130;
  }
  const partes = precisao ? [["Precisão de ", CINZA], [`${precisao}%`, PRETO], [`, ${d.total} respostas`, CINZA]] : [[`${d.total} respostas`, CINZA]];
  for (const [texto, cor] of partes) {
    escrever(ctx, texto, x, 1831, { tamanho: 25, peso: 600, cor, largura: 380 });
    x += ctx.measureText(texto).width;
  }
  escrever(ctx, `${ENDERECO}/pensa`, L - 72, 1831, { tamanho: 28, peso: 600, cor: PRETO, alinhar: "right", largura: L - 72 - x - 24 });
  if (d.principal) escrever(ctx, "Proximidade estimada pelo site. Não é rótulo nem apoio a ninguém.", 72, 1886, { tamanho: 20, cor: CINZA, largura: L - 144 });
  return canvas;
}

/** {primeiro: {dep, iguais, comuns, pct}, proximos: [m], partidos: [{sigla, pct}]} */
export async function cartaoVotaria(d) {
  const c = AREIA;
  const { canvas, ctx } = await tela(c.fundo);
  escrever(ctx, "República Transparente", 60, 78, { tamanho: 30, peso: 700, cor: c.tinta });
  escrever(ctx, "Votações reais da Câmara", L - 60, 78, { tamanho: 26, cor: c.suave, alinhar: "right", largura: 420 });
  escrever(ctx, "Com quem eu votaria", 60, 168, { tamanho: 68, peso: 700, cor: c.tinta });
  const fotos = await Promise.all([d.primeiro, ...d.proximos].map((m) => fotoDe(m.dep)));
  // Sem foto, um círculo com as iniciais, e não um quadro do tamanho do retrato.
  if (fotos[0]) retrato(ctx, fotos[0], d.primeiro.dep.nome, 390, 200, 300, 375, c, false);
  else retrato(ctx, null, d.primeiro.dep.nome, 450, 300, 180, 180, c, true);
  escrever(ctx, d.primeiro.dep.nome, L / 2, 644, { tamanho: 60, peso: 700, minimo: 36, cor: c.tinta, alinhar: "center", largura: 960 });
  escrever(ctx, `${d.primeiro.dep.siglaPartido}, ${d.primeiro.dep.siglaUf}`, L / 2, 686, { tamanho: 28, cor: c.suave, alinhar: "center" });
  escrever(ctx, `Igual em ${d.primeiro.iguais} de ${d.primeiro.comuns} votações, ${Math.round(d.primeiro.pct)}%`, L / 2, 734, { tamanho: 34, peso: 600, cor: c.tinta, alinhar: "center" });
  d.proximos.forEach((m, i) => {
    const y = 766 + i * 84;
    retrato(ctx, fotos[i + 1], m.dep.nome, 60, y, 70, 70, c, true);
    escrever(ctx, m.dep.nome, 150, y + 30, { tamanho: 30, peso: 600, cor: c.tinta, largura: 730 });
    escrever(ctx, `${m.dep.siglaPartido}, ${m.dep.siglaUf}, ${m.iguais} de ${m.comuns}`, 150, y + 62, { tamanho: 22, cor: c.suave, largura: 730 });
    escrever(ctx, `${Math.round(m.pct)}%`, L - 60, y + 46, { tamanho: 38, peso: 700, cor: c.tinta, alinhar: "right", largura: 120 });
  });
  if (d.partidos.length) escrever(ctx, "Partidos mais próximos", 60, 1064, { tamanho: 28, peso: 700, cor: c.tinta });
  d.partidos.forEach((p, i) => {
    const y = 1116 + i * 56;
    escrever(ctx, p.sigla, 60, y, { tamanho: 28, peso: 600, cor: c.tinta, largura: 220 });
    barra(ctx, 300, y - 18, 600, p.pct / 100, c, 18);
    escrever(ctx, `${Math.round(p.pct)}%`, L - 60, y, { tamanho: 28, cor: c.tinta, alinhar: "right", largura: 100 });
  });
  escrever(ctx, `Descubra o seu: ${ENDERECO}/afinidade`, L / 2, 1316, { tamanho: 28, peso: 600, cor: c.tinta, alinhar: "center" });
  return canvas;
}

/** Prévia da imagem e os botões de compartilhar, baixar e copiar o link. */
export function blocoDoCartao({ desenhar, arquivo, titulo, texto, url, alt }) {
  const aviso = h("p", { class: "cartao-aviso", "aria-live": "polite" });
  const previa = h("img", { class: "cartao-imagem", alt });
  previa.hidden = true;
  const campo = h("input", { class: "cartao-link", "aria-label": "Link do resultado", readonly: true });
  campo.value = url;
  campo.hidden = true;
  let pronto = null;

  const feito = desenhar()
    .then((canvas) => new Promise((ok) => canvas.toBlob((b) => ok(b && Object.assign(b, { largura: canvas.width, altura: canvas.height })), "image/png")))
    .then((blob) => {
      if (!blob) throw new Error("sem imagem");
      pronto = new File([blob], arquivo, { type: "image/png" });
      previa.width = blob.largura;
      previa.height = blob.altura;
      previa.src = URL.createObjectURL(blob);
      previa.hidden = false;
    })
    .catch(() => { aviso.textContent = "Não foi possível montar a imagem. O link continua valendo."; });

  function baixar() {
    const a = h("a", { href: previa.src, download: arquivo });
    document.body.append(a);
    a.click();
    a.remove();
  }
  async function copiar() {
    try {
      await navigator.clipboard.writeText(url);
      aviso.textContent = "Link copiado";
    } catch {
      aviso.textContent = "Copie o link";
      campo.hidden = false;
      campo.focus();
      campo.select();
    }
  }
  async function compartilhar() {
    aviso.textContent = "";
    await feito;
    const dados = pronto && navigator.canShare?.({ files: [pronto] }) ? { files: [pronto], title: titulo, text: `${texto} ${url}` } : { title: titulo, text: texto, url };
    if (!navigator.share) return copiar();
    try {
      await navigator.share(dados);
    } catch (e) {
      if (e.name !== "AbortError") await copiar();
    }
  }

  return h(
    "div",
    { class: "cartao-bloco" },
    previa,
    h(
      "div",
      { class: "cartao-botoes" },
      h("button", { type: "button", class: "btn-dark", onclick: compartilhar }, "Compartilhar"),
      h("button", { type: "button", class: "btn-outline", onclick: () => feito.then(() => pronto && baixar()) }, "Baixar imagem"),
      h("button", { type: "button", class: "btn-outline", onclick: copiar }, "Copiar link")
    ),
    aviso,
    campo,
    h("p", { class: "nota-pequena" }, "O link leva só o resultado, não as suas respostas.")
  );
}
