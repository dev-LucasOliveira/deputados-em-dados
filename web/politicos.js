// O que vale para qualquer cargo: cartão, lista (#/politicos) e página do estado (#/estado/{UF}).
// Cargo novo entra em CARGOS, só quando tiver dados. Os que vêm da Justiça Eleitoral têm lista própria em eleitos.js.
// app.js e este arquivo se importam: nada daqui pode usar app.js antes de uma página abrir.
import { DE_UF } from "./formato.js";
import { ir, telaAgora, trocarEndereco } from "./rotas.js";
import { h } from "./pautas.js";
import { CARGOS, juntarLista } from "./cargos.js";
import { cargosDoEstado, chipsDeCargo, listaDeEleitos } from "./eleitos.js";
import { anoDaEleicao, cargosComDados, siglaLegivel, ehTse, eleicaoDoMandato, eleicaoEmTela, eleicoesDe } from "./eleitos-dados.js";
import { botaoComparar } from "./comparar.js";
import { escolhaDeMandato, legislaturas, mandatoAcabou, periodoPorExtenso } from "./legislatura.js";
import { icone } from "./icones.js";
import { baseCamara, fmtData, fmtInt, imgDeputado, NOME_UF, norm, UFS } from "./app.js";

export { CARGOS };

export const partidoDe = (p) => {
  const sigla = p.siglaPartido ?? p.partido;
  if (!sigla || sigla === "Sem registro") return "Partido não informado";
  return sigla === "S/Partido" || sigla === "S.PART." ? "Sem partido" : siglaLegivel(sigla);
};
const SEM_DATAS = "Antes de 2003, a Câmara não publica quando cada deputado entrou e saiu. A lista tem todos os que passaram pelo cargo no período, também os suplentes.";
export const ufDe = (p) => p.siglaUf ?? p.uf;
export const linkDe = (p) => p.href || `#/${CARGOS[p.cargo].rota}/${p.id}`;
export const contar = (n, cargo) => `${fmtInt(n)} ${n === 1 ? CARGOS[cargo].um : CARGOS[cargo].varios}`;

const porNome = (a, b) => a.nome.localeCompare(b.nome, "pt-BR");

const SAIU = { renuncia: "Renunciou ao mandato", morte: "Morreu", perda: "Perdeu o mandato", recontagem: "Perdeu a vaga na recontagem dos votos", afastamento: "Se afastou do cargo" };
const entrouSuplente = (p) => p.suplente || p.entrou === "suplente";
const afastado = (p) => p.saida?.[0] === "afastamento" && !entrouSuplente(p); // a vaga continua no nome da pessoa
/** "Renunciou ao mandato em 20/02/2024"; sem motivo oficial, só a data. */
function comoSaiu([motivo, dia], suplente) {
  return `${SAIU[motivo] || (suplente ? "Era suplente e saiu" : "Saiu")} em ${fmtData(dia)}`;
}
// Quem saiu, ou entrou como suplente, tem de ser reconhecido sem abrir o perfil.
function etiquetaDe(p, encerrado) {
  if (p.tse) return null; // a fonte só conta a eleição
  if (!p.noCargo) return encerrado ? "Saiu antes do fim do mandato" : afastado(p) ? "Fora do cargo hoje" : "Não está mais no cargo";
  if (!entrouSuplente(p)) return null;
  return p.suplente_de ? `Suplente, no lugar de ${p.suplente_de}` : "Suplente em exercício";
}

/** Aviso no topo do perfil: a pessoa está no cargo? Se não foi a eleita para a vaga, por que está ou esteve nela? */
export function avisoSituacao(p, { encerrado = false, comPerfil = new Set() } = {}) {
  const suplente = entrouSuplente(p);
  const [titular] = p.chapa || [];
  const minha = p.chapa?.find(([, id]) => id === p.id);
  const comLink = ([, id, nome]) => (comPerfil.has(id) ? h("a", { class: "link", href: `#/${CARGOS[p.cargo]?.rota || p.cargo}/${id}` }, nome) : nome);
  const caixa = (titulo, ...texto) => h("div", { class: "situacao" }, h("p", { class: "situacao-titulo" }, titulo), texto.filter(Boolean).map((t) => h("p", null, t)));

  if (!p.noCargo) {
    const fora = afastado(p);
    const agora = !encerrado && p.chapa?.find(([, id]) => id === p.na_vaga);
    const licenca = fora && p.m?.licencas?.findLast((l) => !l.fim);
    return caixa(encerrado ? "Saiu antes do fim do mandato" : fora ? "Fora do cargo hoje" : "Não está mais no cargo",
      suplente && !minha && "Era suplente e ocupou a vaga de um deputado por um tempo.",
      p.entrou === "efetivado" && "Entrou como suplente e ficou com a vaga de vez.",
      minha?.[0] > 0 && [`Era ${minha[0]}º suplente de `, comLink(titular), " e ocupou a vaga por um tempo."],
      p.saida ? `${comoSaiu(p.saida)}${licenca?.motivo ? `, ${licenca.motivo}` : ""}.${fora && !encerrado ? " A vaga continua no seu nome e a pessoa pode voltar." : ""}` : p.m?.fim && `Saiu em ${fmtData(p.m.fim)}.`,
      agora && ["Quem está na vaga agora: ", comLink(agora), agora[0] ? `, ${agora[0]}º suplente.` : ", que foi quem ganhou a eleição."]);
  }
  if (suplente && minha) {
    const s = p.titular_saiu;
    return caixa(encerrado ? "Terminou o mandato como suplente" : "Está no cargo como suplente",
      ["A vaga era de ", comLink(titular), s ? `, que ${SAIU[s[0]].charAt(0).toLowerCase()}${SAIU[s[0]].slice(1)} em ${fmtData(s[1])}.` : "."],
      `Entrou porque era ${minha[0]}º suplente na mesma chapa.`);
  }
  if (suplente) {
    return caixa(encerrado ? "Terminou o mandato como suplente" : "Está no cargo como suplente",
      "Não ficou entre os eleitos. Entrou porque um deputado se afastou e era a sua vez na lista de suplentes do partido ou da federação.");
  }
  return p.entrou === "efetivado" ? caixa("Entrou como suplente", "Não ficou entre os eleitos no começo. Era suplente, entrou quando uma vaga abriu e ficou com ela de vez.") : null;
}

/** Todas as pessoas do mandato em tela, menos as dos cargos que só abrem por estado, em ordem alfabética, com `cargo`, `noCargo` e `etiqueta`. */
export async function lerPoliticos() {
  await baseCamara();
  return (await Promise.all(Object.keys(CARGOS).filter((c) => !CARGOS[c].porEstado).map((c) => lerPessoas(c)))).flat().sort(porNome);
}

/** O mesmo, de um cargo só; `n` escolhe outro mandato (ou eleição) que não o da tela; `uf`, nos cargos que abrem por estado. */
export async function lerPessoas(cargo, n, uf) {
  const info = CARGOS[cargo];
  if (!info) return [];
  const [lista, { atual, arquivada }] = await Promise.all([info.lerLista(n, uf), legislaturas()]);
  const mandato = n || arquivada || atual;
  const encerrado = mandato !== atual || mandatoAcabou(atual);
  return lista.map((p) => ({ ...p, cargo, dias: p.dias ?? p.m?.dias ?? 0 }))
    .map((p) => ({ ...p, etiqueta: etiquetaDe(p, encerrado) })).sort(porNome);
}

/** Os números principais do cargo; porcentagem ganha uma barra. Com `comum`, cada número diz quanto é o comum no cargo. */
export function numerosDe(p, classe, { sufixo = "", comum = {} } = {}) {
  return h("dl", { class: classe }, CARGOS[p.cargo].numeros(p.m, comum).map(([rotulo, valor, noComum]) => {
    const parte = /^([\d,]+)%$/.exec(valor)?.[1].replace(",", ".");
    return h("div", parte ? { class: "tem-barra", style: `--p:${parte}%` } : null, h("dt", null, rotulo + sufixo, noComum && h("span", { class: "numero-comum" }, `O comum: ${noComum}`)), h("dd", null, valor));
  }));
}

/** `comCasa`: diz Câmara ou Senado, para listas que misturam cargos. */
export function cartao(p, { nivel = "h3", comCasa = false } = {}) {
  const cargo = CARGOS[p.cargo];
  return h("a", { class: "dep-card", href: linkDe(p) },
    h("div", { class: "dep-photo-frame" }, imgDeputado(p)),
    h(nivel, { class: "dep-card-name" }, p.nome),
    h("p", { class: "dep-card-party" }, [comCasa && cargo.casa, partidoDe(p), p.municipio, ufDe(p)].filter(Boolean).join(", ")),
    p.etiqueta && h("p", { class: "etiqueta" }, p.etiqueta),
    numerosDe(p, "dep-card-metrics"));
}

/** Grade com "Mostrar mais" e o botão de comparar em cada cartão; o foco segue para o primeiro cartão novo.
    Lista em que quase ninguém tem foto, ou com `compacta`, vira cartões de foto pequena; `destaque` deita os cartões de poucas pessoas. */
export function gradeDe(pessoas, mandato, { destaque = false, compacta = false, ...opcoes }, passo) {
  const semFoto = compacta || pessoas.filter((p) => p.semFoto).length > pessoas.length / 2;
  const grade = h("div", { class: `dep-grid-4${semFoto ? " compacta" : destaque && pessoas.length <= 3 ? " deitada" : ""}` });
  const botao = h("button", { type: "button", class: "btn-outline" });
  const mais = h("div", { class: "load-more-wrap" }, botao);
  function acrescentar() {
    const antes = grade.children.length;
    grade.append(...pessoas.slice(antes, antes + passo).map((p) => h("div", { class: "dep-item" }, cartao(p, opcoes), botaoComparar(p, mandato))));
    const faltam = pessoas.length - grade.children.length;
    mais.hidden = !faltam;
    botao.textContent = `Mostrar mais (faltam ${fmtInt(faltam)})`;
    return grade.children[antes]?.firstChild;
  }
  botao.addEventListener("click", () => acrescentar()?.focus());
  acrescentar();
  return [grade, mais];
}

export const opcoesDeEstado = (atual) => UFS.map((u) => [u, NOME_UF[u]]).sort((a, b) => a[1].localeCompare(b[1], "pt-BR"))
  .map(([u, nome]) => h("option", { value: u, selected: atual === u }, nome));

/** No celular os cargos rolam de lado: o marcado tem de aparecer. */
export function rolarAteMarcado(nav) {
  new ResizeObserver((_, obs) => {
    if (!nav.isConnected || !nav.clientWidth) return;
    const marcado = nav.querySelector('[aria-pressed="true"]');
    if (marcado) nav.scrollLeft = marcado.offsetLeft - nav.offsetLeft - 16;
    obs.disconnect();
  }).observe(nav);
  return nav;
}

// ---------- Lista ----------
/** Mandato guardado cuja eleição o TSE não publica: a lista abre em outra, e a tela diz isso. */
async function listaDoTse(cargo, params) {
  const [tela, { arquivada }, certa, emTela] = await Promise.all([listaDeEleitos(cargo, params), legislaturas(), eleicaoDoMandato(cargo), eleicaoEmTela(cargo)]);
  if (arquivada && !certa && !params.get("ano")) {
    const aviso = h("p", { class: "notice-banner", role: "note" }, `Não encontramos a eleição de ${anoDaEleicao(cargo, arquivada)} para este cargo. Mostramos a mais antiga que temos, de ${emTela}.`);
    const topo = tela.querySelector(".pagina-topo");
    if (topo) topo.after(aviso); else tela.prepend(aviso);
  }
  return tela;
}

export async function paginaPoliticos(params) {
  if (ehTse(params.get("cargo")) && (await eleicoesDe(params.get("cargo"))).length) return listaDoTse(params.get("cargo"), params);
  const [todos, camara, { atual, arquivada }, mandato] = await Promise.all([lerPoliticos(), baseCamara(), legislaturas(), escolhaDeMandato()]);
  const eleitos = await cargosComDados(Object.keys(CARGOS).filter(ehTse));
  const cargos = Object.keys(CARGOS).filter((c) => todos.some((p) => p.cargo === c));
  const pedido = params.get("cargo");
  let cargo = cargos.includes(pedido) ? pedido : "";
  const emTela = arquivada || atual;
  const encerrado = arquivada || mandatoAcabou(atual);
  // Faltam as datas dos deputados; na lista só de senadores, o filtro e o aviso não têm motivo para mudar.
  const camaraSemDatas = todos.some((p) => p.cargo === "deputado") && todos.every((p) => p.cargo !== "deputado" || p.semDatas);
  const semDatas = () => camaraSemDatas && cargo !== "senador";

  const nome = h("input", { type: "search", placeholder: "Nome da pessoa", value: params.get("q") || "" });
  const uf = h("select", null, h("option", { value: "" }, "Todos os estados"), opcoesDeEstado(params.get("uf")));
  const partido = h("select", null, h("option", { value: "" }, "Todos os partidos"),
    [...new Set(todos.map(partidoDe))].sort((a, b) => a.localeCompare(b, "pt-BR")).map((p) => h("option", { value: p, selected: params.has("partido") && partidoDe({ partido: params.get("partido") }) === p }, p)));
  const ordem = h("select");
  const campoOrdem = h("label", { class: "filter-field" }, h("span", null, "Ordenar por"), ordem);
  const soCargo = h("input", { type: "checkbox", checked: params.get("todos") !== "1" });
  const campoSo = h("label", { class: "filter-check" }, soCargo, encerrado ? "Só quem terminou o mandato" : "Só quem está no cargo");
  const notaDatas = h("p", { class: "quiz-meta" }, SEM_DATAS);
  const status = h("p", { class: "lista-status", role: "status" });
  const notaOrdem = h("p", { class: "quiz-meta" });
  const quemSaiu = h("button", { type: "button", class: "btn-outline btn-sm", hidden: true, onclick: () => { soCargo.checked = false; mostrar(); status.tabIndex = -1; status.focus(); } });
  const emOutros = h("p", { class: "lista-status", hidden: true });
  const doEstado = h("p", { class: "lista-status", hidden: true });
  const area = h("div");

  const chips = chipsDeCargo([...new Set([...cargos, ...eleitos])], cargo, (valor) => {
    if (ehTse(valor)) return ir(`#/politicos?cargo=${valor}`); // tem lista própria, por eleição
    cargo = valor;
    prepararOrdem();
    mostrar();
  });

  // Com cargos misturados só há ordem alfabética: os números de cada Casa não se comparam.
  function prepararOrdem(escolhida = "nome") {
    const alvo = cargo || (cargos.length === 1 ? cargos[0] : "");
    const doCargo = alvo ? todos.filter((p) => p.cargo === alvo) : [];
    const opcoes = alvo ? CARGOS[alvo].ordens(camara).filter(([k]) => doCargo.some((p) => p.m[k] != null)) : [];
    ordem.replaceChildren(h("option", { value: "nome" }, "Ordem alfabética"), ...opcoes.map(([k, rot]) => h("option", { value: k, selected: k === escolhida }, rot)));
    campoOrdem.hidden = !opcoes.length;
  }

  function mostrar() {
    const q = norm(nome.value.trim());
    const ord = ordem.value;
    const passam = todos.filter((p) =>
      (!cargo || p.cargo === cargo) &&
      (!q || norm(p.nome).includes(q)) && (!uf.value || ufDe(p) === uf.value) && (!partido.value || partidoDe(p) === partido.value));
    campoSo.hidden = semDatas();
    notaDatas.hidden = !semDatas();
    let lista = passam.filter((p) => !soCargo.checked || semDatas() || q || p.noCargo || p.tse); // quem busca pelo nome quer achar qualquer um
    const escondidos = passam.length - lista.length;
    if (ord !== "nome") {
      // Pouco tempo no cargo distorce médias e porcentagens: vai para o fim, sem sumir.
      const valor = (p) => (p.dias >= camara.minDias(365) ? p.m[ord] ?? null : null);
      lista = lista.slice().sort((a, b) => (valor(a) == null) - (valor(b) == null) || valor(b) - valor(a));
    }
    notaOrdem.hidden = ord === "nome";
    notaOrdem.textContent = `Do maior para o menor. Não é nota nem avaliação. Quem ficou menos de ${camara.rotuloMinimo()} no cargo aparece no fim.`;

    const vencedores = cargo ? [] : cargos.filter((x) => ehTse(x) && lista.some((p) => p.cargo === x));
    const c = cargo || (cargos.length === 1 ? cargos[0] : "");
    status.textContent = !lista.length ? "Ninguém encontrado. Confira o nome ou retire algum filtro."
      : (c ? contar(lista.length, c) : juntarLista(cargos.filter((x) => !ehTse(x)).map((x) => contar(lista.filter((p) => p.cargo === x).length, x))))
        + (escondidos ? (encerrado ? ` no fim do mandato de ${periodoPorExtenso(emTela)}` : " no cargo hoje") : ` de ${periodoPorExtenso(emTela)}`)
        + (vencedores.length ? `. Também ${juntarLista(vencedores.map((x) => contar(lista.filter((p) => p.cargo === x).length, x)))}, pela eleição de ${lista.find((p) => p.tse).ano}` : "");
    quemSaiu.hidden = !escondidos;
    quemSaiu.textContent = `Mostrar também quem ${encerrado ? "saiu antes do fim" : "já saiu ou se afastou"} (${fmtInt(escondidos)})`;
    doEstado.hidden = !uf.value;
    if (uf.value) doEstado.replaceChildren(h("a", { class: "link", href: `#/estado/${uf.value}` }, `Ver a página ${DE_UF[uf.value]} ${NOME_UF[uf.value]}`));
    for (const b of chips) b.setAttribute("aria-pressed", String(b.dataset.cargo === cargo));
    area.replaceChildren(...gradeDe(lista, emTela, { nivel: "h2", comCasa: !c }, 48));

    // Prefeitos e estaduais ficam em listas próprias: a busca pelo nome aponta para lá.
    const outras = q.length > 2 && !cargo ? eleitos.filter((x) => x === "prefeito" || x === "estadual") : [];
    emOutros.hidden = !outras.length;
    emOutros.replaceChildren("Procurar esse nome também entre os ", ...outras.flatMap((x, i) => [i ? " e os " : "", h("a", { class: "link", href: `#/politicos?${new URLSearchParams({ cargo: x, q: nome.value.trim() })}` }, CARGOS[x].varios)]), ".",
      ...(eleitos.includes("vereador") ? [" Para ", h("a", { class: "link", href: `#/politicos?${new URLSearchParams({ cargo: "vereador", q: nome.value.trim() })}` }, "vereadores"), ", escolha antes o estado."] : []));
    // O endereço guarda os filtros: "voltar" e link copiado caem na mesma lista.
    const novos = new URLSearchParams(Object.entries({ cargo, q: nome.value.trim(), uf: uf.value, partido: partido.value, ord: ord === "nome" ? "" : ord, todos: soCargo.checked || semDatas() ? "" : "1" }).filter(([, v]) => v));
    if (/^#\/(politicos|deputados|senadores)/.test(telaAgora())) trocarEndereco(`#/politicos${novos.size ? `?${novos}` : ""}`);
  }
  prepararOrdem(params.get("ord") || "nome");
  for (const el of [nome, uf, partido, ordem, soCargo]) el.addEventListener("input", mostrar);
  mostrar();

  return h("div", { class: "container pagina-lista" },
    h("div", { class: "pagina-topo" },
      h("h1", { class: "titulo-lg" }, "Políticos"),
      h("p", { class: "lead-copy" }, cargos.length > 1 ? "Escolha o cargo e o período para ver quem estava lá." : "Neste mandato, temos os dados dos deputados federais."),
      h("div", { class: "lista-topo" },
        chips.length > 2 && rolarAteMarcado(h("div", { class: "pt-filtros", role: "group", "aria-label": "Cargo" }, chips)),
        mandato)),
    pedido && !cargo && h("p", { class: "notice-banner", role: "note" }, `Não temos dados de ${CARGOS[pedido]?.varios || "outros cargos"} para este mandato.`),
    h("div", { class: "filter-bar" },
      h("label", { class: "filter-field" }, h("span", null, "Buscar nome"), nome),
      h("details", { class: "filter-mais", open: matchMedia("(min-width: 640px)").matches || ["uf", "partido", "ord"].some((k) => params.get(k)) },
        h("summary", null, "Filtrar e ordenar"),
        h("div", { class: "filter-mais-campos" },
          h("label", { class: "filter-field" }, h("span", null, "Estado"), uf),
          h("label", { class: "filter-field" }, h("span", null, "Partido"), partido),
          campoOrdem,
          campoSo))),
    notaDatas,
    h("div", { class: "lista-linha" }, status, emOutros, doEstado), notaOrdem, area,
    h("div", { class: "load-more-wrap" }, quemSaiu));
}

// ---------- Estado ----------
export { DE_UF };
const O_UF = { do: "o ", da: "a ", de: "" };

export async function paginaEstado(sigla) {
  const u = sigla.toUpperCase();
  if (!NOME_UF[u]) {
    return h("div", { class: "container section-pad" }, h("h1", { class: "titulo-lg" }, "Estado não encontrado"),
      h("p", { class: "lead-copy" }, "Confira o endereço ou escolha o estado no mapa."), h("a", { class: "btn-outline btn-sm", href: "#estados" }, "Ver o mapa"));
  }
  const [todos, { atual, arquivada }, mandato] = await Promise.all([lerPoliticos(), legislaturas(), escolhaDeMandato()]);
  const encerrado = arquivada || mandatoAcabou(atual);
  const daqui = todos.filter((p) => ufDe(p) === u);

  const troca = h("select", { onchange: (e) => ir(`#/estado/${e.target.value}`) }, opcoesDeEstado(u));

  const noLugar = (p) => {
    const agora = !encerrado && p.na_vaga && daqui.find((x) => x.cargo === p.cargo && x.id === p.na_vaga);
    return agora ? ` Na vaga agora: ${agora.nome}.` : "";
  };

  const { governador, outros } = await cargosDoEstado(u);
  const secoes = Object.entries(CARGOS).filter(([c]) => !ehTse(c)).map(([cargo, info]) => {
    const pessoas = daqui.filter((p) => p.cargo === cargo);
    if (!pessoas.length) return null;
    const agora = pessoas.filter((p) => p.noCargo);
    const saiu = pessoas.filter((p) => !p.noCargo);
    const porPartido = new Map();
    for (const p of agora) porPartido.set(partidoDe(p), (porPartido.get(partidoDe(p)) || 0) + 1);
    const partidos = [...porPartido].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], "pt-BR"));
    return h("section", { class: "estado-cargo", "aria-labelledby": `cargo-${cargo}` },
      h("h2", { class: "titulo-md", id: `cargo-${cargo}` }, `${contar(agora.length, cargo)}`),
      h("p", { class: "quiz-meta" }, info.explica),
      cargo === "deputado" && pessoas.every((p) => p.semDatas) && h("p", { class: "quiz-meta" }, SEM_DATAS),
      agora.length > 8 && h("p", { class: "quiz-meta" }, h("strong", null, "Por partido: "), partidos.map(([p, n]) => `${p}\u00a0${n}`).join(", "), "."),
      gradeDe(agora, arquivada || atual, { destaque: true }, 12),
      saiu.length > 0 && h("details", { class: "pt-dobra", open: saiu.length <= 6 },
        h("summary", null, encerrado ? `Quem saiu antes do fim do mandato (${fmtInt(saiu.length)})` : `Quem não está mais no cargo ou se afastou (${fmtInt(saiu.length)})`),
        h("ul", { class: "estado-saiu" }, saiu.map((p) => h("li", null, h("a", { class: "link", href: linkDe(p) }, p.nome), `, ${partidoDe(p)}. ${p.saida ? comoSaiu(p.saida, entrouSuplente(p)) : `Saiu em ${fmtData(p.m.fim)}`}.${noLugar(p)}`)))));
  });

  return h("div", { class: "container pagina-lista" },
    h("div", { class: "pagina-topo" },
    h("p", { class: "voltar" }, h("a", { class: "link", href: "#estados" }, icone("voltar", 16), "Mapa dos estados")),
    h("h1", { class: "titulo-lg" }, `Quem ${encerrado ? "representou" : "representa"} ${O_UF[DE_UF[u]]}${NOME_UF[u]}`),
    h("p", { class: "lead-copy" }, `${daqui.some((p) => p.cargo === "deputado" && p.semDatas) ? "Quem passou pelo cargo no período" : encerrado ? "Quem estava no cargo no fim do mandato" : "Quem está no cargo hoje"}. Toque em um nome para saber mais.`),
    h("div", { class: "lista-topo" }, h("label", { class: "mandato-escolha" }, h("span", null, "Estado"), troca), mandato)),
    governador, secoes, outros);
}

/** Caminho de volta no topo do perfil, igual para todos os cargos. */
export const voltarAoEstado = (uf) => h("p", { class: "voltar" }, h("a", { class: "link", href: `#/estado/${uf}` }, icone("voltar", 16), `Políticos ${DE_UF[uf]} ${NOME_UF[uf]}`));
