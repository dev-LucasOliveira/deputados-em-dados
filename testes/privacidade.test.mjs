import assert from "node:assert/strict";
import { conferirPagina } from "./_texto-fixo.mjs";

conferirPagina("/privacidade", "Política de privacidade", (html, corpo) => {
  assert.ok(html.includes('href="https://www.instagram.com/republicatransparente/"'));
  assert.doesNotMatch(corpo, /@gmail|contato@/);
});
