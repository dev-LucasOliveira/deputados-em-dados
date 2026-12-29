// Soma dos mandatos de uma pessoa no mesmo cargo. Sem DOM: a página #/comparar e a prévia do link (api/_telas.mjs) usam a mesma conta.
// Total se soma; porcentagem se refaz com as contagens de cada mandato, nunca pela média; mandato sem o dado fica de fora e é dito.

const soma = (lista, f) => lista.reduce((t, x) => t + f(x), 0);
const MIN_DIAS_POR_ANO = 90; // o mesmo corte do collector para o ritmo anual

/** Porcentagem refeita: `parte` de `todo`, só nos mandatos em que a fonte permite a porcentagem. */
const refeita = (parte, todo) => (com) => {
  const base = soma(com, (x) => todo(x.m));
  return base > 0 ? { valor: (100 * soma(com, (x) => parte(x.m))) / base } : null;
};
/** Média que pesa cada mandato pelo tempo. */
const media = (peso) => (com, k) => {
  const total = soma(com, (x) => peso(x.dias));
  return total > 0 ? { valor: soma(com, (x) => x.m[k] * peso(x.dias)) / total } : null;
};
/** Total e, com as datas de todos os mandatos somados, quanto dá por ano. `ritmo` é o campo que já traz o valor anual do mandato. */
const total = (valorDe, ritmo) => (com, k) => {
  const valor = valorDe ? valorDe(com) : soma(com, (x) => x.m[k]);
  const dias = soma(com, (x) => x.dias || 0);
  if (com.some((x) => x.semDatas) || dias < MIN_DIAS_POR_ANO) return { valor, porAno: null };
  // Mandato sem o valor anual pronto entra pelo total dele: senão o "por ano" deixaria de fora um mandato que está no total.
  return { valor, porAno: ritmo ? soma(com, (x) => (x.m[ritmo] != null ? x.m[ritmo] * x.dias : x.m[k] * 365)) / dias : (valor * 365) / dias };
};

const CONTAS = {
  deputado: {
    participacao_votos: refeita((m) => m.votos, (m) => m.votacoes_janela),
    presenca_plenario: refeita((m) => m.presencas_plenario, (m) => m.sessoes_plenario),
    alinhamento_governo: refeita((m) => (m.alinhamento_governo * m.n_alinhamento_governo) / 100, (m) => m.n_alinhamento_governo),
    alinhamento_partido: refeita((m) => (m.alinhamento_partido * m.n_alinhamento_partido) / 100, (m) => m.n_alinhamento_partido),
    maioria_partido: refeita((m) => (m.maioria_partido * m.n_maioria_partido) / 100, (m) => m.n_maioria_partido),
    projetos_peso_autor_principal: total(null, "projetos_principal_por_ano"),
    projetos_peso: total(null, "projetos_peso_por_ano"),
    leis_principal: total(),
    leis_coautor: total(),
    cota_mensal: media((dias) => Math.max(1, Math.round(dias / 30.4))),
    equipe_mensal: media((dias) => dias),
    emendas_total: total(),
  },
  // As contagens do Senado vêm do arquivo de cada senador, em `contagens`: ver contagensDoSenado.
  senador: {
    votou_pct: refeita((m) => m.contagens.votou, (m) => m.contagens.contam),
    governo_pct: refeita((m) => m.contagens.comGoverno, (m) => m.contagens.pedidos),
    maioria_partido: refeita((m) => (m.maioria_partido * m.n_maioria_partido) / 100, (m) => m.n_maioria_partido),
    projetos_principal: total(),
    projetos: total(),
    pecs_principal: total(),
    pecs: total(),
    leis_principal: total(),
    leis_coautor: total(),
    // A proposta relatada em dois mandatos é uma só.
    relatorias: total((com) => new Set(com.flatMap((x) => x.m.contagens.relatorias)).size),
    cota_mensal: media((dias) => dias),
  },
};

/** O que falta na lista do Senado para refazer as porcentagens. `vots` só é preciso para o voto com o governo. */
export function contagensDoSenado(d, vots) {
  const v = d.votacoes;
  const pedidos = vots ? [...d.votos].map((voto, i) => [voto, vots[i]?.gov]).filter(([voto, gov]) => gov && (voto === "S" || voto === "N")) : [];
  return {
    ...d.m,
    leis_coautor: d.m.leis - d.m.leis_principal,
    contagens: {
      votou: v.votou, contam: v.votou + v.presente + v.atividade + v.faltou,
      comGoverno: pedidos.filter(([voto, gov]) => voto === gov).length, pedidos: pedidos.length,
      relatorias: d.relatorias.map((r) => r.id),
    },
  };
}

/** `mandatos` = [{ n, m, dias, semDatas }]. Devolve { medida: { valor, porAno, de } }, com `de` = os mandatos que têm o dado; null se nenhum tem. */
export function somarCarreira(cargo, mandatos) {
  return Object.fromEntries(Object.entries(CONTAS[cargo]).map(([k, conta]) => {
    const com = mandatos.filter((x) => x.m[k] != null);
    const feito = com.length ? conta(com, k) : null;
    return [k, feito && { ...feito, de: com.map((x) => x.n) }];
  }));
}

/** "2011 a 2027" ou, com intervalo, "1995 a 2007 e 2023 a 2027". */
export function anosDosMandatos(ns) {
  const trechos = [];
  for (const n of [...ns].sort((a, b) => a - b)) {
    if (trechos.at(-1)?.[1] === n - 1) trechos.at(-1)[1] = n;
    else trechos.push([n, n]);
  }
  const textos = trechos.map(([de, ate]) => `${2023 + 4 * (de - 57)} a ${2027 + 4 * (ate - 57)}`);
  return textos.length < 2 ? textos.join("") : `${textos.slice(0, -1).join(", ")} e ${textos.at(-1)}`;
}

// ---------- Quem governa ----------
// Aqui a carreira não é uma soma: cada mandato aparece separado. Só se somam os atos que se contam (projetos, vetos).
// `mandatos` = [{ n: ano da eleição, g: { inicio, fim, ate, dias } }]; sem `g`, valem os quatro anos depois da eleição.

const ultimoAno = ({ n, g }) => (!g ? n + 4 : Number(g.fim.slice(0, 4)) - (g.fim.slice(5) < "01-15" ? 1 : 0)); // a posse passou a ser em 5 de janeiro
const emAndamento = ({ g }) => Boolean(g && g.ate < g.fim);
/** O último ano que a pessoa governou do começo ao fim: 2015 para quem saiu em maio de 2016. */
export const ultimoAnoInteiro = (m) => ultimoAno(m) - (m.g && m.g.fim.slice(5) >= "01-15" && m.g.fim.slice(5) < "12-31" ? 1 : 0);

/** Mandatos seguidos juntos: [{ de, ate, hoje }], do mais antigo ao mais novo. */
export function trechosNoGoverno(mandatos) {
  const trechos = [];
  for (const m of [...mandatos].sort((a, b) => a.n - b.n)) {
    const [de, ate, hoje] = [m.n + 1, ultimoAno(m), emAndamento(m)];
    if (trechos.at(-1)?.ate === de - 1) Object.assign(trechos.at(-1), { ate, hoje });
    else trechos.push({ de, ate, hoje });
  }
  return trechos;
}
/** "2003 a 2010 e 2023 a hoje". */
export function anosNoGoverno(mandatos) {
  const textos = trechosNoGoverno(mandatos).map(({ de, ate, hoje }) => `${de} a ${hoje ? "hoje" : ate}`);
  return textos.length < 2 ? textos.join("") : `${textos.slice(0, -1).join(", ")} e ${textos.at(-1)}`;
}

/** Um ponto por mandato, na ordem do tempo e com as duas pessoas juntas, para cartaoNoTempo (visual.js). `ver(mandato, lado, posição)` traz o que se mostra dele, ou nada. */
export const pontosNoTempo = (lados, ver) => lados.flatMap((l, lado) => l.mandatos.map((m, j) => ({ nome: l.nome, lado, n: m.n, anos: anosNoGoverno([m]), ...ver(m, lado, j) }))).sort((a, b) => a.n - b.n);

/** Soma de um ato nos mandatos que têm o dado: { valor, porAno, de } ou, com `todo`, { valor em %, parte, todo, de }; null se nenhum tem. */
export function somarAtos(mandatos, quantos, todo) {
  const de = mandatos.filter(({ g }) => g && quantos(g) != null && (!todo || todo(g) != null));
  if (!de.length) return null;
  const parte = soma(de, ({ g }) => quantos(g));
  if (todo) {
    const base = soma(de, ({ g }) => todo(g));
    return base ? { valor: (100 * parte) / base, parte, todo: base, de } : null;
  }
  const dias = soma(de, ({ g }) => g.dias);
  return { valor: parte, porAno: dias >= 365 ? (parte * 365.25) / dias : null, de };
}
