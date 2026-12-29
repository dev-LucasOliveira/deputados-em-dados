// /api/camara com a Câmara trocada por uma de mentira: sem rede.
import assert from "node:assert/strict";
import { test } from "node:test";
import { GET } from "../api/camara.mjs";
import { normalizar } from "../api/_camara.mjs";

let foraDoAr = false;
let muda = false; // aceita a conexão e não responde
const pedidos = [];
globalThis.fetch = async (alvo, { signal }) => {
  const caminho = String(alvo).replace("https://dadosabertos.camara.leg.br/api/v2", "");
  pedidos.push(caminho);
  if (muda) await new Promise((_, erro) => { const vivo = setInterval(() => {}, 1000); signal.addEventListener("abort", () => { clearInterval(vivo); erro(signal.reason); }); });
  await new Promise((ok) => setTimeout(ok, 5));
  if (foraDoAr) return new Response("", { status: 503 });
  if (caminho.startsWith("/eventos?")) return Response.json({ dados: [{ id: 1, situacao: "Convocada", dataHoraInicio: "2099-01-01T10:00", descricaoTipo: "Sessão Deliberativa", orgaos: [{ sigla: "PLEN" }] }] });
  if (caminho === "/proposicoes/999") return new Response("", { status: 404 });
  return Response.json({ dados: [] });
};
const pedir = async (consulta) => {
  const r = await GET(new Request(`http://site/api/camara?${consulta}`));
  return { status: r.status, controle: r.headers.get("cache-control"), corpo: await r.json() };
};
const c = (caminho) => `c=${encodeURIComponent(caminho)}`;

test("200 pedidos simultâneos à mesma tela leem cada caminho uma vez", async () => {
  const respostas = await Promise.all(Array.from({ length: 200 }, () => pedir("tela=pautas")));
  assert.ok(respostas.every((r) => r.status === 200));
  assert.ok(pedidos.length > 1);
  assert.equal(new Set(pedidos).size, pedidos.length, pedidos.join("\n"));
});

test("Câmara fora do ar: cópia guardada vem com o horário dela; sem cópia, 503 sem cache", async (t) => {
  const antes = await pedir(c("/proposicoes/100"));
  foraDoAr = true;
  const agora = Date.now();
  t.mock.method(Date, "now", () => agora + 3600e3);
  const velha = await pedir(c("/proposicoes/100"));
  assert.equal(velha.status, 200);
  assert.equal(velha.corpo.velha, true);
  assert.equal(velha.corpo.quando, antes.corpo.quando);
  const sem = await pedir(c("/proposicoes/101"));
  assert.equal(sem.status, 503);
  assert.equal(sem.controle, "no-store");
  foraDoAr = false;
});

test("404 da Câmara é 404", async () => {
  assert.equal((await pedir(c("/proposicoes/999"))).status, 404);
});

test("fora da lista: 400 e nenhuma leitura", async () => {
  const antes = pedidos.length;
  const ruins = [
    "c=/deputados/1", "c=https://exemplo.com", "c=/proposicoes/1/../../x", "c=/votacoes", c("/votacoes?itens=1000&ordem=DESC&ordenarPor=dataHoraRegistro"),
    c("/proposicoes/1?x=1"), c("/proposicoes/1?"), c("/eventos?dataInicio=2001-01-01&dataFim=2001-01-15&itens=100&ordem=ASC&ordenarPor=dataHoraInicio"),
    `${c("/proposicoes/1")}&x=1`, "tela=pautas&x=1", "tela=proposta", "tela=proposta&id=abc", "tela=outra", "",
  ];
  for (const q of ruins) assert.equal((await pedir(q)).status, 400, q);
  assert.equal(pedidos.length, antes);
});

test("parâmetros saem em ordem fixa", () => {
  assert.equal(normalizar("/votacoes?ordenarPor=dataHoraRegistro&ordem=DESC&itens=100"), "/votacoes?itens=100&ordem=DESC&ordenarPor=dataHoraRegistro");
});

// Por último: a Câmara fica marcada como muda por 30 s.
test("Câmara que não responde: a cópia sai logo e a tela não espera", async (t) => {
  await pedir("tela=pautas");
  await pedir(c("/proposicoes/200"));
  muda = true;
  const agora = Date.now();
  const inicio = performance.now();
  t.mock.method(Date, "now", () => agora + 3600e3 + performance.now() - inicio);
  const [copia, tela, ...sem] = await Promise.all([pedir(c("/proposicoes/200")), pedir("tela=pautas"), ...Array.from({ length: 40 }, (_, i) => pedir(c(`/proposicoes/${300 + i}`)))]);
  assert.equal(copia.corpo.velha, true);
  assert.equal(tela.status, 200);
  assert.ok(tela.corpo.velhas.length > 0);
  assert.ok(sem.every((r) => r.status === 503));
  assert.ok(performance.now() - inicio < 11_000, `${performance.now() - inicio} ms`);
});
