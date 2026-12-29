// Página de detalhe de uma proposta (#/proposta/{id}). Só dados oficiais e regras fixas.
import { telaAgora } from "./rotas.js";
import {
  botaoEnviar,
  aviso, avisoDeCopia, carregarDeputados, diaLegivel, get, h, linhaMeuVoto, linhaPasso, linkFora, linkOficial, listaVotos, placar, seletorDeputado, semear,
} from "./pautas.js";
import { chaveMateria, citacao, classificar, norm, placarDe, tituloSimples } from "./pautas-regras.js";
import { getJSON } from "./cargos.js";
import { icone } from "./icones.js";
import { andamento, marcos, TIPOS_EXPLICADOS } from "./proposta-regras.js";

const dataCurta = (iso) => (iso ? `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}` : "");

const secao = (titulo, ...filhos) => h("div", null, h("h2", null, titulo), ...filhos);

/** Seção que carrega sozinha e oferece nova tentativa se a Câmara falhar. */
function secaoAssincrona(titulo, carregar) {
  const corpo = h("div", null);
  async function rodar() {
    corpo.replaceChildren(h("p", { class: "pt-carregando" }, "Carregando…"));
    try {
      corpo.replaceChildren(...[await carregar()].flat().filter(Boolean));
    } catch {
      corpo.replaceChildren(aviso("A Câmara não respondeu.", rodar));
    }
  }
  rodar();
  return { el: secao(titulo, corpo), rodar };
}

function porPartido(votos) {
  const partidos = new Map();
  for (const v of votos) {
    const sigla = v.deputado_?.siglaPartido || "Sem partido";
    const n = partidos.get(sigla) || { sim: 0, nao: 0, total: 0 };
    const t = norm(v.tipoVoto);
    if (t === "sim") n.sim++;
    else if (t === "nao") n.nao++;
    n.total++;
    partidos.set(sigla, n);
  }
  return h(
    "ul",
    { class: "pt-partidos" },
    ...[...partidos]
      .sort((a, b) => b[1].total - a[1].total)
      .map(([sigla, n]) =>
        h(
          "li",
          null,
          h("span", null, sigla),
          h(
            "div",
            { class: "pt-barra", "aria-hidden": "true" },
            h("span", { class: "sim", style: `width:${(100 * n.sim) / n.total}%` }),
            h("span", { class: "nao", style: `width:${(100 * n.nao) / n.total}%` })
          ),
          h("span", null, `${n.sim} sim, ${n.nao} não`)
        )
      )
  );
}

/** Votações da proposta nos arquivos do site, no mandato em tela: a API da Câmara quase não tem as antigas. */
async function doArquivo(prop) {
  const [vots, materias] = await Promise.all(["data/votacoes.json", "data/materias.json"].map((u) => getJSON(u).catch(() => null)));
  if (!vots || !materias) return null;
  const codigo = chaveMateria({ sigla: prop.siglaTipo, numero: prop.numero, ano: prop.ano });
  const itens = vots.filter((v) => {
    const m = materias[v.id.split("-")[0]];
    return m && (m[3] === prop.id || chaveMateria({ sigla: m[0], numero: m[1], ano: m[2] }) === codigo);
  });
  if (!itens.length) return null;
  return [
    h("ol", { class: "pt-passos" }, ...itens.sort((a, b) => a.data.localeCompare(b.data)).map((v) => {
      const nums = placarDe(v);
      return linhaPasso(dataCurta(v.data), `${classificar(v.descricao, v.aprovacao).frase}${nums ? `: ${nums[0]} Sim e ${nums[1]} Não` : ""}`);
    })),
    h("p", { class: "pt-nota" }, "O voto de cada deputado está no perfil dele, na aba “Como votou”."),
  ];
}

/** Votações do Plenário sobre esta proposta, com o placar da mais importante que teve voto registrado. */
async function votacoes(prop) {
  const mesma = (c) =>
    !c || (c.numero === Number(prop.numero) && c.ano === Number(prop.ano) && c.sigla === prop.siglaTipo.replace("PDC", "PDL"));
  // A Câmara às vezes arquiva a votação sob outra proposta: procura também,
  // entre as mais recentes, as que citam este número no texto (mesma regra das Pautas).
  const [proprias, recentes] = await Promise.all([
    get(`/proposicoes/${prop.id}/votacoes`, 120_000),
    get("/votacoes?itens=100&ordem=DESC&ordenarPor=dataHoraRegistro", 60_000).catch(() => []),
  ]);
  const base = (v) => String(v.id).split("-")[0];
  const citadas = new Set(
    (recentes || [])
      .filter((v) => {
        const c = citacao(v.descricao);
        return c && mesma(c);
      })
      .map(base)
  );
  const porId = new Map(
    [...(proprias || []), ...(recentes || []).filter((v) => citadas.has(base(v)))].map((v) => [v.id, v])
  );
  const todas = [...porId.values()]
    .filter((v) => v.siglaOrgao === "PLEN" && mesma(citacao(v.descricao)))
    .map((v) => ({ ...v, info: classificar(v.descricao, v.aprovacao) }));

  if (!todas.length) return (await doArquivo(prop)) || h("p", { class: "pt-nota" }, "Não encontramos votação desta proposta no Plenário.");

  const candidatas = [...todas]
    .sort((a, b) => b.info.peso - a.info.peso || b.dataHoraRegistro.localeCompare(a.dataHoraRegistro))
    .slice(0, 4);
  let principal = null;
  let votos = [];
  let falhou = false;
  for (const v of candidatas) {
    try {
      const lista = await get(`/votacoes/${encodeURIComponent(v.id)}/votos`);
      if (lista?.length) {
        principal = v;
        votos = lista;
        break;
      }
    } catch {
      falhou = true;
    }
  }

  const historico = h(
    "details",
    { class: "pt-dobra" },
    h("summary", null, todas.length === 1 ? "A votação no Plenário" : `Todas as votações no Plenário (${todas.length})`),
    h(
      "ol",
      { class: "pt-passos" },
      ...[...todas]
        .sort((a, b) => a.dataHoraRegistro.localeCompare(b.dataHoraRegistro))
        .map((v) => linhaPasso(dataCurta(v.dataHoraRegistro), v.info.frase, v.descricao))
    )
  );

  if (!principal) {
    const guardadas = await doArquivo(prop);
    if (guardadas) return guardadas;
    return [
      h(
        "p",
        { class: "pt-nota" },
        falhou
          ? "Não conseguimos carregar o placar agora."
          : "Não encontramos registro de como cada deputado votou."
      ),
      historico,
    ];
  }

  const meu = h("div", null);
  const desenharMeu = () => meu.replaceChildren(...[linhaMeuVoto(votos)].filter(Boolean));
  desenharMeu();

  return h(
    "div",
    { class: "pt-card" },
    h("p", { class: "pt-texto" }, h("strong", null, principal.info.frase), ` em ${dataCurta(principal.dataHoraRegistro)}`),
    placar(votos),
    seletorDeputado(desenharMeu),
    meu,
    h("details", { class: "pt-dobra" }, h("summary", null, "Como votou cada partido"), porPartido(votos)),
    h("details", { class: "pt-dobra" }, h("summary", null, "Como votou cada deputado"), listaVotos(votos)),
    historico
  );
}

async function pessoas(prop, autores) {
  const deputados = await carregarDeputados().catch(() => []);
  const conhecidos = new Map(deputados.map((d) => [d.id, d]));
  const nome = (id, texto) => (conhecidos.has(id) ? h("a", { href: `#/deputado/${id}` }, texto) : texto);
  const idDe = (uri) => Number(uri?.match(/\/deputados\/(\d+)/)?.[1]);

  const linhas = [];
  if (autores.length) {
    const primeiros = autores.slice(0, 5).flatMap((a, i) => [i ? ", " : "", nome(idDe(a.uri), a.nome)]);
    linhas.push(
      h("p", { class: "pt-texto" }, h("strong", null, "Quem propôs: "), ...primeiros,
        autores.length > 5 ? ` e mais ${autores.length - 5}` : "")
    );
  }
  const idRelator = idDe(prop.statusProposicao?.uriUltimoRelator);
  if (idRelator) {
    const d = conhecidos.get(idRelator) || (await get(`/deputados/${idRelator}`).then((r) => r.ultimoStatus).catch(() => null));
    if (d) {
      linhas.push(h("p", { class: "pt-texto" }, h("strong", null, "Relator: "), nome(idRelator, `${d.nome} (${d.siglaPartido}/${d.siglaUf})`)));
    }
  }
  return linhas.length ? h("div", { class: "pt-card" }, ...linhas) : h("p", { class: "pt-nota" }, "A Câmara não informou a autoria.");
}

const GLOSSARIO = [
  ["Plenário", "A reunião de todos os 513 deputados."],
  ["Comissão", "Um grupo menor de deputados que estuda o assunto antes do Plenário."],
  ["Relator", "O deputado encarregado de analisar a proposta e recomendar o que fazer com ela."],
  ["Urgência", "Pedido para votar mais rápido, sem esperar todas as comissões."],
  ["Destaque", "Pedido para votar separadamente um trecho do texto."],
  ["Emenda", "Uma mudança sugerida no texto."],
  ["Sanção e veto", "Sanção é a assinatura do presidente, que transforma o projeto em lei. Veto é a recusa, total ou parcial."],
];

/** Votações abertas da mesma proposta no Plenário do Senado, achadas pelo número; null se não houver no mandato em tela. */
async function noSenado(codigo) {
  const itens = (await getJSON("data/senado/votacoes.json").catch(() => [])).filter((v) => v.id === codigo).sort((a, b) => b.data.localeCompare(a.data));
  if (!itens.length) return null;
  return secao("Como foi no Senado",
    h("ol", { class: "pt-passos" }, ...itens.slice(0, 5).map((v) => linhaPasso(dataCurta(v.data),
      `${v.aprovada == null ? "Votação" : v.aprovada ? "Aprovado" : "Rejeitado"}: ${v.placar[0]} Sim e ${v.placar[1]} Não. ${v.o_que}`))),
    linkFora(itens[0].url, "Ver no site do Senado"));
}

export async function paginaProposta(id) {
  const pagina = h("section", { class: "container section-pad pt" });
  const voltar = h("p", { class: "voltar" }, h("a", { class: "link", href: "#/pautas" }, icone("voltar", 16), "Todas as pautas"));

  async function carregar() {
    pagina.replaceChildren(voltar, h("h1", null, "Proposta"), h("p", { class: "pt-carregando" }, "Carregando…"));
    let prop;
    try {
      if (!/^\d+$/.test(id)) throw new Error("id inválido");
      semear(`tela=proposta&id=${id}`);
      prop = await get(`/proposicoes/${id}`, 120_000);
    } catch {
      pagina.replaceChildren(voltar, h("h1", null, "Proposta"), aviso("Não foi possível carregar esta proposta.", carregar));
      return;
    }

    const [autores, temas] = await Promise.all([
      get(`/proposicoes/${id}/autores`).catch(() => []),
      get(`/proposicoes/${id}/temas`).catch(() => []),
    ]);

    const codigo = `${prop.siglaTipo} ${prop.numero}/${prop.ano}`;
    const { titulo, altera } = tituloSimples(prop.ementa, 220);
    const tipo = TIPOS_EXPLICADOS[prop.siglaTipo];
    const situacao = prop.statusProposicao?.descricaoSituacao;
    const estado = andamento({
      sigla: prop.siglaTipo,
      situacao,
      orgao: prop.statusProposicao?.siglaOrgao,
      doSenado: autores.some((a) => norm(a.nome).startsWith("senado federal")),
      apensada: !!prop.uriPropPrincipal,
    });
    const principal = prop.uriPropPrincipal?.match(/\/(\d+)$/)?.[1];

    const senado = await noSenado(codigo);
    const voto = secaoAssincrona("Como votaram", () => votacoes(prop));
    const quem = secaoAssincrona("Quem está por trás", () => pessoas(prop, autores));
    const historia = secaoAssincrona("O que já aconteceu", async () => {
      const passos = marcos((await get(`/proposicoes/${id}/tramitacoes`, 120_000)) || []);
      return passos.length
        ? h("ol", { class: "pt-passos" }, ...passos.map((p) => linhaPasso(dataCurta(p.data), p.texto)))
        : h("p", { class: "pt-nota" }, "Sem marcos registrados.");
    });

    const blocos = [
      voltar,
      avisoDeCopia(`/proposicoes/${id}`),
      h("p", { class: "pt-texto" }, [codigo, tipo?.nome].filter(Boolean).join(", ")),
      h("h1", { class: "pt-ementa" }, titulo || codigo),
      altera ? h("p", { class: "pt-resumo" }, `Altera: ${altera}`) : null,
      tipo ? h("p", { class: "pt-texto" }, tipo.explica) : null,
      temas.length ? h("p", { class: "pt-texto" }, h("strong", null, "Assunto: "), temas.map((t) => t.tema).join(", ")) : null,
      h("div", { class: "pt-acoes" }, botaoEnviar(`#/proposta/${prop.id}`, titulo || codigo), linkOficial(prop.id)),
      secao(
        "Em que pé está",
        h("p", { class: "pt-resumo" }, estado.frase),
        principal ? h("p", null, h("a", { class: "pt-link", href: `#/proposta/${principal}` }, "Ver a proposta principal")) : null,
        estado.etapas.length
          ? h("ol", { class: "pt-caminho" }, ...estado.etapas.map((e) =>
              h("li", { class: e.estado, "aria-current": e.estado === "atual" ? "step" : null }, e.nome,
                e.estado === "atual" ? h("small", null, "está aqui") : null)))
          : null,
        situacao ? h("p", { class: "pt-nota" }, `Situação oficial: ${situacao}`) : null
      ),
      voto.el,
      senado,
      quem.el,
      historia.el,
      secao(
        "Texto oficial",
        h("p", { class: "pt-texto" }, prop.ementa || "Sem ementa publicada."),
        prop.urlInteiroTeor
          ? linkFora(prop.urlInteiroTeor, "Ler o texto completo (PDF)")
          : null
      ),
      h("details", { class: "pt-dobra pt-glossario" }, h("summary", null, "O que significam esses termos?"),
        h("dl", null, ...GLOSSARIO.flatMap(([t, d]) => [h("dt", null, t), h("dd", null, d)]))),
    ];
    pagina.replaceChildren(...blocos.filter(Boolean));
    if (telaAgora() === `#/proposta/${id}`) document.title = `${codigo}: ${tituloSimples(prop.ementa).titulo} | República Transparente`;
  }

  carregar();
  return pagina;
}
