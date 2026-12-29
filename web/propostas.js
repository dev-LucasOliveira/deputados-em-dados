// O programa de governo que presidente e governador registraram ao se candidatar: só o caminho até ele, na página do TSE.
// Dados de collector/propostas.py. A página do TSE mostra documentos da pessoa: aqui entra só o link, nada é copiado.
import { h } from "./pautas.js";
import { lerPropostas } from "./eleitos-dados.js";
import { bloco, nota } from "./perfil.js";
import { caminhos } from "./visual.js";

export { lerPropostas };
const TSE = "https://divulgacandcontas.tse.jus.br/divulga/#/";
const REGIOES = { NORTE: "AC AM AP PA RO RR TO", NORDESTE: "AL BA CE MA PB PE PI RN SE", CENTROOESTE: "DF GO MS MT", SUDESTE: "ES MG RJ SP", SUL: "PR RS SC" };
const regiaoDe = (uf) => Object.keys(REGIOES).find((r) => REGIOES[r].split(" ").includes(uf)) || "BRASIL";

/** Um caminho por eleição vencida que o TSE cobre; null para outros cargos e eleições antigas. */
export function blocoPropostas(eleicoes, propostas) {
  const { cargo } = eleicoes[0];
  if (cargo !== "presidente" && cargo !== "governador") return null;
  const lidas = eleicoes.flatMap((e) => {
    const dado = propostas[e.ano];
    const [uf, sq] = e.id.split("-");
    const tem = dado?.com.includes(Number(sq));
    if (!tem && !dado?.sem.includes(Number(sq))) return [];
    return [{ ano: e.ano, tem, href: dado.eleicao ? `${TSE}candidato/${regiaoDe(uf)}/${uf}/${dado.eleicao}/${sq}/${e.ano}/${uf}` : TSE, direto: Boolean(dado.eleicao) }];
  });
  if (!lidas.length) return null;
  const com = lidas.filter((x) => x.tem);
  return bloco("promessas", "O que prometeu?", {},
    com.length > 0 && nota("Todo candidato a este cargo entrega à Justiça Eleitoral um programa de governo, com o que promete fazer."),
    com.length > 0 && caminhos(com.map((x) => [x.href, `Programa da eleição de ${x.ano}`, x.direto ? "Na página do TSE, procure “Proposta de governo”" : "Abre o site do TSE: procure pelo nome da pessoa"])),
    lidas.filter((x) => !x.tem).map((x) => h("p", null, `Não encontramos o programa da eleição de ${x.ano} nos arquivos do TSE.`)),
    h("p", { class: "pergunta-fonte" }, "Fonte: TSE. O site não resume nem avalia o programa."));
}
