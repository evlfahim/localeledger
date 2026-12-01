# Changelog

All notable changes to this project are documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [0.1.0] - 2026-12-02

First public release.

### Added

- Static scanner for `t()`/`i18n` key usages (JS/TS, Python, Ruby, Swift) with `file:line` references
- Ledger model: loads JSON/YAML locale files, normalizes keys, computes missing/unused/stale status per key
- Locale diff engine: side-by-side comparison of any two locales with missing/changed flags
- One-click copy (key, value, JSON snippet) and inline edit of any locale value with save-back
- Proposed-edit engine: heuristic suggestions for missing/stale keys (optional LLM hook) with accept/reject
- Stale-key detection: keys with no code usages or missing/empty source-locale values
- Local web app (React + Vite) with ledger table, diff view, and propose view
- CLI (`locale-ledger scan/ledger/diff/stale/propose`) sharing the same engine
- Plugin-ready core: pure TypeScript, no DOM/VS Code imports
- Flat-layout-preserving save-back for locale files
- `--dry-run`/`--preview` flag for `propose --accept`
