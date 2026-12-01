import http from "node:http";
import path from "node:path";
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import {
  buildLedger, diffLocales, proposeEdits, acceptProposal, rejectProposal,
  setLocaleValue, copyKey, copyValue, copyJsonSnippet,
} from "../src/index.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..");
const WEB_DIST = path.join(ROOT, "web", "dist");
const PORT = Number(process.env.PORT ?? 8787);

const MIME: Record<string, string> = {
  ".html": "text/html", ".js": "text/javascript", ".css": "text/css",
  ".json": "application/json", ".svg": "image/svg+xml", ".png": "image/png",
  ".ico": "image/x-icon", ".map": "application/json",
};

function send(res: http.ServerResponse, status: number, body: unknown) {
  const data = typeof body === "string" ? body : JSON.stringify(body);
  res.writeHead(status, { "Content-Type": typeof body === "string" ? "text/plain" : "application/json" });
  res.end(data);
}

function resolveRoot(q: URLSearchParams): string {
  const r = q.get("root") || "fixtures/sample-app";
  return path.resolve(ROOT, r);
}

async function readBody(req: http.IncomingMessage): Promise<any> {
  let raw = "";
  for await (const chunk of req) raw += chunk;
  try { return JSON.parse(raw || "{}"); } catch { return {}; }
}

const server = http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url ?? "/", `http://${req.headers.host ?? "localhost"}`);
    const p = url.pathname;

    if (p === "/api/ledger" && req.method === "GET") {
      const root = resolveRoot(url.searchParams);
      return send(res, 200, await buildLedger(root));
    }
    if (p === "/api/diff" && req.method === "GET") {
      const root = resolveRoot(url.searchParams);
      const a = url.searchParams.get("a") ?? "en";
      const b = url.searchParams.get("b") ?? "de";
      return send(res, 200, await diffLocales(root, a, b, { sourceLocale: "en" }));
    }
    if (p === "/api/propose" && req.method === "GET") {
      const root = resolveRoot(url.searchParams);
      const ledger = await buildLedger(root);
      return send(res, 200, await proposeEdits(root, { sourceLocale: ledger.sourceLocale }));
    }
    if (p === "/api/copy" && req.method === "GET") {
      const root = resolveRoot(url.searchParams);
      const key = url.searchParams.get("key") ?? "";
      const locale = url.searchParams.get("locale") ?? undefined;
      const kind = url.searchParams.get("kind") ?? "json";
      const ledger = await buildLedger(root);
      const entry = ledger.entries.find((e) => e.key === key);
      if (!entry) return send(res, 404, { error: "key not found" });
      let text = "";
      if (kind === "key") text = copyKey(key);
      else if (kind === "value") text = locale ? copyValue(entry.values, locale) : "";
      else text = copyJsonSnippet(key, entry.values, { locale });
      return send(res, 200, { text });
    }
    if (p === "/api/edit" && req.method === "POST") {
      const body = await readBody(req);
      const root = resolveRoot(new URLSearchParams({ root: body.root ?? "" }));
      const res2 = await setLocaleValue(root, body.locale, body.key, body.value ?? "");
      return send(res, 200, res2);
    }
    if (p === "/api/accept" && req.method === "POST") {
      const body = await readBody(req);
      const root = resolveRoot(new URLSearchParams({ root: body.root ?? "" }));
      return send(res, 200, await acceptProposal(root, body.proposal));
    }
    if (p === "/api/reject" && req.method === "POST") {
      const body = await readBody(req);
      return send(res, 200, { proposal: rejectProposal(body.proposal) });
    }

    // static
    let filePath = path.join(WEB_DIST, p === "/" ? "index.html" : p);
    if (!filePath.startsWith(WEB_DIST)) return send(res, 403, "Forbidden");
    try {
      const data = await readFile(filePath);
      const ext = path.extname(filePath).toLowerCase();
      res.writeHead(200, { "Content-Type": MIME[ext] ?? "application/octet-stream" });
      return res.end(data);
    } catch {
      // SPA fallback
      const data = await readFile(path.join(WEB_DIST, "index.html"));
      res.writeHead(200, { "Content-Type": "text/html" });
      return res.end(data);
    }
  } catch (err: any) {
    send(res, 500, { error: err?.message ?? String(err) });
  }
});

server.listen(PORT, () => {
  console.log(`LocaleLedger server on http://localhost:${PORT}`);
});
