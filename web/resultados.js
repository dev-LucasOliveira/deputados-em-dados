// O que mudou no lugar durante cada mandato, dos dados de collector/resultados.py: saúde, segurança, escola, água, esgoto, emprego e floresta.
// Usado no comparador e no perfil de prefeito, governador e presidente. Fora das barras de propósito: não é obra só de quem governa.
// app.js importa quem importa este arquivo: nada daqui roda antes de uma página abrir.
import { h } from "./pautas.js";
import { criarTabela } from "./app.js";
import { fmtInt } from "./formato.js";
import { jaComecou } from "./eleitos-dados.js";
import { codigoDaCidade } from "./contas.js";

const guardados = new Map();
function ler(arquivo) {
  if (!guardados.has(arquivo)) guardados.set(arquivo, fetch(`data/resultados/${arquivo}.json`).then((r) => (r.ok ? r.json() : null)).catch(() => null));
  return guardados.get(arquivo);
}

const EXECUTIVOS = ["prefeito", "governador", "presidente"];
/** Os resultados do cargo no estado; null quando o cargo não os tem ou o arquivo não abre. */
export async function lerResultados(cargo, uf) {
  if (!EXECUTIVOS.includes(cargo) || !uf) return null;
  const [meta, dado] = await Promise.all([ler("meta"), cargo === "presidente" ? null : ler(cargo === "governador" ? "estados" : uf)]);
  return meta && (cargo === "presidente" || dado) ? { meta, dado } : null;
}

// ---------- Conta ----------
/** (campo, ano) => valor, ou null. */
const leitor = (campos, anos, series) => (campo, ano) => series?.[campos.indexOf(campo)]?.[ano - anos[0]] ?? null;
const doPais = ({ meta }) => leitor(meta.campos, meta.anos, meta.brasil);
function doLugar(e, resultados, contas) {
  if (e.cargo === "presidente") return doPais(resultados);
  const { campos, anos, lugares } = resultados.dado;
  return leitor(campos, anos, lugares[e.cargo === "governador" ? e.uf : codigoDaCidade(e, contas)]);
}

const faixa = (a, b) => (a === b ? String(a) : `${a} a ${b}`);
const MINIMO = { nascidos: 500, populacao: 100000 }; // abaixo disso, poucos casos mudam a conta inteira
/** Casos de quatro anos somados e divididos: um ano só oscila demais. */
function taxa(casos, base, por) {
  return (v, eleicao) => {
    const somar = (anos) => anos.reduce((s, a) => [s[0] + v(casos, a), s[1] + v(base, a)], [0, 0]);
    const tem = (a) => v(casos, a) != null && v(base, a) != null;
    const antes = [3, 2, 1, 0].map((k) => eleicao - k);
    const depois = [1, 2, 3, 4].map((k) => eleicao + k).filter(tem);
    if (!antes.every(tem) || !depois.length) return null;
    const [a, d] = [somar(antes), somar(depois)];
    if (Math.min(a[1], d[1]) < MINIMO[base]) return { pequeno: true };
    return { antes: (por * a[0]) / a[1], depois: (por * d[0]) / d[1], quando: `${faixa(antes[0], eleicao)} e ${faixa(depois[0], depois.at(-1))}` };
  };
}
/** O último número antes da posse e o último dentro do mandato. `recuo`: até quantos anos antes da eleição vale procurar. */
function ponta(campo, { recuo = 0, primeiro = 1 } = {}) {
  return (v, eleicao) => {
    const achar = (de, ate) => { for (let a = de; a >= ate; a--) if (v(campo, a) != null) return a; return null; };
    const [a, d] = [achar(eleicao, eleicao - recuo), achar(eleicao + 4, eleicao + primeiro)];
    return a && d ? { antes: v(campo, a), depois: v(campo, d), quando: `${a} e ${d}` } : null;
  };
}

/** Vagas abertas menos fechadas nos anos completos do mandato. Sem "antes": a série atual começa em 2020. */
function vagas(v, eleicao) {
  const anos = [1, 2, 3, 4].map((k) => eleicao + k).filter((a) => v("empregos", a) != null && v("populacao", a));
  if (!anos.length) return null;
  const somar = (campo) => anos.reduce((s, a) => s + v(campo, a), 0);
  return { depois: (1000 * somar("empregos")) / somar("populacao"), quando: faixa(anos[0], anos.at(-1)) };
}

const uma = (n) => n.toLocaleString("pt-BR", { minimumFractionDigits: 1, maximumFractionDigits: 1 });
const pct = (n) => `${uma(n)}%`;
const km2 = (n) => `${fmtInt(n)} km²`;
// [rótulo, conta, formato]
const BEBES = ["Mortes de bebês com menos de 1 ano, a cada mil nascidos", taxa("bebes", "nascidos", 1000), uma];
const HOMICIDIOS = ["Homicídios por ano, a cada 100 mil moradores", taxa("homicidios", "populacao", 100000), uma];
const EMPREGOS = ["Vagas com carteira assinada por ano, a cada mil moradores", vagas, (n) => (uma(Math.abs(n)) === "0,0" ? "ficou igual" : `${uma(Math.abs(n))} ${n > 0 ? "a mais" : "a menos"}`)];
const MEDIO = ["Nota do ensino médio nas escolas estaduais (Ideb, de 0 a 10)", ponta("ideb_medio", { recuo: 1 }), uma];
const FINAIS = ["Nota do 6º ao 9º ano nas escolas estaduais (Ideb, de 0 a 10)", ponta("ideb_finais", { recuo: 1 }), uma];
const AGUA = ["Moradores com água da rede", ponta("agua"), pct];
const ESGOTO = ["Moradores com esgoto na rede ou em fossa ligada a ela", ponta("esgoto"), pct];
// O ano do Inpe termina em julho: o primeiro do mandato ainda tem meses de quem saiu.
const DESMATAMENTO = ["Desmatamento na Amazônia em um ano", ponta("desmatamento", { primeiro: 2 }), km2];
const MEDIDAS = {
  prefeito: [["Nota do 1º ao 5º ano nas escolas municipais (Ideb, de 0 a 10)", ponta("ideb", { recuo: 1 }), uma], EMPREGOS, BEBES, HOMICIDIOS],
  governador: [HOMICIDIOS, MEDIO, FINAIS, BEBES, AGUA, ESGOTO, ["Desemprego", ponta("desemprego"), pct], DESMATAMENTO],
  presidente: [HOMICIDIOS, BEBES, MEDIO, AGUA, ESGOTO, DESMATAMENTO], // desemprego já está na economia (governo.js)
};

// ---------- Tela ----------
const SEM = "sem dado";
const deAte = (x, fmt) => x.antes == null ? fmt(x.depois) : `de ${fmt(x.antes)} para ${fmt(x.depois)}`;
/** `quem` = [{rotulo, e: {cargo, uf, municipio, ano}, v, pais}]. null sem nenhum número. */
function tabela(cargo, quem) {
  const contas = quem.map(({ e, v }) => (v && jaComecou(cargo, e.ano) ? MEDIDAS[cargo].map(([, conta]) => conta(v, e.ano)) : []));
  const usadas = MEDIDAS[cargo].map((m, i) => [m, i]).filter(([, i]) => contas.some((c) => c[i]?.quando));
  if (!usadas.length) return null;
  return {
    pequeno: MEDIDAS[cargo].some((_, i) => contas.some((c) => c[i]?.pequeno)),
    usadas: usadas.map(([m]) => m),
    no: criarTabela({ legenda: "Antes da posse e no fim do mandato, ou no último ano publicado",
      colunas: [{ rot: "Medida" }, ...quem.map(({ rotulo }) => ({ rot: rotulo }))],
      linhas: usadas.map(([[rot, conta, fmt], i]) => [rot, ...quem.map(({ e, pais }, k) => {
        const x = contas[k][i];
        if (!x) return SEM;
        if (x.pequeno) return "cidade pequena demais para medir";
        const p = cargo !== "presidente" && conta(pais, e.ano);
        return h("span", null, h("strong", null, deAte(x, fmt)), " ", h("span", { class: "celula-nota" }, `(${x.quando})`),
          p?.quando === x.quando && h("span", { class: "celula-pais" }, `No Brasil: ${deAte(p, fmt)}`));
      })]) }),
  };
}

const LUGAR = { prefeito: "na cidade", governador: "no estado", presidente: "no país" };
export const tituloResultados = (cargo) => `O que mudou ${LUGAR[cargo]}`;
function comoLer(cargo, { usadas, pequeno }) {
  const usa = (m) => usadas.includes(m);
  const ideb = usadas.some(([rot]) => rot.includes("Ideb"));
  return h("details", { class: "notice-banner" }, h("summary", null, "Como ler estes números?"), h("ul", null,
    (usa(BEBES) || usa(HOMICIDIOS)) && h("li", null, h("strong", null, "Mortes de bebês e homicídios: "), "comparamos os quatro anos antes da posse com os anos do mandato já publicados. Cada caso conta no lugar em que a pessoa morava.",
      usa(HOMICIDIOS) && " Mortes em ação da polícia não entram, e mortes violentas sem causa esclarecida também ficam de fora."),
    pequeno && h("li", null, h("strong", null, "Cidade pequena: "), "com poucos nascimentos ou poucos moradores, um ou dois casos mudam a conta inteira. Por isso ela não aparece."),
    usa(EMPREGOS) && h("li", null, h("strong", null, "Vagas com carteira: "), "contratações menos demissões, só nos anos completos do mandato. Não há comparação com antes da posse, porque a forma de contar mudou em 2020. Trabalho sem carteira, por conta própria e a maioria dos servidores públicos não entram. Em cidade pequena, uma empresa que abre ou fecha muda muito o número."),
    ideb && h("li", null, h("strong", null, "Ideb: "), "nota do Ministério da Educação que junta as provas de português e matemática com a aprovação dos alunos. Sai a cada dois anos. A de 2021 foi afetada pela pandemia, quando muitas escolas aprovaram todos os alunos."),
    usa(DESMATAMENTO) && h("li", null, h("strong", null, "Desmatamento: "), "área de floresta derrubada na Amazônia, medida por satélite de agosto de um ano a julho do outro. O ano mostrado é o do mês de julho. O número mais novo ainda pode ser ajustado."),
    (usa(AGUA) || usa(ESGOTO)) && h("li", null, h("strong", null, "Água e esgoto: "), "vêm de uma pesquisa por amostra do IBGE: diferenças de um ou dois pontos podem não ser mudança de verdade.")));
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

const miolo = (cargo, t, classe) => [h("p", classe ? { class: classe } : null, DEPENDE[cargo]), t.no, comoLer(cargo, t)];

/** Conteúdo da seção do comparador, ou null. `resultados` e `contas` têm os de cada lado. */
export function compararResultados(cargo, lados, rotulos, resultados, contas) {
  if (!LUGAR[cargo]) return null; // só quem governa
  const quem = lados.map((l, i) => {
    const e = { cargo, uf: l.p.uf, municipio: l.p.municipio, ano: l.n };
    return { rotulo: rotulos[i], e, v: resultados[i] && doLugar(e, resultados[i], contas[i]), pais: resultados[i] && doPais(resultados[i]) };
  });
  const t = tabela(cargo, quem);
  return t && [...miolo(cargo, t, "quiz-meta"), h("p", { class: "quiz-meta" }, fonte(t.usadas))];
}

const doMandato = (ano) => `${ano + 1} a ${ano + 4}`;
/** Uma coluna por mandato da pessoa no cargo; null quando não há número de nenhum. */
export function blocoResultados(eleicoes, resultados, contas) {
  if (!resultados) return null;
  const { cargo } = eleicoes[0];
  const quem = eleicoes.filter((e) => jaComecou(cargo, e.ano)).sort((a, b) => a.ano - b.ano)
    .map((e) => ({ rotulo: `Mandato de ${doMandato(e.ano)}`, e, v: doLugar(e, resultados, contas), pais: doPais(resultados) }));
  const t = tabela(cargo, quem);
  return t && h("section", { class: "pergunta pergunta-larga" }, h("h2", null, `${tituloResultados(cargo)}?`), miolo(cargo, t), h("p", { class: "pergunta-fonte" }, fonte(t.usadas)));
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
  return [
    criarTabela({ legenda: `Gasto do governo federal por ano, a preços de ${uniao.ultimo}`,
      colunas: [{ rot: "Área" }, ...quem.map(([rot], i) => ({ rot: anos[i].length ? `${rot} (${anos[i].length > 1 ? `média de ${faixa(anos[i][0], anos[i].at(-1))}` : `só ${anos[i][0]}`})` : rot }))],
      linhas: Object.keys(AREAS).map((a) => [AREAS[a], ...anos.map((l) => (l.length ? h("strong", null, bilhoes(media(a, l))) : SEM))]) }),
    h("p", null, "Gastar mais não é nota. Boa parte é obrigatória por lei, como as aposentadorias, e o orçamento do primeiro ano foi aprovado no governo anterior.",
      anos.some((l) => l.includes(2020)) && " Em 2020 e 2021, o auxílio emergencial e a pandemia aumentaram a assistência social e a saúde.",
      quem.some(([, e]) => e === 2014) && " O ano de 2016 fica de fora, porque teve dois presidentes.",
      anos.some((l) => !l.length) && " As contas por área só estão nesta base de 2015 em diante."),
    h("p", { class: "pergunta-fonte" }, "Fonte: Tesouro Nacional (Siconfi). Inflação: IBGE, pelo Banco Central. Juros e pagamento da dívida não entram."),
  ];
}
export const compararGastoFederal = (lados, rotulos, resultados) => resultados[0] && tabelaFederal(lados.map((l, i) => [rotulos[i], l.n]).filter(([, n]) => jaComecou("presidente", n)), resultados[0].meta.uniao);
export function blocoGastoFederal(eleicoes, resultados) {
  const quem = eleicoes.filter((e) => jaComecou("presidente", e.ano)).sort((a, b) => a.ano - b.ano).map((e) => [doMandato(e.ano), e.ano]);
  const t = resultados && quem.length && tabelaFederal(quem, resultados.meta.uniao);
  return t ? h("section", { class: "pergunta pergunta-larga" }, h("h2", null, "Quanto o governo federal gastou em cada área?"), t) : null;
}
