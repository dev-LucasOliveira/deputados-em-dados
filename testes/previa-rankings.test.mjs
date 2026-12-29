import assert from "node:assert/strict";
import fs from "node:fs";
import http from "node:http";
import { after, before, test } from "node:test";
import { fileURLToPath } from "node:url";
import { telaDe } from "../api/_telas.mjs";
import { LISTAS, RANKINGS_CONGRESSO } from "../web/rankings-listas.js";

const web = fileURLToPath(new URL("../web", import.meta.url));
let servidor, origem;
before(async () => {
  servidor = http.createServer((q, r) => fs.readFile(web + decodeURIComponent(q.url.split("?")[0]), (e, b) => { r.statusCode = e ? 404 : 200; r.end(b || ""); }));
  await new Promise((ok) => servidor.listen(0, ok));
  origem = `http://localhost:${servidor.address().port}`;
});
after(() => servidor.close());

test("cada lista de cada cargo tem a sua prévia, com a pergunta dela", async () => {
  const listas = { ...LISTAS, senador: RANKINGS_CONGRESSO.senador([]), deputado: RANKINGS_CONGRESSO.deputado([]) };
  for (const [cargo, doCargo] of Object.entries(listas)) for (const [chave, cfg] of Object.entries(doCargo)) {
    const t = await telaDe(`/rankings?cargo=${cargo}&lista=${chave}${cargo === "prefeito" ? "&uf=SP" : ""}`, origem);
    if (chave !== "gastos") assert.equal(t.titulo, cfg.titulo, `${cargo}/${chave}`);
    const texto = JSON.stringify([t.titulo, t.texto, t.imagem]);
    assert.doesNotMatch(texto, /undefined|NaN|\bnull,"linha|·|—/, `${cargo}/${chave}`);
  }
});

test("o PIB mostra todos os mandatos na ordem do tempo", async () => {
  const { imagem } = await telaDe("/rankings?cargo=presidente&lista=pib", origem);
  assert.equal(imagem.tipo, "barras");
  const { mandatos } = JSON.parse(fs.readFileSync(`${web}/data/presidentes.json`));
  assert.equal(imagem.barras.length, Object.keys(mandatos).length);
  const anos = imagem.barras.map((b) => Number(/\d{4}/.exec(b.quando)[0]));
  assert.deepEqual(anos, [...anos].sort((a, b) => a - b));
});

test("lista ou cargo que não existe não quebra a prévia", async () => {
  for (const l of ["/rankings", "/rankings?cargo=xx&lista=__proto__", "/rankings?cargo=presidente&lista=constructor", "/rankings?cargo=vereador&uf=SP"]) assert.ok((await telaDe(l, origem)).titulo, l);
});
