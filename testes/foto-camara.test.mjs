import test from "node:test";
import assert from "node:assert/strict";
import { GET } from "../api/foto-camara.mjs";

const pedir = (q) => GET(new Request(`https://exemplo.test/api/foto-camara${q}`));

test("foto da Câmara: id inválido é recusado sem ir à rede", async (t) => {
  const rede = t.mock.method(globalThis, "fetch", async () => { throw new Error("não era para chamar"); });
  for (const q of ["", "?id=", "?id=abc", "?id=1/2", "?id=12345678", "?id=-1"]) assert.equal((await pedir(q)).status, 400, q);
  assert.equal(rede.mock.callCount(), 0);
});

test("foto da Câmara: monta o endereço, devolve a imagem e 404 sem foto", async (t) => {
  const rede = t.mock.method(globalThis, "fetch", async () => new Response("jpg", { headers: { "Content-Type": "image/jpeg" } }));
  const r = await pedir("?id=204554");
  assert.equal(rede.mock.calls[0].arguments[0], "https://www.camara.leg.br/internet/deputado/bandep/204554.jpg");
  assert.equal(r.status, 200);
  assert.equal(r.headers.get("content-type"), "image/jpeg");
  assert.match(r.headers.get("cache-control"), /max-age=604800/);
  rede.mock.mockImplementation(async () => new Response("nada", { status: 404 }));
  assert.equal((await pedir("?id=1")).status, 404);
});
