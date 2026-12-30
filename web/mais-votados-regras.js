// Os mais votados de cada eleição geral, dos dados de collector/mais_votados.py. Sem DOM: a tela (mais-votados.js),
// a prévia do link e a página dos buscadores usam as mesmas palavras.
import { iniciais, jaComecou, legivel, pessoaDe, posseDe, siglaLegivel } from "./eleitos-regras.js";
import { DE_UF, NOME_UF } from "./formato.js";
import { fotosDe } from "./renovacao-regras.js";

export const TITULO_VOTADOS = "Os mais votados";
export const ABERTURA_VOTADOS = "Quem recebeu mais votos na última eleição, e como isso se compara com as anteriores.";
export const NOTA_VOTADOS = "Votos contados pela Justiça Eleitoral. Quando houve segundo turno, valem os votos dele.";
export const CARGOS_VOTADOS = {
  deputado: { um: "deputado federal", varios: "Deputados federais" },
  senador: { um: "senador", varios: "Senadores" },
  estadual: { um: "deputado estadual", varios: "Deputados estaduais" },
  governador: { um: "governador", varios: "Governadores" },
};
export const arquivoVotados = (cargo) => `mais-votados/${cargo}.json`;
export const cargoVotados = (c) => (Object.hasOwn(CARGOS_VOTADOS, c || "") ? c : "deputado");

/** Quem venceu para o Congresso: o perfil é o do mandato que ganhou; quem ainda vai chegar pode não ter perfil. */
function doCongresso(d, linha) {
  const x = Object.fromEntries(d.campos.map((c, i) => [c, linha[i]]));
  const nome = legivel(x.nome);
  // A foto do Senado só existe guardada para o mandato atual; as outras vêm do site de cada casa.
  const fotos = x.perfil ? fotosDe(x.perfil[0], x.perfil[1]) : x.ano === d.ano ? [`data/renovacao/fotos/${x.ano}/${x.id}.webp`] : [];
  return { id: `${x.uf}-${x.id}`, ano: x.ano, nome, partido: siglaLegivel(x.partido), uf: x.uf, m: { votos: x.votos }, perfil: x.perfil,
    fotos, urlFoto: fotos[0] || iniciais(nome), urlFotoReserva: fotos[1], semFoto: !fotos.length };
}
const doTse = (cargo, d, linha) => {
  const p = pessoaDe(cargo, linha[0], d.campos, linha);
  return { ...p, fotos: p.semFoto ? [] : [p.urlFoto] };
};

/** { agora, sempre, titulo, posse, recorde, sobre } de um cargo, no país ou em um estado. */
export function votadosDe(cargo, d, uf = "") {
  const pessoas = (linhas = []) => linhas.map((l) => (cargo === "deputado" || cargo === "senador" ? doCongresso(d, l) : doTse(cargo, d, l)));
  const agora = pessoas(d.ultima[uf]), sempre = pessoas(d.todas[uf]);
  const [p] = agora;
  const lugar = p ? sempre.findIndex((x) => x.id === p.id && x.ano === p.ano) + 1 : 0;
  // A data da posse das assembleias muda de estado para estado: para elas, só o ano.
  const dia = posseDe(cargo, d.ano).toLocaleDateString("pt-BR", { day: "numeric", month: "long", year: "numeric" }).replace(/^1 /, "1º ");
  const comecou = jaComecou(cargo, d.ano);
  return {
    agora, sempre,
    titulo: agora.length === 1 ? `Quem venceu em ${d.ano}` : `Os mais votados de ${d.ano}`,
    tituloSempre: `As maiores votações desde ${d.desde}`,
    quem: `${CARGOS_VOTADOS[cargo].varios}${uf ? `, ${NOME_UF[uf]}` : ""}.`,
    posse: cargo === "estadual" ? `${comecou ? "Assumiram" : "Assumem"} em ${d.ano + 1}.` : `${comecou ? "No cargo desde" : "A posse é em"} ${dia}.`,
    recorde: lugar ? `a ${lugar === 1 ? "maior" : `${lugar}ª maior`} votação para ${CARGOS_VOTADOS[cargo].um} ${uf ? `${DE_UF[uf].replace(/^d/, "n").replace(/^ne$/, "em")} ${NOME_UF[uf]}` : "no país"} desde ${d.desde}` : "",
    sobre: `Só entra quem venceu. ${uf ? "O número de eleitores muda de uma eleição para outra." : "Estados maiores têm mais eleitores, e por isso aparecem mais."}${cargo === "senador" ? " Nos anos em que o estado escolhe dois senadores, cada pessoa vota duas vezes, e os números sobem." : ""}`,
  };
}
