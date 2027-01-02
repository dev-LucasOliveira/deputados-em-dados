// O que os buscadores recebem do perfil, da proposta e do sitemap: título que responde à busca, lista de votos
// igual ao dado do site, endereço com o nome e redirecionamento do endereço antigo.
import assert from "node:assert/strict";
import fs from "node:fs";
import http from "node:http";
import { after, before, test } from "node:test";
import { fileURLToPath } from "node:url";
import { GET, listaNominal, MAX_VOTOS, votosDoDeputado, votosDoSenador } from "../api/pagina.mjs";
import { GET as sitemap } from "../api/sitemap.mjs";
import { telaDe } from "../api/_telas.mjs";
import { enderecoDoPerfil, idDoPerfil, nomeNoEndereco } from "../web/canonico.js";

const web = fileURLToPath(new URL("../web", import.meta.url));
const dado = (arquivo) => JSON.parse(fs.readFileSync(`${web}/data/${arquivo}`, "utf8"));
let servidor, origem;
before(async () => {
  servidor = http.createServer((q, r) => fs.readFile(web + decodeURIComponent(q.url.split("?")[0]).replace(/\/$/, "/index.html"), (e, b) => { r.statusCode = e ? 404 : 200; r.end(b || ""); }));
  await new Promise((ok) => servidor.listen(0, ok));
  origem = `http://localhost:${servidor.address().port}`;
});
after(() => servidor.close());
const abrir = async (endereco) => {
  const r = await GET(new Request(`${origem}${endereco}`));
  const html = await r.text();
  const main = html.slice(html.indexOf("<main"), html.indexOf("</main>"));
  return { status: r.status, para: r.headers.get("location"), html, main, texto: main.replace(/<[^>]+>/g, " ").replace(/\s+/g, " "),
    titulo: (/<title>(.*?)<\/title>/.exec(html) || [])[1], canonico: (/rel="canonical" href="([^"]*)"/.exec(html) || [])[1],
    dados: [...html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)].map((m) => JSON.parse(m[1])) };
};

const deputados = dado("deputados.json");
const senadores = dado("senado/senadores.json");
const dep = deputados.find((x) => x.no_cargo !== false) || deputados[0];
const sen = senadores.find((x) => x.no_cargo);
const perfilDep = enderecoDoPerfil("deputado", dep.id, dep.nome);
const perfilSen = enderecoDoPerfil("senador", sen.id, sen.nome);

test("o nome vai no endereço e o número continua sendo lido", () => {
  assert.equal(nomeNoEndereco("Érika Kokay"), "erika-kokay");
  assert.equal(nomeNoEndereco("Dr. Zacharias Calil"), "dr-zacharias-calil");
  assert.equal(enderecoDoPerfil("deputado", 204549, "AJ Albuquerque"), "/deputado/aj-albuquerque-204549");
  assert.equal(enderecoDoPerfil("senador", 5, ""), "/senador/5");
  assert.equal(idDoPerfil("aj-albuquerque-204549"), "204549");
  assert.equal(idDoPerfil("204549"), "204549");
  assert.equal(idDoPerfil("fulano"), "");
  assert.equal(idDoPerfil("../x-1"), "");
  // Nome terminado em número não se confunde com o número do perfil.
  assert.equal(idDoPerfil(enderecoDoPerfil("deputado", 77, "Fulano 22").split("/")[2]), "77");
  for (const x of deputados) assert.equal(idDoPerfil(enderecoDoPerfil("deputado", x.id, x.nome).split("/")[2]), String(x.id), x.nome);
});

test("endereço antigo do perfil redireciona de vez para o que tem o nome", async () => {
  for (const [antigo, novo] of [[`/deputado/${dep.id}`, perfilDep], [`/senador/${sen.id}`, perfilSen], [`/deputado/nome-errado-${dep.id}`, perfilDep]]) {
    const r = await abrir(antigo);
    assert.equal(r.status, 308, antigo);
    assert.equal(r.para, novo);
  }
  assert.equal((await abrir(`/deputado/${dep.id}?leg=57`)).para, `${perfilDep}?leg=57`);
  assert.equal((await abrir("/deputado/fulano")).status, 404);
  assert.equal((await abrir(`/deputado/${dep.id}/x`)).status, 404);
});

test("a prévia de link abre com o endereço novo e com o antigo", async () => {
  const nova = await telaDe(perfilDep, origem);
  assert.equal(nova.titulo, (await telaDe(`/deputado/${dep.id}`, origem)).titulo);
  assert.match(nova.titulo, new RegExp(dep.nome.split(" ")[0]));
});

for (const [cargo, perfil, x] of [["deputado", perfilDep, dep], ["senador", perfilSen, sen]]) {
  test(`perfil de ${cargo}: título, resposta com números, dados estruturados e canônico`, async () => {
    const r = await abrir(perfil);
    assert.equal(r.status, 200);
    assert.match(r.titulo, new RegExp(`^Como votou ${x.nome.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}`));
    assert.ok(r.titulo.length <= 60 || !r.titulo.includes(":"), r.titulo);
    assert.equal(r.canonico, `https://republicatransparente.com.br${perfil}`);
    assert.equal((r.main.match(/<h1/g) || []).length, 1);
    assert.match(r.main, /<h1[^>]*>Como votou /);
    // O primeiro parágrafo já responde, com número.
    assert.match(/<\/h1><p>(.*?)<\/p>/.exec(r.main)[1], /votou em \d+ de cada 100 votações/);
    const tipos = r.dados.map((j) => j["@type"]);
    assert.deepEqual(tipos.filter((t) => ["ProfilePage", "FAQPage", "BreadcrumbList"].includes(t)).sort(), ["BreadcrumbList", "FAQPage", "ProfilePage"]);
    const pagina = r.dados.find((j) => j["@type"] === "ProfilePage");
    assert.equal(pagina.mainEntity["@type"], "Person");
    assert.equal(pagina.mainEntity.name, x.nome);
    // Cada pergunta dos dados estruturados está escrita na página, com a mesma resposta.
    for (const q of r.dados.find((j) => j["@type"] === "FAQPage").mainEntity) {
      assert.ok(r.texto.includes(q.name), q.name);
      assert.ok(r.texto.includes(q.acceptedAnswer.text), q.name);
    }
    assert.doesNotMatch(r.texto, /undefined|NaN|\bnull\b|·|—|–|legislatura|@/);
    assert.ok(r.html.length < 200_000, "página grande demais");
  });
}

test("a lista de votos do deputado bate com o dado do site e diz quantas existem", async () => {
  const r = await abrir(perfilDep);
  const votacoes = dado("votacoes.json");
  const proprio = dado(`deputados/${dep.id}.json`);
  const letra = new Map(proprio.votos);
  const nomes = { S: "Sim", N: "Não", A: "Abstenção", O: "Obstrução", P: "Presidia a sessão" };
  const itens = [...r.main.matchAll(/<li><a class="link" href="\/proposta\/(\d+)">([^<]+)<\/a>(.*?)<\/li>/g)];
  assert.ok(itens.length > 0 && itens.length <= MAX_VOTOS);
  const total = Number(/(\d[\d.]*) delas decidiram/.exec(r.texto)[1].replace(/\./g, ""));
  assert.ok(total >= itens.length);
  if (total > itens.length) assert.match(r.texto, new RegExp(`as ${itens.length} mais recentes de `));
  let antes = "9999";
  for (const [, , codigo, resto] of itens) {
    const [, dia, voto] = /, em (\d\d\/\d\d\/\d{4})\. Voto: ([^.]+)\.$/.exec(resto);
    const iso = dia.split("/").reverse().join("-");
    assert.ok(iso <= antes, "da mais recente para a mais antiga");
    antes = iso;
    // Conta por fora: alguma votação dessa proposta, nesse dia, tem esse voto da pessoa.
    const possiveis = votacoes.map((v, i) => ({ v, i })).filter(({ v }) => v.data.slice(0, 10) === iso && (!v.prop || v.prop === codigo))
      .map(({ i }) => (proprio.fora || []).some(([de, ate]) => i >= de && i <= ate) ? "Não estava no cargo" : nomes[letra.get(i)] || "Ausente");
    assert.ok(possiveis.includes(voto), `${codigo} em ${dia}: ${voto} não está em ${possiveis}`);
  }
});

test("voto do deputado: fora do cargo e ausência são ditos, nunca inventados", () => {
  const v = (i, data) => ({ i, data, proposta: "9", prop: "PL 1/2024", materia: ["PL", 1, 2024, 9, "Cria uma regra."], info: { frase: "Aprovaram o texto" } });
  const lista = votosDoDeputado([v(0, "2024-01-01"), v(1, "2024-02-01"), v(2, "2024-03-01"), v(3, "2024-04-01")], [[0, "S"], [1, "N"], [3, "O"]], [[1, 1]]);
  assert.deepEqual(lista.map((x) => x.voto), ["Obstrução", "Ausente", "Não estava no cargo", "Sim"]);
  assert.equal(lista[0].href, "/proposta/9");
});

test("voto do senador: segue a ordem das votações abertas e não cria voto para quem não estava no cargo", async () => {
  const votacoes = [{ id: "PL 1/2024", url: "https://x", data: "2024-01-01", o_que: "Votação do projeto.", ementa: "Cria." }, { id: "PL 2/2024", url: "https://y", data: "2024-02-01", o_que: "Outra.", ementa: "Muda." }];
  assert.deepEqual(votosDoSenador(votacoes, "N.").map((x) => [x.codigo, x.voto]), [["PL 2/2024", "Não estava no cargo"], ["PL 1/2024", "Não"]]);
  const r = await abrir(perfilSen);
  const abertas = dado("senado/votacoes.json");
  const proprio = dado(`senado/senadores/${sen.id}.json`);
  const meta = dado("senado/meta.json");
  const nomes = { S: "Sim", N: "Não", A: "Abstenção", P: "Presente, não votou", M: "Em atividade do Senado", L: "De licença", F: "Faltou", X: "Presidia a sessão", ".": "Não estava no cargo" };
  const ordem = abertas.map((v, i) => ({ v, i })).sort((a, b) => b.v.data.localeCompare(a.v.data)).slice(0, MAX_VOTOS);
  const votos = [...r.main.matchAll(/Voto: ([^.<]+)\./g)].map((m) => m[1]);
  assert.deepEqual(votos, ordem.map(({ i }) => nomes[proprio.votos[i]]));
  // As secretas são ditas, com a conta do dado.
  if (meta.votacoes > meta.abertas) assert.ok(r.texto.includes(`Outras ${meta.votacoes - meta.abertas} foram secretas`));
});

test("mandato guardado abre com o endereço dele", async () => {
  const antigo = dado("56/deputados.json")[0];
  const r = await abrir(`${enderecoDoPerfil("deputado", antigo.id, antigo.nome)}?leg=56`);
  assert.equal(r.status, 200);
  assert.match(r.canonico, new RegExp(`-${antigo.id}\\?leg=56$`));
  assert.match(r.titulo, /2019 a 2023|^Como votou/);
  assert.doesNotMatch(r.texto, /undefined|NaN|\bnull\b|–/);
});

test("lista de nomes da votação: separa Sim e Não, conta e leva ao perfil", () => {
  const voto = (id, nome, tipoVoto) => ({ tipoVoto, deputado_: { id, nome, siglaPartido: "AB", siglaUf: "SP" } });
  const html = listaNominal([voto(2, "Zeca", "Sim"), voto(1, "Ana <b>", "Sim"), voto(3, "Beto", "Não"), voto(4, "Caio", "Artigo 17"), { tipoVoto: "Sim" }], true);
  assert.match(html, /<h3>Quem votou Sim: 2<\/h3><ul><li><a class="link" href="\/deputado\/ana-b-1">Ana &lt;b&gt; \(AB-SP\)<\/a><\/li><li><a class="link" href="\/deputado\/zeca-2">/);
  assert.match(html, /<h3>Quem votou Não: 1<\/h3>/);
  assert.match(html, /<h3>Outros registros: 1<\/h3>/);
  assert.ok(html.indexOf("Quem votou Sim") < html.indexOf("Quem votou Não"));
  assert.doesNotMatch(listaNominal([voto(2, "Zeca", "Sim")], false), /<a /);
  assert.equal(listaNominal(null, true), "");
});

test("sitemap: perfis com o nome, deputados estaduais dentro, vereadores fora, datas de verdade", async () => {
  const ler = async (parte) => (await (await sitemap(new Request(`${origem}/api/sitemap?parte=${parte}`))).text());
  const congresso = await ler("congresso");
  assert.ok(congresso.includes(`<loc>https://republicatransparente.com.br${perfilDep}</loc><lastmod>${dado("meta.json").gerado_em}</lastmod>`));
  assert.doesNotMatch(congresso, /<loc>[^<]*\/(deputado|senador)\/\d+<\/loc>/);
  const eleitos = await ler("eleitos");
  assert.match(eleitos, /\/eleito\/\d{4}\/estadual\/SP\//);
  assert.doesNotMatch(eleitos, /\/vereador\//);
  const locs = eleitos.match(/<loc>/g).length;
  assert.ok(locs < 45_000, `${locs} endereços`);
  assert.equal(eleitos.match(/<lastmod>\d{4}-\d\d-\d\d<\/lastmod>/g).length, locs);
});

test("perfil de deputado estadual serve conteúdo de verdade ao robô", async () => {
  const xml = await (await sitemap(new Request(`${origem}/api/sitemap?parte=eleitos`))).text();
  const loc = /<loc>https:\/\/republicatransparente\.com\.br(\/eleito\/\d{4}\/estadual\/[^<]+)<\/loc>/.exec(xml)[1];
  const r = await abrir(loc);
  assert.equal(r.status, 200);
  assert.ok(r.texto.split(" ").length > 40, r.texto);
  assert.match(r.texto, /[Dd]eputad[oa] estadual|distrital/);
});

test("/x/ vai para /x", () => {
  assert.equal(JSON.parse(fs.readFileSync(new URL("../vercel.json", import.meta.url))).trailingSlash, false);
});

test("no mesmo dia, a última votação vem primeiro (2º turno antes do 1º)", async () => {
  const v = (i) => ({ i, data: "2024-05-07T10:00", proposta: "9", prop: "PEC 1/2024", materia: ["PEC", 1, 2024, 9, "Muda."], info: { frase: i ? "Aprovaram em 2º turno" : "Aprovaram em 1º turno" } });
  assert.deepEqual(votosDoDeputado([v(0), v(1)], [[0, "S"], [1, "N"]], []).map((x) => x.voto), ["Não", "Sim"]);
  // PEC 34/2024: dois turnos no mesmo dia; a resposta da página é a do 2º.
  const r = await abrir("/proposta/2458742");
  if (r.status === 200) assert.match(/<\/h1><p>(.*?)<\/p>/.exec(r.main)[1], /2º turno/);
});

test("descrição cabe no resultado da busca e página fixa não aceita subcaminho", async () => {
  for (const x of [...deputados.slice(0, 40), ...senadores.slice(0, 20)]) {
    const r = await abrir(enderecoDoPerfil(senadores.includes(x) ? "senador" : "deputado", x.id, x.nome));
    const descricao = /name="description" content="([^"]*)"/.exec(r.html)[1];
    assert.ok(descricao.length <= 160, `${descricao.length}: ${descricao}`);
  }
  for (const rota of ["glossario", "quanto-ganha-senador", "quanto-ganha-deputado-federal", "perguntas-frequentes"]) assert.equal((await abrir(`/${rota}/x`)).status, 404, rota);
});
