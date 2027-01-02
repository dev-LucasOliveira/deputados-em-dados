// Endereço canônico de cada tela, o mesmo no servidor (api/pagina.mjs) e no navegador (rotas.js). Sem DOM.
import { NOME_UF } from "./formato.js";

export const DOMINIO = "https://republicatransparente.com.br";
export const CARGOS_DE_LISTA = ["presidente", "governador", "senador", "deputado", "estadual", "prefeito", "vereador"];

/** O nome no endereço: "Érika Kokay" vira "erika-kokay". */
export const nomeNoEndereco = (nome) => String(nome || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").replace(/-?\d+$/, "");
/** Endereço do perfil de deputado ou senador, com o nome antes do número: /deputado/aj-albuquerque-204549. */
export const enderecoDoPerfil = (cargo, id, nome) => `/${cargo}/${[nomeNoEndereco(nome), id].filter(Boolean).join("-")}`;
/** O número do perfil, venha o endereço com nome ou sem ("204549" ou "aj-albuquerque-204549"); vazio se não é um. */
export const idDoPerfil = (trecho) => /^(?:[a-z0-9-]*-)?(\d{1,12})$/.exec(trecho || "")?.[1] || "";

/** `endereco` é o caminho com a busca. `leg` (o ?leg= pedido) só fica se for um dos mandatos `anteriores`: outra legislatura, outro conteúdo. */
export function canonico(endereco, { leg, anteriores = [] } = {}) {
  const url = new URL(endereco, DOMINIO);
  let [rota, ...resto] = url.pathname.split("/").filter(Boolean);
  const q = url.searchParams;
  // A eleição (pelo ano) e a proposta (pelo número) são as mesmas em qualquer mandato.
  const guardado = anteriores.includes(Number(leg)) && rota !== "eleito" && rota !== "proposta" ? `leg=${Number(leg)}` : "";
  const com = (caminho) => `${DOMINIO}${caminho}${guardado ? `${caminho.includes("?") ? "&" : "?"}${guardado}` : ""}`;
  if (!rota) return com("/");
  let cargo = q.get("cargo");
  if (rota === "deputados" || rota === "senadores") [rota, cargo] = ["politicos", rota.slice(0, -1).replace(/e$/, "")];
  if (rota === "politicos") {
    const uf = (q.get("uf") || "").toUpperCase();
    const temCargo = CARGOS_DE_LISTA.includes(cargo);
    const temUf = Object.hasOwn(NOME_UF, uf);
    if (temUf && !temCargo) return com(`/estado/${uf}`);
    const busca = [temCargo && `cargo=${cargo}`, temCargo && temUf && `uf=${uf}`].filter(Boolean).join("&");
    return com(`/politicos${busca ? `?${busca}` : ""}`);
  }
  if (rota === "rankings") {
    // Cada lista é uma página; o estado e a cidade só contam dentro de um cargo.
    if (!CARGOS_DE_LISTA.includes(cargo)) return com("/rankings");
    const uf = (q.get("uf") || "").toUpperCase();
    const busca = new URLSearchParams({ cargo });
    if (/^[\w]{1,30}$/.test(q.get("lista") || "")) busca.set("lista", q.get("lista"));
    if (Object.hasOwn(NOME_UF, uf)) busca.set("uf", uf);
    if (cargo === "vereador" && busca.has("uf") && q.get("cidade")) busca.set("cidade", q.get("cidade").slice(0, 60));
    return com(`/rankings?${busca}`);
  }
  if (rota === "mais-votados") {
    // Sem escolha, a tela abre em deputados federais do país inteiro.
    const uf = (q.get("uf") || "").toUpperCase();
    const c = ["senador", "estadual", "governador"].includes(cargo) ? cargo : "deputado";
    const busca = new URLSearchParams({ cargo: c, ...(Object.hasOwn(NOME_UF, uf) && { uf }) });
    return com(`/mais-votados${c === "deputado" && !busca.has("uf") ? "" : `?${busca}`}`);
  }
  if (rota === "estado" && resto[0]) resto = [resto[0].toUpperCase()];
  return com(`/${[rota, ...resto].join("/")}`);
}
