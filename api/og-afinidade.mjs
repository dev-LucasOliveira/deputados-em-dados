// Imagem da prévia (1200×630) do resultado do teste de afinidade: /api/og-afinidade?r={codigo}.
import { readFile } from "node:fs/promises";
import { ImageResponse } from "@vercel/og";
import { carregar } from "./_afinidade.mjs";
import { SITE } from "./_telas.mjs";
import { cache } from "./previa.mjs";

const div = (style, children) => ({ type: "div", props: { style: { display: "flex", ...style }, children } });

const fontes = Promise.all([500, 700].map(async (weight) => ({
  name: "Schibsted Grotesk", weight, style: "normal",
  data: await readFile(new URL(`../node_modules/@fontsource/schibsted-grotesk/files/schibsted-grotesk-latin-${weight}-normal.woff`, import.meta.url)),
})));
const logo = `data:image/svg+xml;base64,${(await readFile(new URL("../web/logo.svg", import.meta.url))).toString("base64")}`;

export async function GET(request) {
  const { nomes } = await carregar(request);
  const meio = nomes.length
    ? div(
        { flexDirection: "column", gap: 16 },
        nomes.map(({ nome, pct }, i) =>
          div({ justifyContent: "space-between", alignItems: "baseline", fontSize: i ? 42 : 68, fontWeight: i ? 500 : 700 }, [
            div({}, nome),
            div({}, `${pct}%`),
          ])
        )
      )
    : div({ fontSize: 66, fontWeight: 700, lineHeight: 1.2 }, "Quem vota mais parecido com você?");
  return new ImageResponse(
    div(
      { width: 1200, height: 630, boxSizing: "border-box", flexDirection: "column", justifyContent: "space-between", padding: 64, background: "#efe6d6", color: "#141414", fontFamily: "Schibsted Grotesk", fontWeight: 500 },
      [
        div({ fontSize: 34, color: "#3d3d3a" }, nomes.length ? "Meu resultado no teste de afinidade" : "Teste de afinidade"),
        meio,
        div({ alignItems: "center", borderTop: "3px solid #a87a26", paddingTop: 24, fontSize: 34, fontWeight: 700 }, [
          { type: "img", props: { src: logo, width: 37, height: 58, style: { marginRight: 16 } } },
          div({}, SITE),
        ]),
      ]
    ),
    { width: 1200, height: 630, fonts: await fontes, headers: { "Cache-Control": cache(nomes.length > 0) } }
  );
}
