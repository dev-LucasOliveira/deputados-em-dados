import assert from "node:assert/strict";
import fs from "node:fs";
import { test } from "node:test";
import { eixo, faixas, governosDoAno, LUGARES, MEDIDAS, mudanca, nomeCurto, quemGovernou } from "../web/linha-do-tempo-regras.js";

const d = JSON.parse(fs.readFileSync(new URL("../web/data/linha-do-tempo.json", import.meta.url)));
const nomes = (ano) => governosDoAno(d.governos, ano).map((g) => nomeCurto(g.nome));

test("todo ano tem governo, e só 2016 tem dois", () => {
  for (const ano of d.anos) assert.equal(nomes(ano).length, ano === 2016 ? 2 : 1, ano);
  assert.deepEqual(nomes(2016), ["Dilma", "Temer"]);
  assert.equal(quemGovernou(d.governos, 2016), "Dilma até 11 de maio, Temer depois");
});
test("a posse em 5 de janeiro não divide o ano de 2027", () => {
  const g = [{ nome: "A", inicio: "2023-01-01", fim: "2027-01-04" }, { nome: "B", inicio: "2027-01-05", fim: "2031-01-04" }];
  assert.deepEqual(governosDoAno(g, 2027).map((x) => x.nome), ["B"]);
});
test("as faixas cobrem todos os anos, sem buraco nem sobra", () => {
  const f = faixas(d.governos, d.anos);
  assert.deepEqual(f.map((x) => x.nome).slice(0, 6), ["FHC", "Lula", "Dilma", "Temer", "Bolsonaro", "Lula"]);
  assert.equal(f[0].de, 0);
  assert.equal(f.at(-1).ate, d.anos.length);
  f.slice(1).forEach((x, i) => assert.equal(x.de, f[i].ate));
});
test("cada medida tem o Brasil e os lugares da comparação, com um valor por ano", () => {
  for (const chave of Object.keys(MEDIDAS)) for (const lugar of ["brasil", ...Object.keys(LUGARES)]) {
    const v = d.medidas[chave].series[lugar];
    assert.equal(v.length, d.anos.length, `${chave} ${lugar}`);
    assert.ok(v.every((n) => n === null || Number.isFinite(n)));
  }
});
test("a mudança cala sem o ano anterior", () => {
  assert.equal(mudanca([100, 96, null, 90, 90], [1, 2, 3, 4, 5], 1), "4% menos que em 1");
  for (const i of [0, 2, 3]) assert.equal(mudanca([100, 96, null, 90, 90], [1, 2, 3, 4, 5], i), "");
  assert.equal(mudanca([90, 90], [4, 5], 1), "igual a 4");
});
test("o eixo contém todos os valores, inclusive negativos", () => {
  for (const v of [[11442, 21968], [-9.2, 3.7], [0.5, 0.6], [5, 5]]) {
    const e = eixo(v);
    assert.ok(e.de <= Math.min(...v) && e.ate > Math.max(...v) - 1e-9 && e.marcas.length > 0 && e.marcas.length < 7, JSON.stringify(e));
  }
});
test("nenhum texto traz os sinais que o site não usa", () => {
  for (const [k, m] of Object.entries(MEDIDAS)) assert.doesNotMatch([m.pergunta, m.medida, m.fmt(1234), m.fonte(d.medidas[k])].join(" "), /·|—|legislatura|undefined|NaN/);
});
