// Montagem para publicar: junta o código e o estilo em poucos arquivos com o conteúdo no nome, para o navegador
// guardar por um ano. Sem ela o site continua abrindo direto de web/.
//   node montar.mjs            monta no lugar (só na Vercel: reescreve web/index.html)
//   node montar.mjs <destino>  monta numa cópia, com web/data por link simbólico
import * as esbuild from "esbuild";
import { createHash } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { escrever } from "./dados-em-texto.mjs";

const raiz = import.meta.dirname;
const parar = (motivo) => {
  console.error(motivo);
  process.exit(1);
};
const destino = process.argv[2] && path.resolve(process.argv[2]);
if (!destino && !process.env.VERCEL) parar("Montar no lugar reescreve web/index.html: fora da Vercel, use node montar.mjs <destino>.");
if (destino && (destino === raiz || destino.startsWith(path.join(raiz, "web") + path.sep) || destino === path.join(raiz, "web"))) parar("O destino não pode ser o próprio site.");

const site = path.join(destino || raiz, "web");
const dados = path.join(raiz, "web/data");
if (destino) {
  fs.mkdirSync(site, { recursive: true });
  for (const nome of fs.readdirSync(path.join(raiz, "web"))) {
    if (!["data", "montado", "dados"].includes(nome)) fs.cpSync(path.join(raiz, "web", nome), path.join(site, nome), { recursive: true });
  }
  for (const nome of ["api", "vercel.json", "package.json"]) fs.cpSync(path.join(raiz, nome), path.join(destino, nome), { recursive: true });
  for (const [de, para] of [[dados, path.join(site, "data")], [path.join(raiz, "node_modules"), path.join(destino, "node_modules")]]) {
    fs.rmSync(para, { force: true, recursive: false });
    if (fs.existsSync(de)) fs.symlinkSync(de, para);
  }
}

const montado = path.join(site, "montado");
fs.rmSync(montado, { recursive: true, force: true });
fs.mkdirSync(montado, { recursive: true });
const hash = (conteudo) => createHash("sha256").update(conteudo).digest("hex").slice(0, 10);

// ---------- Código ----------
const { metafile } = await esbuild.build({
  absWorkingDir: site, entryPoints: ["app.js"], outdir: "montado", bundle: true, splitting: true, format: "esm",
  minify: true, target: "es2022", charset: "utf8", entryNames: "[name]-[hash]", chunkNames: "[name]-[hash]", metafile: true,
});
const app = Object.entries(metafile.outputs).find(([, x]) => x.entryPoint === "app.js")[0];

// ---------- Estilo ----------
const { code } = await esbuild.transform(fs.readFileSync(path.join(site, "style.css"), "utf8"), { loader: "css", minify: true, charset: "utf8" });
// O arquivo desce uma pasta: endereço relativo passa a valer a partir da raiz.
const css = code.replace(/url\((["']?)(?!["']|data:|https?:|\/|#)/g, "url($1/");
const estilo = `montado/style-${hash(css)}.css`;
fs.writeFileSync(path.join(site, estilo), css);

// ---------- Dados ----------
// Caminho e bytes de tudo em data/: muda qualquer arquivo, muda a versão.
const versao = createHash("sha256");
const arquivos = fs.readdirSync(dados, { recursive: true, withFileTypes: true }).filter((x) => x.isFile())
  .map((x) => path.relative(dados, path.join(x.parentPath, x.name))).sort();
for (const nome of arquivos) {
  const conteudo = fs.readFileSync(path.join(dados, nome));
  versao.update(`${nome}\0${conteudo.length}\0`).update(conteudo);
}

// Em que mandatos cada pessoa tem arquivo: troca oito consultas por perfil por uma só.
const { legislatura, anteriores = [] } = JSON.parse(fs.readFileSync(path.join(dados, "meta.json"), "utf8"));
const mandatos = { deputados: {}, "senado/senadores": {} };
for (const nome of arquivos) {
  const [, n, pasta, id] = /^(?:(\d+)\/)?(deputados|senado\/senadores)\/(\d+)\.json$/.exec(nome.split(path.sep).join("/")) || [];
  if (id && (!n || anteriores.includes(Number(n)))) (mandatos[pasta][id] ||= []).push(Number(n || legislatura));
}
const indice = JSON.stringify(mandatos);
const arquivoIndice = `montado/mandatos-${hash(indice)}.json`;
fs.writeFileSync(path.join(site, arquivoIndice), indice);

// ---------- Dados em texto, para as IAs ----------
escrever(site, dados);

// ---------- index.html ----------
let html = fs.readFileSync(path.join(site, "index.html"), "utf8");
const trocar = (de, para) => {
  if (!html.includes(de)) parar(`index.html sem ${de}`);
  html = html.replace(de, () => para);
};
const imagem = (nome) => `data:image/svg+xml;base64,${fs.readFileSync(path.join(site, nome)).toString("base64")}`;
trocar('href="style.css"', `href="${estilo}"`);
trocar('src="app.js"', `src="${app}"`);
// Os dois desenhos são minúsculos: dentro da página, são dois pedidos a menos.
trocar('href="favicon.svg"', `href="${imagem("favicon.svg")}"`);
trocar('src="logo.svg"', `src="${imagem("logo.svg")}"`);
trocar("</head>", `<meta name="dados" content="${versao.digest("hex").slice(0, 12)}">\n<meta name="mandatos" content="${arquivoIndice}">\n</head>`);
fs.writeFileSync(path.join(site, "index.html"), html);
console.log(`montado: ${Object.keys(metafile.outputs).join(", ")}, ${estilo}, ${arquivoIndice}`);
