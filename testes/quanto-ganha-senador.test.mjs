import assert from "node:assert/strict";
import { emReais } from "../web/quanto-ganha-deputado-federal-regras.js";
import { conferirPagina, lerDado } from "./_texto-fixo.mjs";

conferirPagina("/quanto-ganha-senador", "Quanto ganha um senador", (html, corpo) => {
  assert.ok(corpo.includes(emReais(lerDado("custo.json").salario)));
  assert.doesNotMatch(corpo, /moradia|verba de gabinete|Senado informa/i);
});
