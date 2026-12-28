// O que mudou no lugar durante cada mandato, dos dados de collector/resultados.py: saúde, segurança, escola, água, esgoto, emprego e floresta.
// Usado no comparador e no perfil de prefeito, governador e presidente. Fora das barras de propósito: não é obra só de quem governa.
// app.js importa quem importa este arquivo: nada daqui roda antes de uma página abrir.
import { h } from "./pautas.js";
import { criarTabela } from "./app.js";
import { jaComecou } from "./eleitos-dados.js";
import { AGUA, BEBES, DESMATAMENTO, doLugar, doPais, EMPREGOS, ESGOTO, faixa, HOMICIDIOS, MEDIDAS } from "./resultados-conta.js";
import { bloco, detalhes, nota } from "./perfil.js";
import { listaDeBarras, medidas } from "./visual.js";

const guardados = new Map();
function ler(arquivo) {
  if (!guardados.has(arquivo)) guardados.set(arquivo, fetch(`data/resultados/${arquivo}.json`).then((r) => (r.ok ? r.json() : null)).catch(() => null));
  return guardados.get(arquivo);
}

const EXECUTIVOS = ["prefeito", "governador", "presidente"];
/** Os resultados do cargo no estado; null quando o cargo não os tem ou o arquivo não abre. */
export async function lerResultados(cargo, uf) {
  if (!EXECUTIVOS.includes(cargo) || (!uf && cargo !== "presidente")) return null;
  const [meta, dado] = await Promise.all([ler("meta"), cargo === "presidente" ? null : ler(cargo === "governador" ? "estados" : uf)]);
  return meta && (cargo === "presidente" || dado) ? { meta, dado } : null;
}

// ---------- Tela ----------
const SEM = "sem dado";
const deAte = (x, fmt) => x.antes == null ? fmt(x.depois) : `de ${fmt(x.antes)} para ${fmt(x.depois)}`;
const PEQUENA = "cidade pequena demais para medir";
const noPais = (cargo, conta, pais, e, x, fmt) => {
  const p = cargo !== "presidente" && conta(pais, e.ano);
  return p?.quando === x.quando && `No Brasil: ${deAte(p, fmt)}`;
};
/** `quem` = [{rotulo, e: {cargo, uf, municipio, ano}, v, pais}]. null sem nenhum número. */
function tabela(cargo, quem) {
  const contas = quem.map(({ e, v }) => (v && jaComecou(cargo, e.ano) ? MEDIDAS[cargo].map(([, conta]) => conta(v, e.ano)) : []));
  const usadas = MEDIDAS[cargo].map((m, i) => [m, i]).filter(([, i]) => contas.some((c) => c[i]?.quando));
  if (!usadas.length) return null;
  return {
    pequeno: MEDIDAS[cargo].some((_, i) => contas.some((c) => c[i]?.pequeno)),
    usadas: usadas.map(([m]) => m),
    ultimo: contas.findLastIndex((c) => c.some((x) => x?.quando)),
    /** Os números de um só mandato, no formato de medidas() (visual.js). */
    soltos: (k) => usadas.map(([[rot, conta, fmt], i]) => {
      const x = contas[k][i];
      return x?.quando && [rot, deAte(x, fmt), x.quando, noPais(cargo, conta, quem[k].pais, quem[k].e, x, fmt)];
    }).filter(Boolean),
    no: criarTabela({ legenda: "Antes da posse e no fim do mandato, ou no último ano publicado",
      colunas: [{ rot: "Medida" }, ...quem.map(({ rotulo }) => ({ rot: rotulo }))],
      linhas: usadas.map(([[rot, conta, fmt], i]) => [rot, ...quem.map(({ e, pais }, k) => {
        const x = contas[k][i];
        if (!x) return SEM;
        if (x.pequeno) return PEQUENA;
        const p = noPais(cargo, conta, pais, e, x, fmt);
        return h("span", null, h("strong", null, deAte(x, fmt)), " ", h("span", { class: "celula-nota" }, `(${x.quando})`),
          p && h("span", { class: "celula-pais" }, p));
      })]) }),
  };
}

const LUGAR = { prefeito: "na cidade", governador: "no estado", presidente: "no país" };
export const tituloResultados = (cargo) => `O que mudou ${LUGAR[cargo]}`;
const COMO_LER = "Como ler estes números?";
function explicacao({ usadas, pequeno }) {
  const usa = (m) => usadas.includes(m);
  const ideb = usadas.some(([rot]) => rot.includes("Ideb"));
  return h("ul", null,
    (usa(BEBES) || usa(HOMICIDIOS)) && h("li", null, h("strong", null, "Mortes de bebês e homicídios: "), "comparamos os quatro anos antes da posse com os anos do mandato já publicados. Cada caso conta no lugar em que a pessoa morava.",
      usa(HOMICIDIOS) && " Mortes em ação da polícia não entram, e mortes violentas sem causa esclarecida também ficam de fora."),
    pequeno && h("li", null, h("strong", null, "Cidade pequena: "), "com poucos nascimentos ou poucos moradores, um ou dois casos mudam a conta inteira. Por isso ela não aparece."),
    usa(EMPREGOS) && h("li", null, h("strong", null, "Vagas com carteira: "), "contratações menos demissões, só nos anos completos do mandato. Não há comparação com antes da posse, porque a forma de contar mudou em 2020. Trabalho sem carteira, por conta própria e a maioria dos servidores públicos não entram. Em cidade pequena, uma empresa que abre ou fecha muda muito o número."),
    ideb && h("li", null, h("strong", null, "Ideb: "), "nota do Ministério da Educação que junta as provas de português e matemática com a aprovação dos alunos. Sai a cada dois anos. A de 2021 foi afetada pela pandemia, quando muitas escolas aprovaram todos os alunos."),
    usa(DESMATAMENTO) && h("li", null, h("strong", null, "Desmatamento: "), "área de floresta derrubada na Amazônia, medida por satélite de agosto de um ano a julho do outro. O ano mostrado é o do mês de julho. O número mais novo ainda pode ser ajustado."),
    (usa(AGUA) || usa(ESGOTO)) && h("li", null, h("strong", null, "Água e esgoto: "), "vêm de uma pesquisa por amostra do IBGE: diferenças de um ou dois pontos podem não ser mudança de verdade."));
}
const DEPENDE = {
  prefeito: "Estes números não dependem só da prefeitura. O governo do estado, o governo federal, a pandemia e quem governou antes também pesam. A polícia, por exemplo, é do estado.",
  governador: "Estes números não dependem só do governo do estado. As prefeituras, o governo federal, a pandemia e quem governou antes também pesam.",
  presidente: "Estes números não dependem só do presidente. Estados, prefeituras, Congresso, a pandemia e o governo anterior também pesam. A polícia nas ruas e as escolas, por exemplo, são dos estados e das cidades.",
};
const fonte = (usadas) => {
  const usa = (...ms) => ms.some((m) => usadas.includes(m));
  return `Fontes: ${[usa(BEBES, HOMICIDIOS) && "Ministério da Saúde (mortes, nascimentos e população)", usadas.some(([rot]) => rot.includes("Ideb")) && "Inep (Ideb)",
    (usa(AGUA, ESGOTO) || usadas.some(([rot]) => rot === "Desemprego")) && "IBGE (água, esgoto e desemprego)", usa(EMPREGOS) && "Ministério do Trabalho, pelo Ipea (vagas com carteira)", usa(DESMATAMENTO) && "Inpe (desmatamento)"].filter(Boolean).join(", ")}.`;
};

/** Conteúdo da seção do comparador, ou null. `resultados` e `contas` têm os de cada lado. */
export function compararResultados(cargo, lados, rotulos, resultados, contas) {
  if (!LUGAR[cargo]) return null; // só quem governa
  const quem = lados.map((l, i) => {
    const e = { cargo, uf: l.p.uf, municipio: l.p.municipio, ano: l.n };
    return { rotulo: rotulos[i], e, v: resultados[i] && doLugar(e, resultados[i], contas[i]), pais: resultados[i] && doPais(resultados[i]) };
  });
  const t = tabela(cargo, quem);
  return t && [h("p", { class: "quiz-meta" }, DEPENDE[cargo]), t.no, h("details", { class: "notice-banner" }, h("summary", null, COMO_LER), explicacao(t)), h("p", { class: "quiz-meta" }, fonte(t.usadas))];
}

const doMandato = (ano) => `${ano + 1} a ${ano + 4}`;
/** O mandato mais recente com números à vista e, no detalhe, uma coluna por mandato; null quando não há número de nenhum. */
export function blocoResultados(eleicoes, resultados, contas) {
  if (!resultados) return null;
  const { cargo } = eleicoes[0];
  const quem = eleicoes.filter((e) => jaComecou(cargo, e.ano)).sort((a, b) => a.ano - b.ano)
    .map((e) => ({ rotulo: `Mandato de ${doMandato(e.ano)}`, e, v: doLugar(e, resultados, contas), pais: doPais(resultados) }));
  const t = tabela(cargo, quem);
  return t && bloco("mudancas", `${tituloResultados(cargo)}?`, { largo: true },
    nota(`${quem[t.ultimo].rotulo}. Compara antes da posse com o fim do mandato, ou com o último ano publicado.`),
    medidas(t.soltos(t.ultimo)),
    h("p", { class: "dica" }, DEPENDE[cargo]),
    quem.length > 1 && detalhes("Ver todos os mandatos", t.no),
    detalhes(COMO_LER, explicacao(t)),
    h("p", { class: "pergunta-fonte" }, fonte(t.usadas)));
}

// ---------- Gasto federal ----------
const AREAS = { previdencia: "Aposentadorias e pensões", saude: "Saúde", educacao: "Educação", assistencia: "Assistência social, como Bolsa Família e BPC", trabalho: "Trabalho, como seguro-desemprego e abono",
  defesa: "Forças Armadas", transporte: "Transporte", seguranca: "Segurança", ciencia: "Ciência e tecnologia", ambiente: "Meio ambiente" };
const bilhoes = (milhoes) => `R$\u00a0${(milhoes / 1000).toLocaleString("pt-BR", { maximumFractionDigits: milhoes < 1e5 ? 1 : 0 })}\u00a0bilhões`;
/** `quem` = [[rótulo, eleição]]. Só anos inteiros no cargo: 2016 teve dois governos. */
function tabelaFederal(quem, uniao) {
  if (!uniao) return null;
  const anos = quem.map(([, eleicao]) => [1, 2, 3, 4].map((k) => eleicao + k).filter((a) => uniao.areas.saude[a] != null && !(eleicao === 2014 && a > 2015)));
  if (!anos.some((a) => a.length)) return null;
  const media = (area, lista) => lista.reduce((s, a) => s + uniao.areas[area][a], 0) / lista.length;
  const k = anos.findLastIndex((l) => l.length);
  const doUltimo = Object.keys(AREAS).map((a) => [AREAS[a], media(a, anos[k])]).sort((a, b) => b[1] - a[1]);
  return {
    periodo: `Por ano, ${anos[k].length > 1 ? `na média de ${faixa(anos[k][0], anos[k].at(-1))}` : `só em ${anos[k][0]}`}, a preços de ${uniao.ultimo}.`,
    barras: listaDeBarras(doUltimo.map(([rot, v]) => [rot, (100 * v) / doUltimo[0][1], bilhoes(v)])),
    tabela: criarTabela({ legenda: `Gasto do governo federal por ano, a preços de ${uniao.ultimo}`,
      colunas: [{ rot: "Área" }, ...quem.map(([rot], i) => ({ rot: anos[i].length ? `${rot} (${anos[i].length > 1 ? `média de ${faixa(anos[i][0], anos[i].at(-1))}` : `só ${anos[i][0]}`})` : rot }))],
      linhas: Object.keys(AREAS).map((a) => [AREAS[a], ...anos.map((l) => (l.length ? h("strong", null, bilhoes(media(a, l))) : SEM))]) }),
    notas: h("p", null, "Gastar mais não é nota. Boa parte é obrigatória por lei, como as aposentadorias, e o orçamento do primeiro ano foi aprovado no governo anterior.",
      anos.some((l) => l.includes(2020)) && " Em 2020 e 2021, o auxílio emergencial e a pandemia aumentaram a assistência social e a saúde.",
      quem.some(([, e]) => e === 2014) && " O ano de 2016 fica de fora, porque teve dois presidentes.",
      anos.some((l) => !l.length) && " As contas por área só estão nesta base de 2015 em diante."),
    fonte: h("p", { class: "pergunta-fonte" }, "Fonte: Tesouro Nacional (Siconfi). Inflação: IBGE, pelo Banco Central. Juros e pagamento da dívida não entram."),
  };
}
export function compararGastoFederal(lados, rotulos, resultados) {
  const t = resultados[0] && tabelaFederal(lados.map((l, i) => [rotulos[i], l.n]).filter(([, n]) => jaComecou("presidente", n)), resultados[0].meta.uniao);
  return t && [t.tabela, t.notas, t.fonte];
}
export function blocoGastoFederal(eleicoes, resultados) {
  const quem = eleicoes.filter((e) => jaComecou("presidente", e.ano)).sort((a, b) => a.ano - b.ano).map((e) => [doMandato(e.ano), e.ano]);
  const t = resultados && quem.length && tabelaFederal(quem, resultados.meta.uniao);
  return t ? bloco("gastos", "Quanto o governo federal gastou em cada área?", {}, nota(t.periodo), t.barras, t.notas,
    quem.length > 1 && detalhes("Ver todos os mandatos", t.tabela), t.fonte) : null;
}
