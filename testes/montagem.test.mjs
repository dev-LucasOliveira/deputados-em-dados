import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { test } from "node:test";

const raiz = path.dirname(import.meta.dirname);

test("montar no lugar fora da Vercel recusa", () => {
  const env = { ...process.env };
  delete env.VERCEL;
  assert.notEqual(spawnSync(process.execPath, [path.join(raiz, "montar.mjs")], { env }).status, 0);
});

test("a cópia montada aponta para arquivos que existem e versiona os dados", () => {
  const destino = fs.mkdtempSync(path.join(os.tmpdir(), "montagem-"));
  try {
    execFileSync(process.execPath, [path.join(raiz, "montar.mjs"), destino], { stdio: "pipe" });
    const site = path.join(destino, "web");
    const html = fs.readFileSync(path.join(site, "index.html"), "utf8");
    assert.match(html, /<meta name="dados" content="[0-9a-f]{12}">/);
    const citados = [...html.matchAll(/(?:href|src|content)="(montado\/[^"]+)"/g)].map((m) => m[1]);
    assert.equal(citados.length, 3);
    const css = fs.readFileSync(path.join(site, citados.find((x) => x.endsWith(".css"))), "utf8");
    assert.match(css, /--seta:\s*url\(["']?data:/);
    for (const x of citados) assert.ok(fs.existsSync(path.join(site, x)), x);
    const mandatos = JSON.parse(fs.readFileSync(path.join(site, citados.find((x) => x.includes("mandatos"))), "utf8"));
    for (const [pasta, ids] of Object.entries(mandatos)) {
      const [id, numeros] = Object.entries(ids).find(([, n]) => n.length > 1);
      for (const n of numeros) {
        const atual = path.join(site, "data", pasta, `${id}.json`);
        assert.ok(fs.existsSync(path.join(site, "data", String(n), pasta, `${id}.json`)) || fs.existsSync(atual));
      }
    }
  } finally {
    fs.rmSync(destino, { recursive: true, force: true });
  }
});
