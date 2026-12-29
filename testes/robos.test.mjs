import assert from "node:assert/strict";
import fs from "node:fs";
import { test } from "node:test";

const { rewrites } = JSON.parse(fs.readFileSync(new URL("../vercel.json", import.meta.url)));
/** Para onde a Vercel manda /politicos: a primeira regra que combina com o user-agent. */
const destino = (ua) => rewrites.find((r) => r.source.startsWith("/:rota(politicos") && !r.source.includes(":resto")
  && (r.has || []).every((h) => new RegExp(`^${h.value}$`).test(ua)) && !(r.missing || []).some((h) => new RegExp(`^${h.value}$`).test(ua))).destination;

test("robô de busca ou de IA recebe a página pronta, mesmo que ninguém o conheça", () => {
  for (const ua of ["GPTBot/1.3", "Claude-User/1.0", "Mozilla/5.0 (compatible; PerplexityBot/1.0)", "meta-externalagent/1.1 (+https://developers.facebook.com)", "meta-externalfetcher/1.1", "Bytespider", "xAI-SearchBot/1.0", "GrokBot/1.0", "DeepSeekBot",
    "cohere-ai", "Mozilla/5.0 Google-CloudVertexBot", "Mozilla/5.0 Gemini-Deep-Research", "Diffbot/0.1", "Mozilla/5.0 (compatible; RoboNovo/1.0)", "python-requests/2.3", "node", ""]) assert.equal(destino(ua), "/api/pagina?rota=:rota", ua);
});
test("rede social recebe a prévia do link", () => {
  for (const ua of ["WhatsApp/2.2", "facebookexternalhit/1.1", "Twitterbot/1.0", "Mozilla/5.0 (compatible; Discordbot/2.0)", "Slackbot-LinkExpanding 1.0"]) assert.equal(destino(ua), "/api/previa?rota=:rota", ua);
});
test("gente recebe o site", () => {
  for (const ua of ["Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36", "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1",
    "Mozilla/5.0 (Linux; Android 11; CUBOT X30) AppleWebKit/537.36 Chrome/120.0 Mobile Safari/537.36", "Mozilla/5.0 (X11; Linux x86_64; rv:140.0) Gecko/20100101 Firefox/140.0", "Mozilla/5.0 (iPhone) AppleWebKit/605.1.15 Mobile/15E148 Instagram 350.0"]) assert.equal(destino(ua), "/", ua);
});
