/* ¿Quién abrió la página? Lo que se puede saber con honestidad:

   robot_ia   · Se presentó con el nombre de un robot de inteligencia artificial.
                Es lo que él dice: un tercero podría hacerse pasar por GPTBot,
                pero en la práctica casi nadie lo hace.
   robot      · Se presentó como buscador, vista previa de liga u otro programa.
   navegador  · Un navegador normal. Puede ser una persona o un robot que se
                disfraza; el Lab lo llama «persona probable» sólo si además tocó,
                deslizó o se quedó leyendo.
   dudoso     · Navegador manejado por un programa, o que sale de un centro de
                datos (también pasa con personas que usan VPN).

   No se guarda el texto completo del navegador: sólo el tipo y el nombre. */

const IA = [
  ["GPTBot", /\bGPTBot\b/i, "OpenAI"], ["ChatGPT-User", /\bChatGPT-User\b/i, "OpenAI"], ["OAI-SearchBot", /\bOAI-(SearchBot|AdsBot)\b/i, "OpenAI"],
  ["ClaudeBot", /\b(ClaudeBot|anthropic-ai)\b/i, "Anthropic"], ["Claude-User", /\b(Claude-User|Claude-Web)\b/i, "Anthropic"], ["Claude-SearchBot", /\bClaude-SearchBot\b/i, "Anthropic"],
  ["PerplexityBot", /\bPerplexityBot\b/i, "Perplexity"], ["Perplexity-User", /\bPerplexity-User\b/i, "Perplexity"],
  ["Google IA", /\b(Google-CloudVertexBot|Google-NotebookLM|Google-Extended|GoogleAgent|Gemini-Deep-Research)/i, "Google"],
  ["Meta IA", /\b(meta-externalagent|meta-externalfetcher|FacebookBot)\b/i, "Meta"], ["Bytespider", /\bBytespider\b/i, "ByteDance"],
  ["CCBot", /\bCCBot\b/i, "Common Crawl"], ["Amazonbot", /\bAmazonbot\b/i, "Amazon"], ["MistralAI-User", /\bMistralAI-User\b/i, "Mistral"],
  ["DuckAssistBot", /\bDuckAssistBot\b/i, "DuckDuckGo"], ["cohere-ai", /\bcohere-(ai|training)/i, "Cohere"], ["YouBot", /\bYouBot\b/i, "You.com"],
  ["DeepSeekBot", /\bDeepSeekBot\b/i, "DeepSeek"], ["AI2Bot", /\bAI2Bot\b/i, "Ai2"], ["Diffbot", /\bDiffbot\b/i, "Diffbot"],
];
const ROBOTS = [
  ["Google", /\b(Googlebot|Google-InspectionTool|Storebot-Google|GoogleOther|AdsBot-Google|Mediapartners-Google|APIs-Google|Google-Read-Aloud)/i], ["Bing", /\b(bingbot|BingPreview|adidxbot|msnbot)\b/i],
  ["Apple", /\bApplebot\b/i], ["DuckDuckGo", /\bDuckDuckBot\b/i], ["Yandex", /\bYandex\w*Bot|YandexBot\b/i], ["Baidu", /\bBaiduspider\b/i], ["Petal", /\bPetalBot\b/i],
  ["Vista previa de Facebook", /\bfacebookexternalhit|Facebot\b/i], ["Vista previa de WhatsApp", /^WhatsApp\//i], ["Vista previa de X", /\bTwitterbot\b/i],
  ["Vista previa de LinkedIn", /\bLinkedInBot\b/i], ["Vista previa de Telegram", /\bTelegramBot\b/i], ["Vista previa de Slack", /\bSlackbot\b/i], ["Vista previa de Discord", /\bDiscordbot\b/i],
  ["Ahrefs", /\bAhrefsBot\b/i], ["Semrush", /\bSemrushBot\b/i], ["Moz", /\bDotBot|rogerbot\b/i], ["Majestic", /\bMJ12bot\b/i],
  ["Prueba de velocidad", /\b(Chrome-Lighthouse|PageSpeed|GTmetrix|PTST)\b/i], ["Vigilante de páginas", /\b(UptimeRobot|Pingdom|StatusCake|BetterUptime|Site24x7)/i],
  ["Navegador sin pantalla", /\b(HeadlessChrome|PhantomJS|Puppeteer|Playwright|Selenium)\b/i],
  ["Programa", /^(curl|wget|python|Go-http-client|okhttp|axios|node|undici|Java\/|libwww|Scrapy|Ruby|PHP|HTTPie|PostmanRuntime)/i],
];

/* Sitios de IA que mandan gente. */
const DESDE_IA = [["ChatGPT", /(^|\.)(chatgpt\.com|chat\.openai\.com|openai\.com)$/], ["Claude", /(^|\.)(claude\.ai|claude\.com)$/], ["Perplexity", /(^|\.)perplexity\.ai$/],
  ["Gemini", /^(gemini|bard)\.google\.com$/], ["Copilot", /^copilot\.(microsoft|cloud\.microsoft)(\.com)?$/], ["Grok", /(^|\.)(grok\.com|x\.ai)$/], ["DeepSeek", /(^|\.)deepseek\.com$/],
  ["Meta AI", /(^|\.)meta\.ai$/], ["Mistral", /(^|\.)mistral\.ai$/], ["You.com", /(^|\.)you\.com$/], ["Poe", /(^|\.)poe\.com$/]];
export function desdeIA(sitio) {
  const h = String(sitio || "").toLowerCase().replace(/^www\./, "");
  for (const [n, re] of DESDE_IA) if (re.test(h)) return n;
  return "";
}

/* ua: cómo se presentó · firma: encabezado Signature-Agent (con él se identifica
   el agente de ChatGPT) · manejado: navigator.webdriver · nube: sale de un centro de datos */
export function quien({ ua, firma, manejado, nube }) {
  const t = String(ua || "").slice(0, 600), f = String(firma || "").toLowerCase();
  if (/chatgpt\.com|openai\.com/.test(f)) return { tipo: "robot_ia", agente: "Agente de ChatGPT", senal: "firma" };
  if (/claude\.(ai|com)|anthropic\.com/.test(f)) return { tipo: "robot_ia", agente: "Agente de Claude", senal: "firma" };
  if (/perplexity\.ai/.test(f)) return { tipo: "robot_ia", agente: "Agente de Perplexity", senal: "firma" };
  for (const [n, re] of IA) if (re.test(t)) return { tipo: "robot_ia", agente: n, senal: "nombre" };
  for (const [n, re] of ROBOTS) if (re.test(t)) return { tipo: "robot", agente: n, senal: "nombre" };
  if (f) return { tipo: "robot", agente: "Agente automático", senal: "firma" };
  if (!t) return { tipo: "robot", agente: "Sin nombre", senal: "sin_nombre" };
  if (/\b(bot|crawler|spider|scraper|crawl)\b|bot\/|https?:\/\/\S*bot/i.test(t)) return { tipo: "robot", agente: "Otro robot", senal: "nombre" };
  if (manejado) return { tipo: "dudoso", agente: "", senal: "manejado" };
  if (nube) return { tipo: "dudoso", agente: "", senal: "nube" };
  return { tipo: "navegador", agente: "", senal: "" };
}
