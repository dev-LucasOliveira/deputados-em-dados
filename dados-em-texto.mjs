// Os números do site em texto (Markdown) e em JSON, para quem quer perguntar a uma IA. montar.mjs chama a cada
// publicação: nada fica guardado no repositório. Só entram os campos escolhidos aqui: nunca CPF, e-mail ou telefone.
import fs from "node:fs";
import path from "node:path";
import { DOMINIO } from "./web/canonico.js";
import { ARQUIVOS_DADOS, AVISO_DADOS, PASTA_DADOS } from "./web/dados-regras.js";
import { jaComecou, legivel, siglaLegivel } from "./web/eleitos-regras.js";
import { ARQUIVO as ARQUIVO_ANOS, LUGARES, MEDIDAS as MEDIDAS_ANOS, quemGovernou } from "./web/linha-do-tempo-regras.js";
import { CASAS, daCasa, GRUPOS } from "./web/renovacao-regras.js";
import { CASAS_TROCAS } from "./web/trocas-regras.js";

const data = (iso) => iso.slice(0, 10).split("-").reverse().join("/");
const celula = (v) => (v == null || v === "" ? "sem dado" : v === true ? "sim" : v === false ? "não" : typeof v === "number" ? String(v).replace(".", ",") : String(v).replace(/\s+/g, " ").replaceAll("|", "/"));
const tabela = (linhas) => {
  const colunas = Object.keys(linhas[0]);
  return [`| ${colunas.join(" | ")} |`, `|${colunas.map(() => "---").join("|")}|`, ...linhas.map((l) => `| ${colunas.map((c) => celula(l[c])).join(" | ")} |`)].join("\n");
};
/** Votações da mesma proposta ficam juntas: a explicação aparece uma vez só. */
const porProposta = (linhas) => {
  const grupos = Map.groupBy(linhas, (l) => l["Proposta"] || (l["Página"] ? `Proposta sem o nome nos dados (${l["Página"]})` : "Sem proposta indicada"));
  return [...grupos].map(([nome, votos]) => `## ${nome}${votos[0]["O que propõe"] ? `\n${celula(votos[0]["O que propõe"])}` : ""}\n${votos.map((v) => `- ${v["Data"]}: ${celula(v["O que foi votado"])}${v["Resultado"] ? ` Resultado: ${v["Resultado"]}.` : ""}${v["Governo pediu"] ? ` O governo pediu: ${v["Governo pediu"]}.` : ""}`).join("\n")}`).join("\n\n");
};
const CAMARA = "Câmara dos Deputados (dadosabertos.camara.leg.br)", SENADO = "Senado Federal (www12.senado.leg.br/dados-abertos)", TSE = "Tribunal Superior Eleitoral (dadosabertos.tse.jus.br)";
const COMO_LER = "\"Votou\" é em quantas de cada 100 votações a pessoa votou. \"Votou como o governo pediu\" e \"votou igual à maioria do próprio partido\" também são de cada 100. Os projetos e as leis contam só quem é o primeiro autor. A cota paga despesas do mandato; salário e equipe não entram. \"Sem dado\" não quer dizer zero.";

export function conteudos(ler) {
  const meta = ler("meta.json"), metaSenado = ler("senado/meta.json");
  const mandato = (n) => `${2023 + 4 * (n - 57)} a ${2027 + 4 * (n - 57)}`;
  const publicado = (m, campo, v) => ((m.cobertura?.[campo] ?? "completo") === "completo" ? v ?? null : null);
  const materias = ler("materias.json");
  const eleicoes = ler("eleitos/meta.json");
  const r = ler("resultados/meta.json");
  const reno = ler("renovacao.json"), trocas = ler("trocas.json"), anos = ler(ARQUIVO_ANOS);
  const doPais = (campo, i) => r.brasil[r.campos.indexOf(campo)][i];
  const por = (caso, base, vezes, i) => (doPais(caso, i) == null || !doPais(base, i) ? null : Math.round((10 * vezes * doPais(caso, i)) / doPais(base, i)) / 10);
  const deputados = ler("deputados.json");
  const ultimoDia = deputados.map((d) => d.m.fim || "").sort().at(-1);
  const governo = { Sim: "votar sim", Não: "votar não", S: "votar sim", N: "votar não" };
  const pessoa = (nome, partido, uf, noCargo, dias) => ({ Nome: nome, Partido: partido, Estado: uf, "No cargo": noCargo, "Dias no cargo": dias });
  const numeros = (votou, gov, maioria, projetos, leis, cota) => ({
    "Votou (de cada 100)": votou, "Votou como o governo pediu (de cada 100)": gov, "Votou igual à maioria do próprio partido (de cada 100)": maioria,
    "Projetos como primeiro autor": projetos, "Leis como primeiro autor": leis, "Cota por mês (R$)": cota,
  });

  return {
    deputados: { fonte: CAMARA, nota: `Mandato de ${mandato(meta.legislatura)}. Traz quem está no cargo e quem passou por ele no período. ${COMO_LER}`, linhas: deputados.map((d) => ({
      ...pessoa(d.nome, d.siglaPartido, d.siglaUf, d.no_cargo ?? (!ultimoDia || d.m.fim === ultimoDia), d.m.dias),
      ...numeros(d.m.participacao_votos ?? null, d.m.alinhamento_governo ?? null, d.m.maioria_partido ?? null, publicado(meta, "projetos", d.m.projetos_peso_autor_principal), publicado(meta, "projetos", d.m.leis_principal), publicado(meta, "gastos", d.m.cota_mensal)),
      Página: `${DOMINIO}/deputado/${d.id}`,
    })) },
    senadores: { fonte: SENADO, nota: `Números de ${mandato(metaSenado.legislatura)}. Traz quem está no cargo e quem passou por ele no período. ${COMO_LER}`, linhas: ler("senado/senadores.json").map((s) => ({
      ...pessoa(s.nome, s.partido, s.uf, s.no_cargo, s.dias),
      ...numeros(publicado(metaSenado, "ausencias", s.m.votou_pct), s.m.governo_pct ?? null, s.m.maioria_partido ?? null, publicado(metaSenado, "projetos", s.m.projetos_principal), publicado(metaSenado, "projetos", s.m.leis_principal), publicado(metaSenado, "gastos", s.m.cota_mensal)),
      Página: `${DOMINIO}/senador/${s.id}`,
    })) },
    "votacoes-camara": { fonte: CAMARA, texto: porProposta, nota: `Votações do Plenário no mandato de ${mandato(meta.legislatura)} em que o voto de cada um ficou registrado.`, linhas: ler("votacoes.json").toReversed().map((v) => ({
      Data: data(v.data), Proposta: v.prop || materias[v.idProp]?.slice(0, 2).join(" ") || null, "O que propõe": materias[v.idProp]?.[4] || null, "O que foi votado": v.descricao,
      Resultado: { 1: "aprovado", 0: "não aprovado" }[v.aprovacao] ?? null, "Governo pediu": governo[v.gov] || null, Página: v.idProp ? `${DOMINIO}/proposta/${v.idProp}` : null,
    })) },
    "votacoes-senado": { fonte: SENADO, texto: porProposta, nota: `Votações do Plenário no mandato de ${mandato(metaSenado.legislatura)} em que o voto de cada um é público. As secretas não entram.`, linhas: ler("senado/votacoes.json").toSorted((a, b) => b.data.localeCompare(a.data)).map((v) => ({
      Data: data(v.data), Proposta: v.id, "O que propõe": v.ementa, "O que foi votado": v.o_que,
      Resultado: `${v.aprovada ? "aprovado" : "não aprovado"}, ${v.placar[0]} a favor, ${v.placar[1]} contra, ${v.placar[2]} abstenções`, "Governo pediu": governo[v.gov] || null, Página: v.url,
    })) },
    executivo: { fonte: TSE, nota: "Quem venceu a eleição, não quem assumiu ou continua no cargo.", linhas: ["presidente", "governador"].flatMap((cargo) => Object.keys(eleicoes.cargos[cargo]).toReversed().flatMap((ano) => {
      const { campos, linhas } = ler(`eleitos/${ano}/${cargo}.json`);
      return linhas.map((l) => Object.fromEntries(campos.map((c, i) => [c, l[i]]))).map((x) => ({
        Eleição: Number(ano), Cargo: cargo, Estado: cargo === "presidente" ? "Brasil" : x.uf, Nome: legivel(x.nome), Partido: siglaLegivel(x.partido), Votos: x.votos, "Dos votos válidos (%)": x.pct, Turno: x.turno,
        "Mandato já começou": jaComecou(cargo, Number(ano)), Página: `${DOMINIO}/eleito/${ano}/${cargo}/${x.uf}/${x.id}`,
      }));
    })) },
    "linha-do-tempo": { fonte: "Banco Mundial, Ipea, Banco Central e Inpe", nota: `O número de um ano não é obra só de quem governava. ${Object.values(MEDIDAS_ANOS).map((m) => `${m.nome}: ${m.medida} ${m.aviso}`).join(" ")} Produção por pessoa em dólares de ${anos.medidas.pib_pessoa.base} e renda em reais de ${anos.medidas.renda.base}, já sem a inflação.`,
      linhas: Object.entries({ brasil: "Brasil", ...LUGARES }).flatMap(([lugar, nome]) => anos.anos.map((ano, i) => ({ Lugar: nome, Ano: ano, "Governo no Brasil": quemGovernou(anos.governos, ano),
        ...Object.fromEntries(Object.entries(MEDIDAS_ANOS).map(([chave, m]) => [`${m.nome} (${m.unidade})`, anos.medidas[chave].series[lugar]?.[i] ?? null])) }))) },
    pais: { fonte: "Ministério da Saúde, Inep, IBGE e Inpe", nota: "Um número melhorar ou piorar não depende só de quem governa. O ano do desmatamento vai de agosto do ano anterior a julho. O Ideb sai de dois em dois anos.", linhas: r.anos.map((ano, i) => ({
      Ano: ano, "Homicídios, a cada 100 mil moradores": por("homicidios", "populacao", 100000, i), "Mortes de bebês com menos de 1 ano, a cada mil nascidos": por("bebes", "nascidos", 1000, i),
      "Nota do ensino médio estadual (Ideb, 0 a 10)": doPais("ideb_medio", i), "Moradores com água da rede (%)": doPais("agua", i), "Moradores com esgoto na rede ou em fossa ligada a ela (%)": doPais("esgoto", i),
      "Desemprego (%)": doPais("desemprego", i), "Desmatamento na Amazônia (km²)": doPais("desmatamento", i),
    })) },
    renovacao: { fonte: `${TSE}, Câmara e Senado`, nota: `Eleição de ${reno.eleicao}, posse em ${data(reno.posse)}. O retrato de quem está no cargo é de ${data(reno.retrato)}.`, linhas: Object.keys(CASAS).flatMap((casa) => {
      const c = daCasa(reno, casa);
      return Object.keys(GRUPOS).flatMap((g) => c[g].map((x) => ({ Casa: CASAS[casa].nome, Situação: { chegam: "chega", ficam: "fica", saem: "sai" }[g], Nome: x.nome, Partido: x.partido, Estado: x.uf, Detalhe: x.etiqueta || (g === "chegam" ? "Não passou pelo Congresso desde 1991" : null) })));
    }) },
    trocas: { fonte: `${CAMARA} e ${SENADO}`, nota: `Desde ${data(trocas.desde)}, com a data do registro oficial. Traz também quem mudou porque o partido se juntou a outro.`, linhas: Object.keys(CASAS_TROCAS).flatMap((casa) => trocas.casas[casa].map((x) => ({
      Cargo: casa === "deputado" ? "deputado federal" : casa, Nome: x.nome, Estado: x.uf, Data: data(x.data), "Saiu de": x.de || "sem partido", "Foi para": x.para || "sem partido",
    }))) },
  };
}

/** Escreve <site>/dados/*.md e *.json. */
export function escrever(site, dados) {
  const pasta = path.join(site, PASTA_DADOS);
  fs.rmSync(pasta, { recursive: true, force: true });
  fs.mkdirSync(pasta, { recursive: true });
  const lidos = new Map();
  const ler = (nome) => { if (!lidos.has(nome)) lidos.set(nome, JSON.parse(fs.readFileSync(path.join(dados, nome), "utf8"))); return lidos.get(nome); };
  const tudo = conteudos(ler);
  const atualizado = ler("meta.json").gerado_em;
  for (const [nome, [titulo]] of Object.entries(ARQUIVOS_DADOS)) {
    const { fonte, nota, linhas, texto = tabela } = tudo[nome];
    if (!linhas.length) throw new Error(`dados em texto: ${nome} vazio`);
    const site_ = `${DOMINIO}/dados-abertos`;
    fs.writeFileSync(path.join(pasta, `${nome}.md`), `# ${titulo}\n\nFonte: ${fonte}. Organizado por República Transparente (${site_}). Atualizado em ${data(atualizado)}.\n\n${nota} ${AVISO_DADOS}\n\n${texto(linhas)}\n`);
    fs.writeFileSync(path.join(pasta, `${nome}.json`), JSON.stringify({ titulo, fonte, site: site_, atualizado_em: atualizado, nota, linhas }));
  }
}
