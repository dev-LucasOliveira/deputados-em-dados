// Apoio dos testes das páginas de texto fixo: sobe web/ e confere o que o robô recebe.
import assert from "node:assert/strict";
import fs from "node:fs";
import http from "node:http";
import { after, before, test } from "node:test";
import { fileURLToPath } from "node:url";
import { GET } from "../api/pagina.mjs";
import { GET as sitemap } from "../api/sitemap.mjs";

export const web = fileURLToPath(new URL("../web", import.meta.url));
export const lerDado = (arquivo) => JSON.parse(fs.readFileSync(`${web}/data/${arquivo}`));

/** `extra(html, corpo, dados)` confere o que é só daquela página. */
export function conferirPagina(rota, h1, extra) {
  let servidor, origem;
  before(async () => {
    servidor = http.createServer((q, r) => fs.readFile(web + decodeURIComponent(q.url.split("?")[0]).replace(/\/$/, "/index.html"), (e, b) => { r.statusCode = e ? 404 : 200; r.end(b || ""); }));
    await new Promise((ok) => servidor.listen(0, ok));
    origem = `http://localhost:${servidor.address().port}`;
  });
  after(() => servidor.close());

  test(`robô recebe ${rota} pronta`, async () => {
    const r = await GET(new Request(`${origem}${rota}`));
    const html = await r.text();
    assert.equal(r.status, 200);
    const titulo = html.match(/<title>(.*?)<\/title>/)[1];
    assert.ok(titulo.startsWith(h1) && titulo.length <= 65, titulo);
    const descricao = html.match(/<meta name="description" content="([^"]*)"/)[1];
    assert.ok(descricao.length > 50 && descricao.length <= 155, `${descricao.length}: ${descricao}`);
    assert.ok(html.includes(`<link rel="canonical" href="https://republicatransparente.com.br${rota}">`));
    const main = html.slice(html.indexOf("<main"), html.indexOf("</main>"));
    assert.equal(main.match(/<h1/g).length, 1);
    assert.ok(main.includes(`>${h1}</h1>`));
    const corpo = main.replace(/<[^>]+>/g, " ");
    assert.doesNotMatch(corpo, /undefined|NaN|\bnull\b|·|—|–|legislatura|mediana/);
    assert.ok(corpo.split(/\s+/).filter(Boolean).length >= 250);
    const dados = [...html.matchAll(/<script type="application\/ld\+json">(.*?)<\/script>/gs)].map((m) => JSON.parse(m[1]));
    assert.ok(dados.length >= 2);
    extra?.(html, corpo, dados);
  });

  test(`${rota} está no sitemap, no menu, no llms.txt e nas regras da Vercel`, async () => {
    const xml = await (await sitemap(new Request(`${origem}/api/sitemap?parte=paginas`))).text();
    assert.ok(xml.includes(`<loc>https://republicatransparente.com.br${rota}</loc>`));
    assert.ok(fs.readFileSync(`${web}/index.html`, "utf8").includes(`href="${rota}"`));
    assert.ok(fs.readFileSync(`${web}/llms.txt`, "utf8").includes(`republicatransparente.com.br${rota})`));
    const { rewrites } = JSON.parse(fs.readFileSync(`${web}/../vercel.json`));
    const regras = rewrites.filter((x) => x.source.startsWith("/:rota("));
    for (const x of regras) assert.ok(x.source.includes(`|${rota.slice(1)}|`), x.source);
  });
}
