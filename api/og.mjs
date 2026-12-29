// Imagem da prévia (1200×630) de cada tela: /api/og?l=/politicos?cargo=presidente. Areia e dourado do site.
import { readFile } from "node:fs/promises";
import { ImageResponse } from "@vercel/og";
import sharp from "sharp";
import { letrasDe } from "../web/eleitos-regras.js";
import { TRACOS } from "../web/icones.js";
import { SITE, telaDe } from "./_telas.mjs";
import { controleDe } from "./previa.mjs";

const TINTA = "#141414", APOIO = "#3d3d3a", DOURADO = "#a87a26", AREIA = "#efe6d6", CARTAO = "#e2d5bd", SIM = "#1d5c8c", NAO = "#c24e14";
const caixa = (style, children) => ({ type: "div", props: { style: { display: "flex", ...style }, children } });
const texto = (fontSize, t, extra = {}) => caixa({ fontSize, lineHeight: 1.2, ...extra }, String(t));
const coluna = (style, filhos) => caixa({ flexDirection: "column", ...style }, filhos.filter(Boolean));

const fontes = Promise.all([500, 700].map(async (weight) => ({
  name: "Schibsted Grotesk", weight, style: "normal",
  data: await readFile(new URL(`../node_modules/@fontsource/schibsted-grotesk/files/schibsted-grotesk-latin-${weight}-normal.woff`, import.meta.url)),
})));

/** A primeira foto que abrir, já no tamanho e no formato que a biblioteca aceita. */
async function foto(p, origem, w, h) {
  for (const endereco of p.fotos) {
    try {
      const r = await fetch(new URL(endereco, `${origem}/`), { signal: AbortSignal.timeout(3500) });
      if (!r.ok) continue;
      const jpg = await sharp(Buffer.from(await r.arrayBuffer())).resize(w, h, { fit: "cover", position: "top" }).flatten({ background: CARTAO }).jpeg({ quality: 88 }).toBuffer();
      return `data:image/jpeg;base64,${jpg.toString("base64")}`;
    } catch { /* tenta a próxima */ }
  }
  return null;
}
const tamanhoDe = (t, ...faixas) => faixas.find(([max]) => t.length <= max)?.[1] ?? faixas.at(-1)[1];
/** Na imagem o número é curto, para se ler no celular: "54,5 milhões". O valor inteiro vai no texto da prévia. */
function curto(v) {
  const [, rs = "", digitos] = /^(R\$\s*)?([\d.]+)$/.exec(v) || [];
  const n = Number((digitos || "").replaceAll(".", ""));
  if (n < 1e6 || !n) return v;
  const [divisor, um, varios] = n < 999.95e6 ? [1e6, "milhão", "milhões"] : [1e9, "bilhão", "bilhões"];
  const x = (n / divisor).toLocaleString("pt-BR", { maximumFractionDigits: 1 });
  return `${rs}${x} ${parseFloat(x) < 2 ? um : varios}`;
}
const logo = `data:image/svg+xml;base64,${(await readFile(new URL("../web/logo.svg", import.meta.url))).toString("base64")}`;
const marca = (extra = {}) => caixa({ alignItems: "center", ...extra }, [
  { type: "img", props: { src: logo, width: 37, height: 58, style: { marginRight: 16 } } },
  texto(30, SITE, { fontWeight: 700 }),
]);
const barra = (v, largura) => (/^[\d,]+%$/.test(v) ? caixa({ width: largura, height: 14, borderRadius: 7, background: "#fff", marginTop: 12 }, [
  caixa({ width: Math.round((largura * Math.min(parseFloat(v.replace(",", ".")), 100)) / 100), height: 14, borderRadius: 7, background: DOURADO }, []),
]) : null);

/** Foto que vai até a borda, com o nome por cima quando houver. */
async function fotoCheia(p, origem, w, h, nome = [], letra = 26) {
  const src = await foto(p, origem, w, h);
  return caixa({ position: "relative", width: w, height: h, flexShrink: 0, background: CARTAO, overflow: "hidden" }, [
    src ? { type: "img", props: { src, width: w, height: h, style: { position: "absolute", top: 0, left: 0 } } }
      : caixa({ width: w, height: h, alignItems: "center", justifyContent: "center", fontSize: w / 3, fontWeight: 700, color: APOIO }, letrasDe(p.nome)),
    nome.length > 0 && coluna({ position: "absolute", left: 0, bottom: 0, width: w, boxSizing: "border-box", padding: "90px 16px 18px", color: "#fff", backgroundImage: "linear-gradient(to bottom, rgba(20,20,20,0), rgba(20,20,20,0.82) 58%)" },
      nome.filter(Boolean).map((t, k) => texto(k ? 25 : letra, t, { fontWeight: k ? 500 : 700, lineHeight: 1.12, marginTop: k ? 4 : 0 }))),
  ].filter(Boolean));
}

/** Plenário em pontos, como no início do site. */
function plenario() {
  const pontos = [];
  for (let fila = 0; fila < 5; fila++) {
    const raio = 68 + fila * 26;
    const quantos = 8 + fila * 3;
    for (let i = 0; i < quantos; i++) {
      const a = Math.PI * (i / (quantos - 1));
      pontos.push({ type: "circle", props: { cx: 182 - raio * Math.cos(a), cy: 182 - raio * Math.sin(a), r: 9, fill: (i * 7 + fila * 5) % 3 ? "#fff" : TINTA } });
    }
  }
  return { type: "svg", props: { width: 380, height: 203, viewBox: "0 0 364 194", children: pontos } };
}
function desenhoDe(nome) {
  if (nome === "votos") return caixa({ gap: 34 }, [caixa({ width: 150, height: 150, borderRadius: 75, background: "#fff" }, []), caixa({ width: 150, height: 150, borderRadius: 20, background: TINTA }, [])]);
  if (nome === "barras") return caixa({ gap: 22, alignItems: "flex-end", height: 260 }, [110, 180, 140, 250].map((height, k) => caixa({ width: 58, height, borderRadius: 8, background: k === 3 ? TINTA : "#fff" }, [])));
  if (!TRACOS[nome]) return plenario();
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="300" height="300" viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">${TRACOS[nome]}</svg>`;
  return { type: "img", props: { src: `data:image/svg+xml;base64,${Buffer.from(svg).toString("base64")}`, width: 300, height: 300 } };
}

const LADO = 460; // largura da foto ou do desenho
const quadro = (topo, meio, lado) => caixa({ width: 1200, height: 630 }, [
  coluna({ width: 1200 - LADO, height: 630, boxSizing: "border-box", justifyContent: "space-between", padding: "46px 40px 42px 56px" }, [
    texto(30, topo, { color: APOIO }), meio, marca(),
  ]),
  lado,
]);

/** Dois nomes; se não couberem embaixo da barra, o primeiro vira inicial: "F. Henrique". */
const nomeCurto = (nome, w) => {
  const [a, b] = nome.split(" ");
  return !b ? a : `${a} ${b}`.length * 11.5 <= w ? `${a} ${b}` : `${a[0]}. ${b}`;
};
const CARTOES = {
  /** Só a logo e o nome do site, em duas linhas. */
  marca() {
    const linha = (t) => texto(112, t, { fontWeight: 700, letterSpacing: -4, lineHeight: 1.05 });
    return caixa({ width: 1200, height: 630, alignItems: "center", justifyContent: "center" }, [
      { type: "img", props: { src: logo, width: 172, height: 270, style: { marginRight: 64 } } },
      coluna({}, SITE.split(" ").map(linha)),
    ]);
  },
  async pessoa(i, origem) {
    const [principal, ...outros] = i.numeros;
    const util = 1200 - LADO - 96;
    return quadro(i.topo, coluna({}, [
      texto(tamanhoDe(i.nome, [9, 112], [13, 88], [20, 76], [28, 64], [99, 50]), i.nome, { fontWeight: 700, lineHeight: 1.04 }),
      texto(32, i.linha, { color: APOIO, marginTop: 12 }),
      i.aviso && caixa({ marginTop: 14 }, [texto(26, i.aviso, { background: TINTA, color: "#fff", borderRadius: 999, padding: "6px 20px" })]),
      principal && coluna({ marginTop: i.aviso ? 20 : 28 }, [
        caixa(curto(principal[1]).length > 12 && principal[0].length > 8 ? { flexDirection: "column" } : { alignItems: "baseline", gap: 16 }, [
          texto(68, curto(principal[1]), { fontWeight: 700, lineHeight: 1.05, flexShrink: 0 }),
          texto(28, principal[0] === "votos" && curto(principal[1]) !== principal[1] ? "de votos" : principal[0]),
        ]),
        barra(principal[1], util),
      ]),
      outros.length > 0 && caixa({ marginTop: 22, gap: 28 }, outros.map(([rot, v]) => coluna({ width: (util - 28) / 2 }, [texto(42, curto(v), { fontWeight: 700 }), texto(25, rot, { color: APOIO, marginTop: 2 })]))),
    ]), await fotoCheia(i.foto, origem, LADO, 630));
  },
  async lista(i, origem, titulo) {
    const g = i.gente;
    if (!g.length) return CARTOES.texto({ ...i, titulo });
    const vao = 6;
    const w = Math.floor((1200 - vao * (Math.max(g.length, 3) - 1)) / Math.max(g.length, 3));
    const h = i.titulo ? 420 : 400;
    const t = i.titulo || titulo;
    const nome = (p) => (p.nome.length > 24 ? `${p.nome.slice(0, 22).trimEnd()}...` : p.nome);
    return coluna({ width: 1200, height: 630, justifyContent: "space-between" }, [
      coluna({ padding: "40px 56px 0" }, [
        caixa({ justifyContent: "space-between" }, [texto(30, i.topo, { color: APOIO }), marca()]),
        texto(tamanhoDe(t, [22, 92], [28, 76], [32, 68], [38, 62], [99, 52]), t, { fontWeight: 700, lineHeight: 1.06, marginTop: 20 }),
      ]),
      caixa({ gap: vao }, await Promise.all(g.map((p) => fotoCheia(p, origem, w, h, [nome(p)], g.length > 4 ? 26 : 32)))),
    ]);
  },
  async comparar(i, origem) {
    const w = i.aviso ? 300 : 350; // com os números do mandato, o centro precisa de mais espaço
    const meio = 1200 - 2 * w - 64;
    const [a, b] = await Promise.all(i.lados.map((l) => fotoCheia(l.foto, origem, w, 630, [l.nome, l.linha, !i.mesmo && l.quando.replace(i.aviso ? "Mandato de " : "", "")], l.nome.length > 18 ? 34 : 42)));
    const linhas = i.lados[0].numeros.map(([rot, v, nota], k) => {
      const [rot2, v2, nota2] = i.lados[1].numeros[k];
      const longo = Math.max(curto(v).length, curto(v2).length);
      const valor = (x) => texto(longo > 12 ? 29 : longo > 7 ? 34 : 54, curto(x), { fontWeight: 700 });
      if (i.aviso) {
        const aperta = nota && nota2 && (v + v2 + nota + nota2).length > 26;
        const lado = (x, n) => caixa({ alignItems: "baseline", gap: 10 }, [texto(aperta ? 40 : 48, x, { fontWeight: 700, lineHeight: 1.2 }), n && texto(aperta ? 23 : 26, n, { color: APOIO })].filter(Boolean));
        return coluna({ width: meio, borderTop: `3px solid ${DOURADO}`, paddingTop: 8 }, [
          texto(25, rot, { justifyContent: "center" }), caixa({ justifyContent: "space-between" }, [lado(v, nota), lado(v2, nota2)]),
        ]);
      }
      return coluna({ width: meio, borderTop: `3px solid ${DOURADO}`, paddingTop: 12 }, [
        caixa({ justifyContent: "space-between" }, [valor(v), valor(v2)]),
        texto(25, rot.length >= rot2.length ? rot : rot2, { color: APOIO, justifyContent: "center", textAlign: "center" }),
      ]);
    });
    return caixa({ width: 1200, height: 630 }, [a, coluna({ width: 1200 - 2 * w, height: 630, boxSizing: "border-box", padding: i.aviso ? "24px 32px" : "42px 32px", justifyContent: "space-between", alignItems: "center" }, [
      texto(28, i.topo, { color: APOIO, textAlign: "center", justifyContent: "center" }), coluna({ gap: i.aviso ? 14 : 26 }, linhas.length ? linhas : [texto(54, "Lado a lado", { fontWeight: 700 })]),
      i.aviso && texto(21, i.aviso, { color: APOIO, textAlign: "center", justifyContent: "center" }), marca(),
    ]), b]);
  },
  /** Um mandato ao lado do outro, na ordem do tempo: a barra desce quando o número é negativo. */
  async barras(i, origem) {
    const n = i.barras.length;
    const vao = 14;
    const w = Math.min(200, Math.floor((1088 - vao * (n - 1)) / n));
    const alto = Math.max(0, ...i.barras.map((b) => b.v)), baixo = Math.max(0, ...i.barras.map((b) => -b.v));
    const letra = 32; // altura reservada para o valor, fora da barra
    const area = 250;
    const util = area - 2 - (alto ? letra : 0) - (baixo ? letra : 0);
    const px = (v) => Math.max(4, Math.round((util * Math.abs(v)) / (alto + baixo || 1)));
    const cima = alto ? px(alto) + letra : 0;
    const colunas = await Promise.all(i.barras.map(async (b) => {
      const src = await foto(b.foto, origem, 120, 120);
      const valor = texto(27, b.valor, { fontWeight: 700, height: letra, alignItems: "center" });
      const barra = caixa({ width: w - 18, height: px(b.v), background: DOURADO, borderRadius: b.v < 0 ? "0 0 6px 6px" : "6px 6px 0 0" }, []);
      return coluna({ width: w, alignItems: "center" }, [
        coluna({ height: area, width: w, alignItems: "center" }, [
          coluna({ height: cima, flexShrink: 0, justifyContent: "flex-end", alignItems: "center" }, b.v >= 0 ? [valor, barra] : []),
          caixa({ width: w + vao, height: 2, flexShrink: 0, background: APOIO }, []),
          coluna({ alignItems: "center" }, b.v < 0 ? [barra, valor] : []),
        ]),
        src ? { type: "img", props: { src, width: 60, height: 60, style: { borderRadius: 30, marginTop: 10 } } }
          : caixa({ width: 60, height: 60, borderRadius: 30, marginTop: 10, background: CARTAO, alignItems: "center", justifyContent: "center", fontSize: 24, fontWeight: 700, color: APOIO }, letrasDe(b.nome)),
        texto(20, nomeCurto(b.nome, w), { fontWeight: 700, marginTop: 6, textAlign: "center", justifyContent: "center", whiteSpace: "nowrap" }),
        texto(19, b.quando, { color: APOIO }),
      ]);
    }));
    return coluna({ width: 1200, height: 630, boxSizing: "border-box", padding: "36px 56px 30px", justifyContent: "space-between" }, [
      caixa({ justifyContent: "space-between", alignItems: "center" }, [texto(28, i.topo, { color: APOIO }), marca()]),
      coluna({}, [
        texto(tamanhoDe(i.titulo, [34, 56], [40, 48], [46, 43], [99, 38]), i.titulo, { fontWeight: 700, lineHeight: 1.08 }),
        texto(i.linha.length > 88 ? 23 : 26, i.linha, { color: APOIO, marginTop: 8 }),
      ]),
      caixa({ gap: vao, justifyContent: "center" }, colunas),
      i.aviso && texto(20, i.aviso, { color: APOIO, justifyContent: "center" }),
    ]);
  },
  /** Quem está nas pontas da lista, com o número em cima da foto. */
  async pontas(i, origem) {
    const total = i.grupos.reduce((s, [, g]) => s + g.length, 0);
    const vao = 6;
    const w = Math.floor((1200 - vao * (total - 1)) / total);
    const comRotulo = i.grupos.some(([r]) => r);
    const h = comRotulo ? 330 : 380;
    const grupos = await Promise.all(i.grupos.map(async ([rotulo, g]) => coluna({}, [
      rotulo && texto(27, rotulo, { fontWeight: 700, padding: "0 0 10px 16px" }),
      caixa({ gap: vao }, await Promise.all(g.map((p) => fotoCheia(p.foto, origem, w, h, [p.valor, p.nome.length > 26 ? `${p.nome.slice(0, 24).trimEnd()}...` : p.nome, p.linha], p.valor.length > 13 ? 34 : 44)))),
    ])));
    return coluna({ width: 1200, height: 630, justifyContent: "space-between" }, [
      coluna({ padding: "32px 56px 0" }, [
        caixa({ justifyContent: "space-between", alignItems: "center" }, [texto(i.topo.length > 44 ? 23 : 28, i.topo, { color: APOIO }), marca()]),
        texto(tamanhoDe(i.titulo, [30, 68], [36, 60], [44, 52], [52, 46], [99, 38]), i.titulo, { fontWeight: 700, lineHeight: 1.06, marginTop: 8 }),
        texto(i.linha.length > 88 ? 22 : 26, i.linha, { color: APOIO, marginTop: 6 }),
      ]),
      caixa({ gap: vao }, grupos),
    ]);
  },
  texto(i) {
    const t = i.titulo;
    if (i.placar) {
      const total = i.placar.sim + i.placar.nao;
      const parte = (rot, v, cor, redondo) => coluna({}, [
        caixa({ alignItems: "center", gap: 16 }, [caixa({ width: 34, height: 34, borderRadius: redondo ? 17 : 5, background: cor }, []), texto(74, v, { fontWeight: 700, lineHeight: 1 }), texto(38, rot, {})]),
      ]);
      return coluna({ width: 1200, height: 630, boxSizing: "border-box", padding: "44px 56px 42px", justifyContent: "space-between" }, [
        caixa({ justifyContent: "space-between" }, [texto(30, i.topo, { color: APOIO }), marca()]),
        texto(tamanhoDe(t, [50, 78], [80, 66], [999, 54]), t, { fontWeight: 700, lineHeight: 1.1 }),
        coluna({}, [
          texto(30, i.placar.frase, { color: APOIO }),
          caixa({ justifyContent: "space-between", marginTop: 16 }, [parte("Sim", i.placar.sim, SIM, true), parte("Não", i.placar.nao, NAO, false)]),
          caixa({ height: 22, marginTop: 18, gap: 6 }, [caixa({ width: Math.round((1082 * i.placar.sim) / total), height: 22, background: SIM, borderRadius: 11 }, []), caixa({ flex: 1, height: 22, background: NAO, borderRadius: 4 }, [])]),
        ]),
      ]);
    }
    return quadro(i.topo, coluna({}, [
      texto(tamanhoDe(t, [32, 88], [55, 74], [85, 58], [999, 48]), t, { fontWeight: 700, lineHeight: 1.08 }),
      i.linha && texto(32, i.linha, { color: APOIO, marginTop: 22 }),
    ]), caixa({ width: LADO, height: 630, background: DOURADO, alignItems: "center", justifyContent: "center" }, [desenhoDe(i.desenho)]));
  },
};

export async function GET(request) {
  const url = new URL(request.url);
  const id = url.searchParams.get("id"); // links de proposta enviados antes de existir ?l=
  const pedido = url.searchParams.get("l") || (/^\d+$/.test(id || "") ? `/proposta/${id}` : "/");
  const { imagem: i, titulo, ok } = await telaDe(pedido.startsWith("/") && !pedido.startsWith("//") ? pedido : "/", url.origin);
  const desenho = new ImageResponse(
    caixa({ width: 1200, height: 630, background: AREIA, color: TINTA, fontFamily: "Schibsted Grotesk", fontWeight: 500 }, [await CARTOES[i.tipo](i, url.origin, titulo)]),
    { width: 1200, height: 630, fonts: await fontes }
  );
  // JPEG: com fotos, o PNG passa do tamanho que o WhatsApp aceita.
  const jpg = await sharp(Buffer.from(await desenho.arrayBuffer())).jpeg({ quality: 86, mozjpeg: true }).toBuffer();
  return new Response(jpg, { headers: { "Content-Type": "image/jpeg", "Cache-Control": controleDe(pedido, ok) } });
}
