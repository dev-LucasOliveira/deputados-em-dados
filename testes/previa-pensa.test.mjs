// node --test testes/previa-pensa.test.mjs
import assert from "node:assert/strict";
import fs from "node:fs";
import { test } from "node:test";
import { telaDe } from "../api/_telas.mjs";

const { rewrites } = JSON.parse(fs.readFileSync(new URL("../vercel.json", import.meta.url)));

test("/pensa tem prévia própria, igual com ou sem o resultado no endereço", async () => {
  const semR = await telaDe("/pensa", "http://localhost");
  assert.equal(semR.titulo, "O que você pensa sobre política?");
  assert.deepEqual(await telaDe("/pensa?r=abc", "http://localhost"), semR);
});

test("/pensa passa pelos mesmos rewrites das outras telas", () => {
  for (const r of rewrites.filter((x) => x.source.startsWith("/:rota("))) assert.match(r.source, /\|afinidade\|pensa\|/);
});
