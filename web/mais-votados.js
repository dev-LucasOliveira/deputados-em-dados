// Página "Os mais votados" (#/mais-votados): a última eleição e as maiores votações desde a primeira que o TSE publica.
// Dados de collector/mais_votados.py. app.js importa este arquivo: nada daqui roda antes de a página abrir.
import { h } from "./pautas.js";
import { dadoNaoPublicado, imgDeputado } from "./app.js";
import { buscarDado } from "./dados.js";
import { fmtInt, fmtPct, NOME_UF } from "./formato.js";
import { enderecoDe, legislaturas } from "./legislatura.js";
import { ABERTURA_VOTADOS, arquivoVotados, cargoVotados, CARGOS_VOTADOS, NOTA_VOTADOS, TITULO_VOTADOS, votadosDe } from "./mais-votados-regras.js";
import { linkDe, opcoesDeEstado, partidoDe } from "./politicos.js";
import { telaAgora, trocarEndereco } from "./rotas.js";

const guardados = new Map();
function ler(cargo) {
  if (!guardados.has(cargo)) guardados.set(cargo, buscarDado(`data/${arquivoVotados(cargo)}`).then((r) => { if (!r.ok) throw new Error(`mais-votados: HTTP ${r.status}`); return r.json(); }).catch((e) => { guardados.delete(cargo); throw e; }));
  return guardados.get(cargo);
}
const quemE = (p) => `${partidoDe(p)}, ${NOME_UF[p.uf]}`;

/** `de`: a partir de que lugar; quem já está no destaque não se repete na lista. */
function lista(rotulo, todos, { ultima, de = 1 } = {}) {
  const maior = todos[0]?.m.votos || 1;
  const quem = todos.slice(de - 1);
  return h("ol", { class: "rank-list", start: de, "aria-label": rotulo }, quem.map((p, i) => h("li", { class: "rank-row" },
    h(...(p.href ? ["a", { href: linkDe(p) }] : ["div", { class: "rank-sem-link" }]),
      h("span", { class: "rank-num" }, `${i + de}º`),
      imgDeputado(p),
      h("div", null, h("span", { class: "rank-name" }, p.nome), h("span", { class: "rank-party" }, quemE(p)),
        ultima && (p.ano === ultima ? h("span", { class: "etiqueta" }, `Eleição de ${p.ano}`) : h("span", { class: "rank-party" }, `Eleição de ${p.ano}`))),
      h("div", { class: "rank-val" }, h("strong", null, fmtInt(p.m.votos)), " ", h("small", null, p.m.pct != null ? `votos (${fmtPct(p.m.pct)})` : "votos")),
      h("div", { class: "rank-bar-track" }, h("div", { class: "rank-bar-fill", style: `inline-size:${((100 * p.m.votos) / maior).toFixed(1)}%` }))))));
}

export async function paginaMaisVotados(params) {
  let cargo = cargoVotados(params.get("cargo"));
  const troca = h("select", { onchange: () => { cargo = troca.value; mostrar(); } }, Object.entries(CARGOS_VOTADOS).map(([c, { varios }]) => h("option", { value: c, selected: c === cargo }, varios)));
  const uf = h("select", { onchange: () => mostrar() }, h("option", { value: "" }, "Brasil inteiro"), opcoesDeEstado(params.get("uf")));
  const frente = h("section", { class: "no-tempo ano-a-ano rank-frente" });
  const historia = h("section", { class: "no-tempo ano-a-ano" });
  const painel = h("div", { class: "rank-grade mais-votados" }, frente, historia);

  let pedido = 0;
  async function mostrar() {
    const meu = ++pedido;
    const [d, { atual }] = await Promise.all([ler(cargo), legislaturas()]);
    if (meu !== pedido) return; // já tocou em outro cargo
    const x = votadosDe(cargo, d, uf.value);
    // Só quem é do Congresso traz `perfil`: o endereço depende do mandato em que venceu.
    for (const p of [...x.agora, ...x.sempre]) if (p.perfil) p.href = enderecoDe(p.perfil[2], atual, `#/${p.perfil[0]}/${p.perfil[1]}`);
    const [p] = x.agora;
    const sozinho = x.agora.length === 1;
    frente.replaceChildren(
      h("h2", null, x.titulo),
      h("p", { class: "rank-panel-sub" }, h("strong", null, x.quem), ` ${x.posse}`),
      ...(p ? [
        h("div", { class: "rank-primeiro", role: "status" }, imgDeputado(p), h("p", { class: "ano-resposta" },
          h("span", null, sozinho ? "Venceu" : "Em 1º lugar"), h("strong", null, p.nome), h("span", null, quemE(p)),
          h("span", { class: "rank-porque" }, h("b", null, fmtInt(p.m.votos)), " votos", x.recorde && `, ${x.recorde}`))),
        !sozinho && lista(`${x.titulo}, do 2º lugar em diante`, x.agora, { de: 2 })].filter(Boolean) : [dadoNaoPublicado()]));
    historia.replaceChildren(
      h("h2", null, x.tituloSempre),
      h("p", { class: "rank-panel-sub" }, h("strong", null, x.quem), ` ${x.sobre}`),
      x.sempre.length ? lista(`${x.tituloSempre}: ${x.quem}`, x.sempre, { ultima: d.ano }) : dadoNaoPublicado());
    if (/^#\/mais-votados/.test(telaAgora())) trocarEndereco(`#/mais-votados?${new URLSearchParams({ cargo, ...(uf.value && { uf: uf.value }) })}`);
  }
  await mostrar();

  return h("div", { class: "container pagina-lista" },
    h("div", { class: "pagina-topo" },
      h("h1", { class: "titulo-lg" }, TITULO_VOTADOS),
      h("p", { class: "lead-copy" }, ABERTURA_VOTADOS),
      h("div", { class: "rank-escolha" }, h("label", { class: "filter-field" }, h("span", null, "Cargo"), troca), h("label", { class: "filter-field" }, h("span", null, "Estado"), uf))),
    painel, h("p", { class: "rank-nota" }, NOTA_VOTADOS));
}
