import assert from "node:assert/strict";
import { conferirPagina } from "./_texto-fixo.mjs";

conferirPagina("/perguntas-frequentes", "Perguntas frequentes", (html, corpo, dados) => {
  const { mainEntity } = dados.find((x) => x["@type"] === "FAQPage");
  assert.ok(mainEntity.length >= 8 && mainEntity.length <= 12);
  const esc = (s) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
  for (const q of mainEntity) {
    assert.ok(html.includes(`<h2>${esc(q.name)}</h2>`), q.name);
    assert.ok(html.includes(`<p>${esc(q.acceptedAnswer.text)}</p>`), q.name);
  }
});
