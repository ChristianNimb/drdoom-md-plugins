const { command, logger } = globalThis.nexus;

const SITE = 'https://en.ephoto360.com';
const UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36';


const EFFECTS = {
  blood: 'write-blood-text-on-the-wall-264.html',
  neon: 'create-a-blackpink-neon-logo-text-effect-online-710.html',
  glitch: 'create-digital-glitch-text-effects-online-767.html',
  gold: 'create-a-luxury-gold-text-effect-online-594.html',
  thunder: 'create-lightning-text-effect-online-free-97.html',
  graffiti: 'create-a-graffiti-text-effect-on-the-wall-online-668.html',
};

const NAMES = Object.keys(EFFECTS);


function jar() {
  const store = new Map();
  return {
    take(res) {
      const raw = res.headers.getSetCookie?.() ?? [];
      const all = raw.length ? raw : [res.headers.get('set-cookie')].filter(Boolean);
      for (const line of all) {
        const [pair] = String(line).split(';');
        const i = pair.indexOf('=');
        if (i > 0) store.set(pair.slice(0, i).trim(), pair.slice(i + 1).trim());
      }
    },
    header() {
      return [...store].map(([k, v]) => `${k}=${v}`).join('; ');
    },
  };
}

function decodeEntities(s) {
  return s
    .replace(/&quot;/g, '"')
    .replace(/&#0?39;/g, "'")
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>');
}

const field = (html, name) =>
  html.match(new RegExp(`name="${name}"\\s+value="([^"]*)"`))?.[1];

/** Render `text` with one effect and return the finished image as a Buffer. */
async function render(slug, text) {
  const page = `${SITE}/${slug}`;
  const cookies = jar();

  const headers = (extra = {}) => ({
    'user-agent': UA,
    referer: page,
    ...(cookies.header() ? { cookie: cookies.header() } : {}),
    ...extra,
  });

  // 1. The page, for its one-shot token and which render server to use.
  const first = await fetch(page, { headers: headers(), signal: AbortSignal.timeout(30_000) });
  if (!first.ok) throw new Error(`the effect page answered ${first.status}`);
  cookies.take(first);
  const html = await first.text();

  const token = field(html, 'token');
  const server = field(html, 'build_server');
