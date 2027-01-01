import assert from "node:assert/strict";
import { test } from "node:test";
import { telaDe } from "../api/_telas.mjs";
import * as textos from "../web/como-votou-regras.js";

test("os passos levam a páginas que existem e os votos usam os nomes do site", () => {
  assert.deepEqual(textos.PASSOS_VOTOU.flatMap((p) => p.rota || []), ["/quem-me-representa", "/politicos?cargo=deputado", "/pautas", "/afinidade"]);
  assert.deepEqual(textos.VOTOS.map(([nome]) => nome), ["Sim", "Não", "Abstenção", "Obstrução", "Presidia a sessão"]);
});
test("texto sem travessão", () => {
  assert.doesNotMatch(JSON.stringify(textos), /—|–/);
});
test("a página tem prévia de link", async () => {
  assert.equal((await telaDe("/como-meu-deputado-votou", "http://x")).titulo, textos.TITULO_BUSCA_VOTOU);
});
