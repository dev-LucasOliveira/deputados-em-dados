// Imagem da prévia (1200×630) de cada tela: /api/og?l=/politicos?cargo=presidente. Areia e dourado do site.
import { readFile } from "node:fs/promises";
import { ImageResponse } from "@vercel/og";
import sharp from "sharp";
import { letrasDe } from "../web/eleitos-regras.js";
import { SITE, telaDe } from "./_telas.mjs";
import { cache } from "./previa.mjs";

const TINTA = "#141414", APOIO = "#3d3d3a", DOURADO = "#a87a26", AREIA = "#efe6d6", CARTAO = "#e2d5bd";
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
async function retrato(p, origem, w, h) {
  const src = await foto(p, origem, w, h);
  const borda = { width: w, height: h, borderRadius: 20, flexShrink: 0 };
  return src ? { type: "img", props: { src, width: w, height: h, style: { ...borda, objectFit: "cover" } } }
    : caixa({ ...borda, background: CARTAO, alignItems: "center", justifyContent: "center", fontSize: w / 3, fontWeight: 700, color: APOIO }, letrasDe(p.nome));
}

const tamanhoDe = (t, ...faixas) => faixas.find(([max]) => t.length <= max)?.[1] ?? faixas.at(-1)[1];
/** Largura de cada número conforme o tamanho dele, para um valor longo não encostar no vizinho. */
function larguras(numeros, total) {
  const pesos = numeros.map(([, v]) => Math.max(v.length, 8));
  const soma = pesos.reduce((a, b) => a + b, 0);
  return pesos.map((p) => Math.floor((total * p) / soma));
}
const numero = ([rot, v], largura, grande) => coluna({ width: largura }, [texto(grande, v, { fontWeight: 700 }), texto(25, rot, { color: APOIO, marginTop: 4 })]);

/** Plenário em pontos, como no início do site. */
function plenario() {
  const pontos = [];
  for (let fila = 0; fila < 5; fila++) {
    const raio = 68 + fila * 26;
    const quantos = 8 + fila * 3;
    for (let i = 0; i < quantos; i++) {
      const a = Math.PI * (i / (quantos - 1));
      pontos.push({ type: "circle", props: { cx: 182 - raio * Math.cos(a), cy: 182 - raio * Math.sin(a), r: 9, fill: (i * 7 + fila * 5) % 3 ? DOURADO : TINTA } });
    }
  }
  return { type: "svg", props: { width: 364, height: 194, viewBox: "0 0 364 194", style: { flexShrink: 0 }, children: pontos } };
}

const MIOLO = {
  async pessoa(i, origem) {
    const n = i.numeros.length;
    const largo = i.numeros.some(([, v]) => v.length > 9);
    return caixa({ gap: 52, alignItems: "center" }, [
      await retrato(i.foto, origem, 290, 370),
      coluna({ flex: 1 }, [
        texto(tamanhoDe(i.nome, [16, 74], [24, 62], [99, 50]), i.nome, { fontWeight: 700, lineHeight: 1.08 }),
        texto(31, i.linha, { color: APOIO, marginTop: 14 }),
        i.aviso && caixa({ marginTop: 16 }, [texto(25, i.aviso, { background: TINTA, color: "#fff", borderRadius: 999, padding: "7px 20px" })]),
        n > 0 && caixa({ marginTop: 34, gap: 26 }, i.numeros.map((x, k) => numero(x, larguras(i.numeros, 730 - 26 * (n - 1))[k], largo ? 38 : 54))),
      ]),
    ]);
  },
  async lista(i, origem, titulo) {
    const g = i.gente;
    const w = g.length > 4 ? 160 : 210;
    const rostos = await Promise.all(g.map((p) => retrato(p, origem, w, Math.round(w * 1.2))));
    return coluna({}, [
      texto(tamanhoDe(titulo, [24, 76], [40, 62], [99, 50]), titulo, { fontWeight: 700, lineHeight: 1.08 }),
      g.length > 0 && caixa({ marginTop: 36, gap: 19 }, g.map((p, k) => coluna({ width: w }, [
        rostos[k],
        texto(22, p.nome.length > 24 ? `${p.nome.slice(0, 22).trimEnd()}...` : p.nome, { marginTop: 10, lineHeight: 1.15, maxHeight: 52, overflow: "hidden" }),
      ]))),
    ]);
  },
  async comparar(i, origem) {
    const lado = async (l) => caixa({ width: 510, gap: 26, alignItems: "center" }, [
      await retrato(l.foto, origem, 200, 260),
      coluna({ flex: 1 }, [
        texto(tamanhoDe(l.nome, [16, 42], [99, 34]), l.nome, { fontWeight: 700, lineHeight: 1.1 }),
        texto(25, l.linha, { color: APOIO, marginTop: 8 }),
        !i.mesmo && texto(23, l.quando, { color: APOIO, marginTop: 4 }),
        ...l.numeros.map(([rot, v]) => coluna({ marginTop: 14 }, [texto(v.length > 12 ? 30 : 36, v, { fontWeight: 700 }), texto(21, rot, { color: APOIO })])),
      ]),
    ]);
    return caixa({ justifyContent: "space-between" }, await Promise.all(i.lados.map(lado)));
  },
  texto: (i) => caixa({ alignItems: "center", gap: 40 }, [
    coluna({ flex: 1 }, [
      texto(tamanhoDe(i.titulo, [45, 76], [80, 62], [999, 50]), i.titulo, { fontWeight: 700, lineHeight: 1.12 }),
      i.linha && texto(32, i.linha, { color: APOIO, marginTop: 24 }),
    ]),
    i.titulo.length <= 60 && plenario(), // título longo de proposta usa a largura toda
  ].filter(Boolean)),
};

export async function GET(request) {
  const url = new URL(request.url);
  const id = url.searchParams.get("id"); // links de proposta enviados antes de existir ?l=
  const pedido = url.searchParams.get("l") || (/^\d+$/.test(id || "") ? `/proposta/${id}` : "/");
  const { imagem: i, titulo, ok } = await telaDe(pedido.startsWith("/") && !pedido.startsWith("//") ? pedido : "/", url.origin);
  const desenho = new ImageResponse(
    coluna({ width: 1200, height: 630, boxSizing: "border-box", justifyContent: "space-between", padding: "48px 64px 40px", background: AREIA, color: TINTA, fontFamily: "Schibsted Grotesk", fontWeight: 500 }, [
      texto(30, i.topo, { color: APOIO }),
      await MIOLO[i.tipo](i, url.origin, titulo),
      caixa({ justifyContent: "space-between", alignItems: "center", borderTop: `3px solid ${DOURADO}`, paddingTop: 22 }, [
        texto(32, SITE, { fontWeight: 700 }), texto(26, "Dados oficiais, sem opinião", { color: APOIO }),
      ]),
    ]),
    { width: 1200, height: 630, fonts: await fontes }
  );
  // JPEG: com fotos, o PNG passa do tamanho que o WhatsApp aceita.
  const jpg = await sharp(Buffer.from(await desenho.arrayBuffer())).jpeg({ quality: 86, mozjpeg: true }).toBuffer();
  return new Response(jpg, { headers: { "Content-Type": "image/jpeg", "Cache-Control": cache(ok) } });
}
