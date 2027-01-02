// Teste "O que você pensa" (#/pensa). app.js entrega os dados dos deputados em `ctx`, para não criar importação circular.
import { blocoDoCartao, cartaoPensa, FRASES, iniciaisDe } from "./cartao-imagem.js";
import { conhecidosPrimeiro } from "./conhecidos.js";
import { figurasProximas } from "./figuras.js";
import { politicosProximos } from "./politicos-teste.js";
import { blocoPrecisao, PRECISAO_PENSA, textoDaPrecisao } from "./precisao.js";
import { h, linkFora } from "./pautas.js";
import * as conta from "./pensa-conta.js";
import { EIXOS } from "./pensa-dados.js";
import { real, trocarEndereco } from "./rotas.js";

const CHAVE = "pensa";
const OPCOES = [[-2, "Discordo totalmente"], [-1, "Discordo"], [0, "Depende"], [1, "Concordo"], [2, "Concordo totalmente"]];
const textoDaResposta = (v) => OPCOES.find(([n]) => n === v)[1].toLowerCase();

const novo = () => ({ fila: [], respostas: {}, i: 0, temas: null, eu: null });
function ler() {
  try {
    const e = JSON.parse(sessionStorage.getItem(CHAVE));
    if (e && e.fila.every((id) => conta.afirmacao(id))) return e;
  } catch { /* sem armazenamento ou guardado de outra versão */ }
  return novo();
}
const guardar = (e) => { try { sessionStorage.setItem(CHAVE, JSON.stringify(e)); } catch { /* só não sobrevive ao recarregar */ } };

export function paginaPensa(params, ctx) {
  const area = h("div", {});
  const recebido = conta.decodificar(params.get("r"));
  if (recebido) {
    area.append(resultado(recebido, ctx, { recebido: true }));
    return area;
  }
  let estado = ler();

  // Foco e vista no novo título, como nos jogos.
  function mostrar(no) {
    area.replaceChildren(no);
    const titulo = area.querySelector(".quiz-title") ?? area.querySelector("h1, h2");
    if (!titulo || !area.isConnected) return;
    titulo.tabIndex = -1;
    titulo.focus({ preventScroll: true });
    titulo.scrollIntoView({ block: "nearest" });
    window.scrollTo(0, 0);
  }
  const ir = () => { guardar(estado); mostrar(tela()); };

  function tela() {
    if (!estado.fila.length) return inicio();
    if (estado.eu == null && estado.i === 0) return autoposicao();
    if (estado.i < estado.fila.length) return pergunta();
    if (estado.temas === null) return escolherTemas();
    const pos = conta.posicoes(estado.respostas);
    return resultado(pos, ctx, {
      respostas: estado.respostas,
      temas: estado.temas,
      eu: estado.eu,
      total: estado.fila.length,
      continuar: () => {
        estado.fila = [...estado.fila, ...conta.proximasPerguntas(estado.fila, estado.respostas)];
        ir();
      },
      voltar: () => { estado.i = estado.fila.length - 1; ir(); },
      recomecar: () => { estado = novo(); trocarEndereco("#/pensa"); ir(); },
    });
  }

  function inicio() {
    return secao(
      h("h1", { class: "titulo-lg" }, "O que você pensa"),
      h("p", { class: "lead-copy" }, "Responda o que acha e veja onde você fica em 8 temas."),
      h("p", { class: "lead-copy" }, "São 24 afirmações para começar. Depois você pode continuar. Nada é enviado nem salvo em servidor."),
      h("ul", { class: "precisao-niveis" }, conta.NIVEIS.map((n) => h("li", {}, h("span", {}, `${n} afirmações`), blocoPrecisao(h, "pensa", n)))),
      h("div", { class: "pensa-acoes" }, h("button", { type: "button", class: "btn-dark", onclick: () => { estado.fila = conta.primeirasPerguntas(); estado.i = 0; ir(); } }, "Começar")),
      h("p", { class: "nota-pequena" }, "Quer responder votações reais? ", h("a", { class: "link", href: "#/afinidade" }, "Fazer o teste Como você votaria"))
    );
  }

  function autoposicao() {
    const opcoes = [...conta.NOMES.map((nome, i) => [i, nome]), [-1, "Não sei ou não me encaixo"]];
    return secao(
      h("h1", { class: "nota-pequena pensa-nome" }, "O que você pensa"),
      h("div", { class: "quiz-card" },
        h("h2", { class: "quiz-title" }, "Antes de começar: onde você se coloca hoje?"),
        h("p", { class: "nota-pequena" }, "É opcional, não muda o resultado e não vai para o link."),
        h("div", { class: "pensa-opcoes", role: "group", "aria-label": "Onde você se coloca" },
          opcoes.map(([v, texto]) => h("button", { type: "button", class: "pensa-opcao", onclick: () => { estado.eu = v; ir(); } }, texto))),
        h("button", { type: "button", class: "quiz-skip", onclick: () => { estado.eu = -1; ir(); } }, "Pular"))
    );
  }

  function pergunta() {
    const a = conta.afirmacao(estado.fila[estado.i]);
    const tema = EIXOS.find((e) => e.id === a.eixo).nome;
    const total = estado.fila.length;
    const atual = estado.respostas[a.id];
    return secao(
      h("h1", { class: "nota-pequena pensa-nome" }, "O que você pensa"),
      h(
        "div",
        { class: "quiz-card" },
        h("p", { class: "quiz-meta", "aria-live": "polite" }, `Pergunta ${estado.i + 1} de ${total}, tema ${tema}`),
        h("progress", { class: "pensa-progresso", max: total, value: estado.i, "aria-label": "Perguntas respondidas" }),
        total > 24 && estado.i >= 24 && estado.i < 28 && h("p", { class: "nota-pequena" }, "As próximas perguntas são dos temas em que sua resposta ainda está incerta."),
        h("h2", { class: "quiz-title" }, a.texto),
        h("details", { class: "quiz-edu" }, h("summary", {}, "Entenda"), h("div", { class: "quiz-edu-body" }, h("p", { class: "quiz-edu-context" }, a.entenda))),
        h(
          "div",
          { class: "pensa-opcoes", role: "group", "aria-label": "Sua resposta" },
          OPCOES.map(([v, texto]) => h("button", {
            type: "button",
            class: "pensa-opcao",
            "aria-pressed": String(atual === v),
            onclick: () => { estado.respostas[a.id] = v; estado.i++; ir(); },
          }, texto))
        ),
        estado.i > 0 && h("button", { type: "button", class: "quiz-skip", onclick: () => { estado.i--; ir(); } }, "Voltar")
      )
    );
  }

  function escolherTemas() {
    const escolhidos = new Set();
    const seguir = (lista) => { estado.temas = lista; ir(); };
    const confirmar = h("button", { type: "button", class: "btn-dark", onclick: () => seguir([...escolhidos]) }, "Ver meu resultado");
    return secao(
      h("h2", { class: "titulo-lg" }, "Quais destes temas mais pesam para você?"),
      h("p", { class: "lead-copy" }, "Escolha até 3. Eles valem o dobro na comparação com figuras e deputados e não mudam sua posição."),
      h(
        "div",
        { class: "pensa-temas", role: "group", "aria-label": "Temas" },
        EIXOS.map((e) => h("button", {
          type: "button",
          class: "pt-chip",
          "aria-pressed": "false",
          onclick: (ev) => {
            const b = ev.currentTarget;
            if (escolhidos.has(e.id)) escolhidos.delete(e.id);
            else if (escolhidos.size < 3) escolhidos.add(e.id);
            b.setAttribute("aria-pressed", String(escolhidos.has(e.id)));
          },
        }, e.nome))
      ),
      h("div", { class: "pensa-acoes" }, confirmar, h("button", { type: "button", class: "quiz-skip", onclick: () => seguir([]) }, "Pular"))
    );
  }

  area.append(tela());
  return area;
}

const secao = (...filhos) => h("section", { class: "teste-faixa pensa-secao" }, h("div", { class: "container pensa-largura" }, ...filhos));

// ---------- Resultado ----------
function resultado(pos, ctx, { recebido = false, respostas, temas = [], eu, total, continuar, voltar, recomecar }) {
  const g = conta.geral(pos);
  const p = conta.rotuloPrincipal(pos);
  const defendeu = respostas ? conta.retrato(respostas, temas) : [];
  const autoposicao = recebido ? null : conta.linhaDaAutoposicao(eu, pos);
  const completo = total >= conta.NIVEIS.at(-1);
  const proximo = total && conta.NIVEIS.find((n) => n > total);
  const figuras = figurasProximas(g.economia.valor, g.costumes.valor, 3, conta.pesosDaBussola(temas));
  const politicos = politicosProximos(g.economia.valor, g.costumes.valor, 3, conta.pesosDaBussola(temas));
  const principal = conta.principalDe(figuras, politicos);
  const votos = comparar(pos, ctx, temas);
  // Quem está no destaque não se repete nas listas; o cartão em imagem segue com as listas completas.
  const semDestaque = (lista) => lista.filter((x) => x.nome !== principal?.nome);

  const tela = secao(
    principal && h("p", { class: "nota-pequena pensa-topo-nota" }, "Proximidade estimada pelo site, pelo que é público. Não é rótulo nem apoio a ninguém. ", h("a", { class: "link", href: "#/metodologia" }, "Como estimamos")),
    !recebido && blocoPrecisao(h, "pensa", total),
    p.vizinho && h("p", { class: "nota-pequena" }, `Perto de ${p.vizinho}.${!recebido && !completo ? " Responda mais perguntas para confirmar." : ""}`),

    // 2. Onde fica (a margem de cima do par vem do título)
    h(
      "div",
      { class: "pensa-col-onde" },
      h("h2", { class: "titulo-md pensa-titulo" }, recebido ? "Onde fica quem te mandou" : "Onde você fica"),
      h("div", { class: "pensa-onde" },
        regua("Economia", ["mais Estado", "mais mercado"], g.economia),
        regua("Costumes", ["mais liberdade", "mais tradição"], g.costumes),
        regua("Regras", ["mais autonomia", "mais controle"], pos.liberdade),
        conta.tracoDoEstado(pos.liberdade) && h("p", { class: "nota-pequena" }, conta.tracoDoEstado(pos.liberdade)))
    ),
    defendeu.length > 0 && h("div", { class: "pensa-retrato" }, h("h2", { class: "pensa-subtitulo" }, "O que você defendeu"), h("ul", {}, defendeu.map((f) => h("li", {}, f)))),
    autoposicao && h("p", { class: "pensa-autoposicao" }, autoposicao),
    recebido && h("div", { class: "pensa-acoes" }, h("a", { class: "btn-dark", href: "#/pensa" }, "Fazer o meu teste")),
    proximo && h(
      "div",
      { class: "pensa-precisao" },
      h("p", {}, PRECISAO_PENSA[proximo] > PRECISAO_PENSA[total] ? `Continue e o resultado fica mais certo. ${textoDaPrecisao("pensa", proximo)}.` : "Continue até o teste completo."),
      h("button", { type: "button", class: "btn-dark", onclick: continuar }, `Continuar até ${proximo} perguntas`),
      h("p", { class: "nota-pequena" }, "As próximas perguntas são dos temas em que sua resposta ainda está incerta.")
    ),
    !recebido && h("a", { class: "link", href: "#pensa-compartilhar", onclick: (e) => { e.preventDefault(); document.getElementById("pensa-compartilhar")?.scrollIntoView(); } }, "Compartilhar meu resultado"),

    // 3. Temas
    h(
      "div",
      { class: "pensa-col-temas" },
      h("h2", { class: "titulo-md pensa-titulo" }, "Os 8 temas"),
      h("p", { class: "nota-pequena" }, `A barra mostra para que lado e com que força.${recebido ? "" : " Toque num tema para ver por que deu isso."}`),
      h("div", { class: "pensa-linhas" }, EIXOS.map((e) => blocoEixo(e, pos[e.id], respostas)))
    ),

    // 4. Figuras e políticos conhecidos, em listas separadas
    h(
      "div",
      { class: "pensa-listas" },
      h(
        "div",
        {},
        h("h2", { class: "titulo-md pensa-titulo" }, "Figuras históricas mais próximas"),
        h("ul", { class: "figuras-lista" }, semDestaque(figuras).map((f) => h(
          "li",
          {},
          fotoDe(f),
          h("div", {}, h("strong", {}, f.nome), h("span", { class: "nota-pequena" }, `${f.quem}, ${f.epoca}, ${f.pct}% de proximidade`), h("span", {}, f.porque), creditoDe(f))
        ))),
        h("p", { class: "nota-pequena" }, "Estimativa aproximada do site, pelo que cada pessoa escreveu ou fez. ", h("a", { class: "link", href: "#/metodologia" }, "Como estimamos"))
      ),
      h(
        "div",
        {},
        h("h2", { class: "titulo-md pensa-titulo" }, "Políticos conhecidos mais próximos"),
        h("ul", { class: "figuras-lista" }, semDestaque(politicos).map((q) => h(
          "li",
          {},
          fotoDe(q),
          h("div", {}, h("strong", {}, q.nome), h("span", { class: "nota-pequena" }, `${q.quem}, ${q.pct}% de proximidade`), creditoDe(q))
        ))),
        h("p", { class: "nota-pequena" }, "Estimativa aproximada do site, por votos, atos, planos de governo e declarações públicas. ", h("a", { class: "link", href: "#/metodologia" }, "Como estimamos"))
      )
    ),

    // 5. Votos reais
    votos && blocoDeputados(votos, ctx, recebido),

    // 6. Compartilhar
    !recebido && h(
      "div",
      { id: "pensa-compartilhar" },
      h("h2", { class: "titulo-md pensa-titulo" }, "Compartilhar"),
      blocoDoCartao({
        desenhar: async () => cartaoPensa({
          nome: p.nome,
          linhas: p.linhas,
          economia: conta.rotuloEconomia(g.economia),
          costumes: conta.rotuloCostumes(g.costumes),
          estado: conta.rotuloEstado(pos.liberdade),
          temas: EIXOS.map((e) => ({ id: e.id, nome: e.nome, cartao: e.cartao, valor: pos[e.id].valor, pct: conta.pendor(e, pos[e.id]).pct })),
          ponto: { x: g.economia.valor, y: g.costumes.valor },
          regra: pos.liberdade.valor,
          figuras,
          politicos,
          principal: await comDestaque(principal),
          total,
        }),
        arquivo: "o-que-eu-penso.png",
        titulo: "Meu resultado em O que você pensa",
        texto: `Minhas respostas ficam mais perto de ${p.nome}. Descubra o seu:`,
        url: `${location.origin}${real(`#/pensa?r=${conta.codificar(pos)}`)}`,
        alt: `Cartão em pé com seu resultado: suas respostas ficam mais perto de ${p.nome}, com sua posição na economia e nos costumes, figuras parecidas e os 8 temas.${principal ? ` Quem pensa mais parecido: ${principal.nome}, ${principal.pct}% de proximidade.` : ""}`,
      }),
      h("div", { class: "pensa-acoes" }, h("button", { type: "button", class: "quiz-skip", onclick: voltar }, "Rever a última resposta"), h("button", { type: "button", class: "quiz-skip", onclick: recomecar }, "Recomeçar"))
    )
  );
  tela.classList.add("pensa-resultado");
  tela.prepend(topo(p, principal, recebido));
  return tela;
}

// Quem não tem a foto pequena da lista usa o recorte do rosto da foto de destaque (fotos-destaque/p/), com o crédito dela.
const imgDe = (src, loading) => h("img", { src, alt: "", width: 150, height: 150, loading });
const linhaCredito = (autor, licenca, origem) => [`Foto: ${autor}, `, h("span", { class: "pensa-licenca" }, licenca), ", ", linkFora(origem, "origem")];
const fotoDe = ({ nome, foto }, loading = "lazy") => {
  const caixa = h("span", { class: "figura-foto", "aria-hidden": "true" }, foto ? imgDe(foto, loading) : iniciaisDe(nome));
  if (!foto) fotoDeDestaque(nome).then((d) => d && caixa.replaceChildren(imgDe(d.foto.replace("/fotos-destaque/", "/fotos-destaque/p/"), loading)));
  return caixa;
};

const creditoDe = ({ nome, foto, creditoFoto: c }) => {
  if (c) return h("span", { class: "nota-pequena" }, ...linhaCredito(c.autor, c.licenca, c.origem));
  if (foto) return null;
  const linha = h("span", { class: "nota-pequena" });
  fotoDeDestaque(nome).then((d) => d && linha.replaceChildren(...linhaCredito(d.credito.autor, d.credito.licenca, d.credito.fonte)));
  return linha;
};

// Reaproveita o cartão das listas; o crédito da foto aparece na lista em que a pessoa está.
// Fotos tratadas para o destaque (fundo escuro, pessoa de frente), com a caixa do rosto. Só alguns nomes têm.
let destaques;
const fotoDeDestaque = (nome) => (destaques ??= fetch("/fotos-destaque/creditos.json").then((r) => (r.ok ? r.json() : [])).catch(() => []))
  .then((lista) => lista.find((x) => x.nome === nome))
  .then((x) => x && { foto: `/fotos-destaque/${x.arquivo}`, rosto: x.rosto, credito: x });
// O que foi feito na imagem e muda o que se vê, em poucas palavras; a lista completa está na metodologia.
const notaDoTratamento = (t) => [
  /representação artística/.test(t) && "representação artística",
  /cor reconstituída|colorida/.test(t) && "cor reconstituída",
  /nitidez recuperada/.test(t) && "nitidez recuperada",
].filter(Boolean);
const creditoDoDestaque = (c) => h(
  "p",
  { class: "pensa-topo-credito" },
  `Foto: ${c.autor}, ${[c.licenca, ...notaDoTratamento(c.tratamento)].join(", ")}. `,
  linkFora(c.fonte, "Fonte"),
  " ",
  h("a", { href: "#/metodologia?ver=fotos" }, "Créditos das fotos")
);
const comDestaque = async (principal) => (principal ? { ...principal, ...(await fotoDeDestaque(principal.nome)) } : principal);

// Topo preto, como no cartão: rótulo grande e, à direita, quem pensa mais parecido, com a foto ao fundo quando existe.
function topo(p, principal, recebido) {
  const [primeira, ...resto] = p.nome.split(" ");
  const caixa = h("div", { class: "pensa-topo" }, h(
    "div",
    { class: "container pensa-largura" },
    h("p", { class: "pensa-topo-marca" }, recebido ? "Resultado de quem te mandou este link" : "Seu resultado"),
    h("p", { class: "pensa-antes" }, recebido ? "As respostas de quem te mandou ficam mais perto de" : "Suas respostas ficam mais perto de"),
    h("h1", { class: "pensa-rotulo" }, resto.length ? [primeira, " ", h("span", {}, resto.join(" "))] : h("span", {}, primeira)),
    (p.linhas.length ? p.linhas : [FRASES[p.nome]].filter(Boolean)).map((linha) => h("p", { class: "pensa-frase" }, linha)),
    principal && h(
      "div",
      { class: "pensa-topo-quem" },
      fotoDe(principal, "eager"),
      h("p", {}, h("span", {}, recebido ? "Quem pensa mais parecido com quem te mandou" : "Quem pensa mais parecido com você"), h("strong", {}, principal.nome), h("span", { class: "pensa-topo-pct" }, `${principal.pct}% de proximidade`))
    )
  ));
  if (principal) fotoDeDestaque(principal.nome).then((d) => {
    if (!d) return;
    const [x0, y0, x1, y1] = d.rosto;
    const img = h("img", { class: "pensa-topo-foto", src: d.foto, alt: "", style: `object-position:${((x0 + x1) / 21.6).toFixed(0)}% ${((y0 + y1) / 21.6).toFixed(0)}%` });
    img.onload = () => {
      caixa.prepend(img);
      caixa.querySelector(".container").append(creditoDoDestaque(d.credito));
      caixa.classList.add("com-foto");
      caixa.style.setProperty("--rosto-fim", (y1 / 1080).toFixed(3));
      // Onde o título (ou a última frase) termina: no celular a foto começa dali. Refaz quando o tamanho muda.
      const quem = caixa.querySelector(".pensa-topo-quem");
      new ResizeObserver(() => caixa.style.setProperty("--texto-fim", `${Math.ceil(quem.previousElementSibling.getBoundingClientRect().bottom - caixa.getBoundingClientRect().top)}px`)).observe(caixa);
    };
  });
  return caixa;
}

const lugar = (v) => (Math.max(-100, Math.min(100, v)) + 100) / 2;

// Trilho com o ponto (posição), o trecho em que ela pode variar e o nome das duas pontas.
// `doCentro`: a faixa dourada vai do meio até o ponto (como no cartão); sem ele, mostra a margem em volta do ponto.
function eixoVisual({ valor, margem }, [menos, mais], rotulo, lado, doCentro) {
  const [a, b] = doCentro ? [Math.min(50, lugar(valor)), Math.max(50, lugar(valor))] : [lugar(valor - margem), lugar(valor + margem)];
  return h(
    "span",
    { class: "eixo", role: "img", "aria-label": `${rotulo}. Posição ${Math.round(valor)} numa escala de -100, ${menos}, a 100, ${mais}, pode variar ${Math.round(margem)} pontos para cada lado.` },
    h("span", { class: "eixo-trilho" },
      h("span", { class: "eixo-margem", style: `inset-inline-start:${a.toFixed(1)}%; inline-size:${(b - a).toFixed(1)}%` }),
      h("span", { class: "eixo-marca", style: "inset-inline-start:50%" }),
      h("span", { class: "eixo-ponto", style: `inset-inline-start:${lugar(valor).toFixed(1)}%` })),
    h("span", { class: "eixo-pontas" }, h("span", { class: lado === menos ? "eixo-lado" : null }, menos), h("span", { class: lado === mais ? "eixo-lado" : null }, mais))
  );
}

// Uma linha por tema: lado, força e barra. Quem fez o teste abre a linha para ver o porquê.
function blocoEixo(eixo, p, respostas) {
  const { polo, pct } = conta.pendor(eixo, p);
  const forca = pct ?? 50;
  const frase = conta.textoDaFaixa(eixo, p);
  const cabeca = [
    h("strong", {}, eixo.nome),
    h("span", { class: "pensa-linha-lado" }, `${polo}, ${forca}%`),
    h("span", { class: "pensa-barra", role: "img", "aria-label": `${eixo.nome}: ${frase}. ${polo}, ${forca}%.` }, h("span", { style: `inline-size:${forca}%` })),
  ];
  if (!respostas) return h("div", { class: "pensa-linha" }, h("div", { class: "pensa-linha-cab" }, cabeca));
  const dois = conta.contradicao(respostas, eixo.id);
  return h(
    "details",
    { class: "pensa-linha" },
    h("summary", { class: "pensa-linha-cab" }, cabeca),
    h("p", { class: "pensa-linha-frase" }, frase),
    eixoVisual(p, [eixo.neg, eixo.pos], frase),
    dois && h("p", { class: "pensa-aviso" }, "Suas respostas neste tema apontam para os dois lados."),
    h("p", { class: "nota-pequena" }, "As respostas que mais pesaram:"),
    h("ul", { class: "pensa-motivos" }, conta.motivos(respostas, eixo.id).map((m) => h("li", {}, m.afirmacao.texto, h("span", { class: "nota-pequena" }, `Você respondeu: ${textoDaResposta(m.resposta)}.`)))),
    dois && [h("p", { class: "nota-pequena" }, "Você concordou com estas duas, que puxam para lados opostos:"), h("ul", { class: "pensa-motivos" }, dois.map((m) => h("li", {}, m.afirmacao.texto)))]
  );
}

// Uma régua por eixo geral, no lugar da bússola: o ponto é a posição e a ponta do lado da pessoa fica em negrito.
function regua(titulo, pontas, eixo) {
  const lado = Math.abs(eixo.valor) < conta.FAIXA_DO_MEIO ? "no meio" : pontas[eixo.valor < 0 ? 0 : 1];
  return h("div", { class: "pensa-regua" }, h("strong", {}, titulo), eixoVisual(eixo, pontas, `${titulo}: ${lado}`, lado, true));
}

// ---------- Deputados que votam parecido ----------
function comparar(pos, { pautas, votos, porId }, temas) {
  if (!pautas.length) return null;
  const seqs = new Map(votos);
  const ordem = conhecidosPrimeiro([...seqs.keys()].map((id) => porId.get(id)).filter(Boolean).sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR")));
  const deputados = conta.compatibilidade(pos, ordem.map((d) => [d, seqs.get(Number(d.id))]), pautas, temas).map((m) => ({ dep: m.id, pct: m.pct }));
  if (!deputados.length) return null;
  const { eixos, votacoes } = conta.eixosComVotos(pautas);
  return { deputados, partidos: conta.porPartido(deputados, (m) => m.dep.siglaPartido), votacoes, temas: EIXOS.filter((e) => eixos[e.id]).map((e) => e.nome.toLowerCase()) };
}

function blocoDeputados({ deputados, partidos, votacoes, temas }, ctx, recebido) {
  const pct = (v) => `${Math.round(v)}%`;
  return h(
    "div",
    {},
    h("h2", { class: "titulo-md pensa-titulo" }, "Deputados que votam parecido"),
    h("p", { class: "nota-pequena" }, `Comparação ${recebido ? "com quem te mandou" : "com o que você pensa"} em ${votacoes} votações sobre ${temas.join(", ")}. Só entram os temas com 4 votações ligadas ou mais: costumes e religião quase não vão a voto na Câmara. Voto também depende de governo, oposição e acordo.`),
    h("ul", { class: "match-list" }, deputados.slice(0, 5).map((m) => h(
      "li",
      { class: "match-item" },
      h("a", { href: `#/deputado/${m.dep.id}` }, ctx.imgDeputado(m.dep), h("span", {}, h("strong", {}, m.dep.nome), h("span", { class: "nota-pequena pensa-bloco" }, `${m.dep.siglaPartido}, ${m.dep.siglaUf}`)), h("span", { class: "match-pct" }, pct(m.pct)))
    ))),
    partidos.length > 0 && [
      h("h3", { class: "pensa-subtitulo" }, "Partidos mais próximos"),
      h("div", { class: "party-bar-list" }, partidos.slice(0, 5).map((p) => h("div", { class: "party-bar-item" }, h("span", {}, p.sigla), h("div", { class: "track-line" }, h("div", { class: "track-fill-b", style: `inline-size:${p.pct.toFixed(1)}%` })), h("span", {}, pct(p.pct))))),
    ],
    !recebido && h("a", { class: "link", href: "#/afinidade" }, "Fazer o teste Como você votaria")
  );
}
