// Telas dos cargos que o site conhece pela Justiça Eleitoral: perfil (#/eleito/{ano}/{cargo}/{UF}/{numero}),
// lista por eleição e o bloco que liga a mesma pessoa em cargos diferentes. Leitura em eleitos-dados.js.
// app.js, politicos.js e este arquivo se importam: nada daqui pode usar os outros antes de uma página abrir.
import { h } from "./pautas.js";
import { CARGOS } from "./cargos.js";
import { cargosComDados, eleicaoEmTela, eleicoesDe, lerEleito, legivel, nBens } from "./eleitos-dados.js";
import { enderecoDe, legislaturas, periodoPorExtenso } from "./legislatura.js";
import { DE_UF, gradeDe, numerosDe, opcoesDeEstado, partidoDe, ufDe } from "./politicos.js";
import {
  barrasDeBens, blocoPergunta, fmtInt, fmtPct, imgDeputado, NOME_UF, nomeDeCidade, norm, origemDaCampanha, parteDosVotos, resultadoDaEleicao, SEM_DADO_OFICIAL,
} from "./app.js";
import { icone } from "./icones.js";

const FONTE = "Fonte: TSE. Os bens são informados pela própria pessoa, sem correção pela inflação; um aumento não indica irregularidade.";
const AVISO = "O TSE informa quem venceu a eleição. Ele não diz se a pessoa assumiu ou se continua no cargo hoje.";
const p = (...t) => h("p", null, ...t);

const lugarDe = (x) => (x.municipio ? `${x.municipio} (${x.uf})` : x.uf ? NOME_UF[x.uf] : "Brasil");

// ---------- A mesma pessoa em outros cargos ----------
/** Aceita [ano, cargo, UF, número, cidade] (eleição) e ["deputado", id, mandato] (Congresso). */
function linhaDeLigacao(l, atual, rotuloAntes) {
  if (typeof l[0] === "number") {
    const [ano, cargo, uf, sq, cidade] = l;
    if (!CARGOS[cargo]) return null;
    const lugar = cidade ? `, em ${legivel(cidade)} (${uf})` : uf !== "BR" ? `, ${uf}` : "";
    return { ordem: ano, no: h("li", null, h("a", { class: "link", href: `#/eleito/${ano}/${cargo}/${uf}/${sq}` }, `${maiuscula(CARGOS[cargo].um)}${lugar}`), `: venceu a eleição de ${ano}.`) };
  }
  const [cargo, id, n] = l;
  const info = CARGOS[cargo];
  if (!info) return null;
  const inicio = 2023 + 4 * (n - 57);
  return { ordem: inicio, no: h("li", null, h("a", { class: "link", href: enderecoDe(n, atual, `#/${info.rota}/${id}`) }, maiuscula(info.um)), `: ${rotuloAntes || "no cargo"} no mandato de ${periodoPorExtenso(n)}.`) };
}
const maiuscula = (t) => t.charAt(0).toUpperCase() + t.slice(1);

/** "Que outros cargos já ganhou?"; null quando não há ligação conhecida. */
export async function blocoLigacoes(ligacoes) {
  if (!ligacoes?.length) return null;
  const { atual } = await legislaturas();
  const itens = ligacoes.map((l) => linhaDeLigacao(l, atual)).filter(Boolean).sort((a, b) => b.ordem - a.ordem);
  return itens.length > 0 && h("section", { class: "pergunta" },
    h("h2", null, "Onde mais aparece?"),
    h("ul", { class: "contatos" }, itens.map((x) => x.no)),
    h("p", { class: "pergunta-fonte" }, "É a mesma pessoa nos registros da Justiça Eleitoral e do Congresso. Só entram as eleições que o site tem."));
}

// ---------- Eleições de um senador ----------
/** `lista`: eleições da pessoa, da mais nova para a mais antiga; `anoDaVaga`: a que elegeu a vaga atual. */
export function blocoEleicoesSenador(lista, anoDaVaga) {
  if (!lista?.length) return blocoPergunta("Como chegou lá?", SEM_DADO_OFICIAL, h("p", { class: "pergunta-fonte" }, "Fonte: TSE."));
  const vaga = lista.find((t) => t.ano === anoDaVaga && /SENADOR|SUPLENTE/.test(t.cargo || ""));
  const outras = lista.filter((t) => t !== vaga);
  const bens = lista.filter((t) => t.bens != null).map((t) => [t.ano, t.bens]).sort((a, b) => a[0] - b[0]);
  return h("section", { class: "pergunta pergunta-larga" },
    h("h2", null, "Como chegou lá?"),
    h("p", { class: "pergunta-resposta" }, vaga ? `${resultadoDaEleicao(vaga, anoDaVaga).replace(/\.$/, "")}, em ${anoDaVaga}.` : `Não encontramos no TSE a candidatura de ${anoDaVaga}, que elegeu esta vaga.`),
    vaga?.votos > 0 && p(`${/SUPLENTE/.test(vaga.cargo) ? "A chapa recebeu" : "Recebeu"} ${fmtInt(vaga.votos)} votos.`),
    vaga?.cidades?.length > 0 && h("h3", null, vaga.n_cidades > vaga.cidades.length ? `Cidades com mais votos, entre ${fmtInt(vaga.n_cidades)}` : "Cidades onde teve votos"),
    vaga?.cidades?.length > 0 && h("ul", null, vaga.cidades.map(([cidade, v]) => h("li", null, `${nomeDeCidade(cidade)}: ${fmtInt(v)} votos, ${parteDosVotos(v, vaga.votos)} do total`))),
    vaga?.receitas && p(origemDaCampanha(vaga.receitas, vaga.ano)),
    outras.length > 0 && h("h3", null, "Outras eleições que disputou"),
    outras.length > 0 && h("ul", null, outras.map((t) => h("li", null, `${t.ano}: ${resultadoDaEleicao(t, t.ano)}${t.votos > 0 ? ` ${fmtInt(t.votos)} votos.` : ""}`))),
    bens.length > 0 && h("h3", null, "Bens que declarou à Justiça Eleitoral"),
    bens.length > 0 && barrasDeBens(bens),
    h("p", { class: "pergunta-fonte" }, FONTE));
}

// ---------- Perfil ----------
export async function paginaEleito(anoTxt, cargo, uf, sq) {
  const ano = Number(anoTxt);
  const x = await lerEleito(ano, cargo, uf, sq);
  if (!x) {
    return h("div", { class: "container section-pad" }, h("h1", { class: "titulo-lg" }, "Pessoa não encontrada"),
      h("p", { class: "lead-copy" }, "Confira o endereço ou procure na lista."), h("a", { class: "btn-outline btn-sm", href: "#/politicos" }, "Ver a lista de políticos"));
  }
  const info = CARGOS[cargo];
  const { m } = x;
  const comum = info.porEstado || cargo === "governador" ? await info.lerComum(ano, x.uf) : {};
  const grupo = cargo === "governador" ? `os governadores eleitos em ${ano}` : `os ${info.varios} eleitos ${DE_UF[x.uf] || ""} ${NOME_UF[x.uf] || ""} em ${ano}`;
  const ligacoes = await blocoLigacoes(x.tambem);
  const lista = `#/politicos?${new URLSearchParams({ cargo, ano, ...(info.porEstado ? { uf: x.uf } : {}) })}`;

  const eleicao = blocoPergunta("Como chegou lá?",
    m.votos == null ? SEM_DADO_OFICIAL : `Recebeu ${fmtInt(m.votos)} votos.`,
    m.pct != null && p(`Foram ${fmtPct(m.pct)} dos votos válidos${x.turno === 2 ? ", no segundo turno" : ", no primeiro turno"}.`),
    comum.votos != null && m.votos != null && p(`O comum entre ${grupo}: ${fmtInt(comum.votos)}. O número depende de quantos eleitores há em cada lugar.`),
    x.vice && p(`Vice na chapa: ${x.vice[0]} (${x.vice[1]}).`),
    h("p", { class: "pergunta-fonte" }, "Fonte: TSE."));
  const bens = blocoPergunta("O que declarou ter?",
    m.bens == null ? SEM_DADO_OFICIAL : m.bens ? `${nBens(m.bens)} em bens.` : "Não declarou nenhum bem.",
    comum.bens != null && m.bens != null && p(`O comum entre ${grupo}: ${nBens(comum.bens)}.`),
    h("p", { class: "pergunta-fonte" }, FONTE));
  const faz = blocoPergunta("O que faz quem ocupa este cargo?", info.explica);

  return h("div", { class: "container section-pad perfil" },
    h("div", { class: "profile-hero" },
      h("p", { class: "voltar" }, h("a", { class: "link", href: x.uf ? `#/estado/${x.uf}` : lista }, icone("voltar", 16), x.uf ? `Políticos ${DE_UF[x.uf]} ${NOME_UF[x.uf]}` : "Presidentes eleitos")),
      h("div", { class: "profile-top-mobile" },
        h("div", { class: "profile-portrait" }, imgDeputado(x)),
        h("div", { style: "min-inline-size:0;" },
          h("h1", { class: "titulo-lg" }, x.nome),
          h("p", { class: "perfil-partido" }, `${partidoDe(x)}, ${lugarDe(x)}`),
          h("p", { class: "quiz-meta", style: "margin:0.35rem 0 0;" }, `Venceu a eleição para ${info.um} em ${ano}.`))),
      numerosDe(x, "numeros-topo"),
      h("div", { class: "perfil-acoes" },
        !info.semComparar && h("a", { class: "btn-dark btn-sm", href: `#/comparar?cargo=${cargo}&a=${x.id}.${ano}` }, "Comparar com outro"),
        h("a", { class: "btn-outline btn-sm", href: lista }, `Ver todos os ${info.varios}`))),
    h("p", { class: "notice-banner", role: "note" }, AVISO),
    h("div", { class: "perguntas" }, eleicao, bens, ligacoes, faz));
}

// ---------- Lista ----------
export const chipsDeCargo = (cargos, marcado, aoTocar) => [["", "Todos"], ...cargos.map((c) => [c, CARGOS[c].titulo])].map(([valor, rotulo]) =>
  h("button", { type: "button", class: "pt-chip", "data-cargo": valor, "aria-pressed": String(valor === marcado), onclick: () => aoTocar(valor) }, rotulo));

export async function listaDeEleitos(cargo, params) {
  const info = CARGOS[cargo];
  const [cargos, anos, emTela] = await Promise.all([cargosComDados(Object.keys(CARGOS)), eleicoesDe(cargo), eleicaoEmTela(cargo)]);
  let ano = anos.includes(Number(params.get("ano"))) ? Number(params.get("ano")) : emTela;

  const nome = h("input", { type: "search", placeholder: "Nome da pessoa", value: params.get("q") || "" });
  const cidade = h("input", { type: "search", placeholder: "Todas as cidades", list: "dl-cidades", autocomplete: "off", value: params.get("cidade") || "" });
  const cidades = h("datalist", { id: "dl-cidades" });
  const uf = h("select", null, h("option", { value: "" }, info.porEstado ? "Escolha o estado" : "Todos os estados"), opcoesDeEstado(params.get("uf")));
  const partido = h("select");
  const eleicao = h("select", null, anos.map((a) => h("option", { value: a, selected: a === ano }, String(a))));
  const ordem = h("select", null, [["nome", "Ordem alfabética"], ...info.ordens()].map(([k, rot]) => h("option", { value: k, selected: params.get("ord") === k }, rot)));
  const status = h("p", { class: "lista-status", role: "status" });
  const nota = h("p", { class: "quiz-meta" }, "Do maior para o menor. Não é nota nem avaliação: votos dependem do tamanho do lugar, e bens são o que a pessoa informou.");
  const area = h("div");
  let pessoas = [];

  let vez = 0;
  async function carregar() {
    const minha = ++vez;
    if (info.porEstado && !uf.value) pessoas = [];
    else {
      status.textContent = "Carregando a lista…";
      const lista = await info.lerLista(ano, uf.value);
      if (minha !== vez) return;
      pessoas = lista.sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR"));
    }
    const escolhido = partido.value || params.get("partido") || "";
    partido.replaceChildren(h("option", { value: "" }, "Todos os partidos"),
      ...[...new Set(pessoas.map(partidoDe))].sort((a, b) => a.localeCompare(b, "pt-BR")).map((s) => h("option", { value: s, selected: s === escolhido }, s)));
    cidades.replaceChildren(...[...new Set(pessoas.map((x) => x.municipio).filter(Boolean))].sort((a, b) => a.localeCompare(b, "pt-BR")).map((c) => h("option", { value: c })));
    mostrar();
  }

  function mostrar() {
    const [q, c, k] = [norm(nome.value.trim()), norm(cidade.value.trim()), ordem.value];
    const inteira = c && pessoas.some((x) => norm(x.municipio) === c); // "Lagoa" não traz "Lagoa Santa"
    let lista = pessoas.filter((x) => (!q || norm(x.nome).includes(q)) && (!c || (inteira ? norm(x.municipio) === c : norm(x.municipio).includes(c)))
      && (!partido.value || partidoDe(x) === partido.value) && (info.porEstado || !uf.value || ufDe(x) === uf.value));
    if (k !== "nome") lista = lista.slice().sort((a, b) => (a.m[k] == null) - (b.m[k] == null) || b.m[k] - a.m[k]);
    nota.hidden = k === "nome";
    const falta = info.porEstado && !uf.value;
    status.textContent = falta ? `Escolha o estado para ver os ${info.varios}.`
      : lista.length ? `${fmtInt(lista.length)} ${lista.length === 1 ? `${info.um} que venceu` : `${info.varios} que venceram`} a eleição de ${ano}`
      : "Ninguém encontrado. Confira o nome ou retire algum filtro.";
    area.replaceChildren(...(falta ? [] : gradeDe(lista, ano, { nivel: "h2" }, 48)));
    const novos = new URLSearchParams(Object.entries({ cargo, ano: ano === emTela ? "" : ano, q: nome.value.trim(), uf: uf.value, cidade: cidade.value.trim(), partido: partido.value, ord: k === "nome" ? "" : k }).filter(([, v]) => v));
    if (location.hash.startsWith("#/politicos")) history.replaceState(null, "", `#/politicos?${novos}`);
  }
  eleicao.addEventListener("input", () => { ano = Number(eleicao.value); carregar(); });
  uf.addEventListener("input", () => { if (info.porEstado) { cidade.value = ""; carregar(); } else mostrar(); });
  for (const el of [nome, cidade, partido, ordem]) el.addEventListener("input", mostrar);
  await carregar();

  const campo = (rot, el) => h("label", { class: "filter-field" }, h("span", null, rot), el);
  const comCidade = cargo === "prefeito" || cargo === "vereador";
  return h("div", { class: "container pagina-lista" },
    h("div", { class: "pagina-topo" },
    h("h1", { class: "titulo-lg" }, "Políticos"),
    h("p", { class: "lead-copy" }, info.explica),
    h("div", { class: "lista-topo" },
      h("div", { class: "pt-filtros", role: "group", "aria-label": "Cargo" }, chipsDeCargo(cargos, cargo, (c) => c !== cargo && (location.hash = c ? `#/politicos?cargo=${c}` : "#/politicos"))),
      h("label", { class: "mandato-escolha" }, h("span", null, "Eleição"), eleicao))),
    h("div", { class: "filter-bar" },
      info.porEstado && campo("Estado", uf),
      campo("Buscar nome", nome),
      cargo !== "presidente" && h("details", { class: "filter-mais", open: matchMedia("(min-width: 640px)").matches || ["cidade", "partido", "ord"].some((k) => params.get(k)) },
        h("summary", null, "Filtrar e ordenar"),
        h("div", { class: "filter-mais-campos" },
          !info.porEstado && campo("Estado", uf),
          comCidade && campo("Cidade", cidade), comCidade && cidades,
          campo("Partido", partido), campo("Ordenar por", ordem)))),
    h("div", { class: "lista-linha" }, status), h("p", { class: "quiz-meta" }, AVISO), nota, area);
}

// ---------- Página do estado ----------
/** Governador e atalhos para os cargos que só abrem por estado. */
export async function cargosDoEstado(uf) {
  const cargos = await cargosComDados(["governador", "estadual", "prefeito", "vereador"]);
  if (!cargos.length) return {};
  const ano = cargos.includes("governador") ? await eleicaoEmTela("governador") : null;
  const governador = ano && (await CARGOS.governador.lerLista(ano)).find((x) => x.uf === uf);
  const links = await Promise.all(cargos.filter((c) => c !== "governador").map(async (c) => [c, await eleicaoEmTela(c)]));
  return {
    governador: governador && h("section", { class: "estado-cargo", "aria-labelledby": "cargo-governador" },
      h("h2", { class: "titulo-md", id: "cargo-governador" }, `Governo do estado, eleição de ${ano}`),
      h("p", { class: "quiz-meta" }, `${CARGOS.governador.explica} ${AVISO}`),
      gradeDe([governador], ano, { destaque: true }, 1)),
    outros: links.length > 0 && h("section", { class: "estado-cargo", "aria-labelledby": "cargo-outros" },
      h("h2", { class: "titulo-md", id: "cargo-outros" }, "Assembleia e cidades"),
      h("p", { class: "quiz-meta" }, "Quem venceu as eleições para estes cargos no estado."),
      h("div", { class: "pt-filtros" }, links.filter(([c]) => !(uf === "DF" && c !== "estadual")).map(([c, a]) =>
        h("a", { class: "pt-chip", href: `#/politicos?cargo=${c}&uf=${uf}` }, `${uf === "DF" ? "Deputados distritais" : CARGOS[c].titulo}, ${a}`)))),
  };
}
