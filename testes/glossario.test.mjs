import assert from "node:assert/strict";
import { TERMOS } from "../web/glossario-regras.js";
import { conferirPagina } from "./_texto-fixo.mjs";

conferirPagina("/glossario", "Glossário da política em palavras simples", (html, corpo, dados) => {
  assert.ok(TERMOS.length >= 12 && TERMOS.length <= 18);
  assert.equal(dados.find((x) => x["@type"] === "DefinedTermSet").hasDefinedTerm.length, TERMOS.length);
});
