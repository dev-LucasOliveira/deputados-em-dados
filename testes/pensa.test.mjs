// node --test testes/pensa.test.mjs
import assert from "node:assert/strict";
import { test } from "node:test";
import * as C from "../web/pensa-conta.js";
import { AFIRMACOES, EIXOS } from "../web/pensa-dados.js";
import { FIGURAS, figurasProximas } from "../web/figuras.js";

test("96 afirmações, ids únicos e 6 para cada lado em cada tema", () => {
  assert.equal(AFIRMACOES.length, 96);
  assert.equal(new Set(AFIRMACOES.map((a) => a.id)).size, 96);
  for (const e of EIXOS) {
    const doTema = AFIRMACOES.filter((a) => a.eixo === e.id);
    assert.equal(doTema.filter((a) => a.polo === 1).length, 6, e.id);
    assert.equal(doTema.filter((a) => a.polo === -1).length, 6, e.id);
  }
});

test("posição vai de -100 a 100 e a margem encolhe com mais respostas", () => {
  assert.equal(C.posicaoDoEixo([2, 2, 2]).valor, 100);
  assert.equal(C.posicaoDoEixo([-2, -2, -2]).valor, -100);
  assert.equal(C.posicaoDoEixo([2, -2]).valor, 0);
  assert.ok(C.posicaoDoEixo([1, 1, 1]).margem > 0);
  assert.ok(C.posicaoDoEixo(Array(12).fill(1)).margem < C.posicaoDoEixo(Array(3).fill(1)).margem);
  const margem = (100 * Math.sqrt(4 + C.PRIOR ** 2)) / (2 * Math.sqrt(2));
  assert.ok(Math.abs(C.posicaoDoEixo([2, -2]).margem - Math.min(100, margem)) < 1e-9);
});

test("faixa do tema usa os nomes dos polos e diz entre quando a margem cruza", () => {
  const e = EIXOS.find((x) => x.id === "economia");
  assert.equal(C.textoDaFaixa(e, { valor: 0, margem: 5 }), "Equilibrado entre Estado e Mercado");
  assert.match(C.textoDaFaixa(e, { valor: 20, margem: 20 }), /^Entre o equilíbrio e /);
  assert.doesNotMatch(C.textoDaFaixa(e, { valor: 80, margem: 5 }), /^Entre/);
});

const pos = (e, c, estado = 0, margem = 5) => Object.fromEntries(Object.entries({
  economia: e, impostos: e, costumes: c, religiao: c, seguranca: c, liberdade: estado, ambiente: 0, poder: 0,
}).map(([id, valor]) => [id, { valor, margem }]));

const nome = (...a) => C.rotuloPrincipal(pos(...a)).nome;

test("Esquerda progressista: Estado na economia, costumes progressistas ou no meio", () => {
  assert.equal(nome(-60, -60), "Esquerda progressista");
  assert.equal(nome(-60, 0), "Esquerda progressista");
  assert.equal(nome(-60, 14), "Esquerda progressista");
  assert.equal(nome(-5, -60), "Esquerda progressista");
});

test("Direita conservadora: costumes conservadores, economia no mercado ou no meio", () => {
  assert.equal(nome(60, 60, -90), "Direita conservadora");
  assert.equal(nome(0, 80), "Direita conservadora");
  assert.equal(nome(-14, 80), "Direita conservadora");
});

test("Direita liberal: mercado, costumes progressistas ou no meio", () => {
  assert.equal(nome(60, -60), "Direita liberal");
  assert.equal(nome(60, -60, -90), "Direita liberal");
  assert.equal(nome(60, 0), "Direita liberal");
});

test("Direita nacionalista: Estado na economia e costumes conservadores", () => {
  assert.equal(nome(-60, 60), "Direita nacionalista");
  assert.equal(nome(-30, 75), "Direita nacionalista");
  assert.equal(nome(-30, 15), "Direita nacionalista");
  assert.equal(nome(-15, 30), "Direita nacionalista");
});

test("Centro e a lista de rótulos", () => {
  assert.equal(nome(10, -10), "Centro");
  assert.equal(nome(14, 14), "Centro");
  assert.equal(nome(29, -29), "Centro");
  assert.equal(nome(-29, 29), "Centro");
  assert.equal(nome(30, 0), "Direita liberal");
  assert.equal(nome(-30, 0), "Esquerda progressista");
  assert.equal(nome(0, 30), "Direita conservadora");
  assert.equal(nome(0, -80), "Centro");
  assert.equal(C.ROTULOS.length, 5);
});

test("vizinho aparece com eixo perto do meio ou trecho cruzando o zero", () => {
  assert.equal(C.rotuloPrincipal(pos(20, 60, 0, 60)).vizinho, "Direita nacionalista");
  assert.equal(C.rotuloPrincipal(pos(60, 5)).vizinho, null);
  assert.equal(C.rotuloPrincipal(pos(-5, -60)).vizinho, "Direita liberal");
  assert.equal(C.rotuloPrincipal(pos(80, 80)).vizinho, null);
});

test("dois textos de Centro", () => {
  assert.deepEqual(C.rotuloPrincipal(pos(0, 0)).linhas, ["Centro porque suas respostas ficam no meio na maioria dos temas."]);
  const p = pos(0, 0);
  p.economia.valor = -80;
  p.impostos.valor = 80;
  assert.deepEqual(C.rotuloPrincipal(p).linhas, ["Centro na média, mas com posições fortes dos dois lados."]);
});

test("economia nas palavras do eixo, cinco faixas", () => {
  const texto = (valor) => C.rotuloEconomia({ valor, margem: 0 });
  assert.deepEqual([-60, -20, 0, 20, 60].map(texto), ["mais Estado", "um pouco mais Estado", "equilíbrio", "um pouco mais mercado", "mais mercado"].map((n) => `Na economia: ${n}.`));
  assert.equal(C.rotuloEconomia({ valor: 0, margem: 20 }), "Na economia: perto do equilíbrio.");
});

test("terceiro rótulo menor, traço do Estado", () => {
  assert.match(C.tracoDoEstado({ valor: -40 }), /^Traço libertário/);
  assert.match(C.tracoDoEstado({ valor: 40 }), /^Quer um Estado mais presente/);
  assert.equal(C.tracoDoEstado({ valor: -39 }), null);
  assert.equal(C.rotuloEstado({ valor: -11 }), "Sobre as regras: prefere mais autonomia.");
  assert.equal(C.rotuloEstado({ valor: 10 }), "Sobre as regras: equilibrado.");
});

test("destaque: maior proximidade entre as duas listas, empate para a figura", () => {
  const f = { nome: "F", quem: "x", pct: 80 };
  assert.equal(C.principalDe([f], [{ nome: "Q", quem: "y", pct: 87 }]).nome, "Q");
  assert.deepEqual(C.principalDe([f], [{ nome: "Q", quem: "y", pct: 80 }]), { nome: "F", quem: "x", foto: undefined, pct: 80, tipo: "figura" });
  assert.equal(C.principalDe([], []), null);
});

test("autoposição: igual, diferente e sem resposta", () => {
  assert.equal(C.linhaDaAutoposicao(2, pos(0, 0)), "Na economia, é onde você disse que se coloca.");
  assert.match(C.linhaDaAutoposicao(4, pos(-60, 0)), /^Você se colocou em Direita\. Na economia, .*Esquerda, puxadas pelos temas .* 24% dos brasileiros/);
  assert.equal(C.linhaDaAutoposicao(-1, pos(0, 0)), null);
});

test("retrato: 3 frases de temas diferentes, as fortes e os temas marcados antes", () => {
  for (const a of AFIRMACOES) assert.ok(a.seSim && a.seNao, a.id);
  const r = { "economia-1": 1, "impostos-1": 2, "costumes-1": -2, "ambiente-1": 1, "ambiente-2": 1, "poder-1": 0 };
  assert.deepEqual(C.retrato(r, ["costumes"]), [C.afirmacao("costumes-1").seNao, C.afirmacao("impostos-1").seSim, C.afirmacao("economia-1").seSim]);
});

test("contradição pede 2 concordâncias de cada lado", () => {
  const ids = (polo) => AFIRMACOES.filter((a) => a.eixo === "economia" && a.polo === polo).map((a) => a.id);
  const respostas = { [ids(1)[0]]: 2, [ids(-1)[0]]: 1, [ids(1)[1]]: 1 };
  assert.equal(C.contradicao(respostas, "economia"), null);
  respostas[ids(-1)[1]] = 2;
  const [a, b] = C.contradicao(respostas, "economia");
  assert.deepEqual([a.afirmacao.polo, b.afirmacao.polo], [-1, 1]);
});

test("níveis: 3, 6 e 12 por tema, sem tema repetido em seguida", () => {
  const semRepetir = (ids) => ids.every((id, i) => !i || C.afirmacao(id).eixo !== C.afirmacao(ids[i - 1]).eixo);
  let fila = C.primeirasPerguntas();
  assert.equal(fila.length, 24);
  assert.ok(semRepetir(fila));
  const respostas = Object.fromEntries(fila.map((id) => [id, 1]));
  const mais = C.proximasPerguntas(fila, respostas);
  fila = [...fila, ...mais];
  assert.equal(fila.length, 48);
  for (const e of EIXOS) assert.ok(mais.some((id) => C.afirmacao(id).eixo === e.id), e.id);
  for (const id of mais) respostas[id] = 1;
  fila = [...fila, ...C.proximasPerguntas(fila, respostas)];
  assert.equal(new Set(fila).size, 96);
});

test("link guarda só posições e margens, e recusa código quebrado", () => {
  const pos = Object.fromEntries(EIXOS.map((e, i) => [e.id, { valor: i * 10 - 40, margem: 30 }]));
  assert.deepEqual(C.decodificar(C.codificar(pos)), pos);
  for (const ruim of [null, "", "1~1", C.codificar(pos).replace("-40", "-140")]) assert.equal(C.decodificar(ruim), null);
});

test("políticos conhecidos: um por pessoa, mais próximo pelo ponto da bússola", async () => {
  const { POLITICOS, BASES, politicosProximos } = await import("../web/politicos-teste.js");
  assert.equal(POLITICOS.length, 45);
  assert.equal(new Set(POLITICOS.map((q) => q.nome)).size, 45);
  assert.ok(POLITICOS.every((q) => BASES[q.base] && Math.abs(q.econ) <= 100 && Math.abs(q.cost) <= 100));
  assert.equal(politicosProximos(-100, -75, 1)[0].nome, "Eduardo Suplicy");
  assert.equal(politicosProximos(80, -90, 1)[0].nome, "Fernando Henrique Cardoso");
  assert.equal(politicosProximos(0, 0, 3).length, 3);
});

test("proximidade: lado oposto pesa mais e muda a ordem", () => {
  const eu = { econ: 20, cost: 20 };
  const longeDoMesmoLado = C.proximidade(eu, { econ: 60, cost: 60 });
  const pertoDoOutroLado = C.proximidade(eu, { econ: -18, cost: -18 });
  assert.equal(longeDoMesmoLado.distancia, 40);
  assert.equal(pertoDoOutroLado.distancia, 57); // sem o acréscimo seria 38, na frente
  assert.ok(longeDoMesmoLado.pct > pertoDoOutroLado.pct);
});

test("proximidade: no meio não há acréscimo, e o teto é 99", () => {
  assert.equal(C.proximidade({ econ: 5, cost: 5 }, { econ: -5, cost: -5 }).distancia, 10);
  assert.equal(C.proximidade({ econ: 40, cost: 0 }, { econ: -14, cost: 0 }, [1, 0]).distancia, 54);
  assert.equal(C.proximidade({ econ: 33, cost: -60 }, { econ: 33, cost: -60 }).pct, 99);
  assert.equal(C.proximidade({ econ: 100, cost: 100 }, { econ: -100, cost: -100 }).pct, 0);
});

test("figuras e políticos usam a mesma conta", async () => {
  const { politicosProximos } = await import("../web/politicos-teste.js");
  const eu = { econ: 40, cost: -30 };
  const pesos = C.pesosDaBussola(["economia"]);
  for (const q of [...figurasProximas(eu.econ, eu.cost, 999, pesos), ...politicosProximos(eu.econ, eu.cost, 999, pesos)]) {
    assert.equal(q.pct, C.proximidade(eu, q, pesos).pct, q.nome);
  }
  const [f] = figurasProximas(eu.econ, eu.cost, 1);
  assert.equal(figurasProximas(f.econ, f.cost, 1)[0].pct, 99);
});

test("foto do destaque: o rosto de cada foto cabe inteiro na zona clara do cartão", async () => {
  const { encaixeDaFoto, ZONA_DO_ROSTO: z } = await import("../web/cartao-encaixe.js");
  const { readFileSync, readdirSync } = await import("node:fs");
  const pasta = new URL("../web/fotos-destaque/", import.meta.url);
  const creditos = JSON.parse(readFileSync(new URL("creditos.json", pasta)));
  const fotos = readdirSync(pasta).filter((a) => a.endsWith(".jpg"));
  assert.deepEqual(creditos.map((c) => c.arquivo).sort(), fotos.sort(), "toda foto tem crédito e caixa do rosto");
  for (const { arquivo, rosto } of creditos) {
    assert.equal(rosto?.length, 4, `${arquivo} sem caixa do rosto`);
    const e = encaixeDaFoto(1080, 1080, rosto);
    const [x0, y0, x1, y1] = rosto.map((v, i) => (i % 2 ? e.y : e.x) + v * e.escala);
    assert.ok(x0 >= z.x0 - 0.5 && x1 <= z.x1 + 0.5 && y0 >= z.y0 - 0.5 && y1 <= z.y1 + 0.5, `${arquivo} sai da zona`);
    assert.ok(x1 - x0 >= 240, `${arquivo} fica pequeno demais`);
  }
});

// Gerador com semente fixa: o teste dá sempre o mesmo resultado.
function mulberry32(a) {
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

test("cobertura: os nomes aparecem e quase todo visitante tem alguém perto", async () => {
  const { POLITICOS } = await import("../web/politicos-teste.js");
  const N = 20000;
  const listas = { figura: FIGURAS, politico: POLITICOS };
  const sorteio = mulberry32(1);
  const corta = (v) => Math.max(-100, Math.min(100, v));
  const normal = () => corta(40 * Math.sqrt(-2 * Math.log(1 - sorteio())) * Math.cos(2 * Math.PI * sorteio()));
  const geradores = { A: () => corta(200 * sorteio() - 100), B: normal };
  for (const [conjunto, sortear] of Object.entries(geradores)) {
    const vezes = new Map([...FIGURAS, ...POLITICOS].map((q) => [q, 0]));
    const longe = { figura: 0, politico: 0 };
    for (let i = 0; i < N; i++) {
      const eu = { econ: sortear(), cost: sortear() };
      for (const [tipo, lista] of Object.entries(listas)) {
        const tres = lista.map((q) => ({ q, ...C.proximidade(eu, q, [1, 1]) }))
          .sort((a, b) => a.distancia - b.distancia).slice(0, 3);
        for (const { q } of tres) vezes.set(q, vezes.get(q) + 1);
        if (tres[0].pct < 88) longe[tipo]++;
      }
    }
    const raros = [...vezes].filter(([, n]) => n < N * 0.005).map(([q]) => q);
    if (conjunto === "A") {
      console.log(`cobertura A: abaixo de 88%: figuras ${(100 * longe.figura) / N}%, políticos ${(100 * longe.politico) / N}%`);
      assert.deepEqual(raros.map((q) => q.nome), []);
      assert.ok(longe.figura <= N * 0.1);
      assert.ok(longe.politico <= N * 0.2);
    } else {
      console.log(`cobertura B: nomes de canto que quase não aparecem: ${raros.map((q) => q.nome).join(", ")}`);
      assert.deepEqual(raros.filter((q) => Math.hypot(q.econ, q.cost) < 100).map((q) => q.nome), []);
    }
  }
});
