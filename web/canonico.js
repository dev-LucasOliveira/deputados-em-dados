// Endereço canônico de cada tela, o mesmo no servidor (api/pagina.mjs) e no navegador (rotas.js). Sem DOM.
import { NOME_UF } from "./formato.js";

export const DOMINIO = "https://republicatransparente.com.br";
export const CARGOS_DE_LISTA = ["presidente", "governador", "senador", "deputado", "estadual", "prefeito", "vereador"];

/** `endereco` é o caminho com a busca. `leg`: o mandato encerrado, só para quem não está no atual. */
export function canonico(endereco, { leg } = {}) {
  const url = new URL(endereco, DOMINIO);
  let [rota, ...resto] = url.pathname.split("/").filter(Boolean);
  const q = url.searchParams;
  if (!rota) return `${DOMINIO}/`;
  let cargo = q.get("cargo");
  if (rota === "deputados" || rota === "senadores") [rota, cargo] = ["politicos", rota.slice(0, -1).replace(/e$/, "")];
  if (rota === "politicos") {
    const uf = (q.get("uf") || "").toUpperCase();
    const temCargo = CARGOS_DE_LISTA.includes(cargo);
    const temUf = Object.hasOwn(NOME_UF, uf);
    if (temUf && !temCargo) return `${DOMINIO}/estado/${uf}`;
    const busca = [temCargo && `cargo=${cargo}`, temCargo && temUf && `uf=${uf}`].filter(Boolean).join("&");
    return `${DOMINIO}/politicos${busca ? `?${busca}` : ""}`;
  }
  if (rota === "estado" && resto[0]) resto = [resto[0].toUpperCase()];
  const pessoa = (rota === "deputado" || rota === "senador") && resto.length;
  return `${DOMINIO}/${[rota, ...resto].join("/")}${pessoa && leg ? `?leg=${leg}` : ""}`;
}
