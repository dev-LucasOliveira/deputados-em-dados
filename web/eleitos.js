// Telas dos cargos que o site conhece pela Justiça Eleitoral: perfil (#/eleito/{ano}/{cargo}/{UF}/{numero}),
// lista por eleição e o bloco que liga a mesma pessoa em cargos diferentes. Leitura em eleitos-dados.js.
// Presidente não tem lista: o endereço do cargo abre direto a pessoa. Governador é uma grade por estado.
// app.js, politicos.js e este arquivo se importam: nada daqui pode usar os outros antes de uma página abrir.
import { h } from "./pautas.js";
import { CARGOS } from "./cargos.js";
import { cargosComDados, eleicaoDoMandato, eleicaoEmTela, eleicoesDe, jaComecou, lerCampanha, lerCreditos, lerEleito, legivel, nBens, TSE_COMPLETO } from "./eleitos-dados.js";
import { enderecoDe, legislaturas, periodoPorExtenso } from "./legislatura.js";
import { blocoCasa, lerCasa } from "./casas.js";
import { blocoContas, lerContas } from "./contas.js";
import { blocoPropostas, lerPropostas } from "./propostas.js";
import { blocoReceitas, lerReceitas } from "./receitas.js";
import { blocosDoGoverno, lerGovernos } from "./governo.js";
import { blocoGastoFederal, blocoResultados, lerResultados } from "./resultados.js";
import { ir, telaAgora, trocarEndereco } from "./rotas.js";
import { botaoSeguir } from "./seguir.js";
import { botaoComparar } from "./comparar.js";
import { DE_UF, gradeDe, opcoesDeEstado, partidoDe, rolarAteMarcado, ufDe } from "./politicos.js";
import { campoBusca, filtrar } from "./busca.js";
import {
  barrasDeBens, blocoPergunta, fmtInt, fmtPct, imgDeputado, NOME_UF, nomeDeCidade, norm, origemDaCampanha, parteDosVotos, resultadoDaEleicao, SEM_DADO_OFICIAL,
} from "./app.js";
import { icone } from "./icones.js";
import { bloco, corpoDoPerfil, detalhes } from "./perfil.js";
import { numeroGrande } from "./visual.js";

const FONTE = "Fonte: TSE. Os bens são informados pela própria pessoa, sem correção pela inflação; um aumento não indica irregularidade.";
const AVISO = "O TSE informa quem venceu a eleição. Ele não diz se a pessoa assumiu ou se continua no cargo hoje.";
const SOBRE_FOTOS = "Antes de 2006 ele não publica fotos nem bens: as fotos vêm de outras fontes, ditas no perfil de cada pessoa.";
const SEM_BENS = "Não encontramos os bens declarados antes de 2006 em nenhuma fonte pública confiável.";
const p = (...t) => h("p", null, ...t);
const fora = (href, ...t) => h("a", { class: "link", href, target: "_blank", rel: "noopener" }, ...t);

/** De onde veio a foto do perfil. A licença do Wikimedia Commons pede autor, licença e link. */
export async function creditoDaFoto({ semFoto, origemFoto: o, ano }) {
  if (semFoto || !o) return ano < TSE_COMPLETO ? "Não encontramos uma foto. O TSE só publica as das eleições de 2006 em diante." : "Não encontramos a foto na fonte oficial.";
  if (o.tipo === "tse" && o.ano === ano) return `Foto: TSE, eleição de ${ano}.${o.pb ? " O tribunal a publicou em preto e branco." : ""}`;
  const motivo = o.pb ? ` A de ${ano} foi publicada em preto e branco pelo TSE.` : "";
  if (o.tipo === "tse") return `Foto: TSE, da eleição de ${o.ano}.${motivo || ` Não encontramos a de ${ano}.`}`;
  if (o.tipo !== "commons") return `Foto: ${o.tipo === "senado" ? "Senado Federal" : "Câmara dos Deputados"}. Pode ser de outra época.${motivo}`;
  const [autor, licenca, pagina] = (await lerCreditos())[o.codigo] || [];
  return [`Foto: ${autor ? `${autor}, ` : ""}`, pagina ? fora(pagina, "Wikimedia Commons") : "Wikimedia Commons", `${licenca ? `, licença ${licenca}` : ""}. ${o.codigo.startsWith("presidente-") ? "É o retrato oficial da Presidência" : `${ano ? "Não é a foto da candidatura e pode" : "Pode"} ser de outra época`}.${motivo}`];
}

/** O mesmo para senador: `troca` vem de senado/fotos.json e só existe quando a foto não é a do Senado. */
export async function creditoDoSenador(troca) {
  if (troca === undefined) return "Foto: Senado Federal.";
  if (!troca) return "O Senado não publica a foto desta pessoa, e não encontramos outra.";
  const [tipo, valor] = troca;
  if (tipo === "pb") return "Foto: Senado Federal, que a publicou em preto e branco.";
  const motivo = " O Senado não publica uma foto colorida desta pessoa.";
  if (tipo === "tse") return `Foto: TSE, da eleição de ${valor}.${motivo}`;
  if (tipo === "camara") return `Foto: Câmara dos Deputados. Pode ser de outra época.${motivo}`;
  return [...await creditoDaFoto({ origemFoto: { tipo, codigo: valor } }), motivo];
}

const lugarDe = (x) => (x.municipio ? `${x.municipio} (${x.uf})` : x.uf ? NOME_UF[x.uf] : "Brasil");

// ---------- A mesma pessoa em outros cargos ----------
/** Aceita [ano, cargo, UF, número, cidade] (eleição) e ["deputado", id, mandato] (Congresso). */
function linhaDeLigacao(l, atual, rotuloAntes, noSite) {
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
  // Mandato que o site ainda não mostra entra sem link.
  const nomeDoCargo = noSite.includes(n) ? h("a", { class: "link", href: enderecoDe(n, atual, `#/${info.rota}/${id}`) }, maiuscula(info.um)) : maiuscula(info.um);
  return { ordem: inicio, no: h("li", null, nomeDoCargo, `: ${rotuloAntes || "no cargo"} no mandato de ${periodoPorExtenso(n)}.`) };
}
const maiuscula = (t) => t.charAt(0).toUpperCase() + t.slice(1);

/** "Que outros cargos já ganhou?"; null quando não há ligação conhecida. */
export async function blocoLigacoes(ligacoes) {
  if (!ligacoes?.length) return null;
  const { atual, anteriores } = await legislaturas();
  const itens = ligacoes.map((l) => linhaDeLigacao(l, atual, "", [atual, ...anteriores])).filter(Boolean).sort((a, b) => b.ordem - a.ordem);
  return itens.length > 0 && bloco("cargos", "Onde mais aparece?", {},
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
  return h("section", { class: "pergunta", id: "eleicao" },
    h("h2", null, "Como chegou lá?"),
    h("p", { class: "pergunta-resposta" }, vaga ? `${resultadoDaEleicao(vaga, anoDaVaga).replace(/\.$/, "")}, em ${anoDaVaga}.` : anoDaVaga < 1994 ? `A eleição desta vaga foi em ${anoDaVaga}, e o Tribunal Superior Eleitoral só publica os eleitos de 1994 em diante.` : `Não encontramos no TSE a candidatura de ${anoDaVaga}, que elegeu esta vaga.`),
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
/** As eleições que a pessoa venceu para o mesmo cargo no mesmo lugar, da mais nova para a mais antiga. */
async function eleicoesDaPessoa(x) {
  const uf = x.uf || "BR";
  const outras = x.tambem.filter((l) => typeof l[0] === "number" && l[1] === x.cargo && l[2] === uf && legivel(l[4]) === x.municipio);
  const lidas = await Promise.all(outras.map(([ano, cargo, , sq]) => lerEleito(ano, cargo, uf, sq)));
  const unicas = new Map([x, ...lidas.filter(Boolean)].map((e) => [`${e.ano}/${e.id}`, e]));
  return [...unicas.values()].sort((a, b) => b.ano - a.ano);
}

/** Quem venceu cada eleição do cargo no mesmo país, estado ou cidade. */
async function vencedoresDoLugar(x) {
  const listas = await Promise.all((await eleicoesDe(x.cargo)).map((ano) => CARGOS[x.cargo].lerLista(ano, x.uf)));
  return listas.flatMap((l) => l.filter((v) => v.uf === x.uf && v.municipio === x.municipio));
}

function linhaDeEleicao(x, _, todas) {
  const { votos, pct } = x.m;
  const turno = x.turno === 2 ? "no segundo turno" : x.turno === 1 ? "no primeiro turno" : "";
  return h("li", null,
    h("strong", { class: "eleicao-ano" }, String(x.ano)),
    h("div", null,
      todas.length > 1 && !jaComecou(x.cargo, x.ano) && h("p", { class: "etiqueta" }, `Mandato começa em ${x.ano + 1}`),
      h("p", { class: "eleicao-votos" }, votos == null ? (turno ? `Venceu ${turno}` : "Venceu") : `${fmtInt(votos)} votos`),
      pct != null && h("span", { class: "bens-trilho" }, h("span", { class: "bens-barra", style: `inline-size:${pct}%` })),
      pct != null && p(pct === 100 ? "Todos os votos válidos foram para esta candidatura." : `${fmtPct(pct)} dos votos válidos${turno && `, ${turno}`}.`),
      votos == null && p("Não encontramos os votos na fonte oficial."),
      p(`Pelo partido ${partidoDe(x)}${x.vice ? `, com ${x.vice[0]} (${x.vice[1]}) de vice` : ""}.`),
      x.receitas && detalhes("Dinheiro da campanha", p(origemDaCampanha(x.receitas, x.ano))),
      x.fonteVice && p("O TSE lista dois vices nesta chapa, porque houve troca. O nome de quem ficou vem da ", fora(x.fonteVice.href, x.fonteVice.fonte), "."),
      x.mesmaChapa && p("O TSE lista dois nomes nesta chapa, com os mesmos votos, porque houve troca de candidato. Ele não diz qual dos dois ficou. O outro nome é ", h("a", { class: "link", href: x.mesmaChapa.href }, x.mesmaChapa.nome), "."),
      CARGOS[x.cargo].executivo && !x.vice && p("Não encontramos com segurança quem foi o vice.")));
}

const anosPorExtenso = (anos) => anos.length > 1 ? `${anos.slice(0, -1).join(", ")} e ${anos.at(-1)}` : String(anos[0]);

export async function paginaEleito(anoTxt, cargo, uf, sq) {
  const pedida = await lerEleito(Number(anoTxt), cargo, uf, sq);
  if (!pedida) {
    return h("div", { class: "container section-pad" }, h("h1", { class: "titulo-lg" }, "Pessoa não encontrada"),
      h("p", { class: "lead-copy" }, "Confira o endereço ou procure na lista."), h("a", { class: "btn-outline btn-sm", href: "#/politicos" }, "Ver a lista de políticos"));
  }
  return perfilDoEleito(pedida);
}

/** Uma página por pessoa: qualquer eleição dela para o cargo abre a mesma tela. */
async function perfilDoEleito(pedida) {
  const { cargo } = pedida;
  const info = CARGOS[cargo];
  const eleicoes = await eleicoesDaPessoa(pedida);
  const x = eleicoes.find((e) => jaComecou(cargo, e.ano)) || eleicoes[0];
  const { ano, m } = x;
  const futura = eleicoes.find((e) => !jaComecou(cargo, e.ano));
  const pais = cargo === "presidente";
  const [comum, ligacoes, vencedores, cargos, credito, governos, contas, resultados, casas, propostas, receitas] = await Promise.all([
    info.porEstado || cargo === "governador" ? info.lerComum(ano, x.uf, false) : {},
    blocoLigacoes([...new Map(eleicoes.flatMap((e) => e.tambem).map((l) => [l.join(), l])).values()]
      .filter((l) => !eleicoes.some((e) => l[0] === e.ano && l[1] === cargo && e.id === `${l[2]}-${l[3]}`))),
    info.executivo ? vencedoresDoLugar(x) : [],
    pais ? cargosComDados(Object.keys(CARGOS)) : [],
    creditoDaFoto(x),
    pais ? lerGovernos() : {},
    lerContas(cargo, x.uf),
    lerResultados(cargo, x.uf),
    Promise.all(eleicoes.map((e) => lerCasa(cargo, e, e.ano))),
    pais || cargo === "governador" ? lerPropostas() : {},
    lerReceitas(cargo),
    Promise.all(eleicoes.map(lerCampanha)),
  ]);
  const grupo = cargo === "governador" ? `os governadores eleitos em ${ano}` : `os ${info.varios} eleitos ${x.uf === "DF" ? "no" : `no estado ${DE_UF[x.uf]}`} ${NOME_UF[x.uf]} em ${ano}`;
  const lista = `#/politicos?${new URLSearchParams({ cargo, ano, ...(info.porEstado ? { uf: x.uf } : {}) })}`;

  const chegada = bloco("eleicao", eleicoes.length > 1 ? "Que eleições venceu?" : "Como chegou lá?", {},
    h("ol", { class: "eleicoes" }, eleicoes.map(linhaDeEleicao)),
    comum.votos != null && m.votos != null && p(`O comum entre ${grupo}: ${fmtInt(comum.votos)} votos. O número depende de quantos eleitores há em cada lugar.`),
    h("p", { class: "pergunta-fonte" }, `Fonte: TSE. ${AVISO}`));
  const comBens = eleicoes.filter((e) => e.m.bens != null).map((e) => [e.ano, e.m.bens]).sort((a, b) => b[0] - a[0]);
  const ultimo = comBens.find(([a]) => a === ano) || comBens[0];
  const bens = bloco("bens", "O que declarou ter?", {},
    ultimo?.[1] ? numeroGrande(nBens(ultimo[1]), `em ${ultimo[0]}`)
      : h("p", { class: "pergunta-resposta" }, ultimo ? `Não declarou nenhum bem, em ${ultimo[0]}.` : ano < TSE_COMPLETO ? SEM_BENS : SEM_DADO_OFICIAL),
    comBens.length > 1 && barrasDeBens(comBens),
    ultimo && eleicoes.some((e) => e.ano < TSE_COMPLETO) && p(SEM_BENS),
    comBens.some(([, v]) => v > 1e9 || (v > 0 && v < 100)) && p("Valor como consta no TSE. Pode haver erro de digitação no registro."),
    comum.bens != null && m.bens != null && p(`O comum entre ${grupo}: ${nBens(comum.bens)}.`),
    ultimo && h("p", { class: "pergunta-fonte" }, FONTE));
  const faz = bloco("cargo", "O que faz quem ocupa este cargo?", {}, p(info.explica));
  const outrosEleitos = vencedores.length > 1 && blocoVencedores(vencedores, eleicoes, x);

  return h("div", { class: "container section-pad perfil" },
    h("div", { class: `profile-hero${pais ? " hero-presidente" : ""}` },
      pais ? navDeCargos(cargos, cargo)
        : h("p", { class: "voltar" }, h("a", { class: "link", href: `#/estado/${x.uf}` }, icone("voltar", 16), `Políticos ${DE_UF[x.uf]} ${NOME_UF[x.uf]}`)),
      h("div", { class: "profile-top-mobile" },
        h("div", { class: "profile-portrait" }, imgDeputado(x)),
        h("div", { style: "min-inline-size:0;" },
          h("h1", { class: "titulo-lg" }, x.nome),
          h("p", { class: "perfil-partido" }, pais ? `${partidoDe(x)}, Presidência da República` : `${partidoDe(x)}, ${lugarDe(x)}`),
          h("p", { class: "quiz-meta", style: "margin:0.35rem 0 0;" }, `Venceu a eleição para ${info.um} em ${anosPorExtenso(eleicoes.map((e) => e.ano).reverse())}.`,
            x.mesmaChapa && ` Em ${x.ano}, o TSE lista dois nomes na chapa eleita e não diz qual ficou.`,
            futura && ` O mandato da eleição de ${futura.ano} começa em ${futura.ano + 1}.`),
          pais && x.vice && h("p", { class: "presidente-vice" }, "Vice: ", h("strong", null, x.vice[0]), ` (${x.vice[1]})`),
          h("p", { class: "foto-credito" }, credito))),
      pais && h("div", { class: "perfil-acoes" },
        governos[ano] && h("a", { class: "btn-dark btn-sm", href: `#/comparar?cargo=${cargo}&a=${x.id}.${ano}` }, "Comparar com outro presidente"), botaoSeguir(x)),
      !pais && h("div", { class: "perfil-acoes" },
        h("a", { class: "btn-dark btn-sm", href: `#/comparar?cargo=${cargo}&a=${x.id}.${ano}` }, "Comparar com outro"),
        h("a", { class: "btn-outline btn-sm", href: lista }, `Ver todos os ${info.varios}`), botaoSeguir(x))),
    corpoDoPerfil({ telas: {},
      atalhos: [["promessas", "Promessas"], ["governo", "Governo"], ["economia", "Economia"], ["leis", "Leis"], ["mudancas", "O que mudou"], ["gastos", "Gastos"], ["receitas", "Receitas"], ["eleicao", "Eleição"], ["bens", "Bens"], ["vencedores", "Quem já venceu"]],
      resumo: () => h("div", null, h("div", { class: "perguntas" }, pais && blocosDoGoverno(eleicoes, governos), blocoPropostas(eleicoes, propostas), blocoCasa(casas), blocoResultados(eleicoes, resultados, contas), pais && blocoGastoFederal(eleicoes, resultados), blocoContas(eleicoes, contas), blocoReceitas(eleicoes, contas, receitas), chegada, bens, ligacoes, faz), outrosEleitos) }));
}

function blocoVencedores(vencedores, eleicoes, x) {
  const { cargo } = x;
  const pais = cargo === "presidente";
  return h("section", { class: "vencedores", id: "vencedores", "aria-labelledby": "vencedores-titulo" },
      h("h2", { class: "titulo-md", id: "vencedores-titulo" }, pais ? "Quem venceu cada eleição para presidente" : `Quem venceu cada eleição para ${CARGOS[cargo].um}${x.municipio ? `, ${lugarDe(x)}` : ` ${DE_UF[x.uf]} ${NOME_UF[x.uf]}`}`),
      h("ol", { class: "vencedores-lista" }, vencedores.map((v) => {
        const mesma = eleicoes.some((e) => e.ano === v.ano && e.id === v.id);
        return h("li", null, h("a", { href: v.href, "aria-current": mesma ? "true" : null },
          h("span", { class: "rosto" }, imgDeputado(v)), h("span", { class: "vencedor-ano" }, String(v.ano)), h("strong", null, v.nome),
          h("small", null, [partidoDe(v), v.m.pct != null && `${fmtPct(v.m.pct)} dos votos`].filter(Boolean).join(", ")),
          v.vice && h("small", null, `Vice: ${v.vice[0]} (${v.vice[1]})`),
          v.mesmaChapa && h("small", null, "Um de dois nomes da chapa")));
      })),
      h("p", { class: "pergunta-fonte" }, "Fonte: TSE. As eleições de 1994 em diante são as que têm o resultado de cada candidato publicado."));
}

// ---------- Lista ----------
export const chipsDeCargo = (cargos, marcado, aoTocar) => [["", "Todos"], ...cargos.map((c) => [c, CARGOS[c].titulo])].map(([valor, rotulo]) =>
  h("button", { type: "button", class: "pt-chip", "data-cargo": valor, "aria-pressed": String(valor === marcado), onclick: () => aoTocar(valor) }, rotulo));

function navDeCargos(cargos, cargo) {
  return rolarAteMarcado(h("div", { class: "pt-filtros", role: "group", "aria-label": "Cargo" },
    chipsDeCargo(cargos, cargo, (c) => { ir(c ? `#/politicos?cargo=${c}` : "#/politicos"); })));
}

/** Uma pessoa por estado: a grade inteira cabe na vista, sem busca nem filtros. */
async function paginaGovernadores(ano, anos, cargos) {
  const lista = (await CARGOS.governador.lerLista(ano)).sort((a, b) => NOME_UF[a.uf].localeCompare(NOME_UF[b.uf], "pt-BR"));
  const eleicao = h("select", { onchange: (e) => { ir(`#/politicos?cargo=governador&ano=${e.target.value}`); } },
    anos.map((a) => h("option", { value: a, selected: a === ano }, String(a))));
  return h("div", { class: "container pagina-lista" },
    h("div", { class: "pagina-topo" },
      h("h1", { class: "titulo-lg" }, "Governadores"),
      h("p", { class: "lead-copy" }, CARGOS.governador.explica),
      h("div", { class: "lista-topo" }, navDeCargos(cargos, "governador"), h("label", { class: "mandato-escolha" }, h("span", null, "Eleição"), eleicao))),
    !jaComecou("governador", ano) && h("p", { class: "lista-status" }, `Eleitos em ${ano}. O mandato começa em ${ano + 1}.`),
    h("ul", { class: "governadores" }, lista.map((x) => h("li", { class: "dep-item" }, h("a", { class: "governador", href: x.href },
      h("span", { class: "dep-photo-frame" }, imgDeputado(x)),
      h("span", { class: "governador-texto" }, h("span", { class: "governador-uf" }, NOME_UF[x.uf]), h("strong", null, x.nome),
        h("small", null, [partidoDe(x), x.m.pct != null && `${fmtPct(x.m.pct)} dos votos`].filter(Boolean).join(", ")),
        x.m.bens != null && h("small", null, x.m.bens ? `${nBens(x.m.bens)} em bens` : "Não declarou bens"))), botaoComparar(x, ano)))),
    h("p", { class: "pergunta-fonte" }, `Fonte: TSE. ${AVISO} ${SOBRE_FOTOS}`));
}

export async function listaDeEleitos(cargo, params) {
  const info = CARGOS[cargo];
  const [cargos, anos, emTela] = await Promise.all([cargosComDados(Object.keys(CARGOS)), eleicoesDe(cargo), eleicaoEmTela(cargo)]);
  let ano = anos.includes(Number(params.get("ano"))) ? Number(params.get("ano")) : emTela;
  if (cargo === "governador") return paginaGovernadores(ano, anos, cargos);
  if (cargo === "presidente") {
    const [eleito] = await info.lerLista(ano);
    if (eleito) return perfilDoEleito(eleito);
  }

  const nome = h("input", { type: "search", placeholder: "Nome da pessoa", value: params.get("q") || "" });
  let nomesDeCidades = [];
  const buscaCidade = campoBusca({
    rotulo: "Cidade", placeholder: "Todas as cidades", vazio: "Nenhuma cidade com esse nome no estado.",
    procurar: (termos) => filtrar(nomesDeCidades.map((c) => ({ rotulo: c, valor: c, texto: norm(c) })), termos, 6),
    aoEscolher: (c) => { cidade = c || ""; mostrar(); },
  });
  let cidade = params.get("cidade") || "";
  buscaCidade.mostrarEscolhido(cidade);
  const uf = h("select", null, h("option", { value: "" }, info.porEstado ? "Escolha o estado" : "Todos os estados"), opcoesDeEstado(params.get("uf")));
  const partido = h("select");
  const eleicao = h("select", null, anos.map((a) => h("option", { value: a, selected: a === ano }, String(a))));
  const ordem = h("select", null, [["nome", "Ordem alfabética"], ...info.ordens()].map(([k, rot]) => h("option", { value: k, disabled: k === "bens" && ano < TSE_COMPLETO, selected: params.get("ord") === k }, rot)));
  const status = h("p", { class: "lista-status", role: "status" });
  const nota = h("p", { class: "quiz-meta" }, "Do maior para o menor. Não é nota nem avaliação: votos dependem do tamanho do lugar, e bens são o que a pessoa informou.");
  const area = h("div");
  const estados = opcoesDeEstado().filter((o) => cargo === "estadual" || o.value !== "DF"); // o DF não elege prefeito nem vereador
  let pessoas = [];

  // Pelo nome dá para achar prefeito e deputado estadual do país todo; vereadores são 58 mil, só por estado.
  const buscaGeral = () => info.porEstado && !uf.value && cargo !== "vereador" && nome.value.trim().length > 2;
  const alcance = () => uf.value || (buscaGeral() ? "todos" : "");
  let carregado = "";
  let vez = 0;
  async function carregar() {
    const minha = ++vez;
    carregado = alcance();
    if (info.porEstado && !carregado) pessoas = [];
    else {
      status.textContent = "Carregando a lista…";
      const lista = buscaGeral() ? (await Promise.all(estados.map((o) => info.lerLista(ano, o.value)))).flat() : await info.lerLista(ano, uf.value);
      if (minha !== vez) return;
      pessoas = lista.sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR"));
    }
    const escolhido = partido.value || params.get("partido") || "";
    partido.replaceChildren(h("option", { value: "" }, "Todos os partidos"),
      ...[...new Set(pessoas.map(partidoDe))].sort((a, b) => a.localeCompare(b, "pt-BR")).map((s) => h("option", { value: s, selected: s === escolhido }, s)));
    nomesDeCidades = [...new Set(pessoas.map((x) => x.municipio).filter(Boolean))].sort((a, b) => a.localeCompare(b, "pt-BR"));
    mostrar();
  }

  function mostrar() {
    const [q, c, k] = [norm(nome.value.trim()), norm(cidade), ordem.value];
    const inteira = c && pessoas.some((x) => norm(x.municipio) === c); // "Lagoa" não traz "Lagoa Santa"
    let lista = pessoas.filter((x) => (!q || norm(x.nome).includes(q)) && (!c || (inteira ? norm(x.municipio) === c : norm(x.municipio).includes(c)))
      && (!partido.value || partidoDe(x) === partido.value) && (info.porEstado || !uf.value || ufDe(x) === uf.value));
    if (k !== "nome") lista = lista.slice().sort((a, b) => (a.m[k] == null) - (b.m[k] == null) || b.m[k] - a.m[k]);
    nota.hidden = k === "nome";
    const falta = info.porEstado && !carregado;
    if (info.porEstado) campoEstado.hidden = falta; // os 27 botões já fazem esse papel
    buscaCidade.caixa.hidden = !uf.value;
    status.textContent = falta ? `Escolha o estado para ver os ${info.varios}${cargo === "vereador" ? "" : ", ou busque pelo nome"}.`
      : lista.length ? `${fmtInt(lista.length)} ${lista.length === 1 ? `${info.um} que venceu` : `${info.varios} que venceram`} a eleição de ${ano}`
      : "Ninguém encontrado. Confira o nome ou retire algum filtro.";
    area.replaceChildren(...(falta ? [estadosParaEscolher()] : gradeDe(lista, ano, { nivel: "h2", compacta: cargo !== "estadual" || ano < 2018 }, 48)));
    const novos = new URLSearchParams(Object.entries({ cargo, ano: ano === emTela ? "" : ano, q: nome.value.trim(), uf: uf.value, cidade, partido: partido.value, ord: k === "nome" ? "" : k }).filter(([, v]) => v));
    if (telaAgora().startsWith("#/politicos")) trocarEndereco(`#/politicos?${novos}`);
  }
  // Sem estado escolhido, a tela já oferece os 27 em vez de ficar vazia.
  function estadosParaEscolher() {
    return h("ul", { class: "escolher-estado" }, estados.map((o) => h("li", null, h("button", { type: "button", class: "btn-outline", onclick: () => {
      uf.value = o.value;
      carregar().then(() => { status.tabIndex = -1; status.focus({ preventScroll: true }); });
    } }, o.textContent))));
  }
  eleicao.addEventListener("input", () => {
    ano = Number(eleicao.value);
    const deBens = ordem.querySelector('[value="bens"]');
    deBens.disabled = ano < TSE_COMPLETO;
    if (deBens.disabled && ordem.value === "bens") ordem.value = "nome";
    carregar();
  });
  uf.addEventListener("input", () => { if (info.porEstado) { cidade = ""; buscaCidade.mostrarEscolhido(""); carregar(); } else mostrar(); });
  nome.addEventListener("input", () => (info.porEstado && alcance() !== carregado ? carregar() : mostrar()));
  for (const el of [partido, ordem]) el.addEventListener("input", mostrar);
  const campo = (rot, el) => h("label", { class: "filter-field" }, h("span", null, rot), el);
  const comCidade = cargo === "prefeito" || cargo === "vereador";
  const campoEstado = campo("Estado", uf);
  await carregar();

  return h("div", { class: "container pagina-lista" },
    h("div", { class: "pagina-topo" },
    h("h1", { class: "titulo-lg" }, info.titulo),
    h("p", { class: "lead-copy" }, info.explica),
    h("div", { class: "lista-topo" },
      navDeCargos(cargos, cargo),
      h("label", { class: "mandato-escolha" }, h("span", null, "Eleição"), eleicao))),
    h("div", { class: "filter-bar" },
      campo("Buscar nome", nome), // primeiro: os campos de baixo aparecem e somem enquanto a pessoa digita
      info.porEstado && campoEstado, comCidade && buscaCidade.caixa,
      h("details", { class: "filter-mais", open: matchMedia("(min-width: 640px)").matches || ["partido", "ord"].some((k) => params.get(k)) },
        h("summary", null, "Filtrar e ordenar"),
        h("div", { class: "filter-mais-campos" },
          !info.porEstado && campoEstado,
          campo("Partido", partido), campo("Ordenar por", ordem)))),
    h("div", { class: "lista-linha" }, status), nota, area,
    h("p", { class: "pergunta-fonte" }, `Fonte: TSE. ${AVISO} ${SOBRE_FOTOS}`));
}

// ---------- Página do estado ----------
/** Governador e atalhos para os cargos que só abrem por estado. */
export async function cargosDoEstado(uf) {
  const cargos = await cargosComDados(["governador", "estadual", "prefeito", "vereador"]);
  if (!cargos.length) return {};
  const ano = cargos.includes("governador") ? await eleicaoDoMandato("governador") : null;
  const governador = ano && (await CARGOS.governador.lerLista(ano)).find((x) => x.uf === uf);
  const links = (await Promise.all(cargos.filter((c) => c !== "governador").map(async (c) => [c, await eleicaoDoMandato(c)]))).filter(([, a]) => a);
  return {
    governador: governador && h("section", { class: "estado-cargo", "aria-labelledby": "cargo-governador" },
      h("h2", { class: "titulo-md", id: "cargo-governador" }, `Governo do estado, eleição de ${ano}`),
      h("p", { class: "quiz-meta" }, CARGOS.governador.explica),
      gradeDe([governador], ano, { destaque: true }, 1)),
    outros: links.length > 0 && h("section", { class: "estado-cargo", "aria-labelledby": "cargo-outros" },
      h("h2", { class: "titulo-md", id: "cargo-outros" }, "Assembleia e cidades"),
      h("p", { class: "quiz-meta" }, "Quem venceu as eleições para estes cargos no estado."),
      h("div", { class: "pt-filtros" }, links.filter(([c]) => !(uf === "DF" && c !== "estadual")).map(([c, a]) =>
        h("a", { class: "pt-chip", href: `#/politicos?cargo=${c}&uf=${uf}` }, `${uf === "DF" ? "Deputados distritais" : CARGOS[c].titulo}, ${a}`)))),
  };
}
