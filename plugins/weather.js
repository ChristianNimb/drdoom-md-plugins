/**
 * .weather <place> — current conditions, from a free API with no key.
 *
 * A worked example of an installable Nexus-MD plugin. Three things make it one:
 *
 *   1. It is plain JavaScript. `.install` writes what it downloads to a .js
 *      file and hands it to Node, and there is no compiler in that path — a
 *      TypeScript annotation anywhere in here is a syntax error at load.
 *   2. It reaches the bot through the `nexus` global rather than importing it.
 *      The global is published before any downloaded file is imported, so it
 *      works wherever the file happens to sit.
 *   3. Its command name does not collide with one the bot already ships.
 *      `install()` refuses a name that is already registered, which is why
 *      publishing a copy of a built-in achieves nothing.
 *
 * npm packages the bot already has — axios, baileys — can be imported normally.
 * Anything it does NOT have cannot be installed from here.
 */

const { command } = nexus;

command(
  {
    pattern: 'weather ?(.*)',
    desc: 'Current weather for a place',
    usage: '<city>',
    category: 'tools',
  },
  async (m, match) => {
    const place = (match?.[1] ?? '').trim();
    if (!place) return m.usage();

    // wttr.in needs no API key and answers in plain text, which keeps this
    // example about the plugin format rather than about credentials.
    const url = `https://wttr.in/${encodeURIComponent(place)}?format=%l:+%C+%t+(feels+%f)+humidity+%h+wind+%w`;

    try {
      const res = await fetch(url, { headers: { 'user-agent': 'curl/8' } });
      if (!res.ok) return m.reply(`Could not look that up (${res.status}).`);

      const text = (await res.text()).trim();
      // wttr.in answers 200 with an error page for a place it cannot find, so
      // the status code is not enough on its own.
      if (!text || /unknown location/i.test(text)) {
        return m.reply(`I could not find "${place}".`);
      }

      return m.reply(text);
    } catch (err) {
      return m.reply(`Weather lookup failed: ${err.message}`);
    }
  },
);
