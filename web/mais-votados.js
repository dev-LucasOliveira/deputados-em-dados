// Página "Os mais votados" (#/mais-votados): a última eleição e as maiores votações desde a primeira que o TSE publica.
// Dados de collector/mais_votados.py. app.js importa este arquivo: nada daqui roda antes de a página abrir.
import { h } from "./pautas.js";
import { dadoNaoPublicado, imgDeputado } from "./app.js";
import { CARGOS } from "./cargos.js";
import { buscarDado } from "./dados.js";
import { iniciais, jaComecou, legivel, pessoaDe, posseDe } from "./eleitos-regras.js";
import { fmtInt, fmtPct, NOME_UF } from "./formato.js";
import { enderecoDe, legislaturas } from "./legislatura.js";
import { linkDe, opcoesDeEstado, partidoDe } from "./politicos.js";
import { fotosDe } from "./renovacao-regras.js";
import { telaAgora, trocarEndereco } from "./rotas.js";

const DA_PAGINA = ["deputado", "senador", "estadual", "governador"];

const guardados = new Map();
function ler(cargo) {
  if (!guardados.has(cargo)) guardados.set(cargo, buscarDado(`data/mais-votados/${cargo}.json`).then((r) => { if (!r.ok) throw new Error(`mais-votados: HTTP ${r.status}`); return r.json(); }).catch((e) => { guardados.delete(cargo); throw e; }));
  return guardados.get(cargo);
}
/** Quem venceu para o Congresso: o perfil é o do mandato que ganhou; quem ainda vai chegar pode não ter perfil. */
function doCongresso(cargo, d, linha, atual) {
  const x = Object.fromEntries(d.campos.map((c, i) => [c, linha[i]]));
  const nome = legivel(x.nome);
  // A foto do Senado só existe guardada para o mandato atual; as outras vêm do site de cada casa.
  const [urlFoto, urlFotoReserva] = x.perfil ? fotosDe(x.perfil[0], x.perfil[1]) : x.ano === d.ano ? [`data/renovacao/fotos/${x.ano}/${x.id}.webp`] : [];
  return {
    id: `${x.uf}-${x.id}`, ano: x.ano, nome, partido: x.partido, uf: x.uf, m: { votos: x.votos },
    urlFoto: urlFoto || iniciais(nome), urlFotoReserva, semFoto: !urlFoto,
    href: x.perfil && enderecoDe(x.perfil[2], atual, `#/${x.perfil[0]}/${x.perfil[1]}`),
  };
}
const DO_CONGRESSO = ["deputado", "senador"];
const pessoas = (cargo, d, linhas = [], atual) => linhas.map((l) => (DO_CONGRESSO.includes(cargo) ? doCongresso(cargo, d, l, atual) : pessoaDe(cargo, l[0], d.campos, l)));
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
  let cargo = DA_PAGINA.includes(params.get("cargo")) ? params.get("cargo") : DA_PAGINA[0];
  const troca = h("select", { onchange: () => { cargo = troca.value; mostrar(); } }, DA_PAGINA.map((c) => h("option", { value: c, selected: c === cargo }, CARGOS[c].titulo)));
  const uf = h("select", { onchange: () => mostrar() }, h("option", { value: "" }, "Brasil inteiro"), opcoesDeEstado(params.get("uf")));
  const frente = h("section", { class: "no-tempo ano-a-ano rank-frente" });
  const historia = h("section", { class: "no-tempo ano-a-ano" });
  const painel = h("div", { class: "rank-grade mais-votados" }, frente, historia);

  let pedido = 0;
  async function mostrar() {
    const meu = ++pedido;
    const [d, { atual }] = await Promise.all([ler(cargo), legislaturas()]);
    if (meu !== pedido) return; // já tocou em outro cargo
    const { um, varios } = CARGOS[cargo];
    const agora = pessoas(cargo, d, d.ultima[uf.value], atual);
    const sempre = pessoas(cargo, d, d.todas[uf.value], atual);
    const onde = uf.value ? `, ${NOME_UF[uf.value]}` : "";
    const [p] = agora;
    const lugar = p ? sempre.findIndex((x) => x.id === p.id && x.ano === p.ano) + 1 : 0;
    // A data da posse das assembleias muda de estado para estado: para elas, só o ano.
    const dia = posseDe(cargo, d.ano).toLocaleDateString("pt-BR", { day: "numeric", month: "long", year: "numeric" }).replace(/^1 /, "1º ");
    const comecou = jaComecou(cargo, d.ano);
    const posse = cargo === "estadual" ? `${comecou ? "Assumiram" : "Assumem"} em ${d.ano + 1}` : `${comecou ? "No cargo desde" : "A posse é em"} ${dia}`;
    frente.replaceChildren(
      h("h2", null, agora.length === 1 ? `Quem venceu em ${d.ano}` : `Os mais votados de ${d.ano}`),
      h("p", { class: "rank-panel-sub" }, h("strong", null, `${CARGOS[cargo].titulo}${onde}.`), ` ${posse}.`),
      ...(p ? [
        h("div", { class: "rank-primeiro", role: "status" }, imgDeputado(p), h("p", { class: "ano-resposta" },
          h("span", null, agora.length === 1 ? "Venceu com" : "Em 1º lugar"), h("strong", null, p.nome), h("span", null, quemE(p)),
          h("span", { class: "rank-porque" }, h("b", null, fmtInt(p.m.votos)), " votos",
            lugar > 0 && `, a ${lugar === 1 ? "maior" : `${lugar}ª maior`} votação para ${um}${uf.value ? " no estado" : " no país"} desde ${d.desde}`))),
        agora.length > 1 && lista(`Os mais votados de ${d.ano}, do 2º lugar em diante`, agora, { de: 2 })].filter(Boolean) : [dadoNaoPublicado()]));
    historia.replaceChildren(
      h("h2", null, `As maiores votações desde ${d.desde}`),
      h("p", { class: "rank-panel-sub" }, h("strong", null, `${CARGOS[cargo].titulo}${onde}.`), ` Só entra quem venceu. ${uf.value ? "O número de eleitores muda de uma eleição para outra." : "Estados maiores têm mais eleitores, e por isso aparecem mais."}`,
        cargo === "senador" && " Nos anos em que o estado escolhe dois senadores, cada pessoa vota duas vezes, e os números sobem."),
      sempre.length ? lista(`As maiores votações para ${varios} desde ${d.desde}`, sempre, { ultima: d.ano }) : dadoNaoPublicado());
    if (/^#\/mais-votados/.test(telaAgora())) trocarEndereco(`#/mais-votados?${new URLSearchParams({ cargo, ...(uf.value && { uf: uf.value }) })}`);
  }
  await mostrar();

  return h("div", { class: "container pagina-lista" },
    h("div", { class: "pagina-topo" },
      h("h1", { class: "titulo-lg" }, "Os mais votados"),
      h("p", { class: "lead-copy" }, "Quem recebeu mais votos na última eleição, e como isso se compara com as anteriores."),
      h("div", { class: "rank-escolha" }, h("label", { class: "filter-field" }, h("span", null, "Cargo"), troca), h("label", { class: "filter-field" }, h("span", null, "Estado"), uf))),
    painel, h("p", { class: "rank-nota" }, "Votos contados pela Justiça Eleitoral. Quando houve segundo turno, valem os votos dele."));
}
