import assert from "node:assert/strict";
import fs from "node:fs";
import http from "node:http";
import { after, before, test } from "node:test";
import { fileURLToPath } from "node:url";
import { GET } from "../api/pagina.mjs";
import { GET as sitemap } from "../api/sitemap.mjs";
import { canonico } from "../web/canonico.js";

const web = fileURLToPath(new URL("../web", import.meta.url));
let servidor, origem;
before(async () => {
  servidor = http.createServer((q, r) => fs.readFile(web + decodeURIComponent(q.url.split("?")[0]).replace(/\/$/, "/index.html"), (e, b) => { r.statusCode = e ? 404 : 200; r.end(b || ""); }));
  await new Promise((ok) => servidor.listen(0, ok));
  origem = `http://localhost:${servidor.address().port}`;
});
after(() => servidor.close());
const abrir = async (endereco) => {
  const r = await GET(new Request(`${origem}${endereco}`));
  return { status: r.status, html: await r.text() };
};

test("robô recebe a lista pedida, com os números e o endereço dela", async () => {
  const { status, html } = await abrir("/rankings?cargo=presidente&lista=pib");
  assert.equal(status, 200);
  assert.match(html, /canonical" href="https:\/\/republicatransparente\.com\.br\/rankings\?cargo=presidente&amp;lista=pib"/);
  const itens = html.match(/<li value="\d+">.*?<\/li>/g);
  assert.ok(itens.length >= 6);
  for (const i of itens) assert.match(i, /: -?\d+(,\d+)?% ao ano</);
  assert.match(html, /"@type":"ItemList"/);
});

test("cada cargo abre sem buraco no texto, e endereço estranho não quebra", async () => {
  for (const l of ["/rankings", ...["presidente", "governador", "senador", "deputado", "estadual", "prefeito", "vereador", "xx"].map((c) => `/rankings?cargo=${c}`), "/rankings?cargo=prefeito&uf=SP", "/rankings?cargo=estadual&uf=SP",
    "/rankings?cargo=deputado&lista=__proto__", "/rankings?cargo=vereador&uf=SP&cidade=Lugar Nenhum", "/rankings?cargo=senador&leg=55"]) {
    const { status, html } = await abrir(l);
    assert.equal(status, 200, l);
    const corpo = html.slice(html.indexOf("<main"), html.indexOf("</main>")).replace(/<[^>]+>/g, " ");
    assert.doesNotMatch(corpo, /undefined|NaN|\bnull\b|·|—|legislatura/, l);
  }
});

test("os endereços de ranking do sitemap são canônicos e só de listas que existem", async () => {
  const xml = await (await sitemap(new Request(`${origem}/api/sitemap?parte=paginas`))).text();
  const urls = [...xml.matchAll(/<loc>([^<]*rankings\?[^<]*)<\/loc>/g)].map((m) => m[1].replace(/&amp;/g, "&"));
  assert.ok(urls.length > 20);
  for (const u of urls) assert.equal(canonico(u), u);
});
