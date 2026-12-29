import assert from "node:assert/strict";
import { test } from "node:test";
import { telaDe } from "../api/_telas.mjs";
import { alternar, limpar, ultimosVotos } from "../web/seguir-regras.js";

const ana = { cargo: "deputado", nome: "Ana", tela: "/deputado/1" };
const bia = { cargo: "vereador", nome: "Bia", tela: "/eleito/2024/vereador/SP/123", ano: 2024, uf: "SP" };

test("lista estragada no aparelho não derruba a página", () => {
  assert.deepEqual(limpar(null), []);
  assert.deepEqual(limpar({ a: 1 }), []);
  assert.deepEqual(limpar([null, 3, { nome: "x" }, { ...ana, tela: "javascript:alert(1)" }, { ...ana, tela: "//outro.site" }, ana, ana, bia]), [ana, bia]);
});
test("seguir põe no começo e seguir de novo tira", () => {
  assert.deepEqual(alternar([ana], bia), [bia, ana]);
  assert.deepEqual(alternar([bia, ana], ana), [bia]);
});
test("mostra as decisões mais novas, com voto e aviso do que chegou depois da última visita", () => {
  const d = [{ idx: 0, data: "2026-01-01" }, { idx: 5, data: "2026-03-01" }, { idx: 3, data: "2026-02-01" }];
  assert.deepEqual(ultimosVotos(d, new Map([[5, "S"]]), "2026-02-01", 2), [
    { idx: 5, data: "2026-03-01", voto: "S", nova: true }, { idx: 3, data: "2026-02-01", voto: undefined, nova: false }]);
  assert.ok(ultimosVotos(d, new Map(), undefined).every((v) => !v.nova));
});
test("a página tem prévia de link", async () => {
  assert.equal((await telaDe("/seguindo", "http://x")).titulo, "Quem você segue");
});
