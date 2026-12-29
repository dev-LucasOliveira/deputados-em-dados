import assert from "node:assert/strict";
import fs from "node:fs";
import http from "node:http";
import { after, before, test } from "node:test";
import { fileURLToPath } from "node:url";
import { telaDe } from "../api/_telas.mjs";
import { CASAS, daCasa, emCartaz, GRUPOS } from "../web/renovacao-regras.js";

const web = fileURLToPath(new URL("../web", import.meta.url));
const d = JSON.parse(fs.readFileSync(`${web}/data/renovacao.json`));
let servidor, origem;
before(async () => {
  servidor = http.createServer((q, r) => fs.readFile(web + decodeURIComponent(q.url.split("?")[0]), (e, b) => { r.statusCode = e ? 404 : 200; r.end(b || ""); }));
  await new Promise((ok) => servidor.listen(0, ok));
  origem = `http://localhost:${servidor.address().port}`;
});
after(() => servidor.close());

test("as partes somam todas as vagas de cada casa", () => {
  for (const [casa, { vagas }] of Object.entries(CASAS)) assert.equal(daCasa(d, casa).partes.reduce((s, [, n]) => s + n, 0), vagas, casa);
});
test("todo nome tem partido, estado e palavras completas", () => {
  for (const casa of Object.keys(CASAS)) for (const grupo of Object.keys(GRUPOS)) for (const p of daCasa(d, casa)[grupo]) {
    assert.ok(p.nome && p.partido && /^[A-Z]{2}$/.test(p.uf), JSON.stringify(p));
    assert.doesNotMatch(JSON.stringify(p), /undefined|NaN|·|—/);
    if (grupo !== "ficam") assert.ok(grupo === "chegam" || p.etiqueta, p.nome);
  }
});
test("nenhum dado pessoal escapa", () => {
  const chaves = new Set();
  JSON.stringify(d, (k, v) => { if (k && !/^\d+$/.test(k)) chaves.add(k); return v; });
  assert.deepEqual([...chaves].filter((k) => /cpf|nasc|mail|titulo|fone/i.test(k)), []);
  assert.doesNotMatch(JSON.stringify(d), /@/);
});
test("cada foto citada existe", () => {
  for (const casa of Object.keys(CASAS)) for (const p of daCasa(d, casa).chegam) for (const f of p.fotos) assert.ok(fs.existsSync(`${web}/${f}`), f);
});
test("o convite no início só aparece na troca de mandato", () => {
  assert.ok(emCartaz(new Date(2026, 11, 29)) && emCartaz(new Date(2027, 3, 30)));
  assert.ok(!emCartaz(new Date(2026, 9, 20)) && !emCartaz(new Date(2027, 4, 1)) && !emCartaz(new Date(2028, 11, 1)));
});
test("a prévia do link segue a casa, a lista e o estado", async () => {
  for (const cargo of Object.keys(CASAS)) for (const ver of [...Object.keys(GRUPOS), "__proto__"]) {
    const t = await telaDe(`/renovacao?cargo=${cargo}&ver=${ver}&uf=MG`, origem);
    assert.match(t.titulo, /Congresso em 2027/);
    assert.doesNotMatch(JSON.stringify(t), /undefined|NaN|·|—/);
  }
});
