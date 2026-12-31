import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { codificar, decodificar } from "../web/cartao-afinidade.js";
import { GET } from "../api/afinidade.mjs";

const cartao = { perfil: 1, itens: [[204554, 92], [220593, 88], [160541, 80]], conhecidos: [[209787, 75], [220639, 12]] };

test("o código do resultado vai e volta", () => {
  assert.deepEqual(decodificar(codificar(cartao)), cartao);
  const curto = { perfil: 4, itens: [[1, 100]], conhecidos: [] };
  assert.deepEqual(decodificar(codificar(curto)), curto);
});

test("código inválido não vira cartão", () => {
  for (const c of [null, "", "abc", "9.1-10", "1", "1.1-101", "1.1-10.c.2-5"]) assert.equal(decodificar(c), null, String(c));
});

test("o link do resultado tem a sua rota antes das regras gerais", () => {
  const { rewrites } = JSON.parse(readFileSync(new URL("../vercel.json", import.meta.url), "utf8"));
  assert.deepEqual(rewrites[0], { source: "/afinidade/r/:codigo", destination: "/api/afinidade?r=:codigo" });
});

test("a prévia traz as metatags, e código inválido leva ao teste", async (t) => {
  t.mock.method(globalThis, "fetch", async () => Response.json([{ id: 204554, nome: "Fulana" }]));
  const r = await GET(new Request("https://republicatransparente.com.br/afinidade/r/1.204554-92"));
  const html = await r.text();
  assert.match(html, /og:site_name" content="República Transparente"/);
  assert.match(html, /Fulana \(92%\)/);
  assert.match(html, /\/api\/og-afinidade\?r=1\.204554-92/);
  assert.match(html, /location\.replace\("\/afinidade\?r=1\.204554-92"\)/);
  const ruim = await GET(new Request("https://republicatransparente.com.br/api/afinidade?r=<x>"));
  assert.equal(ruim.status, 302);
  assert.equal(ruim.headers.get("location"), "https://republicatransparente.com.br/afinidade");
});
