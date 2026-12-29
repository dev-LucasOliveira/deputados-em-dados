// Leitura dos arquivos de data/. No site montado, a versão vai na query e o navegador guarda o arquivo até a
// próxima publicação: afinidade.json e votacoes.json se casam por posição e nunca podem ser de versões diferentes.
const meta = (nome) => (typeof document === "undefined" ? "" : document.querySelector(`meta[name="${nome}"]`)?.content || "");
const versao = meta("dados");
const pedidos = new Map();

/** Como fetch, mas o mesmo arquivo sai uma vez só na visita. */
export function buscarDado(caminho, opcoes) {
  const url = versao ? `${caminho}?v=${versao}` : caminho;
  if (opcoes) return fetch(url, opcoes);
  if (!pedidos.has(url)) {
    // Falha não fica guardada: quem tentar de novo pede de novo.
    pedidos.set(url, fetch(url).then((r) => {
      if (!r.ok) pedidos.delete(url);
      return r;
    }, (e) => {
      pedidos.delete(url);
      throw e;
    }));
  }
  return pedidos.get(url).then((r) => r.clone());
}

// Em que mandatos cada pessoa tem arquivo (montar.mjs). Sem montagem, ou se falhar, fica null.
let indice;
export const lerMandatos = () => (indice ??= meta("mandatos") ? fetch(meta("mandatos")).then((r) => (r.ok ? r.json() : null)).catch(() => null) : Promise.resolve(null));
