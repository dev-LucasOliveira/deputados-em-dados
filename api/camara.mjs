// /api/camara: a Câmara pela nossa CDN. ?c=<caminho> (lista fechada) ou ?tela=pautas | ?tela=proposta&id=N.
import { frescor, ler, lerTela, normalizar } from "./_camara.mjs";

const cdn = (s) => `public, max-age=30, s-maxage=${s}, stale-while-revalidate=${s}, stale-if-error=86400`;
const responder = (status, corpo, controle) => Response.json(corpo, { status, headers: { "Cache-Control": controle } });
const recusado = () => responder(400, { erro: "Pedido fora da lista." }, "no-store");

export async function GET(request) {
  const q = new URL(request.url).searchParams;
  // Parâmetro a mais ou repetido furaria o cache da CDN.
  const nomes = [...q.keys()].sort().join();
  try {
    if (nomes === "c") {
      const caminho = normalizar(q.get("c"));
      if (!caminho) return recusado();
      const { dados, quando, velha } = await ler(caminho);
      const fresca = frescor(caminho, dados);
      return responder(200, { dados, quando, velha }, cdn(velha ? Math.min(fresca, 60) : fresca));
    }
    const tela = q.get("tela");
    if ((tela === "pautas" && nomes === "tela") || (tela === "proposta" && nomes === "id,tela" && /^[1-9]\d{0,8}$/.test(q.get("id")))) {
      const { faltou, ...corpo } = await lerTela(tela, q.get("id"));
      return responder(200, corpo, cdn(faltou || corpo.velhas.length ? 30 : 60));
    }
    return recusado();
  } catch (e) {
    console.error("camara", e.message);
    return responder(e.naoExiste ? 404 : 503, { erro: e.naoExiste ? "Não encontrado." : "A Câmara não respondeu." }, "no-store");
  }
}
