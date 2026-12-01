# LocaleLedger

**A local-first i18n ledger: statically maps every translation key to its code usages, shows per-locale diffs and stale keys, and lets you copy/edit or accept AI-proposed edits in one click.**

![LocaleLedger desktop](docs/screenshots/desktop.png)

![LocaleLedger mobile](docs/screenshots/mobile.png)

## Why LocaleLedger?

| Tool | What it is | Where LocaleLedger wins |
| --- | --- | --- |
| i18n-tasks | Ruby-centric, CLI-only | Language-agnostic (JS/TS, Python, Ruby, Swift), local-first web UI with one-click copy/edit and proposed edits |
| Crowdin / Lokalise / Tolgee | Cloud-first, heavy | Runs entirely on your machine — no accounts, no paid services, no network |
| flutter_translate / i18n_extension | Runtime libraries | LocaleLedger is a ledger: it tracks key health (missing/unused/stale) and ties keys to code locations |
| BartyCrouch/i18n_extension | File-sync only | LocaleLedger adds locale diffs, stale-key detection and proposed edits per key |

## Features

- **Static scan** of source files for `t()`/`i18n` key usages (JS/TS, Python, Ruby, Swift) with `file:line` references
- **Ledger view**: every key with per-locale values, missing/unused/stale badges, and code-usage links
- **Locale diff view**: side-by-side comparison of any two locales, including untranslated and changed keys
- **One-click copy** (key, value, or JSON snippet) and **inline edit** of any locale value (writes back to the locale file)
- **Proposed edits**: heuristic suggestions for missing/stale keys (optional LLM hook) with accept/reject
- **Stale-key detection**: keys whose source string changed or whose usages disappeared
- **Local-first storage**: JSON/YAML locale files in-repo, no cloud account
- **CLI + local web app** sharing the same engine

## Install

Requires Node.js >= 20.

```sh
npm install
```

## Run

CLI against the bundled sample app:

```sh
npm run cli -- scan --root fixtures/sample-app
npm run cli -- ledger --root fixtures/sample-app
npm run cli -- diff --root fixtures/sample-app --locale-a en --locale-b de
npm run cli -- stale --root fixtures/sample-app
npm run cli -- propose --root fixtures/sample-app
```

Web app (builds the frontend, then serves API + static files):

```sh
npm run build:web
npm run serve
# open http://localhost:8787
```

Development with hot reload:

```sh
npm run dev        # API server on :8787 (tsx watch)
npm run web        # Vite dev server with /api proxy
```

## Tests

```sh
npm test            # vitest run
npm run typecheck   # tsc --noEmit
npm run build       # tsc -> dist/
```

## CLI

```
locale-ledger <command> [options]

Commands:
  scan      Scan source files for t()/i18n usages
  ledger    Show the ledger (keys, per-locale values, status)
  diff      Compare two locales side by side
  stale     List stale keys
  propose   Propose edits for missing/stale keys (--accept to write back, --dry-run/--preview to preview)

Options:
  --root <dir>            Project root (default: cwd)
  --locales-dir <dir>     Locale directory relative to root (default: locales)
  --source-locale <code>  Source locale (default: en)
  --locale-a <code>       First locale for diff (default: source locale)
  --locale-b <code>       Second locale for diff (default: first non-source locale)
  --json                  Machine-readable output
  --accept                Apply proposed edits (writes locale files)
  --dry-run, --preview    Preview proposals without writing files (with --accept)
  --help                  Show help
```

## Configuring locales

LocaleLedger expects a project layout like:

```
my-app/
  locales/
    en.json        # source locale (default)
    de.json
    fr.json
  src/
    app.ts         # t("greeting"), i18n.t("greeting"), $t("greeting"), tc(...)
    api.py         # t("greeting")
    views.rb       # t("greeting")
    Views.swift    # t("greeting")
```

- Locale files are JSON or YAML (`.json`, `.yaml`, `.yml`).
- The source locale is the reference for missing/stale detection (default `en`, override with `--source-locale`).
- Keys are normalized (dots/dashes/spaces treated as equivalent).
- Scanner skips `node_modules`, hidden directories and build output.
- Stale keys: keys with no code usages, or with a missing/empty source-locale value. Keys missing in non-source locales are reported separately as `missingLocales` (not stale).

## Web app

The web app is a React + Vite frontend served by a zero-dependency Node HTTP server (`server/server.ts`). It exposes:

- `GET /api/ledger?root=<dir>` — ledger data
- `GET /api/diff?root=<dir>&a=<loc>&b=<loc>` — locale diff
- `GET /api/propose?root=<dir>` — proposed edits
- `GET /api/copy?root=<dir>&key=<key>&kind=key|value|json&locale=<loc>` — copy key/value/JSON snippet (query params)
- `POST /api/edit` — inline edit of a locale value (writes back)
- `POST /api/accept` / `POST /api/reject` — accept/reject a proposal

The default root is `fixtures/sample-app`; pass `?root=<relative-or-absolute-path>` to point at your own project.

## Core engine (plugin-ready)

The core is a pure TypeScript package in `src/` with no DOM or VS Code imports:

```ts
import {
  scanProject, buildLedger, diffLocales,
  copyKey, copyValue, copyJsonSnippet, setLocaleValue,
  proposeEdits, acceptProposal, rejectProposal,
} from "locale-ledger";
```

- `scanProject(root)` — scan source files, return `{ usages, byKey }`
- `buildLedger(root, options)` — load locales, normalize keys, compute missing/unused/stale status
- `diffLocales(root, a, b)` — side-by-side diff with missing/changed flags
- `copyKey/copyValue/copyJsonSnippet` — one-click copy snippets
- `setLocaleValue(root, locale, key, value)` — inline edit with save-back.
  Save-back preserves the original layout: flat files (top-level keys containing
  dots) are written back as flat keys in their original order (new keys appended),
  while nested files are re-nested. JSON is written with 2-space indent; YAML is
  dumped with `js-yaml`.
- `proposeEdits(root, options)` — heuristic (or LLM-hook) proposals
- `acceptProposal(root, proposal)` / `rejectProposal(...)` — accept/reject with file write

### Turning the core into a VS Code plugin

The extension is a thin wrapper around the same engine:

1. Package `src/` as a pure TypeScript library (already done — no DOM/VS Code imports).
2. Create a VS Code extension (`package.json` + `extension.ts`) that:
   - activates on `onStartupFinished`,
   - registers a sidebar webview (`webview` panel) rendering the ledger/diff/propose UI (reuse the React app or a minimal webview),
   - registers commands: `LocaleLedger: Open ledger`, `LocaleLedger: Copy key`, `LocaleLedger: Accept proposed edit`,
   - calls the core engine directly (`scanProject`, `buildLedger`, `diffLocales`, `proposeEdits`, `acceptProposal`) — no HTTP server needed.
3. Keep the engine dependency-free so the extension bundles cleanly (e.g. with esbuild).

No engine changes are required — the plugin is a thin wrapper that imports the same functions.

## Project layout

```
src/            Core engine (pure TypeScript)
  scanner.ts    Source scanner (t()/i18n usages)
  ledger.ts     Ledger model (load, normalize, status)
  diff.ts       Locale diff engine
  actions.ts    Copy/edit actions (save-back)
  propose.ts    Proposed-edit engine (heuristic + LLM hook)
  cli.ts        CLI wrapper
  index.ts      Public exports
server/         Zero-dependency Node HTTP server (web app backend)
web/            React + Vite frontend
fixtures/       Sample app fixture (locales + code usages)
test/           Vitest suite
```

## License

MIT
