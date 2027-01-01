// Página "Quem me representa" (#/quem-me-representa). O CEP digitado não vai para o endereço, para a memória nem para a rede.
// app.js importa este arquivo: nada daqui pode usar app.js antes de a página abrir.
import { NOME_UF, norm } from "./app.js";
import { CARGOS } from "./cargos.js";
import { buscarDado } from "./dados.js";
import { ehTse, eleicoesDe, jaComecou, legivel } from "./eleitos-dados.js";
import { enderecoDe, legislaturas, periodoPorExtenso } from "./legislatura.js";
import { h } from "./pautas.js";
import { gradeDe, lerPessoas, linkDe, opcoesDeEstado } from "./politicos.js";
import { telaAgora, trocarEndereco } from "./rotas.js";
import { ABERTURA_REPRESENTA, ARQUIVO_CEP, CARGOS_REPRESENTA, cidadesDoCep, formatarCep, lerCep, SEGREDO_CEP, TITULO_BUSCA_REPRESENTA, TITULO_REPRESENTA } from "./representa-regras.js";

let tabela;
const lerTabela = () => (tabela ??= buscarDado(`data/${ARQUIVO_CEP}`).then((r) => { if (!r.ok) throw new Error(`${ARQUIVO_CEP}: HTTP ${r.status}`); return r.json(); })
  .catch((e) => { tabela = null; throw e; }));
const MUNICIPAIS = ["prefeito", "vereador"];
const mandatoHoje = async (cargo) => (await eleicoesDe(cargo)).find((ano) => jaComecou(cargo, ano));

/** Nomes legíveis das cidades do estado: as da tabela e as que elegeram alguém. */
async function cidadesDe(uf) {
  const ano = uf !== "DF" && await mandatoHoje("vereador");
  const [d, vereadores] = await Promise.all([lerTabela().catch(() => ({ cidades: [] })), ano ? lerPessoas("vereador", ano, uf) : []]);
  return [...new Set([...d.cidades.filter(([u]) => u === uf).map(([, c]) => legivel(c)), ...vereadores.map((p) => p.municipio)])].sort((a, b) => a.localeCompare(b, "pt-BR"));
}

async function secaoDoCargo(cargo, uf, cidade) {
  const { atual } = await legislaturas();
  const tse = ehTse(cargo);
  const n = tse ? await mandatoHoje(cargo) : atual;
  if (!n) return null;
  const todos = (await lerPessoas(cargo, n, uf)).filter((p) => (p.siglaUf ?? p.uf) === uf && (tse || p.noCargo) && (!MUNICIPAIS.includes(cargo) || norm(p.municipio) === norm(cidade)));
  // Quem chega de um mandato guardado vê aqui o de agora, e os links também.
  const pessoas = tse ? todos : todos.map((p) => ({ ...p, href: enderecoDe(atual, atual, linkDe(p)) }));
  const info = CARGOS[cargo];
  const nome = cargo === "estadual" && uf === "DF" ? "Deputados distritais" : cargo === "prefeito" ? "Prefeitura" : cargo === "governador" ? `Governo do ${uf === "DF" ? "Distrito Federal" : "estado"}` : info.titulo;
  return h("section", { class: "estado-cargo", "aria-labelledby": `rep-${cargo}` },
    h("h2", { class: "titulo-md", id: `rep-${cargo}` }, `${nome}, ${tse ? `eleição de ${n}` : `mandato de ${periodoPorExtenso(n)}`}`),
    h("p", { class: "quiz-meta" }, info.explica),
    pessoas.length ? gradeDe(pessoas, n, { destaque: true, compacta: pessoas.length > 3 }, 8) : h("p", null, `Não encontramos no TSE quem venceu esta eleição${MUNICIPAIS.includes(cargo) ? " nesta cidade" : ""}.`));
}

export async function paginaRepresenta(params) {
  const cep = h("input", { type: "text", inputmode: "numeric", autocomplete: "postal-code", maxlength: "9", placeholder: "00000-000", "aria-describedby": "cep-segredo" });
  const uf = h("select", null, h("option", { value: "" }, "Escolha"), opcoesDeEstado((params.get("uf") || "").toUpperCase()));
  const cidade = h("select", { disabled: true }, h("option", { value: "" }, "Escolha"));
  const recado = h("div", { class: "rep-recado", role: "status" });
  const area = h("div");
  let vez = 0;

  async function encherCidades(marcada) {
    const daqui = uf.value;
    const nomes = daqui ? await cidadesDe(daqui) : [];
    if (daqui !== uf.value) return;
    cidade.replaceChildren(h("option", { value: "" }, "Escolha"), ...nomes.map((c) => h("option", { value: c, selected: norm(c) === norm(marcada) }, c)));
    if (daqui === "DF") cidade.value = nomes[0] || "";
    cidade.disabled = !nomes.length;
  }

  async function mostrar() {
    const minha = ++vez;
    const [u, c] = [uf.value, cidade.value];
    if (/^#\/quem-me-representa/.test(telaAgora())) trocarEndereco(`#/quem-me-representa${c ? `?${new URLSearchParams({ uf: u, cidade: c })}` : ""}`);
    if (!c) return area.replaceChildren();
    area.replaceChildren(h("p", { class: "lista-status" }, "Carregando…"));
    const cargos = CARGOS_REPRESENTA.filter((x) => !(u === "DF" && MUNICIPAIS.includes(x)));
    const secoes = await Promise.all(cargos.map((x) => secaoDoCargo(x, u, c).catch(() => h("p", { class: "notice-banner", role: "note" }, `Não conseguimos carregar: ${CARGOS[x].varios}. Tente de novo.`))));
    if (minha !== vez) return;
    area.replaceChildren(...[
      h("h2", { class: "titulo-lg rep-lugar" }, `${c}, ${NOME_UF[u]}`),
      h("p", { class: "quiz-meta" }, "Na cidade, no governo e na assembleia, mostramos quem venceu a eleição. O TSE não informa quem deixou o cargo depois: em caso de morte, renúncia ou cassação, o nome aqui pode não ser o de hoje."),
      u === "DF" && h("p", { class: "quiz-meta" }, "O Distrito Federal não tem prefeito nem vereadores. O governador e os deputados distritais fazem esse papel."),
      ...secoes,
      h("p", { class: "quiz-meta" }, "Fontes: TSE, Câmara e Senado. ", h("a", { class: "link", href: `#/estado/${u}` }, "Ver a página do estado")),
    ].filter(Boolean));
  }
  async function escolher([u, c]) {
    uf.value = u;
    await encherCidades(c);
    await mostrar();
  }

  const form = h("form", { class: "renova-escolha", onsubmit: async (e) => {
    e.preventDefault();
    const numero = lerCep(cep.value);
    if (!numero) {
      recado.replaceChildren(h("p", null, "Confira o CEP: são 8 números."));
      return cep.focus();
    }
    let achadas;
    try { achadas = cidadesDoCep(await lerTabela(), numero); }
    catch { return recado.replaceChildren(h("p", null, "Não conseguimos carregar a lista de CEPs. Escolha o estado e a cidade abaixo.")); }
    if (achadas.length === 1) {
      recado.replaceChildren(h("p", null, `Este CEP parece ser de ${legivel(achadas[0][1])} (${achadas[0][0]}). Se não for, escolha a cidade abaixo.`));
      return escolher(achadas[0]);
    }
    uf.value = ""; await encherCidades(""); await mostrar();
    recado.replaceChildren(h("p", null, "Qual é a sua cidade? Se não for nenhuma destas, escolha abaixo."),
      h("div", { class: "pt-filtros" }, achadas.map((x) => h("button", { type: "button", class: "btn-outline", onclick: () => { recado.replaceChildren(); escolher(x); } }, `${legivel(x[1])} (${x[0]})`))));
  } },
  h("label", { class: "filter-field" }, h("span", null, "CEP"), cep), h("button", { type: "submit", class: "btn-dark" }, "Ver quem me representa"));
  cep.addEventListener("input", () => { if (cep.selectionStart === cep.value.length) cep.value = formatarCep(cep.value); });
  uf.addEventListener("input", async () => { recado.replaceChildren(); await encherCidades(""); mostrar(); });
  cidade.addEventListener("input", () => { recado.replaceChildren(); mostrar(); });

  if (uf.value) await escolher([uf.value, params.get("cidade") || ""]);
  const tela = h("div", { class: "container pagina-lista" },
    h("div", { class: "pagina-topo" },
      h("h1", { class: "titulo-lg" }, TITULO_REPRESENTA),
      h("p", { class: "lead-copy" }, ABERTURA_REPRESENTA)),
    form,
    h("p", { class: "quiz-meta", id: "cep-segredo" }, SEGREDO_CEP),
    recado,
    h("div", { class: "renova-escolha rep-mao" },
      h("label", { class: "filter-field" }, h("span", null, "Ou escolha o estado"), uf),
      h("label", { class: "filter-field" }, h("span", null, "Cidade"), cidade)),
    area);
  tela.dataset.titulo = TITULO_BUSCA_REPRESENTA;
  return tela;
}
