import React, { useEffect, useState, useCallback } from "react";
import { createRoot } from "react-dom/client";
import "./styles.css";

const API = "/api";

type LedgerEntry = {
  key: string;
  values: Record<string, string | undefined>;
  usages: { file: string; line: number; language: string }[];
  missingLocales: string[];
  unused: boolean;
  stale: boolean;
  sourceLocale: string;
};
type Ledger = { root: string; sourceLocale: string; locales: string[]; entries: LedgerEntry[] };
type DiffEntry = { key: string; a: string | undefined; b: string | undefined; status: string; untranslatedA: boolean; untranslatedB: boolean };
type Diff = { a: string; b: string; entries: DiffEntry[]; summary: Record<string, number> };
type Proposal = { key: string; locale: string; action: "set" | "remove"; value: string; reason: string; source: string };

async function api<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(API + path, init);
  if (!res.ok) throw new Error(await res.text());
  return res.json();
}

function App() {
  const [tab, setTab] = useState<"ledger" | "diff" | "propose">("ledger");
  const [ledger, setLedger] = useState<Ledger | null>(null);
  const [diff, setDiff] = useState<Diff | null>(null);
  const [proposals, setProposals] = useState<Proposal[]>([]);
  const [diffA, setDiffA] = useState("en");
  const [diffB, setDiffB] = useState("de");
  const [filter, setFilter] = useState("");
  const [status, setStatus] = useState("");
  const [error, setError] = useState("");

  const refresh = useCallback(async () => {
    try {
      setError("");
      const l = await api<Ledger>("/ledger");
      setLedger(l);
      if (l.locales.length >= 2) {
        setDiffA((a) => (l.locales.includes(a) ? a : l.locales[0]));
        setDiffB((b) => (l.locales.includes(b) ? b : l.locales[1]));
      }
      const p = await api<Proposal[]>("/propose");
      setProposals(p);
    } catch (e: any) { setError(e.message); }
  }, []);

  useEffect(() => { refresh(); }, [refresh]);

  useEffect(() => {
    if (!ledger) return;
    api<Diff>(`/diff?a=${diffA}&b=${diffB}`).then(setDiff).catch(() => setDiff(null));
  }, [ledger, diffA, diffB]);

  const copy = async (key: string, kind: string, locale?: string) => {
    const q = new URLSearchParams({ key, kind });
    if (locale) q.set("locale", locale);
    const r = await api<{ text: string }>(`/copy?${q}`);
    await navigator.clipboard.writeText(r.text);
    setStatus(`Copied ${kind} for ${key}`);
    setTimeout(() => setStatus(""), 1500);
  };

  const edit = async (key: string, locale: string, value: string) => {
    await api("/edit", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ locale, key, value }) });
    await refresh();
  };

  const accept = async (p: Proposal) => {
    await api("/accept", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ proposal: p }) });
    await refresh();
  };
  const reject = async (p: Proposal) => {
    await api("/reject", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ proposal: p }) });
    setProposals((prev) => prev.filter((x) => !(x.key === p.key && x.locale === p.locale && x.action === p.action)));
  };

  const filtered = (ledger?.entries ?? []).filter((e) =>
    !filter || e.key.toLowerCase().includes(filter.toLowerCase()) || e.usages.some((u) => u.file.toLowerCase().includes(filter.toLowerCase()))
  );

  return (
    <div className="app">
      <header>
        <h1>LocaleLedger</h1>
        <nav>
          {(["ledger", "diff", "propose"] as const).map((t) => (
            <button key={t} className={tab === t ? "active" : ""} onClick={() => setTab(t)}>{t}</button>
          ))}
        </nav>
        <button onClick={refresh}>Refresh</button>
      </header>
      {error && <div className="error">{error}</div>}
      {status && <div className="status">{status}</div>}

      {tab === "ledger" && ledger && (
        <section>
          <div className="toolbar">
            <input placeholder="Filter keys or files…" value={filter} onChange={(e) => setFilter(e.target.value)} />
            <span className="muted">{ledger.entries.length} keys · {ledger.locales.join(", ")}</span>
          </div>
          <table>
            <thead>
              <tr><th>Key</th>{ledger.locales.map((l) => <th key={l}>{l}</th>)}<th>Usages</th><th>Status</th><th></th></tr>
            </thead>
            <tbody>
              {filtered.map((e) => (
                <tr key={e.key}>
                  <td className="key">{e.key}</td>
                  {ledger.locales.map((l) => (
                    <td key={l}>
                      <EditableCell value={e.values[l]} onSave={(v) => edit(e.key, l, v)} />
                    </td>
                  ))}
                  <td className="usages">
                    {e.usages.length === 0 ? <span className="muted">—</span> : e.usages.map((u, i) => (
                      <div key={i} title={u.language}>{u.file}:{u.line}</div>
                    ))}
                  </td>
                  <td>
                    {e.unused && <span className="badge unused">unused</span>}
                    {e.stale && !e.unused && <span className="badge stale">stale</span>}
                    {e.missingLocales.length > 0 && <span className="badge missing">missing: {e.missingLocales.join(",")}</span>}
                    {!e.stale && e.missingLocales.length === 0 && <span className="badge ok">ok</span>}
                  </td>
                  <td className="actions">
                    <button title="Copy key" onClick={() => copy(e.key, "key")}>key</button>
                    <button title="Copy JSON" onClick={() => copy(e.key, "json")}>json</button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      )}

      {tab === "diff" && ledger && (
        <section>
          <div className="toolbar">
            <select value={diffA} onChange={(e) => setDiffA(e.target.value)}>{ledger.locales.map((l) => <option key={l}>{l}</option>)}</select>
            <span>vs</span>
            <select value={diffB} onChange={(e) => setDiffB(e.target.value)}>{ledger.locales.map((l) => <option key={l}>{l}</option>)}</select>
          </div>
          {diff && (
            <>
              <div className="summary">
                {Object.entries(diff.summary).map(([k, v]) => <span key={k} className="chip">{k}: {v}</span>)}
              </div>
              <table>
                <thead><tr><th>Key</th><th>{diffA}</th><th>{diffB}</th><th>Status</th></tr></thead>
                <tbody>
                  {diff.entries.map((d) => (
                    <tr key={d.key}>
                      <td className="key">{d.key}</td>
                      <td>{d.a ?? <em className="muted">missing</em>}{d.untranslatedA && <span className="badge untranslated">untranslated</span>}</td>
                      <td>{d.b ?? <em className="muted">missing</em>}{d.untranslatedB && <span className="badge untranslated">untranslated</span>}</td>
                      <td><span className={`badge ${d.status}`}>{d.status}</span></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </>
          )}
        </section>
      )}

      {tab === "propose" && (
        <section>
          <div className="toolbar"><span className="muted">{proposals.length} proposed edits</span></div>
          <ul className="proposals">
            {proposals.map((p, i) => (
              <li key={i}>
                <div className="p-head">
                  <code>{p.key}</code>
                  {p.locale && <span className="badge">{p.locale}</span>}
                  <span className="badge">{p.action}</span>
                  <span className="badge source-{p.source}">{p.source}</span>
                </div>
                {p.action === "set" && <div className="p-value">{p.value}</div>}
                <div className="muted">{p.reason}</div>
                <div className="actions">
                  <button onClick={() => accept(p)}>Accept</button>
                  <button onClick={() => reject(p)}>Reject</button>
                </div>
              </li>
            ))}
            {proposals.length === 0 && <li className="muted">No proposals — everything is up to date.</li>}
          </ul>
        </section>
      )}
    </div>
  );
}

function EditableCell({ value, onSave }: { value: string | undefined; onSave: (v: string) => Promise<void> }) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(value ?? "");
  useEffect(() => { setDraft(value ?? ""); }, [value]);
  if (!editing) {
    return <button className="cell" onClick={() => setEditing(true)}>{value || <em className="muted">(empty)</em>}</button>;
  }
  return (
    <input
      className="cell-input"
      value={draft}
      autoFocus
      onChange={(e) => setDraft(e.target.value)}
      onBlur={async () => { setEditing(false); if (draft !== (value ?? "")) await onSave(draft); }}
      onKeyDown={async (e) => {
        if (e.key === "Enter") { setEditing(false); if (draft !== (value ?? "")) await onSave(draft); }
        if (e.key === "Escape") { setDraft(value ?? ""); setEditing(false); }
      }}
    />
  );
}

createRoot(document.getElementById("root")!).render(<App />);
