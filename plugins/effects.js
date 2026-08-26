/**
 * effects — photo text effects for Nexus-MD.
 *
 * Install:  .install <raw url to this file>
 * Use:      .blood SHADOW      .effect gold NEXUS      .effects
 *
 * How it works: the provider is a normal web form, so this drives it the way a
 * browser would — fetch the page for its one-shot token, post the text back,
 * then poll until the render finishes. Three requests, no API key, no extra
 * dependencies beyond what the bot already ships.
 *
 * Every effect id below was verified against a live page. If one starts failing
 * with "that effect page has changed", the provider has renumbered or retired
 * it — search their site for the effect, take the number off the end of the
 * URL, and update the table.
 */

const { command, logger } = nexus;

const SITE = 'https://en.ephoto360.com';
const UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36';

/**
 * name → the effect page's slug.
 *
 * Only single-text-input effects belong here. Plenty of the provider's effects
 * want two lines or an uploaded photo, and those need a different request
 * shape — adding one here produces an image with the text silently missing.
 */
const EFFECTS = {
  blood: 'write-blood-text-on-the-wall-264.html',
  neon: 'create-a-blackpink-neon-logo-text-effect-online-710.html',
  glitch: 'create-digital-glitch-text-effects-online-767.html',
  gold: 'create-a-luxury-gold-text-effect-online-594.html',
  thunder: 'create-lightning-text-effect-online-free-97.html',
  graffiti: 'create-a-graffiti-text-effect-on-the-wall-online-668.html',
};

const NAMES = Object.keys(EFFECTS);

/* ------------------------------- the plumbing ------------------------------ */

/**
 * A tiny cookie jar.
 *
 * The token handed out by the page is tied to the session that fetched it, so
 * the same cookies have to ride along on all three requests. `fetch` keeps no
 * jar of its own, hence this.
 */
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
  const serverId = field(html, 'build_server_id');
  if (!token || !server) throw new Error('that effect page has changed');

  // 2. Submit the text. The reply carries a second, longer-lived token.
  const submit = new URLSearchParams();
  submit.append('text[]', text);
  submit.append('token', token);
  submit.append('build_server', server);
  submit.append('build_server_id', serverId ?? '');
  submit.append('submit', 'Go');

  const second = await fetch(page, {
    method: 'POST',
    headers: headers({
      'content-type': 'application/x-www-form-urlencoded',
      'x-requested-with': 'XMLHttpRequest',
    }),
    body: submit,
    signal: AbortSignal.timeout(45_000),
  });
  cookies.take(second);
  const body = await second.text();

  const raw = body.match(/name="form_value_input"\s+value="([^"]+)"/)?.[1];
  if (!raw) throw new Error('the effect was rejected. Try shorter text');

  let job;
  try {
    job = JSON.parse(decodeEntities(raw));
  } catch {
    throw new Error('that effect page has changed');
  }

  // 3. Poll until the render lands. The site's own page does exactly this, once
  //    a second — the job is queued, so the first ask is often not ready.
  const ask = new URLSearchParams();
  ask.append('id', job.id);
  ask.append('token', job.token);
  ask.append('build_server', job.build_server);
  ask.append('build_server_id', job.build_server_id ?? '');
  for (const t of job.text ?? [text]) ask.append('text[]', t);

  let image;
  for (let attempt = 0; attempt < 10; attempt++) {
    const res = await fetch(`${SITE}/effect/create-image`, {
      method: 'POST',
      headers: headers({
        'content-type': 'application/x-www-form-urlencoded',
        'x-requested-with': 'XMLHttpRequest',
      }),
      body: ask,
      signal: AbortSignal.timeout(45_000),
    });
    const out = await res.json().catch(() => ({}));
    if (out.success && out.image) {
      image = job.build_server + out.image;
      break;
    }
    await new Promise((r) => setTimeout(r, 1500));
  }
  if (!image) throw new Error('the effect took too long. Try again in a moment');

  const file = await fetch(image, { headers: { 'user-agent': UA }, signal: AbortSignal.timeout(60_000) });
  if (!file.ok) throw new Error(`could not download the image (${file.status})`);
  return Buffer.from(await file.arrayBuffer());
}

/** Shared by every command here: render, send, and explain any failure. */
async function run(m, name, text) {
  const slug = EFFECTS[name];
  if (!slug) return m.reply(`hint: unknown effect. Try: ${NAMES.join(', ')}`);
  if (!text) return m.usage();
  // The provider silently crops long strings, so say so rather than returning
  // an image with half the word missing.
  if (text.length > 30) return m.reply('hint: keep it under 30 characters');

  await m.react('🎨');
  try {
    const image = await render(slug, text);
    await m.send({ image, caption: `${name} · ${text}` }, { quoted: m.raw });
  } catch (err) {
    logger.warn({ err, name }, 'effects: render failed');
    await m.reply(`could not make that one. ${err.message}`);
  }
}

/* ------------------------------- the commands ------------------------------ */

command(
  { pattern: 'effects', desc: 'List the available text effects', category: 'media' },
  async (m) => m.reply(`effects: ${NAMES.join(', ')}\n\nhint: .effect <name> <text>`),
);

command(
  {
    pattern: 'effect(?: (.*))?',
    desc: 'Make a text effect image',
    usage: '<effect> <text>',
    category: 'media',
  },
  async (m, match) => {
    const arg = (match?.[1] ?? '').trim();
    if (!arg) return m.reply(`effects: ${NAMES.join(', ')}\n\nhint: .effect <name> <text>`);
    const [name, ...rest] = arg.split(/\s+/);
    return run(m, name.toLowerCase(), rest.join(' '));
  },
);

// One command per effect, so `.blood SHADOW` works the way people expect.
for (const name of NAMES) {
  command(
    {
      pattern: `${name}(?: (.*))?`,
      desc: `${name} text effect`,
      usage: '<text>',
      category: 'media',
    },
    async (m, match) => run(m, name, (match?.[1] ?? '').trim()),
  );
}
