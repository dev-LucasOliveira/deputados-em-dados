// Página "O país ano a ano" (#/linha-do-tempo). As regras e os textos estão em linha-do-tempo-regras.js.
// app.js importa este arquivo: nada daqui pode usar app.js antes de a página abrir.
// Cada cartão responde uma pergunta só, e a resposta vem escrita antes do desenho.
import { h } from "./pautas.js";
import { buscarDado } from "./dados.js";
import { criarTabela } from "./app.js";
import { DEPENDE } from "./governo.js";
import { detalhes } from "./perfil.js";
import { ABERTURA, anoEmComum, ARQUIVO, ATALHOS, diferenca, faixas, governosDoAno, LUGARES, MEDIAS, medidaPedida, MEDIDAS, mudanca, nomeCurto, nomeDoLugar, nomeDoPais, noPeriodo, PADRAO, paisesParaComparar, paresDoJogo, quandoOscilou, quemGovernou, ranking, RECORTES, resumoDoRanking, temPaises, TITULO, ultimo, ultrapassagens, valoresDe } from "./linha-do-tempo-regras.js";
import { telaAgora, trocarEndereco } from "./rotas.js";

const SVG = "http://www.w3.org/2000/svg";
const RODADA = 5;
const bandeira = (codigo) => h("img", { class: "bandeira", src: `/bandeiras/${codigo}.svg`, alt: "", width: 30, height: 20, loading: "lazy" });
const pct = (n) => `${n.toFixed(2)}%`;
const cartao = (...dentro) => h("section", { class: "no-tempo ano-a-ano" }, dentro);
const nomeInteiro = (lugar) => MEDIAS[lugar] || nomeDoLugar(lugar);
/** Bandeira, nome, valor e barra: a mesma linha na comparação e na lista. A barra sai do zero, para a esquerda se o número é negativo. */
function linhaPais(m, { codigo, nome, valor, ano }, [menor, maior], antes) {
  const tamanho = maior - menor || 1;
  const barra = `margin-inline-start:${pct((100 * (Math.min(valor || 0, 0) - menor)) / tamanho)};inline-size:${pct((100 * Math.abs(valor || 0)) / tamanho)}`;
  return [antes, codigo ? bandeira(codigo) : h("span", { class: "bandeira sem-bandeira", "aria-hidden": "true" }), h("span", { class: "rank-name" }, ano ? `${nome} (${ano})` : nome), h("strong", null, valor == null ? "sem dado" : m.fmt(valor)),
    h("div", { class: "rank-bar-track" }, h("div", { class: "rank-bar-fill", style: barra }))];
}
const limites = (valores) => { const com = valores.filter((v) => v != null); return [Math.min(0, ...com), Math.max(0, ...com)]; };

/** Pergunta 1: qual é a diferença entre o Brasil e o lugar escolhido? */
function cartaoDiferenca(d, m, dados) {
  const el = cartao();
  return { el, comparar(lugar) {
    const comum = anoEmComum(valoresDe(dados, lugar), dados.series.brasil);
    const i = comum < 0 ? ultimo(dados) : comum;
    const [outro, br] = [valoresDe(dados, lugar)[i], dados.series.brasil[i]];
    const linhas = [{ codigo: !LUGARES[lugar] && lugar, nome: nomeInteiro(lugar), valor: outro }, { codigo: "BR", nome: "Brasil", valor: br }];
    el.replaceChildren(h("h2", null, m.pergunta),
      h("p", { class: "ano-resposta", role: "status" }, h("span", null, nomeInteiro(lugar)), h("strong", null, diferenca(outro, br, m.pontos))),
      h("div", { class: "ano-barras" }, linhas.map((x) => h("div", { class: `rank-pais${x.codigo === "BR" ? " brasil" : ""}` }, h("div", null, linhaPais(m, x, limites([outro, br])))))),
      h("p", { class: "nota-pequena" }, `Dado de ${d.anos[i]}. ${m.medida}`));
  } };
}

/** Jogo: dois países, um toque. Cinco perguntas e o resultado. */
function cartaoJogo(d, chave) {
  const m = MEDIDAS[chave];
  const el = cartao();
  let pares, vez, acertos;
  if (paresDoJogo(d, chave, RODADA).length < RODADA) return null;
  const titulo = (texto) => h("h2", { tabindex: "-1" }, texto);
  const placar = () => h("div", { class: "ano-passos", "aria-hidden": "true" }, pares.map((_, i) => h("i", { class: i < vez ? "feito" : i === vez ? "agora" : "" })));
  const comecar = (foco) => { pares = paresDoJogo(d, chave, RODADA); vez = 0; acertos = 0; perguntar(foco); };
  function perguntar(foco) {
    if (vez === pares.length) {
      el.replaceChildren(h("p", { class: "nota-pequena" }, "Fim do jogo"), titulo(`Você acertou ${acertos} de ${pares.length}`), placar(),
        h("button", { type: "button", class: "btn-dark", onclick: () => comecar(true) }, "Jogar de novo"));
    } else {
      const par = pares[vez];
      const certo = par[0].valor > par[1].valor ? 0 : 1;
      const retorno = h("div", { role: "status" });
      const botoes = par.map((x, k) => h("button", { type: "button", class: "duel-choice", onclick: () => responder(k) }, bandeira(x.codigo), h("strong", null, x.nome), h("span", null, "Toque para escolher")));
      const responder = (k) => {
        const acertou = k === certo;
        acertos += acertou;
        botoes.forEach((b, j) => { b.disabled = true; b.classList.add(j === certo ? "correct" : "wrong"); b.lastChild.textContent = `${m.fmt(par[j].valor)}${par[j].ano ? ` (${par[j].ano})` : ""}`; });
        const seguinte = h("button", { type: "button", class: "btn-dark", onclick: () => { vez++; perguntar(true); } }, vez + 1 === pares.length ? "Ver resultado" : "Próxima");
        retorno.replaceChildren(h("p", null, h("strong", null, acertou ? "Acertou! " : "Não foi desta vez. "), `${par[certo].nome} ${m.mais}.`), seguinte);
        seguinte.focus({ preventScroll: true });
      };
      el.replaceChildren(h("p", { class: "nota-pequena" }, `Jogo, pergunta ${vez + 1} de ${pares.length}`), titulo(`Quem ${m.mais}?`), placar(), h("div", { class: "duel-grid ano-duelo" }, botoes), retorno);
    }
    if (foco) el.querySelector("h2").focus({ preventScroll: true });
  }
  comecar(false);
  return el;
}

/** Pergunta 2: em que lugar o Brasil está? A lista curta mostra os primeiros e os vizinhos do Brasil; a completa abre embaixo. */
function cartaoRanking(d, chave, comparar) {
  const m = MEDIDAS[chave];
  let recorte = "mundo";
  let inteira = false;
  const fim = ultimo(d.medidas[chave]);
  const ano = h("select", { onchange: () => mostrar() }, d.anos.slice(0, fim + 1).map((a, i) => h("option", { value: i }, a)).reverse());
  const campoAno = h("label", { class: "filter-field" }, h("span", null, "Ano da lista"), ano);
  const resposta = h("p", { class: "ano-resposta", role: "status" });
  const regua = h("div", { class: "ano-regua", "aria-hidden": "true" });
  const corpo = h("div");
  const nota = h("p", { class: "nota-pequena" });
  const mais = h("button", { type: "button", class: "btn-outline", onclick: () => { inteira = !inteira; ano.value = fim; mostrar(); } });
  const chips = Object.entries(RECORTES).map(([k, nome]) => h("button", { type: "button", class: "pt-chip", "data-valor": k, onclick: () => { recorte = k; mostrar(); } }, nome));
  const linha = (escala) => (x) => {
    const dentro = linhaPais(m, x, escala, h("span", { class: "rank-num" }, `${x.pos}º`));
    return h("li", { class: `rank-row rank-pais${x.codigo === "BR" ? " brasil" : ""}` }, x.codigo === "BR" ? h("div", null, dentro)
      : h("a", { href: enderecoDaTela(chave, x.codigo), onclick: (e) => { if (e.metaKey || e.ctrlKey) return; e.preventDefault(); comparar(x.codigo); } }, dentro));
  };
  function mostrar() {
    const lista = ranking(d, chave, recorte, Number(ano.value));
    const br = lista.find((x) => x.codigo === "BR");
    const { de, ate, total, passaram, ficaram } = ultrapassagens(d, chave, recorte);
    for (const b of chips) b.setAttribute("aria-pressed", String(b.dataset.valor === recorte));
    resposta.replaceChildren(h("span", null, `Brasil em ${d.anos[ano.value]}, entre países e territórios`), h("strong", null, br ? `${br.pos}º de ${lista.length}` : "sem dado"));
    regua.replaceChildren(h("div", null, br && h("span", { style: `inset-inline-start:${pct((100 * (br.pos - 1)) / Math.max(1, lista.length - 1))}` }, bandeira("BR"))), h("p", null, h("span", null, `1º, ${m.mais}`), h("span", null, `${lista.length}º`)));
    const grupos = inteira ? [lista] : resumoDoRanking(lista);
    corpo.replaceChildren(...grupos.map((g, k) => h("ol", { class: `rank-list${k ? " rank-salto" : ""}`, "aria-label": k ? "Perto do Brasil" : `Quem ${m.mais}?` }, g.map(linha(limites(lista.map((x) => x.valor)))))));
    campoAno.hidden = !inteira;
    mais.textContent = inteira ? "Ver só o resumo" : `Ver os ${lista.length} da lista`;
    nota.textContent = ["Primeiro lugar é o número maior, não o melhor.",
      !m.oscila && passaram + ficaram > 0 && `Dos ${total} com dado em ${de} e em ${ate}, ${passaram} ${passaram === 1 ? "estava" : "estavam"} abaixo do Brasil na lista e ${passaram === 1 ? "passou" : "passaram"} para cima. ${ficaram} ${ficaram === 1 ? "fez" : "fizeram"} o caminho contrário.`,
      m.janela && `Quem não tem dado no ano entra com o mais novo de até ${m.janela} anos antes.`].filter(Boolean).join(" ");
  }
  mostrar();
  return cartao(h("h2", null, "Em que lugar o Brasil está?"), h("div", { class: "pt-filtros", role: "group", "aria-label": "Lugares" }, chips),
    resposta, regua, nota, campoAno, corpo, h("div", { class: "load-more-wrap" }, mais));
}

/** Pergunta 3: como foi ano a ano? Uma ou duas linhas, com o zero sempre à vista, e os governos embaixo. Toque, arraste, setas ou "Ver os anos passando". */
function cartaoAnos(d, m, dados) {
  const { brasil } = dados.series;
  const { anos, governos } = d;
  const total = anos.length;
  const x = (i) => (100 * (i + 0.5)) / total;
  let [piso, teto] = [0, 1];
  const y = (v) => (100 * (teto - v)) / (teto - piso);
  const partes = faixas(governos, anos);
  let ano = ultimo(dados);
  let lugar, outro, relogio; // sem lugar: medida só do Brasil

  const svg = document.createElementNS(SVG, "svg");
  svg.setAttribute("viewBox", "0 0 100 100");
  svg.setAttribute("preserveAspectRatio", "none");
  svg.setAttribute("aria-hidden", "true");
  const linha = (valores, lado) => {
    const p = document.createElementNS(SVG, "path");
    p.setAttribute("class", `lado-${lado}`);
    p.setAttribute("d", valores.map((v, i) => (v == null ? "" : `${i && valores[i - 1] != null ? "L" : `M${x(i).toFixed(2)} ${y(v).toFixed(2)}L`}${x(i).toFixed(2)} ${y(v).toFixed(2)}`)).join(""));
    return p;
  };
  const fundos = partes.map((f) => h("span", { class: "ano-faixa", style: `inset-inline-start:${pct((100 * f.de) / total)};inline-size:${pct((100 * (f.ate - f.de)) / total)}` }));
  // Nome vizinho não encosta: um governo em cada linha, alternando.
  const nomes = partes.map((f, i) => h("span", { class: `ano-governo${i % 2 ? " embaixo" : ""}`, style: `inset-inline-start:${pct((50 * (f.de + f.ate)) / total)}` }, f.nome));
  const guia = h("span", { class: "ano-guia" });
  const zero = h("span", { class: "ano-zero" });
  const bolas = [1, 0].map((lado) => h("i", { class: `ano-bola lado-${lado}` }));
  const area = h("div", { class: "ano-area", role: "slider", tabindex: "0", "aria-label": "Ano", "aria-valuemin": anos[0], "aria-valuemax": anos.at(-1) }, fundos, zero, svg, guia, bolas);
  const titulo = h("strong", null);
  const quem = h("p", { class: "nota-pequena" });
  const legenda = h("div", { class: "ano-legenda" });
  const muda = h("p", { class: "ano-muda" });
  const passo = (n, rotulo, sinal) => h("button", { type: "button", class: "btn-outline btn-sm", "aria-label": rotulo, onclick: () => { parar(); ver(ano + n); } }, sinal);
  const [antes, depois] = [passo(-1, "Ano anterior", "‹"), passo(1, "Ano seguinte", "›")];
  const tocar = h("button", { type: "button", class: "btn-dark", onclick: () => (relogio ? parar() : andar()) }, "Ver os anos passando");
  const parar = () => { clearInterval(relogio); relogio = null; tocar.textContent = "Ver os anos passando"; };
  function andar() {
    tocar.textContent = "Parar";
    ver(0);
    relogio = setInterval(() => { if (!area.isConnected || ano === total - 1) return parar(); ver(ano + 1); }, 600);
  }

  function ver(i) {
    ano = Math.max(0, Math.min(total - 1, i));
    const lados = [["Brasil", brasil, "BR"], ...(lugar ? [[nomeInteiro(lugar), outro, !LUGARES[lugar] && lugar]] : [])];
    const txt = (v) => (v[ano] == null ? "sem dado" : m.fmt(v[ano]));
    titulo.textContent = anos[ano];
    quem.textContent = quemGovernou(governos, anos[ano]);
    legenda.replaceChildren(...lados.map(([nome, v, pais], k) => h("p", { class: `lado-${k}` }, h("i", { "aria-hidden": "true" }), pais && bandeira(pais), h("span", null, nome), h("strong", null, txt(v)))));
    const m1 = mudanca(brasil, anos, ano, m.pontos);
    muda.textContent = m1 ? `Brasil: ${m1}` : brasil[ano] == null ? `Brasil: sem dado em ${anos[ano]}`
      : brasil.findIndex((v) => v != null) === ano ? `Brasil: ${anos[ano]} é o começo da conta` : `Brasil: sem dado em ${anos[ano - 1]} para comparar`;
    guia.style.insetInlineStart = pct(x(ano));
    for (const [k, b] of [[1, bolas[0]], [0, bolas[1]]]) {
      const v = lados[k]?.[1][ano];
      b.hidden = v == null;
      if (v != null) b.style.cssText = `inset-inline-start:${pct(x(ano))};inset-block-start:${pct(y(v))}`;
    }
    const doAno = governosDoAno(governos, anos[ano]);
    partes.forEach((f, k) => { for (const el of [fundos[k], nomes[k]]) el.classList.toggle("escolhido", doAno.includes(f.governo)); });
    [antes.disabled, depois.disabled] = [ano === 0, ano === total - 1];
    area.setAttribute("aria-valuenow", anos[ano]);
    area.setAttribute("aria-valuetext", `${anos[ano]}, ${quem.textContent}. ${lados.map(([nome, v]) => `${nome}: ${txt(v)}`).join(". ")}`);
  }
  const noPonto = (e) => { parar(); const r = area.getBoundingClientRect(); ver(Math.floor((total * (e.clientX - r.left)) / r.width)); };
  area.addEventListener("pointerdown", noPonto);
  area.addEventListener("pointermove", (e) => { if (e.buttons) noPonto(e); });
  area.addEventListener("keydown", (e) => {
    const alvo = { ArrowLeft: ano - 1, ArrowDown: ano - 1, ArrowRight: ano + 1, ArrowUp: ano + 1, Home: 0, End: total - 1 }[e.key];
    if (alvo == null) return;
    e.preventDefault();
    parar();
    ver(alvo);
  });

  const resposta = h("p", { class: "ano-resposta" });
  const tabela = h("div");
  const el = cartao(h("h2", null, temPaises(dados) ? "Como foi ano a ano?" : m.pergunta), resposta,
    h("div", { class: "ano-escolhido" }, antes, h("div", null, titulo, quem), depois),
    legenda, muda, area,
    h("div", { class: "ano-pe", "aria-hidden": "true" }, h("p", null, h("span", null, anos[0]), h("span", null, anos.at(-1))), h("div", { class: "ano-governos" }, nomes)),
    h("div", { class: "load-more-wrap" }, tocar),
    !temPaises(dados) && h("p", { class: "nota-pequena" }, m.medida),
    detalhes("Ver todos os anos em tabela", tabela));

  return { el, comparar(novo) {
    parar();
    lugar = novo;
    outro = lugar ? valoresDe(dados, lugar) : [];
    [piso, teto] = limites([...brasil, ...outro]).map((v) => v * 1.06);
    zero.hidden = !piso;
    zero.style.insetBlockStart = pct(y(0));
    resposta.replaceChildren(h("span", null, m.oscila ? `Brasil, ${anos[brasil.findIndex((v) => v != null)]} a ${anos[ultimo(dados)]}` : `Brasil em ${anos[ultimo(dados)]}`), h("strong", null, noPeriodo(m, brasil, anos)),
      m.oscila ? h("span", null, quandoOscilou(m, brasil, anos)) : "", lugar && h("span", null, `${nomeInteiro(lugar)}: ${noPeriodo(m, outro, anos)}`));
    svg.replaceChildren(...(lugar ? [linha(outro, 1)] : []), linha(brasil, 0));
    const cel = (v) => (v == null ? "sem dado" : m.fmt(v));
    tabela.replaceChildren(criarTabela({ legenda: m.pergunta, compacta: true,
      colunas: [{ rot: "Ano" }, { rot: "Governo" }, { rot: "Brasil", num: true }, ...(lugar ? [{ rot: nomeDoLugar(lugar), num: true }] : [])],
      linhas: anos.map((a, i) => [String(a), governosDoAno(governos, a).map((g) => nomeCurto(g.nome)).join(" e "), cel(brasil[i]), ...(lugar ? [cel(outro[i])] : [])]).reverse() }));
    ver(ano);
  } };
}

const enderecoDaTela = (chave, lugar) => {
  const q = [chave !== PADRAO && `medida=${chave}`, lugar && lugar !== ATALHOS[0] && `com=${lugar}`].filter(Boolean).join("&");
  return `#/linha-do-tempo${q ? `?${q}` : ""}`;
};

export async function paginaLinhaDoTempo(params) {
  const d = await buscarDado(`data/${ARQUIVO}`).then((r) => { if (!r.ok) throw new Error(`${ARQUIVO}: HTTP ${r.status}`); return r.json(); });
  let chave = medidaPedida(d, params.get("medida"));
  let lugar = params.get("com") || "";
  const grade = h("div", { class: "no-tempo-grade" });
  const paises = h("div");
  const pe = h("p", { class: "quiz-meta" });
  const grupo = (rotulo, com) => h("optgroup", { label: rotulo }, Object.keys(MEDIDAS).filter((k) => d.medidas[k] && temPaises(d.medidas[k]) === com).map((k) => h("option", { value: k }, MEDIDAS[k].nome)));
  const assunto = h("select", { onchange: () => { chave = assunto.value; montar(); } }, grupo("Com outros países", true), grupo("Só do Brasil", false));

  /** Troca tudo o que depende da medida. O país escolhido continua, se a medida o tem. */
  function montar() {
    const [m, dados] = [MEDIDAS[chave], d.medidas[chave]];
    assunto.value = chave;
    pe.replaceChildren(`${m.aviso} ${m.fonte(dados)} ${DEPENDE} `, h("a", { class: "link", href: "#/metodologia" }, "Como fazemos a conta"));
    const anos = cartaoAnos(d, m, dados);
    if (!temPaises(dados)) {
      paises.replaceChildren();
      grade.replaceChildren(anos.el);
      anos.comparar("");
      return guardar("");
    }
    const vale = (k) => Boolean(k) && k !== "BR" && k !== "brasil" && (Object.hasOwn(dados.series, k) || Object.hasOwn(dados.paises, k));
    if (!vale(lugar)) lugar = ATALHOS[0];
    const frente = cartaoDiferenca(d, m, dados);
    const lista = cartaoRanking(d, chave, (codigo) => { lugar = codigo; mostrar(); frente.el.tabIndex = -1; frente.el.focus({ preventScroll: true }); frente.el.scrollIntoView({ block: "start" }); });
    const atalhos = [...ATALHOS, ...Object.keys(LUGARES)].filter(vale);
    const pais = h("select", { "aria-label": "Outro país", onchange: () => { if (pais.value) { lugar = pais.value; mostrar(); } } }, h("option", { value: "" }, "Outro país"), paisesParaComparar(dados).map(([c, nome]) => h("option", { value: c }, nome)));
    const chips = atalhos.map((k) => h("button", { type: "button", class: "pt-chip", "data-valor": k, onclick: () => { lugar = k; mostrar(); } }, !LUGARES[k] && bandeira(k), LUGARES[k] || nomeDoPais(k)));
    function mostrar() {
      for (const b of chips) b.setAttribute("aria-pressed", String(b.dataset.valor === lugar));
      pais.value = atalhos.includes(lugar) ? "" : lugar;
      for (const c of [frente, anos]) c.comparar(lugar);
      guardar(lugar);
    }
    paises.replaceChildren(h("div", { class: "pt-filtros ano-paises", role: "group", "aria-label": "Comparar o Brasil com" }, chips), h("div", { class: "filter-field" }, pais));
    grade.replaceChildren(...[frente.el, cartaoJogo(d, chave), lista, anos.el].filter(Boolean));
    mostrar();
  }
  const guardar = (com) => { if (/^#\/linha-do-tempo/.test(telaAgora())) trocarEndereco(enderecoDaTela(chave, com)); };
  montar();
  return h("div", { class: "container pagina-lista" },
    h("div", { class: "pagina-topo" },
      h("h1", { class: "titulo-lg" }, TITULO),
      h("p", { class: "lead-copy" }, ABERTURA),
      h("label", { class: "filter-field" }, h("span", null, "Assunto"), assunto),
      paises),
    grade, pe);
}
