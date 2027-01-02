import assert from "node:assert/strict";
import fs from "node:fs";
import { test } from "node:test";
import { emReais, LIMITES_COTA } from "../web/quanto-ganha-deputado-federal-regras.js";
import { conferirPagina, lerDado, web } from "./_texto-fixo.mjs";

conferirPagina("/quanto-ganha-deputado-federal", "Quanto ganha um deputado federal", (html, corpo) => {
  assert.ok(corpo.includes(emReais(lerDado("custo.json").salario)));
  assert.ok(corpo.includes(lerDado("custo.json").ate));
});

test("os limites da cota são os de collector/teto.py", () => {
  const ultima = fs.readFileSync(`${web}/../collector/teto.py`, "utf8").split('("2026-03-01"')[1].split('""")')[0];
  assert.deepEqual(LIMITES_COTA, Object.fromEntries([...ultima.matchAll(/([A-Z]{2})=([\d.]+)/g)].map((m) => [m[1], Number(m[2])])));
});
