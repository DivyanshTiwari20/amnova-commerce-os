import React, { useEffect, useState } from "react";

// Backend URL is configurable for local dev vs. deployed (Render) frontends.
const API_URL = import.meta.env.VITE_API_URL || "http://localhost:8000";
const KEY_STORE = "amnova_gemini_key"; // browser-stored Gemini key (Settings page)

const STATUS_STYLES = {
  fulfill: "bg-emerald-500/15 text-emerald-300 ring-emerald-500/30",
  review: "bg-amber-500/15 text-amber-300 ring-amber-500/30",
  hold: "bg-rose-500/15 text-rose-300 ring-rose-500/30",
};

function StatusBadge({ status }) {
  const cls = STATUS_STYLES[status] || "bg-slate-500/15 text-slate-300 ring-slate-500/30";
  return (
    <span className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-semibold uppercase tracking-wide ring-1 ring-inset ${cls}`}>
      {status}
    </span>
  );
}

function Card({ title, subtitle, accent, children }) {
  return (
    <div className="rounded-2xl border border-slate-700/60 bg-slate-800/40 p-5 shadow-lg">
      <div className="mb-4 flex items-center gap-3">
        <span className={`h-2.5 w-2.5 rounded-full ${accent}`} />
        <div>
          <h3 className="text-base font-semibold text-slate-100">{title}</h3>
          {subtitle && <p className="text-xs text-slate-400">{subtitle}</p>}
        </div>
      </div>
      {children}
    </div>
  );
}

function SettingsModal({ open, onClose, savedKey, onSave }) {
  const [draft, setDraft] = useState(savedKey || "");
  const [testing, setTesting] = useState(false);
  const [result, setResult] = useState(null);

  useEffect(() => {
    setDraft(savedKey || "");
    setResult(null);
  }, [savedKey, open]);

  if (!open) return null;

  async function testKey() {
    setTesting(true);
    setResult(null);
    try {
      const res = await fetch(`${API_URL}/test-key`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ api_key: draft.trim() }),
      });
      setResult(await res.json());
    } catch (e) {
      setResult({ ok: false, message: `Could not reach backend: ${e.message}` });
    } finally {
      setTesting(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4" onClick={onClose}>
      <div
        className="w-full max-w-lg rounded-2xl border border-slate-700 bg-slate-800 p-6 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-lg font-semibold text-white">Settings · Gemini API key</h2>
          <button onClick={onClose} className="text-slate-400 hover:text-white">✕</button>
        </div>

        <p className="mb-4 text-sm text-slate-400">
          Paste your own Google Gemini API key to power the agents with live reasoning.
          The key is stored only in <span className="text-slate-200">your browser</span> (localStorage)
          and sent to the backend with each run. Leave it empty to use the deterministic fallback.
          Get a key at{" "}
          <a className="text-indigo-400 underline" href="https://aistudio.google.com/app/apikey" target="_blank" rel="noreferrer">
            aistudio.google.com/app/apikey
          </a>.
        </p>

        <label className="mb-1 block text-xs uppercase tracking-wide text-slate-500">API key</label>
        <input
          type="password"
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          placeholder="AIza... or your key"
          className="mb-3 w-full rounded-lg border border-slate-600 bg-slate-900 px-3 py-2 text-sm text-slate-100 outline-none focus:border-indigo-400"
        />

        {result && (
          <div
            className={`mb-3 rounded-lg px-3 py-2 text-sm ${
              result.ok ? "bg-emerald-500/10 text-emerald-300" : "bg-rose-500/10 text-rose-300"
            }`}
          >
            {result.message}
          </div>
        )}

        <div className="flex flex-wrap gap-2">
          <button
            onClick={testKey}
            disabled={testing || !draft.trim()}
            className="rounded-lg border border-slate-600 px-4 py-2 text-sm font-medium text-slate-200 hover:bg-slate-700 disabled:opacity-50"
          >
            {testing ? "Testing…" : "Test key"}
          </button>
          <button
            onClick={() => { onSave(draft.trim()); onClose(); }}
            className="rounded-lg bg-indigo-500 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-400"
          >
            Save
          </button>
          <button
            onClick={() => { setDraft(""); onSave(""); setResult(null); }}
            className="rounded-lg px-4 py-2 text-sm font-medium text-slate-400 hover:text-rose-300"
          >
            Clear key
          </button>
        </div>
      </div>
    </div>
  );
}

export default function App() {
  const [data, setData] = useState(null);
  const [results, setResults] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [apiKey, setApiKey] = useState("");
  const [showSettings, setShowSettings] = useState(false);

  async function loadData() {
    try {
      const res = await fetch(`${API_URL}/data`);
      if (!res.ok) throw new Error(`GET /data -> ${res.status}`);
      setData(await res.json());
    } catch (e) {
      setError(`Could not reach backend at ${API_URL}. ${e.message}`);
    }
  }

  useEffect(() => {
    setApiKey(localStorage.getItem(KEY_STORE) || "");
    loadData();
  }, []);

  function saveKey(k) {
    setApiKey(k);
    if (k) localStorage.setItem(KEY_STORE, k);
    else localStorage.removeItem(KEY_STORE);
  }

  async function runAgents() {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`${API_URL}/run`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ api_key: apiKey || null }),
      });
      if (!res.ok) throw new Error(`POST /run -> ${res.status}`);
      setResults(await res.json());
    } catch (e) {
      setError(`Agent run failed. ${e.message}`);
    } finally {
      setLoading(false);
    }
  }

  const triageByOrder = {};
  (results?.triage || []).forEach((t) => (triageByOrder[t.order_number] = t));

  const usingLive = results?.engine === "gemini";

  return (
    <div className="min-h-screen bg-slate-900 text-slate-200">
      <SettingsModal
        open={showSettings}
        onClose={() => setShowSettings(false)}
        savedKey={apiKey}
        onSave={saveKey}
      />

      <div className="mx-auto max-w-6xl px-6 py-8">
        {/* Header */}
        <header className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h1 className="text-2xl font-bold text-white">AMnova Commerce OS</h1>
            <p className="text-sm text-slate-400">
              Multi-agent e-commerce operations · Orchestrator → Triage → Inventory → Support
            </p>
            {results?.llm && <p className="mt-1 text-xs text-slate-500">LLM engine: {results.llm}</p>}
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={() => setShowSettings(true)}
              className="rounded-xl border border-slate-600 px-4 py-3 text-sm font-medium text-slate-200 hover:bg-slate-700"
            >
              ⚙ Settings
            </button>
            <button
              onClick={runAgents}
              disabled={loading}
              className="rounded-xl bg-indigo-500 px-6 py-3 text-sm font-semibold text-white shadow-lg transition hover:bg-indigo-400 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {loading ? "Running agents…" : "▶ Run Agents"}
            </button>
          </div>
        </header>

        {/* Key status banner */}
        <div
          className={`mb-6 flex items-center justify-between rounded-xl border px-4 py-2.5 text-sm ${
            apiKey
              ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-300"
              : "border-amber-500/30 bg-amber-500/10 text-amber-300"
          }`}
        >
          <span>
            {apiKey
              ? "Gemini API key set in this browser — agents will use live reasoning."
              : "No API key set — agents run on the deterministic fallback. Add a key in Settings for live Gemini."}
          </span>
          <button onClick={() => setShowSettings(true)} className="underline opacity-80 hover:opacity-100">
            {apiKey ? "Manage" : "Add key"}
          </button>
        </div>

        {error && (
          <div className="mb-6 rounded-xl border border-rose-500/40 bg-rose-500/10 px-4 py-3 text-sm text-rose-300">
            {error}
          </div>
        )}

        {/* Store data tables */}
        <div className="mb-8 grid grid-cols-1 gap-6 lg:grid-cols-2">
          <Card title="Orders" subtitle={`${data?.orders?.length || 0} orders`} accent="bg-indigo-400">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="text-xs uppercase text-slate-500">
                  <tr>
                    <th className="py-2 pr-3">Order</th>
                    <th className="py-2 pr-3">Customer</th>
                    <th className="py-2 pr-3">Total</th>
                    <th className="py-2 pr-3">Fulfillment</th>
                    <th className="py-2">Result</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-700/50">
                  {(data?.orders || []).map((o) => {
                    const t = triageByOrder[o.order_number];
                    return (
                      <tr key={o.id}>
                        <td className="py-2 pr-3 font-medium text-slate-100">{o.order_number}</td>
                        <td className="py-2 pr-3 text-slate-300">
                          {o.customer.first_name} {o.customer.last_name}
                        </td>
                        <td className="py-2 pr-3 text-slate-300">${o.total_price}</td>
                        <td className="py-2 pr-3">
                          <span className={o.fulfillment_status === "delayed" ? "text-amber-300" : "text-slate-400"}>
                            {o.fulfillment_status}
                          </span>
                        </td>
                        <td className="py-2">{t ? <StatusBadge status={t.decision} /> : <span className="text-slate-600">—</span>}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </Card>

          <Card title="Inventory" subtitle={`${data?.inventory?.length || 0} SKUs`} accent="bg-cyan-400">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="text-xs uppercase text-slate-500">
                  <tr>
                    <th className="py-2 pr-3">SKU</th>
                    <th className="py-2 pr-3">Title</th>
                    <th className="py-2 pr-3">Stock</th>
                    <th className="py-2">Threshold</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-700/50">
                  {(data?.inventory || []).map((it) => {
                    const low = it.stock <= it.reorder_threshold;
                    return (
                      <tr key={it.sku}>
                        <td className="py-2 pr-3 font-mono text-xs text-slate-300">{it.sku}</td>
                        <td className="py-2 pr-3 text-slate-300">{it.title}</td>
                        <td className={`py-2 pr-3 font-semibold ${low ? "text-rose-300" : "text-slate-200"}`}>
                          {it.stock}
                        </td>
                        <td className="py-2 text-slate-400">{it.reorder_threshold}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </Card>
        </div>

        {/* Agent activity */}
        {results && (
          <div className="space-y-6">
            <div className="flex items-center gap-3">
              <h2 className="text-lg font-semibold text-white">Agent activity</h2>
              <span
                className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                  usingLive ? "bg-emerald-500/15 text-emerald-300" : "bg-slate-500/20 text-slate-300"
                }`}
              >
                {usingLive ? "live · gemini" : "fallback"}
              </span>
            </div>

            {!usingLive && results.engine_error && (
              <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 px-4 py-3 text-xs text-amber-200">
                Gemini call did not succeed, so the deterministic fallback was used. Details:{" "}
                {results.engine_error.split("\n")[0]}
              </div>
            )}

            {/* TriageAgent */}
            <Card title="① TriageAgent" subtitle="Fraud & order-risk scoring" accent="bg-rose-400">
              <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                {results.triage.map((t) => (
                  <div key={t.order_number} className="rounded-xl bg-slate-900/50 p-3">
                    <div className="mb-1 flex items-center justify-between">
                      <span className="font-medium text-slate-100">{t.order_number}</span>
                      <div className="flex items-center gap-2">
                        <span className="text-xs text-slate-500">risk {t.risk_score}</span>
                        <StatusBadge status={t.decision} />
                      </div>
                    </div>
                    <p className="text-xs text-slate-400">{t.reason}</p>
                  </div>
                ))}
              </div>
            </Card>

            {/* InventoryAgent */}
            <Card title="② InventoryAgent" subtitle="Stock checks & reorder notes" accent="bg-cyan-400">
              <p className="mb-3 text-xs text-slate-400">
                Skipped (held by triage): {results.inventory.skipped_held_orders.join(", ") || "none"}
              </p>
              {results.inventory.low_stock_flags.length === 0 ? (
                <p className="text-sm text-slate-400">No low-stock SKUs.</p>
              ) : (
                <div className="space-y-2">
                  {results.inventory.low_stock_flags.map((f) => (
                    <div key={f.sku} className="rounded-xl bg-slate-900/50 p-3">
                      <div className="mb-1 flex items-center justify-between">
                        <span className="font-mono text-xs text-rose-300">{f.sku}</span>
                        <span className="text-xs text-slate-500">
                          on hand {f.on_hand} · projected {f.projected}
                        </span>
                      </div>
                      <p className="text-xs text-slate-400">{f.reorder_note}</p>
                    </div>
                  ))}
                </div>
              )}
            </Card>

            {/* SupportAgent */}
            <Card title="③ SupportAgent" subtitle="Customer replies (aware of triage + inventory)" accent="bg-emerald-400">
              <div className="space-y-3">
                {results.support.map((s) => (
                  <div key={s.order_number} className="rounded-xl bg-slate-900/50 p-3">
                    <div className="mb-1 font-medium text-slate-100">{s.order_number}</div>
                    <p className="text-sm text-slate-200">{s.reply}</p>
                    <p className="mt-1 text-xs italic text-slate-500">why: {s.reasoning}</p>
                  </div>
                ))}
              </div>
            </Card>

            {/* Final statuses */}
            <Card title="Final order statuses" subtitle="Consolidated decisions" accent="bg-indigo-400">
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
                {results.final.map((f) => (
                  <div key={f.order_number} className="rounded-xl bg-slate-900/50 p-3 text-center">
                    <div className="mb-2 font-medium text-slate-100">{f.order_number}</div>
                    <StatusBadge status={f.status} />
                    <div className="mt-2 text-xs text-slate-500">risk {f.risk_score}</div>
                  </div>
                ))}
              </div>
            </Card>
          </div>
        )}

        <footer className="mt-10 text-center text-xs text-slate-600">
          AMnova Commerce OS · FastAPI + LangGraph + Gemini · React + Tailwind
        </footer>
      </div>
    </div>
  );
}
