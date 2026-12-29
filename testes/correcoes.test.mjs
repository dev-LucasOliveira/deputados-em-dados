import assert from "node:assert/strict";
import { test } from "node:test";
import { telaDe } from "../api/_telas.mjs";
import { CORRECOES, LINK_AVISAR } from "../web/correcoes-regras.js";

test("cada correção diz o que estava errado, como ficou e onde ver, da mais nova para a mais antiga", () => {
  for (const c of CORRECOES) {
    assert.match(c.data, /^\d{4}-\d\d-\d\d$/);
    assert.ok(c.titulo && c.errado && c.certo);
    assert.match(c.link, /^https:\/\/github\.com\/dev-LucasOliveira\/republica-transparente\/(pull\/\d+|commit\/[0-9a-f]{8})$/);
  }
  assert.deepEqual(CORRECOES.map((c) => c.data), CORRECOES.map((c) => c.data).sort().reverse());
});
test("nem a página nem o aviso expõem e-mail", () => {
  assert.doesNotMatch(JSON.stringify(CORRECOES) + LINK_AVISAR, /@|mailto/);
});
test("a página tem prévia de link", async () => {
  assert.equal((await telaDe("/correcoes", "http://x")).titulo, "Correções");
});
