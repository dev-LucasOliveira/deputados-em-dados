import assert from "node:assert/strict";
import fs from "node:fs";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { telaDe } from "../api/_telas.mjs";
import { cidadesDoCep, estadoDoCep, formatarCep, lerCep } from "../web/representa-regras.js";

const web = fileURLToPath(new URL("../web", import.meta.url));
const d = JSON.parse(fs.readFileSync(`${web}/data/cep.json`));

test("a tabela tem quase todas as cidades, nos 27 estados, em ordem e sem faixas que se cruzam", () => {
  assert.ok(d.cidades.length > 5500);
  assert.equal(new Set(d.cidades.map(([uf]) => uf)).size, 27);
  d.faixas.forEach(([de, ate, c], i) => {
    assert.ok(de <= ate && d.cidades[c]);
    if (i) { assert.ok(de > d.faixas[i - 1][1]); assert.notEqual(c, d.faixas[i - 1][2]); }
  });
});
test("CEPs conhecidos dão a cidade certa", () => {
  for (const [cep, uf, cidade] of [["01310-100", "SP", "SÃO PAULO"], ["30130-010", "MG", "BELO HORIZONTE"], ["20040-020", "RJ", "RIO DE JANEIRO"], ["70160-900", "DF", "BRASÍLIA"], ["69010-060", "AM", "MANAUS"], ["90010-150", "RS", "PORTO ALEGRE"], ["40020-000", "BA", "SALVADOR"], ["66010-000", "PA", "BELÉM"], ["80010-000", "PR", "CURITIBA"]]) {
    assert.deepEqual(cidadesDoCep(d, lerCep(cep)), [[uf, cidade]], cep);
  }
});
test("todo CEP válido dá uma ou duas cidades, e entre duas cidades a página pergunta", () => {
  for (const cep of [1000000, 99999999, 50000000]) assert.ok([1, 2].includes(cidadesDoCep(d, cep).length));
  const i = d.faixas.findIndex((f, k) => k && f[0] - d.faixas[k - 1][1] > 1 && d.cidades[f[2]][0] === d.cidades[d.faixas[k - 1][2]][0]);
  assert.deepEqual(cidadesDoCep(d, d.faixas[i][0] - 1), [d.cidades[d.faixas[i - 1][2]], d.cidades[d.faixas[i][2]]]);
});
test("a divisão dos Correios por estado combina com os endereços do TSE", () => {
  const fora = d.faixas.filter(([de, , c]) => estadoDoCep(de) !== d.cidades[c][0]);
  assert.ok(fora.length < d.faixas.length * 0.01, JSON.stringify(fora.map(([de, , c]) => [de, d.cidades[c]])));
});
test("o campo aceita com ou sem traço e recusa o que não é CEP", () => {
  assert.equal(lerCep("30130-010"), 30130010);
  assert.equal(lerCep("01310100"), 1310100);
  for (const x of ["", "123", "00000-000", "301300101"]) assert.equal(lerCep(x), null, x);
  assert.equal(formatarCep("30130010"), "30130-010");
  assert.equal(formatarCep("30130"), "30130");
});
test("o CEP não vai para o endereço, a memória do aparelho nem a rede", () => {
  const tela = fs.readFileSync(`${web}/representa.js`, "utf8");
  assert.doesNotMatch(tela, /localStorage|sessionStorage|fetch\(|https?:|sendBeacon|cookie/);
  assert.match(tela, /URLSearchParams\(\{ uf: u, cidade: c \}\)/);
});
test("a prévia do link não depende de dados", async () => {
  const t = await telaDe("/quem-me-representa", "http://localhost:1");
  assert.equal(t.titulo, "Quem é meu vereador, prefeito e deputado: veja pelo CEP");
  assert.doesNotMatch(JSON.stringify(t), /undefined|NaN|·|—/);
});

test("a limpeza da tabela não apaga uma cidade inteira", () => {
  const tabela = JSON.parse(fs.readFileSync(new URL("../web/data/cep.json", import.meta.url)));
  const tem = (uf, nome) => tabela.cidades.some(([u, n]) => u === uf && n === nome);
  for (const [uf, nome] of [["RJ", "QUEIMADOS"], ["RJ", "JAPERI"], ["RS", "ITAQUI"], ["PB", "NATUBA"], ["BA", "GLÓRIA"]]) assert.ok(tem(uf, nome), nome);
});
