// A conta de antes e depois de cada mandato, sem nada de tela: usada por resultados.js e pela prévia dos links (api/_telas.mjs).
import { fmtInt } from "./formato.js";
import { norm } from "./pautas-regras.js";

/** (campo, ano) => valor, ou null. */
const leitor = (campos, anos, series) => (campo, ano) => series?.[campos.indexOf(campo)]?.[ano - anos[0]] ?? null;
export const doPais = ({ meta }) => leitor(meta.campos, meta.anos, meta.brasil);
export function doLugar(e, resultados, contas) {
  if (e.cargo === "presidente") return doPais(resultados);
  const { campos, anos, lugares } = resultados.dado;
  return leitor(campos, anos, lugares[e.cargo === "governador" ? e.uf : codigoDaCidade(e, contas?.nomes)]);
}

/** Código da cidade no IBGE, pelo nome que ela tem no TSE. */
const codigos = new WeakMap();
export function codigoDaCidade(p, nomes) {
  if (!nomes) return undefined;
  if (!codigos.has(nomes)) codigos.set(nomes, new Map(Object.entries(nomes).reverse().map(([n, codigo]) => [norm(n), codigo])));
  return codigos.get(nomes).get(norm(p.municipio));
}

export const faixa = (a, b) => (a === b ? String(a) : `${a} a ${b}`);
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
// [rótulo, conta, formato, rótulo curto]: o curto marca as que entram na imagem da prévia, sempre as mesmas, sem olhar o resultado.
export const BEBES = ["Mortes de bebês com menos de 1 ano, a cada mil nascidos", taxa("bebes", "nascidos", 1000), uma, "Mortes de bebês, a cada mil nascidos"];
export const HOMICIDIOS = ["Homicídios por ano, a cada 100 mil moradores", taxa("homicidios", "populacao", 100000), uma, "Homicídios, a cada 100 mil moradores"];
export const EMPREGOS = ["Vagas com carteira assinada por ano, a cada mil moradores", vagas, (n) => (uma(Math.abs(n)) === "0,0" ? "ficou igual" : `${uma(Math.abs(n))} ${n > 0 ? "a mais" : "a menos"}`), "Vagas com carteira ao ano, por mil pessoas"];
const MEDIO = ["Nota do ensino médio nas escolas estaduais (Ideb, de 0 a 10)", ponta("ideb_medio", { recuo: 1 }), uma, "Nota do ensino médio estadual (Ideb)"];
const FINAIS = ["Nota do 6º ao 9º ano nas escolas estaduais (Ideb, de 0 a 10)", ponta("ideb_finais", { recuo: 1 }), uma];
export const AGUA = ["Moradores com água da rede", ponta("agua"), pct];
export const ESGOTO = ["Moradores com esgoto na rede ou em fossa ligada a ela", ponta("esgoto"), pct];
// O ano do Inpe termina em julho: o primeiro do mandato ainda tem meses de quem saiu.
export const DESMATAMENTO = ["Desmatamento na Amazônia em um ano", ponta("desmatamento", { primeiro: 2 }), km2];
export const MEDIDAS = {
  prefeito: [["Nota do 1º ao 5º ano nas escolas municipais (Ideb, de 0 a 10)", ponta("ideb", { recuo: 1 }), uma, "Nota do 1º ao 5º ano municipal (Ideb)"], EMPREGOS, BEBES, HOMICIDIOS],
  governador: [HOMICIDIOS, MEDIO, FINAIS, BEBES, AGUA, ESGOTO, ["Desemprego", ponta("desemprego"), pct, "Desemprego"], DESMATAMENTO],
  presidente: [HOMICIDIOS, BEBES, MEDIO, AGUA, ESGOTO, DESMATAMENTO], // desemprego já está na economia (governo.js)
};
