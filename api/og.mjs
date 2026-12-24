// Imagem da prévia (1200×630) com o código e o título da proposta.
import { ImageResponse } from "@vercel/og";
import { cache, carregar } from "./_proposta.mjs";

const div = (style, children) => ({ type: "div", props: { style: { display: "flex", ...style }, children } });

export async function GET(request) {
  const { codigo, titulo } = await carregar(request);
  const texto = titulo || "O que está sendo votado na Câmara";
  const imagem = new ImageResponse(
    div(
      { width: "100%", height: "100%", flexDirection: "column", justifyContent: "space-between", padding: 72, background: "#efe6d6", color: "#141414" },
      [
        div({ fontSize: 34, color: "#3d3d3a" }, codigo ? `${codigo}, Câmara dos Deputados` : "Câmara dos Deputados"),
        div({ fontSize: texto.length > 100 ? 54 : 66, lineHeight: 1.2 }, texto),
        div({ fontSize: 34, borderTop: "3px solid #a87a26", paddingTop: 28 }, "Quadro Político"),
      ]
    ),
    { width: 1200, height: 630 }
  );
  // Espera a imagem ficar pronta e responde com cabeçalhos próprios: os da
  // biblioteca mandam guardar por 1 ano, até a imagem genérica.
  return new Response(await imagem.arrayBuffer(), {
    headers: { "Content-Type": "image/png", "Cache-Control": cache(!!codigo) },
  });
}
