// A conta "votou igual à maioria do partido" (collector/maioria.py) e o que dela foi gravado.
import test from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";

const contar = (votos) => JSON.parse(execFileSync("python3", ["-c",
  "import json,sys; sys.path.insert(0,'collector'); import maioria; print(json.dumps(maioria.igual_a_maioria(json.loads(sys.argv[1]))))",
  JSON.stringify(votos)], { cwd: new URL("..", import.meta.url), encoding: "utf8" }));
const votacao = (id, partido, codigos) => [...codigos].map((c, i) => [id, `${partido}${i}`, partido, c]);

test("compara com os colegas, sem o voto da própria pessoa", () => {
  assert.deepEqual(contar(votacao("v1", "A", "SSSSN")), { A0: [1, 1], A1: [1, 1], A2: [1, 1], A3: [1, 1], A4: [0, 1] });
});
test("empate entre os colegas, poucos colegas, abstenção e falta de partido ficam fora", () => {
  // Quem votou Sim vê um empate entre os colegas (2 a 2); quem votou Não vê maioria de Sim (3 a 1).
  assert.deepEqual(contar(votacao("v1", "A", "SSSNN")), { A3: [0, 1], A4: [0, 1] });
  assert.deepEqual(contar(votacao("v1", "A", "SSS")), {});
  assert.deepEqual(contar(votacao("v1", "A", "SSSA")), {});
  assert.deepEqual(contar(votacao("v1", "S.PART.", "SSSSS")), {});
});
test("vale o partido do dia do voto", () => {
  const votos = [...votacao("v1", "A", "SSS"), ["v1", "x", "A", "S"], ...votacao("v2", "B", "NNN"), ["v2", "x", "B", "S"]];
  assert.deepEqual(contar(votos).x, [1, 2]);
});
test("nenhum número gravado com menos de 20 votações", () => {
  for (const arquivo of ["deputados.json", "senado/senadores.json"]) {
    const pessoas = JSON.parse(readFileSync(new URL(`../web/data/${arquivo}`, import.meta.url)));
    const com = pessoas.filter((p) => p.m.maioria_partido != null);
    assert.ok(com.length > pessoas.length / 2, arquivo);
    for (const p of com) assert.ok(p.m.n_maioria_partido >= 20 && p.m.maioria_partido >= 0 && p.m.maioria_partido <= 100, p.nome);
  }
});
