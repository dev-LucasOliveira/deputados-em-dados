// Sitemap: /sitemap.xml é o índice e /sitemap-{parte}.xml são as partes. Só endereços canônicos.
// Vereadores e deputados estaduais ficam de fora por enquanto.
import { canonico, CARGOS_DE_LISTA, DOMINIO, enderecoDoPerfil } from "../web/canonico.js";
import { jaComecou } from "../web/eleitos-regras.js";
import { NOME_UF } from "../web/formato.js";
import { leitor, rankingPedido } from "./_telas.mjs";
import { decisivas } from "./pagina.mjs";

const MAX_PROPOSTAS = 2000;
const url = (endereco, lastmod) => ({ loc: canonico(endereco), lastmod });

/** A eleição mais recente do cargo cujo mandato já começou. */
function anoEmExercicio(meta, cargo) {
  return Object.keys(meta.cargos[cargo]).map(Number).filter((a) => meta.cargos[cargo][a] > 0 && jaComecou(cargo, a)).sort((a, b) => b - a)[0];
}

const PARTES = {
  async paginas(d) {
    const { gerado_em } = await d.json("meta.json");
    const noCargo = {};
    for (const c of ["deputado", "senador"]) noCargo[c] = new Set((await d.lista(c)).filter((x) => x.noCargo).map((x) => x.uf));
    // Os rankings do país inteiro, um endereço por lista; os de cada estado são achados pelos links.
    const rankings = await Promise.all(["presidente", "governador", "senador", "deputado", "prefeito"].map(async (cargo) =>
      (await rankingPedido(d, new URLSearchParams({ cargo }))).servem.map((lista) => url(`/rankings?cargo=${cargo}&lista=${lista}`, gerado_em))));
    return [
      ...rankings.flat(),
      ...["/", "/politicos", "/pautas", "/afinidade", "/pensa", "/comparar", "/jogos", "/rankings", "/quem-me-representa", "/como-meu-deputado-votou", "/quanto-ganha-deputado-federal", "/quanto-ganha-senador", "/glossario", "/perguntas-frequentes", "/seguindo", "/renovacao", "/mais-votados", "/mais-votados?cargo=senador", "/mais-votados?cargo=estadual", "/mais-votados?cargo=governador", "/trocas", "/linha-do-tempo", "/dados-abertos", "/correcoes", "/sobre", "/privacidade", "/metodologia"].map((e) => url(e)),
      ...Object.keys(NOME_UF).map((uf) => url(`/estado/${uf}`, gerado_em)),
      ...CARGOS_DE_LISTA.map((c) => url(`/politicos?cargo=${c}`)),
      ...CARGOS_DE_LISTA.filter((c) => c !== "presidente").flatMap((c) => Object.keys(NOME_UF)
        .filter((uf) => (noCargo[c] ? noCargo[c].has(uf) : !(uf === "DF" && (c === "prefeito" || c === "vereador"))))
        .map((uf) => url(`/politicos?cargo=${c}&uf=${uf}`))),
    ];
  },
  async congresso(d) {
    const { gerado_em } = await d.json("meta.json");
    const listas = await Promise.all(["deputado", "senador"].map((c) => d.lista(c)));
    return listas.flat().map((x) => url(enderecoDoPerfil(x.cargo, x.id, x.nome), gerado_em));
  },
  async eleitos(d) {
    const meta = await d.json("eleitos/meta.json");
    const pessoas = [];
    // Vereador fica de fora: são dezenas de milhares de páginas, mais do que um arquivo de sitemap comporta.
    for (const cargo of ["presidente", "governador", "estadual", "prefeito"]) {
      const ano = anoEmExercicio(meta, cargo);
      const ufs = cargo === "prefeito" ? Object.keys(NOME_UF).filter((uf) => uf !== "DF") : cargo === "estadual" ? Object.keys(NOME_UF) : [""];
      for (const lista of await Promise.all(ufs.map((uf) => d.lista(cargo, { ano, uf })))) pessoas.push(...lista);
    }
    return pessoas.map((x) => {
      const [uf, ...sq] = x.id.split("-");
      return url(`/eleito/${x.ano}/${x.cargo}/${uf}/${sq.join("-")}`, meta.gerado_em);
    });
  },
  async propostas(d) {
    const { anteriores } = await d.json("meta.json");
    const datas = new Map();
    for (const n of ["", ...anteriores]) {
      for (const v of await decisivas(d, n)) if (!(datas.get(v.proposta) >= v.data)) datas.set(v.proposta, v.data);
    }
    return [...datas].sort((a, b) => b[1].localeCompare(a[1])).slice(0, MAX_PROPOSTAS).map(([id, dia]) => url(`/proposta/${id}`, dia.slice(0, 10)));
  },
};

const xml = (corpo) => `<?xml version="1.0" encoding="UTF-8"?>\n${corpo}\n`;
const esc = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;");
const item = (tag, { loc, lastmod }) => `<${tag}><loc>${esc(loc)}</loc>${lastmod ? `<lastmod>${lastmod}</lastmod>` : ""}</${tag}>`;
const responder = (status, corpo, extras) => new Response(corpo, { status, headers: extras });

export async function GET(request) {
  const { origin, searchParams } = new URL(request.url);
  const parte = searchParams.get("parte") || "";
  if (parte && !Object.hasOwn(PARTES, parte)) return responder(404, "Não existe", { "Cache-Control": "public, s-maxage=60" });
  try {
    let corpo;
    if (!parte) {
      corpo = `<sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${Object.keys(PARTES).map((p) => item("sitemap", { loc: `${DOMINIO}/sitemap-${p}.xml` })).join("\n")}\n</sitemapindex>`;
    } else {
      const urls = await PARTES[parte](leitor(origin, null));
      if (!urls.length) throw new Error("parte vazia");
      corpo = `<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.map((u) => item("url", u)).join("\n")}\n</urlset>`;
    }
    return responder(200, xml(corpo), { "Content-Type": "application/xml; charset=utf-8", "Cache-Control": "public, max-age=0, s-maxage=86400, stale-while-revalidate=86400" });
  } catch (e) {
    console.error("sitemap", parte, e.message);
    return responder(503, "Tente de novo em instantes", { "Cache-Control": "no-store", "Retry-After": "600" });
  }
}
