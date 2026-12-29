import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { escrever } from "../dados-em-texto.mjs";
import { telaDe } from "../api/_telas.mjs";
import { ARQUIVOS_DADOS } from "../web/dados-regras.js";

const web = fileURLToPath(new URL("../web", import.meta.url));
const site = fs.mkdtempSync(path.join(os.tmpdir(), "dados-"));
test.after(() => fs.rmSync(site, { recursive: true, force: true }));
escrever(site, `${web}/data`);
const texto = (n) => fs.readFileSync(`${site}/dados/${n}.md`, "utf8");
const json = (n) => JSON.parse(fs.readFileSync(`${site}/dados/${n}.json`, "utf8"));
const bruto = (n) => JSON.parse(fs.readFileSync(`${web}/data/${n}`, "utf8"));

test("sai um arquivo de texto e um JSON para cada lista, e nenhum a mais", () => {
  assert.deepEqual(fs.readdirSync(`${site}/dados`).sort(), Object.keys(ARQUIVOS_DADOS).flatMap((n) => [`${n}.json`, `${n}.md`]).sort());
});
test("as listas têm todos os registros dos dados do site", () => {
  assert.equal(json("deputados").linhas.length, bruto("deputados.json").length);
  assert.equal(json("senadores").linhas.length, bruto("senado/senadores.json").length);
  assert.equal(json("votacoes-camara").linhas.length, bruto("votacoes.json").length);
  assert.equal(json("votacoes-senado").linhas.length, bruto("senado/votacoes.json").length);
  const t = bruto("trocas.json").casas;
  assert.equal(json("trocas").linhas.length, t.deputado.length + t.senador.length);
  const e = bruto("eleitos/meta.json").cargos;
  assert.equal(json("executivo").linhas.length, ["presidente", "governador"].flatMap((c) => Object.values(e[c])).reduce((a, b) => a + b, 0));
});
test("o texto e o JSON contam o mesmo, com fonte, data e aviso", () => {
  for (const n of Object.keys(ARQUIVOS_DADOS)) {
    const t = texto(n), { linhas } = json(n);
    const contadas = n.startsWith("votacoes") ? t.match(/^- \d\d\/\d\d\/\d{4}: /gm).length : t.match(/^\| /gm).length - 1;
    assert.equal(contadas, linhas.length, n);
    assert.match(t, /^# .+\n\nFonte: .+ Atualizado em \d\d\/\d\d\/\d{4}\./);
    assert.match(t, /A IA pode errar/);
    assert.doesNotMatch(t, /undefined|NaN|\[object|null/, n);
  }
});
test("não sai CPF, e-mail, telefone nem data de nascimento", () => {
  for (const n of Object.keys(ARQUIVOS_DADOS)) {
    assert.doesNotMatch(texto(n) + JSON.stringify(json(n)), /[\w.]+@[\w.]+\.\w|\d{3}\.\d{3}\.\d{3}-\d\d|\(\d\d\) ?\d{4,5}-?\d{4}/, n);
    for (const campo of Object.keys(json(n).linhas[0])) assert.doesNotMatch(campo, /cpf|mail|telefone|nascimento|gabinete/i);
  }
});
test("o llms.txt aponta para todos os arquivos", () => {
  const l = fs.readFileSync(`${web}/llms.txt`, "utf8");
  for (const n of Object.keys(ARQUIVOS_DADOS)) assert.ok(l.includes(`/dados/${n}.md`), n);
});
test("a página tem prévia de link", async () => {
  assert.equal((await telaDe("/dados-abertos", "http://x")).titulo, "Dados para a sua IA");
});
