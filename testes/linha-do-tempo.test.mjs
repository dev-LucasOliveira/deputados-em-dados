import assert from "node:assert/strict";
import fs from "node:fs";
import http from "node:http";
import { after, before, test } from "node:test";
import { fileURLToPath } from "node:url";
import { telaDe } from "../api/_telas.mjs";
import { anoEmComum, diferenca, faixas, governosDoAno, LUGARES, maisNovo, medidaPedida, MEDIDAS, mudanca, nomeCurto, nomeDoPais, noPeriodo, paisesParaComparar, paresDoJogo, posicaoDoBrasil, quemGovernou, quandoOscilou, ranking, resumoDoRanking, temPaises, ultimo, ultrapassagens } from "../web/linha-do-tempo-regras.js";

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
test("cada medida tem o Brasil, e cada lugar tem um valor por ano", () => {
  assert.deepEqual(Object.keys(MEDIDAS).sort(), Object.keys(d.medidas).sort());
  for (const [chave, m] of Object.entries(d.medidas)) {
    assert.ok(ultimo(m) >= d.anos.length - 4, chave);
    for (const [lugar, v] of [...Object.entries(m.series), ...Object.entries(m.paises)]) {
      assert.equal(v.length, d.anos.length, `${chave} ${lugar}`);
      assert.ok(v.every((n) => n === null || Number.isFinite(n)));
    }
    if (temPaises(m)) assert.deepEqual(m.paises.BR, m.series.brasil);
  }
  for (const lugar of Object.keys(LUGARES)) assert.ok(d.medidas.pib_pessoa.series[lugar]);
});
test("a mudança cala sem o ano anterior", () => {
  assert.equal(mudanca([100, 96, null, 90, 90], [1, 2, 3, 4, 5], 1), "4% menos que em 1");
  for (const i of [0, 2, 3]) assert.equal(mudanca([100, 96, null, 90, 90], [1, 2, 3, 4, 5], i), "");
  assert.equal(mudanca([90, 90], [4, 5], 1), "igual a 4");
});
test("a diferença usa o Brasil como régua", () => {
  assert.equal(diferenca(76931, 20025), "3,8 vezes o Brasil");
  assert.equal(diferenca(12, 10), "20% a mais que o Brasil");
  assert.equal(diferenca(1, 10), "90% a menos que o Brasil");
  assert.equal(diferenca(1001, 1000), "Quase igual ao Brasil");
  assert.equal(diferenca(null, 10), "Sem dado para comparar");
  assert.equal(diferenca(42.2, 50.3, true), "8,1 pontos a menos que o Brasil");
  assert.equal(diferenca(-0.5, 0.5, true), "1 ponto a menos que o Brasil");
  const anos = [1995, 1996, 1997];
  assert.equal(noPeriodo(MEDIDAS.pib_pessoa, [null, 10, 15], anos), "50% a mais que em 1996");
  assert.equal(noPeriodo(MEDIDAS.pobreza, [30, null, 27.9], anos), "2,1 pontos a menos que em 1995");
  assert.equal(noPeriodo(MEDIDAS.crescimento, [2, -3.5, 1], anos), "de -3,5% a 2%");
  assert.equal(quandoOscilou(MEDIDAS.crescimento, [2, -3.5, 1], anos), "O menor foi em 1996 e o maior, em 1995.");
});

test("resumo do ranking e ultrapassagens saem da mesma lista", () => {
  const lista = ranking(d, "pib_pessoa", "mundo", d.anos.length - 1);
  const br = lista.findIndex((x) => x.codigo === "BR");
  const resumo = resumoDoRanking(lista).flat();
  assert.deepEqual(resumo.slice(0, 3), lista.slice(0, 3));
  assert.deepEqual(resumo.slice(-5), lista.slice(br - 2, br + 3));
  const comum = (i) => ranking({ ...d, medidas: { pib_pessoa: { paises: Object.fromEntries(Object.entries(d.medidas.pib_pessoa.paises).filter(([, v]) => v[0] != null && v.at(-1) != null)) } } }, "pib_pessoa", "mundo", i).find((x) => x.codigo === "BR").pos;
  const { passaram, ficaram } = ultrapassagens(d, "pib_pessoa", "mundo");
  assert.equal(comum(d.anos.length - 1) - comum(0), passaram - ficaram);
});

test("a janela pega o dado mais novo e diz de que ano ele é", () => {
  assert.equal(maisNovo([1, 2, null, null], 3, 2), 1);
  assert.equal(maisNovo([1, null, null, null], 3, 2), -1);
  assert.equal(anoEmComum([1, 2, null], [1, 2, 3]), 1);
  const i = ultimo(d.medidas.pobreza);
  for (const x of ranking(d, "pobreza", "mundo", i)) assert.equal(d.medidas.pobreza.paises[x.codigo][d.anos.indexOf(x.ano ?? d.anos[i])], x.valor);
});
test("o endereço só abre medida que existe", () => {
  assert.equal(medidaPedida(d, "pobreza"), "pobreza");
  for (const k of [null, "", "x", "constructor"]) assert.equal(medidaPedida(d, k), "pib_pessoa");
});
test("jogo só onde cabe: com outros países e sem contar mortes", () => {
  for (const k of ["homicidios", "bebes", "renda", "juros"]) assert.deepEqual(paresDoJogo(d, k, 5), []);
  for (const k of ["crescimento", "inflacao", "desemprego", "pobreza", "desigualdade"]) for (let n = 0; n < 50; n++) {
    const pares = paresDoJogo(d, k, 5);
    assert.equal(pares.length, 5, k);
    for (const [a, b] of pares) assert.ok(Math.abs(a.valor - b.valor) >= 2);
  }
});
test("jogo: cinco pares sem repetir país, o primeiro com o Brasil e nenhum por pouca diferença", () => {
  for (let n = 0; n < 200; n++) {
    const pares = paresDoJogo(d, "pib_pessoa", 5);
    assert.equal(pares.length, 5);
    assert.ok(pares[0].some((x) => x.codigo === "BR"));
    assert.equal(new Set(pares.flat().map((x) => x.codigo)).size, 10);
    for (const [a, b] of pares) assert.ok(Math.max(a.valor, b.valor) / Math.min(a.valor, b.valor) >= 1.25);
  }
});
test("o ranking vai do maior para o menor, com o Brasil, e só com quem tem dado", () => {
  for (const recorte of ["mundo", "LCN"]) for (const i of [0, d.anos.length - 1]) {
    const l = ranking(d, "pib_pessoa", recorte, i);
    assert.ok(l.length > 20 && l.every((x, k) => x.valor != null && (!k || x.valor <= l[k - 1].valor)));
    assert.equal(l.filter((x) => x.codigo === "BR").length, 1);
    if (recorte === "LCN") assert.ok(l.every((x) => d.paises[x.codigo] === "LCN"));
  }
  assert.equal(posicaoDoBrasil([{ codigo: "BR", pos: 9 }], 2025, "LCN"), "O Brasil é o 9º entre 1 países e territórios da América Latina e Caribe com dado em 2025.");
});
test("todo país tem nome em português, bandeira e um valor por ano", () => {
  for (const c of Object.keys(d.paises)) {
    assert.notEqual(nomeDoPais(c), c);
    assert.ok(fs.existsSync(new URL(`../web/bandeiras/${c}.svg`, import.meta.url)), c);
  }
  assert.ok(!paisesParaComparar(d.medidas.pib_pessoa).some(([c]) => c === "BR"));
});
test("nenhum texto traz os sinais que o site não usa", () => {
  for (const [k, m] of Object.entries(MEDIDAS)) assert.doesNotMatch([m.nome, m.pergunta, m.mais, m.aviso, m.medida, m.fmt(1234), m.fonte(d.medidas[k])].filter(Boolean).join(" "), /·|—|legislatura|undefined|NaN/);
});

const web = fileURLToPath(new URL("../web", import.meta.url));
let servidor, origem;
before(async () => {
  servidor = http.createServer((q, r) => fs.readFile(web + decodeURIComponent(q.url.split("?")[0]).replace(/\/$/, "/index.html"), (e, b) => { r.statusCode = e ? 404 : 200; r.end(b || ""); }));
  await new Promise((ok) => servidor.listen(0, ok));
  origem = `http://localhost:${servidor.address().port}`;
});
after(() => servidor.close());

test("a prévia do link segue a medida, e endereço errado cai na primeira", async () => {
  for (const chave of [...Object.keys(MEDIDAS), "__proto__", "nada"]) {
    const t = await telaDe(`/linha-do-tempo?medida=${chave}`, origem);
    assert.ok(t.ok && t.texto.includes((MEDIDAS[Object.hasOwn(MEDIDAS, chave) ? chave : "pib_pessoa"]).pergunta), chave);
    assert.doesNotMatch(JSON.stringify(t), /undefined|NaN|·|—/);
  }
});
test("a página dos robôs traz todas as medidas, todos os anos e todos os governos", async () => {
  const { GET } = await import("../api/pagina.mjs");
  const r = await GET(new Request(`${origem}/api/pagina?rota=linha-do-tempo`));
  const html = await r.text();
  for (const m of Object.values(MEDIDAS)) assert.ok(html.includes(m.pergunta), m.nome);
  for (const ano of d.anos) assert.ok(html.includes(`<li>${ano}: US$ `), ano);
  assert.match(html, /Dilma até 11 de maio, Temer depois/);
  assert.doesNotMatch(html.slice(html.indexOf("<main")), /undefined|NaN|\[object/);
});
