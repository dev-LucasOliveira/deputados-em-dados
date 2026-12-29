import assert from "node:assert/strict";
import fs from "node:fs";
import http from "node:http";
import { after, before, test } from "node:test";
import { fileURLToPath } from "node:url";
import { telaDe } from "../api/_telas.mjs";
import { CASAS_TROCAS, daCasaTrocas, frase, partidosDoMandato } from "../web/trocas-regras.js";

const web = fileURLToPath(new URL("../web", import.meta.url));
const ler = (f) => JSON.parse(fs.readFileSync(`${web}/data/${f}`));
const d = ler("trocas.json");
const ESTRANHO = /undefined|NaN|·|—/;
let servidor, origem;
before(async () => {
  servidor = http.createServer((q, r) => fs.readFile(web + decodeURIComponent(q.url.split("?")[0]), (e, b) => { r.statusCode = e ? 404 : 200; r.end(b || ""); }));
  await new Promise((ok) => servidor.listen(0, ok));
  origem = `http://localhost:${servidor.address().port}`;
});
after(() => servidor.close());

test("cada mudança tem dia do mandato, dois partidos diferentes e frase completa", () => {
  for (const casa of Object.keys(CASAS_TROCAS)) {
    assert.ok(d.casas[casa].length, casa);
    for (const x of d.casas[casa]) {
      assert.match(x.data, /^\d{4}-\d\d-\d\d$/);
      assert.ok(x.data >= d.desde && x.data <= d.gerado_em.slice(0, 10), JSON.stringify(x));
      assert.ok(x.de && x.para && x.de !== x.para && /^[A-Z]{2}$/.test(x.uf), JSON.stringify(x));
      assert.doesNotMatch(frase(x), ESTRANHO);
    }
  }
});
test("a lista vai da mais nova para a mais antiga e o partido de uma linha é o começo da seguinte", () => {
  for (const casa of Object.keys(CASAS_TROCAS)) {
    const anterior = new Map();
    let ultima = "9999";
    for (const x of d.casas[casa]) {
      assert.ok(x.data <= ultima); ultima = x.data;
      if (anterior.has(x.id)) assert.equal(x.para, anterior.get(x.id), x.nome);
      anterior.set(x.id, x.de);
    }
  }
});
test("todo nome tem perfil", { skip: ler("meta.json").legislatura !== d.legislatura }, () => {
  const ids = { deputado: ler("deputados.json"), senador: ler("senado/senadores.json") };
  for (const casa of Object.keys(CASAS_TROCAS)) {
    const tem = new Set(ids[casa].map((x) => String(x.id)));
    for (const x of d.casas[casa]) assert.ok(tem.has(String(x.id)), x.nome);
  }
});
test("a linha do perfil só aparece para quem mudou, e só neste mandato", () => {
  const [x] = d.casas.deputado;
  assert.match(partidosDoMandato(d, "deputado", String(x.id), d.legislatura), /^Partidos neste mandato: .+ até \d\d\/\d\d\/\d{4}.*, depois .+\.$/);
  assert.equal(partidosDoMandato(d, "deputado", x.id, d.legislatura - 1), "");
  assert.equal(partidosDoMandato(d, "deputado", "0", d.legislatura), "");
  assert.equal(partidosDoMandato(null, "deputado", x.id, d.legislatura), "");
});
test("nenhum dado pessoal escapa", () => {
  // Só estes campos podem ir ao ar.
  for (const x of Object.values(d.casas).flat()) assert.deepEqual(Object.keys(x).sort(), ["data", "de", "id", "nome", "para", "uf"]);
  assert.ok(!JSON.stringify(d).includes("@"));
});
test("a prévia do link segue a casa e o estado", async () => {
  for (const cargo of [...Object.keys(CASAS_TROCAS), "__proto__"]) {
    const t = await telaDe(`/trocas?cargo=${cargo}&uf=MG`, origem);
    assert.match(t.texto, /Minas Gerais/);
    assert.ok(t.texto.includes(daCasaTrocas(d, cargo === "senador" ? "senador" : "deputado", "MG").resumo));
    assert.doesNotMatch(JSON.stringify(t), ESTRANHO);
  }
});
