# Nexus-MD Plugins

Plugins you can add to a running Nexus-MD bot without redeploying it.

```
.install https://raw.githubusercontent.com/ChristianNimb/nexus-md-plugins/main/plugins/weather.js
```

Owner-only, and not merely by convention: an installed plugin runs inside the
bot with its WhatsApp session and every API key it holds. There is no sandbox,
so `.install` is best read as *"run this code as me"*. Install what you have
read, or what you trust the author of.

## Writing one

Three rules, and everything else is ordinary JavaScript.

**Plain JavaScript, not TypeScript.** `.install` writes what it downloads to a
`.js` file and hands it to Node. There is no compiler in that path, so a single
type annotation is a syntax error at load time.

**Reach the bot through the `nexus` global.** It is published before any
downloaded file is imported, so it works wherever the file ends up on disk:

```js
const { command } = nexus;          // register commands
const { logger } = nexus.logger;    // the bot's logger
const { getSetting } = nexus.db;    // persistent key/value storage
```

**Pick a name the bot does not already use.** `install()` refuses a command that
is already registered — `afk is already a built-in command` — so a copy of
something the bot ships cannot be installed over it.

### The smallest useful plugin

```js
const { command } = nexus;

command(
  { pattern: 'hello ?(.*)', desc: 'Say hello', category: 'fun' },
  async (m, match) => m.reply(`Hello ${match?.[1] || 'there'}!`),
);
```

### The command spec

| Field | Meaning |
|---|---|
| `pattern` | What triggers it: `'ping'`, or `'kick ?(.*)'` to capture an argument |
| `desc` | One line, shown in `.menu` |
| `category` | Menu grouping — `tools`, `fun`, `group`, `utility`, … |
| `usage` | Hint shown by `m.usage()`, e.g. `'<city>'` |
| `fromMe` | `true` restricts it to the owner |
| `hidden` | Keep it out of the generated menu |
| `on` | Subscribe to an event instead of matching text, e.g. `{ on: 'message' }` |

### What `m` gives you

`m.reply(text)`, `m.usage()`, `m.react(emoji)`, `m.sender`, `m.body`,
`m.quoted` — and the rest of the message helpers under `nexus.message`.

### What else is on `nexus`

`command`, `logger`, `config`, `db`, `message`, `group`, `net`, `progress`,
`lid`, `downloaders`, `timezone`, `pending`, `text`.

npm packages the bot already depends on — `axios`, `baileys` — can be imported
normally. Anything it does not already have cannot be installed from here.

## Publishing

One file per plugin in `plugins/`, named after its command. The install URL is
the raw GitHub URL for that file:

```
https://raw.githubusercontent.com/<user>/<repo>/main/plugins/<name>.js
```

Pointing at `main` means people always install the current version — and that
your edits reach every bot that installs it afterwards. If you would rather a
published plugin never change under its users, link a commit instead of a
branch; the URL shape is identical:

```
https://raw.githubusercontent.com/<user>/<repo>/<commit-sha>/plugins/<name>.js
```

## Removing one

```
.uninstall weather
.plugins            # list what is installed
```
