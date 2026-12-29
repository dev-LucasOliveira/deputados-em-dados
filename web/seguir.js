// Seguir um político sem cadastro: o botão do perfil e a página "Quem você segue" (#/seguindo). Tudo em localStorage.
// app.js, politicos.js e este arquivo se importam: nada daqui pode usar os outros antes de uma página abrir.
import { h } from "./pautas.js";
import { CARGOS } from "./cargos.js";
import { cartao, lerPessoas, linkDe } from "./politicos.js";
import { fmtData } from "./app.js";
import { ABERTURA_SEGUINDO, alternar, COMO_SEGUIR, limpar, SEGREDO_SEGUINDO, segue, SOBRE_VOTOS_SEGUINDO, TITULO_SEGUINDO, ultimosVotos } from "./seguir-regras.js";

const GUARDADO = "seguindo"; // [{ cargo, nome, tela: "/deputado/1", ano, uf, leg, visto }]

function ler() {
  try {
    return limpar(JSON.parse(localStorage.getItem(GUARDADO)));
  } catch {
    return [];
  }
}
/** Diz se deu para guardar: há navegação que bloqueia o armazenamento. */
function guardar(lista) {
  try {
    localStorage.setItem(GUARDADO, JSON.stringify(lista));
    return true;
  } catch {
    return false;
  }
}

/** Botão do perfil. `p` é a pessoa, com `cargo`; eleito leva também `ano`, `uf` e `href`. */
export function botaoSeguir(p) {
  const leg = new URLSearchParams(location.search).get("leg");
  const pessoa = { cargo: p.cargo, nome: p.nome, tela: linkDe(p).slice(1).split("?")[0], ...(p.tse ? { ano: p.ano, uf: p.uf } : leg ? { leg } : {}) };
  const recado = h("p", { class: "seguir-recado", role: "status" });
  const b = h("button", { type: "button", class: "btn-outline btn-sm", onclick: () => {
    const nova = alternar(ler(), pessoa);
    if (!guardar(nova)) return recado.replaceChildren("Este navegador não deixa guardar a lista.");
    pintar();
    recado.replaceChildren(...(segue(nova, pessoa.tela) ? ["Guardado neste aparelho. ", h("a", { class: "link", href: "#/seguindo" }, "Ver quem você segue")] : ["Você deixou de seguir."]));
  } });
  function pintar() {
    const sim = segue(ler(), pessoa.tela);
    b.textContent = sim ? "Seguindo" : "Seguir";
    b.setAttribute("aria-pressed", String(sim));
    b.setAttribute("aria-label", `Seguir ${p.nome}`);
  }
  pintar();
  return [b, recado];
}

/** A pessoa nos dados de hoje ou, se já saiu, nos do mandato em que foi seguida. */
async function acharPessoa(g) {
  const id = g.tela.split("/").pop();
  for (const n of g.ano ? [g.ano] : [undefined, g.leg].filter((x, i) => !i || x)) {
    const achada = (await lerPessoas(g.cargo, n, g.uf).catch(() => [])).find((p) => (g.ano ? linkDe(p) === `#${g.tela}` : String(p.id) === id));
    if (achada) return { p: achada, n };
  }
  return null;
}

async function votosRecentes({ p, n }, visto) {
  const cargo = CARGOS[p.cargo];
  if (n || !cargo.votacoesDecisivas) return null; // só quem está nos dados do mandato em tela
  const [decisoes, { vots }, perfil] = await Promise.all([cargo.votacoesDecisivas(), cargo.lerVotacoes(), cargo.lerPerfil(p.id)]);
  return ultimosVotos(decisoes, cargo.votosDe(perfil), visto).map((v) => ({ ...v, voto: cargo.rotulosVoto[v.voto] || "Sem registro de voto", href: vots[v.idx].idProp ? `#/proposta/${vots[v.idx].idProp}` : vots[v.idx].url }));
}

const linhaDeVoto = (v) => h("li", null,
  h("small", null, fmtData(v.data), v.nova && h("span", { class: "etiqueta" }, "Nova")),
  v.href ? h("a", { class: "link", href: v.href, ...(v.href.startsWith("#") ? {} : { target: "_blank", rel: "noopener" }) }, v.titulo) : h("span", null, v.titulo),
  h("strong", null, v.voto));

export async function paginaSeguindo() {
  const lista = ler();
  const prontos = await Promise.all(lista.map(async (g) => {
    const achada = await acharPessoa(g);
    return { g, achada, votos: achada && await votosRecentes(achada, g.visto).catch(() => null) };
  }));
  // A próxima visita marca como nova só a votação que ainda não estava aqui.
  const vistos = new Map(prontos.filter((x) => x.votos?.length).map((x) => [x.g.tela, x.votos[0].data]));
  if (vistos.size) guardar(ler().map((g) => (vistos.has(g.tela) ? { ...g, visto: vistos.get(g.tela) } : g)));

  const vazio = h("div", { class: "seguindo-vazio", hidden: lista.length > 0 },
    h("p", null, COMO_SEGUIR),
    h("div", { class: "perfil-acoes" }, h("a", { class: "btn-dark", href: "#/politicos" }, "Procurar um político"), h("a", { class: "btn-outline", href: "#/quem-me-representa" }, "Quem me representa")));
  const grade = h("ul", { class: "seguindo" }, prontos.map(({ g, achada, votos }) => {
    const item = h("li", { class: "dep-item" },
      achada ? cartao(achada.p, { nivel: "h2", comCasa: true }) : h("p", { class: "seguindo-sem-dado" }, h("a", { class: "link", href: g.leg ? `${g.tela}?leg=${g.leg}` : `#${g.tela}` }, g.nome), " não está nos dados de agora."),
      votos?.length > 0 && h("div", { class: "seguindo-votos" }, h("h3", null, "Últimas decisões"), h("ul", null, votos.map(linhaDeVoto))),
      h("button", { type: "button", class: "btn-comparar", "aria-label": `Deixar de seguir ${g.nome}`, onclick: () => {
        const nova = ler().filter((x) => x.tela !== g.tela);
        if (!guardar(nova)) return;
        const vizinho = (item.nextElementSibling || item.previousElementSibling)?.querySelector(".btn-comparar");
        item.remove();
        vazio.hidden = nova.length > 0;
        (vizinho || vazio.querySelector("a")).focus();
      } }, "Deixar de seguir"));
    return item;
  }));
  return h("div", { class: "container pagina-lista" },
    h("div", { class: "pagina-topo" }, h("h1", { class: "titulo-lg" }, TITULO_SEGUINDO), h("p", { class: "lead-copy" }, ABERTURA_SEGUINDO)),
    vazio, grade,
    prontos.some((x) => x.votos?.length) && h("p", { class: "quiz-meta" }, SOBRE_VOTOS_SEGUINDO),
    h("p", { class: "quiz-meta" }, SEGREDO_SEGUINDO));
}
