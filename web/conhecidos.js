// Nomes de maior apelo nacional, escolhidos à mão para chamar atenção no início e nos jogos.
// É uma escolha editorial: a tela avisa e "Sobre os dados" explica. Rever a cada mandato.
// A ordem importa: os quatro primeiros que estão no cargo aparecem no início.
// Quem não estiver nos dados do mandato aberto sai sozinho, e entra o próximo da lista.
const CONHECIDOS = new Set([
  209787, // Nikolas Ferreira
  220645, // Erika Hilton
  160674, // Hugo Motta
  204534, // Tabata Amaral
  220639, // Guilherme Boulos
  160541, // Arthur Lira
  107283, // Gleisi Hoffmann
  204536, // Kim Kataguiri
  156190, // Marcel van Hattem
  220633, // Ricardo Salles
  204535, // Sâmia Bomfim
  204515, // André Janones
  204507, // Carla Zambelli
  204374, // Bia Kicis
  74646, // Aécio Neves
  160976, // Tiririca
  220623, // Duda Salabert
  160601, // Pr. Marco Feliciano
  220637, // Marina Silva
  220655, // Mario Frias
  220568, // Gustavo Gayer
  204411, // Filipe Barros
  204464, // Talíria Petrone
  220598, // Tarcísio Motta
  74858, // Lindbergh Farias
  178947, // Sóstenes Cavalcante
  220657, // André Fernandes
  204369, // Caroline de Toni
  204460, // Carlos Jordy
  178908, // Delegado Éder Mauro
]);

export const ehConhecido = (d) => CONHECIDOS.has(Number(d.id));

// Com poucos conhecidos os jogos repetiriam sempre os mesmos: aí vale a lista inteira.
const MINIMO = 12;
export const temConhecidos = (lista) => lista.filter(ehConhecido).length >= MINIMO;
export const elencoDosJogos = (lista) => (temConhecidos(lista) ? lista.filter(ehConhecido) : lista);

// Conhecidos na ordem da lista, depois os demais na ordem em que vieram.
export function conhecidosPrimeiro(lista) {
  const porId = new Map(lista.map((d) => [Number(d.id), d]));
  return [...[...CONHECIDOS].map((id) => porId.get(id)).filter(Boolean), ...lista.filter((d) => !ehConhecido(d))];
}
