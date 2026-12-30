import assert from "node:assert/strict";
import fs from "node:fs";
import http from "node:http";
import { after, before, test } from "node:test";
import { fileURLToPath } from "node:url";
import { telaDe } from "../api/_telas.mjs";
import { GET } from "../api/pagina.mjs";
import { canonico } from "../web/canonico.js";
import { NOME_UF } from "../web/formato.js";
import { arquivoVotados, CARGOS_VOTADOS, votadosDe } from "../web/mais-votados-regras.js";

const web = fileURLToPath(new URL("../web", import.meta.url));
const dados = Object.fromEntries(Object.keys(CARGOS_VOTADOS).map((c) => [c, JSON.parse(fs.readFileSync(`${web}/data/${arquivoVotados(c)}`))]));
const ESTRANHO = /undefined|NaN|\bnull\b|·|—|legislatura/;
let servidor, origem;
before(async () => {
  servidor = http.createServer((q, r) => fs.readFile(web + decodeURIComponent(q.url.split("?")[0]).replace(/\/$/, "/index.html"), (e, b) => { r.statusCode = e ? 404 : 200; r.end(b || ""); }));
  await new Promise((ok) => servidor.listen(0, ok));
  origem = `http://localhost:${servidor.address().port}`;
});
after(() => servidor.close());

test("listas em ordem de votos, com texto completo, no país e nos 27 estados", () => {
  for (const [cargo, d] of Object.entries(dados)) for (const uf of ["", ...Object.keys(NOME_UF)]) {
    const x = votadosDe(cargo, d, uf);
    assert.ok(x.agora.length && x.sempre.length, `${cargo} ${uf}`);
    for (const l of [x.agora, x.sempre]) l.forEach((p, i) => {
      assert.ok(p.nome && p.partido && p.m.votos > 0 && (!uf || p.uf === uf));
      assert.ok(!i || l[i - 1].m.votos >= p.m.votos);
    });
    assert.ok(x.agora.every((p) => p.ano === d.ano));
    assert.ok(x.agora[0].m.votos <= x.sempre[0].m.votos);
    assert.doesNotMatch([x.titulo, x.tituloSempre, x.quem, x.posse, x.recorde, x.sobre].join(" "), ESTRANHO);
  }
});
test("votações conhecidas batem", () => {
  const tem = (cargo, nome, ano, votos) => assert.ok(votadosDe(cargo, dados[cargo]).sempre.some((p) => p.nome === nome && p.ano === ano && p.m.votos === votos), nome);
  tem("deputado", "Eduardo Bolsonaro", 2018, 1843735);
  tem("deputado", "Enéas", 2002, 1573642);
});
test("nenhum dado pessoal escapa", () => {
  for (const c of ["deputado", "senador"]) assert.deepEqual(dados[c].campos, ["ano", "id", "nome", "partido", "uf", "votos", "perfil"]);
  assert.ok(!JSON.stringify(dados).includes("@"));
});
test("prévia do link e página dos buscadores seguem o cargo e o estado", async () => {
  for (const cargo of [...Object.keys(CARGOS_VOTADOS), "__proto__"]) for (const uf of ["", "MG", "xx"]) {
    const certo = Object.hasOwn(CARGOS_VOTADOS, cargo) ? cargo : "deputado";
    const [p] = votadosDe(certo, dados[certo], uf === "MG" ? uf : "").agora;
    const t = await telaDe(`/mais-votados?cargo=${cargo}&uf=${uf}`, origem);
    assert.ok(t.ok && t.texto.includes(p.nome));
    assert.doesNotMatch(JSON.stringify(t.texto), ESTRANHO);
    const r = await GET(new Request(`${origem}/mais-votados?cargo=${cargo}&uf=${uf}`));
    const html = await r.text();
    assert.equal(r.status, 200);
    const corpo = html.slice(html.indexOf("<main"), html.indexOf("</main>")).replace(/<[^>]+>/g, " ");
    assert.ok(corpo.includes(p.nome));
    assert.doesNotMatch(corpo, ESTRANHO);
  }
});
test("um endereço só para cada lista", () => {
  assert.match(canonico("/mais-votados?cargo=deputado"), /\/mais-votados$/);
  assert.match(canonico("/mais-votados?cargo=xx&uf=zz"), /\/mais-votados$/);
  assert.match(canonico("/mais-votados?cargo=senador&uf=sp"), /\/mais-votados\?cargo=senador&uf=SP$/);
});
