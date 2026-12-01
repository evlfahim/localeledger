# LocaleLedger

> A local-first i18n ledger that statically maps every translation key to its code usages, shows per-locale diffs and stale keys, and lets you copy/edit or accept AI-proposed edits in one click — with the core engine kept UI-agnostic so it can later ship as a VS Code plugin.

Task: LocaleLedger: local-first i18n ledger that maps every string key to code, locale diffs and stale keys, with one-click copy/edit; better than localization tools by tying every key to implementation and proposing edits, later a VS Code plugin #i18n #vscode #web _(idea from Jarvis)_

## Why it is better than what exists
- i18n-tasks: Ruby-centric and CLI-only — LocaleLedger is language-agnostic, local-first web UI with one-click copy/edit and proposed edits
- Crowdin/Lokalise/Tolgee: cloud-first and heavy — LocaleLedger runs entirely on your machine with no accounts or paid services
- flutter_translate/i18n_extension: runtime libraries, not ledgers — LocaleLedger tracks key health (missing/unused/stale) and ties keys to code locations
- BartyCrouch/i18n_extension: file-sync only — LocaleLedger adds locale diffs, stale-key detection and proposed edits per key

## Features
- Static scan of source files for t()/i18n key usages (JS/TS, Python, Ruby, Swift) with file:line references
- Ledger view: every key with per-locale values, missing/unused/stale badges, and code-usage links
- Locale diff view: side-by-side comparison of any two locales, including untranslated and changed-source keys
- One-click copy (key, value, or JSON snippet) and inline edit of any locale value
- Proposed edits: auto-suggest missing/stale translations (local heuristic or optional LLM) with accept/reject
- Stale-key detection: keys whose source string changed or whose usages disappeared
- Local-first storage: JSON/YAML locale files in-repo, no cloud account; optional git-aware change tracking
- CLI + local web app (same engine), with a plugin-ready core (pure functions, no DOM/VS Code imports)

## Stack
TypeScript + Node (core engine), React + Vite for the local web app, vitest for tests; storage via in-repo JSON/YAML locale files

## Becoming a plugin
VS Code extension: the core engine (scan, diff, stale-detection, propose) is a pure TypeScript package with no DOM/VS Code imports; the extension is a thin wrapper exposing a sidebar webview and commands (Open ledger, Copy key, Accept proposed edit) that call the same engine

## Steps
- [x] 1. Scaffold TypeScript project (pnpm/npm, tsconfig, vitest) and add a sample fixture repo with locale files and code usages
- [x] 2. Implement key scanner: parse source files for t()/i18n calls and emit key -> file:line usage map
- [x] 3. Implement ledger model: load locale files, normalize keys, compute missing/unused/stale status per key
- [x] 4. Implement locale diff engine: compare two locales side by side, flag missing and changed keys
- [x] 5. Implement one-click copy/edit actions: copy key/value/JSON, inline edit of a locale value with save-back to the locale file
- [x] 6. Implement proposed-edit engine: heuristic suggestions for missing/stale keys (and optional LLM hook), accept/reject with file write
- [x] 7. Build local web app (React + Vite): ledger table, locale diff view, edit/copy/propose UI, all driven by the core engine
- [x] 8. Add CLI wrapper (locale-ledger scan/diff/stale/propose) reusing the same engine
- [x] 9. Write tests for scanner, ledger, diff, stale detection and propose; run full suite green
- [x] 10. Add README: how to run the web app and CLI, how to configure locales, and how to turn the core into a VS Code plugin (thin wrapper, same engine)
- [x] 11. Preserve original locale file formatting/flat key layout on save-back (or at least document/offer a flat-preserving mode)
- [ ] 12. Align README stale-key definition with buildLedger behavior (or make stale include missing-locale keys)
- [ ] 13. Fix README API method docs (GET /api/copy vs POST) and document CLI diff default locale-b
- [ ] 14. Add a dry-run/preview flag for propose --accept so fixtures and user files are not rewritten without confirmation
