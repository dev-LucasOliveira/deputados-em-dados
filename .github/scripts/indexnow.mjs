// Avisa Bing, Yandex e os outros do IndexNow das páginas novas ou mudadas, comparando o sitemap de agora com o do último aviso.
// node .github/scripts/indexnow.mjs <site> <chave> <arquivo do último aviso> [--sem-enviar]
import fs from "node:fs";

const [site, chave, arquivo, seco] = process.argv.slice(2);
const ler = async (url) => {
  const r = await fetch(url);
  if (!r.ok) throw new Error(`${url}: ${r.status}`);
  return r.text();
};
const locs = (xml, tag) => [...xml.matchAll(new RegExp(`<${tag}>\\s*<loc>([^<]+)</loc>(?:\\s*<lastmod>([^<]+)</lastmod>)?`, "g"))].map(([, u, dia = ""]) => [u.replace(/&amp;/g, "&"), dia]);

const raiz = await ler(`${site}/sitemap.xml`);
const partes = locs(raiz, "sitemap");
const agora = Object.fromEntries((partes.length ? await Promise.all(partes.map(([u]) => ler(u))) : [raiz]).flatMap((x) => locs(x, "url")));
if (!Object.keys(agora).length) throw new Error("sitemap vazio");
const antes = fs.existsSync(arquivo) ? JSON.parse(fs.readFileSync(arquivo)) : {};
const mudou = Object.keys(agora).filter((u) => antes[u] !== agora[u]);
console.log(`${mudou.length} de ${Object.keys(agora).length} páginas são novas ou mudaram`);
if (seco) process.exit();
for (let i = 0; i < mudou.length; i += 10000) {
  const r = await fetch("https://api.indexnow.org/indexnow", {
    method: "POST", headers: { "Content-Type": "application/json; charset=utf-8" },
    body: JSON.stringify({ host: new URL(site).host, key: chave, keyLocation: `${site}/${chave}.txt`, urlList: mudou.slice(i, i + 10000) }),
  });
  if (![200, 202].includes(r.status)) throw new Error(`IndexNow respondeu ${r.status}: ${(await r.text()).slice(0, 200)}`);
}
fs.writeFileSync(arquivo, JSON.stringify(agora));
