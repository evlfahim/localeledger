#!/usr/bin/env node
import path from "node:path";
import { scanProject } from "./scanner.js";
import { buildLedger } from "./ledger.js";
import { diffLocales } from "./diff.js";
import { proposeEdits, acceptProposal } from "./propose.js";

interface CliArgs {
  command: string;
  root: string;
  localesDir: string;
  sourceLocale: string;
  localeA?: string;
  localeB?: string;
  json: boolean;
  accept: boolean;
  dryRun: boolean;
  help: boolean;
}

function parseArgs(argv: string[]): CliArgs {
  const args: CliArgs = {
    command: "help",
    root: process.cwd(),
    localesDir: "locales",
    sourceLocale: "en",
    json: false,
    accept: false,
    dryRun: false,
    help: false,
  };
  const rest = [...argv];
  const cmd = rest.shift();
  if (cmd && !cmd.startsWith("-")) args.command = cmd;
  else if (cmd === "--help" || cmd === "-h") args.help = true;
  for (let i = 0; i < rest.length; i++) {
    const a = rest[i];
    const next = () => rest[++i];
    switch (a) {
      case "--root": args.root = next() ?? args.root; break;
      case "--locales-dir": args.localesDir = next() ?? args.localesDir; break;
      case "--source-locale": args.sourceLocale = next() ?? args.sourceLocale; break;
      case "--locale-a": args.localeA = next(); break;
      case "--locale-b": args.localeB = next(); break;
      case "--json": args.json = true; break;
      case "--accept": args.accept = true; break;
      case "--dry-run": case "--preview": args.dryRun = true; break;
      case "--help": case "-h": args.help = true; break;
      default:
        if (a.startsWith("--root=")) args.root = a.slice(7);
        else if (a.startsWith("--locales-dir=")) args.localesDir = a.slice(14);
        else if (a.startsWith("--source-locale=")) args.sourceLocale = a.slice(16);
        else if (a.startsWith("--locale-a=")) args.localeA = a.slice(11);
        else if (a.startsWith("--locale-b=")) args.localeB = a.slice(11);
        else throw new Error(`Unknown argument: ${a}`);
    }
  }
  return args;
}

const HELP = `locale-ledger — local-first i18n ledger

Usage: locale-ledger <command> [options]

Commands:
  scan     Scan source files for t()/i18n key usages
  ledger   Show the ledger (all keys with missing/unused/stale status)
  diff     Compare two locales side by side
  stale    List stale/unused/missing-source keys
  propose  List proposed edits (missing/stale keys); --accept applies them

Options:
  --root <dir>          Project root (default: cwd)
  --locales-dir <dir>   Locale directory, relative to root (default: locales)
  --source-locale <l>   Source locale (default: en)
  --locale-a <l>        First locale for diff (default: source locale)
  --locale-b <l>        Second locale for diff (default: first non-source locale)
  --json                Machine-readable JSON output
  --accept              Apply proposals (propose command)
  --dry-run, --preview  Preview proposals without writing files (with --accept)
  -h, --help            Show this help
`;

function printJson(data: unknown) {
  console.log(JSON.stringify(data, null, 2));
}

async function cmdScan(args: CliArgs) {
  const scan = await scanProject(args.root);
  if (args.json) return printJson(scan);
  console.log(`Scanned ${scan.usages.length} usages across ${Object.keys(scan.byKey).length} keys in ${args.root}`);
  for (const [key, usages] of Object.entries(scan.byKey).sort()) {
    console.log(`\n${key}`);
    for (const u of usages) console.log(`  ${u.file}:${u.line} (${u.language})`);
  }
}

async function cmdLedger(args: CliArgs) {
  const ledger = await buildLedger(args.root, { localesDir: args.localesDir, sourceLocale: args.sourceLocale });
  if (args.json) return printJson(ledger);
  for (const e of ledger.entries) {
    const flags: string[] = [];
    if (e.missingLocales.length) flags.push(`missing:${e.missingLocales.join(",")}`);
    if (e.unused) flags.push("unused");
    if (e.stale) flags.push("stale");
    console.log(`${e.key}${flags.length ? `  [${flags.join(" ")}]` : ""}`);
    for (const loc of ledger.locales) {
      const v = e.values[loc];
      console.log(`  ${loc}: ${v === undefined || v === "" ? "(missing)" : v}`);
    }
    for (const u of e.usages) console.log(`  usage: ${u.file}:${u.line}`);
  }
}

async function cmdDiff(args: CliArgs) {
  const ledger = await buildLedger(args.root, { localesDir: args.localesDir, sourceLocale: args.sourceLocale });
  const a = args.localeA ?? args.sourceLocale;
  const b = args.localeB ?? ledger.locales.find((l) => l !== a);
  if (!b) throw new Error("Need two locales to diff (pass --locale-a/--locale-b)");
  const diff = await diffLocales(args.root, a, b, { localesDir: args.localesDir, sourceLocale: args.sourceLocale });
  if (args.json) return printJson(diff);
  console.log(`Diff ${a} vs ${b}: ${diff.summary.total} keys, ${diff.summary.same} same, ${diff.summary.different} different, ${diff.summary.missingA} missing in ${a}, ${diff.summary.missingB} missing in ${b}, ${diff.summary.untranslated} untranslated`);
  for (const e of diff.entries) {
    if (e.status === "same" && !e.untranslatedA && !e.untranslatedB) continue;
    const flag = e.untranslatedA || e.untranslatedB ? " (untranslated)" : "";
    console.log(`\n${e.key} [${e.status}]${flag}`);
    console.log(`  ${a}: ${e.a ?? "(missing)"}`);
    console.log(`  ${b}: ${e.b ?? "(missing)"}`);
  }
}

async function cmdStale(args: CliArgs) {
  const ledger = await buildLedger(args.root, { localesDir: args.localesDir, sourceLocale: args.sourceLocale });
  const stale = ledger.entries.filter((e) => e.stale);
  if (args.json) return printJson(stale);
  if (stale.length === 0) { console.log("No stale keys."); return; }
  for (const e of stale) {
    const reasons: string[] = [];
    if (e.unused) reasons.push("unused");
    if (e.values[args.sourceLocale] === undefined || e.values[args.sourceLocale] === "") reasons.push("source-missing");
    console.log(`${e.key}  [${reasons.join(",")}]`);
  }
}

async function cmdPropose(args: CliArgs) {
  const proposals = await proposeEdits(args.root, { localesDir: args.localesDir, sourceLocale: args.sourceLocale });
  if (args.json) return printJson(proposals);
  if (proposals.length === 0) { console.log("No proposals."); return; }
  for (const p of proposals) {
    console.log(`${p.action === "remove" ? "remove" : "set"} ${p.key}${p.locale ? ` (${p.locale})` : ""}: ${p.action === "remove" ? "" : `"${p.value}"`} — ${p.reason} [${p.source}]`);
  }
  if (args.dryRun) {
    console.log(`\nDry run: would apply ${proposals.length} proposal(s) (no files written).`);
    for (const p of proposals) {
      console.log(`  ${p.action === "remove" ? "remove" : "set"} ${p.key}${p.locale ? ` (${p.locale})` : ""}${p.action === "remove" ? "" : ` = "${p.value}"`}`);
    }
    return;
  }
  if (args.accept) {
    for (const p of proposals) {
      await acceptProposal(args.root, p, { localesDir: args.localesDir });
    }
    console.log(`\nApplied ${proposals.length} proposal(s).`);
  }
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  if (args.help || args.command === "help") { console.log(HELP); return; }
  switch (args.command) {
    case "scan": return await cmdScan(args);
    case "ledger": return await cmdLedger(args);
    case "diff": return await cmdDiff(args);
    case "stale": return await cmdStale(args);
    case "propose": return await cmdPropose(args);
    default:
      console.error(`Unknown command: ${args.command}\n`);
      console.log(HELP);
      process.exitCode = 1;
  }
}

main().catch((err) => {
  console.error(`error: ${err instanceof Error ? err.message : String(err)}`);
  process.exitCode = 1;
});
