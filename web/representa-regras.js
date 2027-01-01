// "Quem me representa": acha a cidade pelo CEP, com a tabela de collector/cep.py. Sem DOM nem rede: o CEP nunca sai do
// aparelho. A tela (representa.js), a página dos buscadores e a prévia dos links (api/) usam as mesmas palavras.
export const ARQUIVO_CEP = "cep.json";
export const TITULO_REPRESENTA = "Quem me representa";
// O que vai no título da aba, do buscador e da prévia; o h1 segue com TITULO_REPRESENTA.
export const TITULO_BUSCA_REPRESENTA = "Quem é meu vereador, prefeito e deputado: veja pelo CEP";
export const ABERTURA_REPRESENTA = "Digite o CEP e veja quem foi eleito vereador, prefeito, deputado, senador e governador onde você mora.";
export const SEGREDO_CEP = "O CEP não é enviado nem guardado: a conta é feita no seu aparelho.";
/** Do mais perto para o mais longe. */
export const CARGOS_REPRESENTA = ["prefeito", "vereador", "governador", "estadual", "deputado", "senador"];

const PRIMEIRO = 1000000; // 01000-000, no centro de São Paulo
/** "30130-010" para 30130010; nulo se não tem forma de CEP. */
export function lerCep(texto) {
  const so = String(texto).replace(/\D/g, "");
  return so.length === 8 && Number(so) >= PRIMEIRO ? Number(so) : null;
}
/** Enquanto se digita: "30130010" vira "30130-010". */
export const formatarCep = (texto) => String(texto).replace(/\D/g, "").slice(0, 8).replace(/^(\d{5})(\d)/, "$1-$2");

/** Primeiros três números do CEP de cada estado, pela divisão dos Correios: [último do trecho, UF]. */
const TRECHOS = [[199, "SP"], [289, "RJ"], [299, "ES"], [399, "MG"], [489, "BA"], [499, "SE"], [569, "PE"], [579, "AL"], [589, "PB"], [599, "RN"], [639, "CE"], [649, "PI"], [659, "MA"], [688, "PA"], [689, "AP"], [692, "AM"], [693, "RR"], [698, "AM"], [699, "AC"], [727, "DF"], [729, "GO"], [736, "DF"], [767, "GO"], [769, "RO"], [779, "TO"], [788, "MT"], [799, "MS"], [879, "PR"], [899, "SC"], [999, "RS"]];
export const estadoDoCep = (cep) => TRECHOS.find(([ate]) => Math.floor(cep / 100000) <= ate)[1];

/** Cidades possíveis, [[uf, cidade], …]: uma só quando o CEP está entre dois locais da mesma cidade; senão, as duas vizinhas. */
export function cidadesDoCep({ faixas, cidades }, cep) {
  let de = 0, ate = faixas.length;
  while (de < ate) { const meio = (de + ate) >> 1; if (faixas[meio][0] <= cep) de = meio + 1; else ate = meio; }
  const antes = faixas[de - 1], depois = faixas[de];
  if (antes && cep <= antes[1]) return [cidades[antes[2]]];
  const vizinhas = [antes, depois].filter(Boolean).map((f) => cidades[f[2]]);
  const noEstado = vizinhas.filter(([uf]) => uf === estadoDoCep(cep)); // na divisa, a vizinha do outro estado não serve
  return noEstado.length ? noEstado : vizinhas;
}
