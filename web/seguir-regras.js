// Quem você segue (#/seguindo): textos e contas da lista guardada no aparelho. Sem nada de tela, para dar para testar.
export const TITULO_SEGUINDO = "Quem você segue";
export const ABERTURA_SEGUINDO = "Siga um político e veja aqui como ele votou nas últimas decisões.";
export const SEGREDO_SEGUINDO = "A lista fica só neste aparelho. Não pedimos cadastro e não sabemos quem você segue. Se você limpar os dados do navegador, ela some.";
export const COMO_SEGUIR = "Abra a página de um político e toque em Seguir.";
export const SOBRE_VOTOS_SEGUINDO = "São as votações do Plenário que decidiram uma proposta, das mais novas para as mais antigas, as mesmas para todos da mesma casa. Fontes: Câmara dos Deputados e Senado Federal.";

const PERFIL = /^\/(deputado|senador)\/\d+$|^\/eleito\/\d{4}\/[a-z-]+\/[A-Z]{2}\/[\w-]+$/;

/** O que veio do aparelho pode estar estragado ou ser de outra versão: fica só o que dá para usar. */
export function limpar(guardado) {
  if (!Array.isArray(guardado)) return [];
  const vistos = new Set();
  return guardado.filter((p) => p && typeof p.nome === "string" && typeof p.cargo === "string" && PERFIL.test(p.tela) && !vistos.has(p.tela) && vistos.add(p.tela));
}

export const segue = (lista, tela) => lista.some((p) => p.tela === tela);

/** Tira quem já está; põe quem não está, no começo. */
export const alternar = (lista, pessoa) => (segue(lista, pessoa.tela) ? lista.filter((p) => p.tela !== pessoa.tela) : [pessoa, ...lista]);

/** As `quantas` decisões mais novas, com o voto da pessoa (undefined: sem registro) e se chegaram depois da última visita. */
export function ultimosVotos(decisoes, votos, visto, quantas = 3) {
  return [...decisoes].sort((a, b) => b.data.localeCompare(a.data)).slice(0, quantas)
    .map((v) => ({ ...v, voto: votos.get(v.idx), nova: Boolean(visto && v.data > visto) }));
}
