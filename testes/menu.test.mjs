import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { itemAtual } from "../web/menu-regras.js";

const html = readFileSync(new URL("../web/index.html", import.meta.url), "utf8");
const lista = (id) => [...html.split(`<ul id="lista-${id}">`)[1].split("</ul>")[0].matchAll(/href="([^"]+)"/g)].map((m) => m[1]);
const marcado = (tela, id) => lista(id)[itemAtual(tela, lista(id))];

test("cada item do menu se marca quando a tela dele está aberta", () => {
  for (const id of ["politicos", "rankings", "pautas", "jogos", "sobre"])
    for (const href of lista(id)) assert.equal(marcado(href.startsWith("/#") ? href.slice(1) : `#${href}`, id), href);
});

test("filtros, perfis e escolhas iniciais marcam o item certo", () => {
  assert.equal(marcado("#/trocas?cargo=senador", "politicos"), "/trocas");
  assert.equal(marcado("#/politicos?cargo=deputado&uf=SP", "politicos"), "/politicos?cargo=deputado");
  assert.equal(marcado("#/senador/123", "politicos"), "/politicos?cargo=senador");
  assert.equal(marcado("#/eleito/2024/prefeito/SP/1", "politicos"), "/politicos?cargo=prefeito");
  assert.equal(marcado("#/estado/SP", "politicos"), "/#estados");
  assert.equal(marcado("#/rankings", "rankings"), "/rankings?cargo=deputado");
});

test("sem item próprio, nada se marca", () => {
  assert.equal(marcado("#/politicos", "politicos"), undefined);
  assert.equal(marcado("#/jogos", "jogos"), undefined); // a lista dos jogos não é um jogo
  assert.equal(marcado("#/", "politicos"), undefined);
  assert.equal(marcado("#/trocas", "rankings"), undefined);
});

test("mandato guardado não atrapalha", () => {
  assert.equal(itemAtual("#/trocas", ["/?leg=55#estados", "/trocas?leg=55"]), 1);
  assert.equal(itemAtual("#estados", ["/?leg=55#estados", "/trocas?leg=55"]), 0);
});
