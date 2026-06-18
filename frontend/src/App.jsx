import React, { useEffect, useState } from "react";

// Backend URL is configurable for local dev vs. deployed (Render) frontends.
const API_URL = import.meta.env.VITE_API_URL || "http://localhost:8000";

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

export default function App() {
  const [data, setData] = useState(null);
  const [results, setResults] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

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
    loadData();
  }, []);

  async function runAgents() {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`${API_URL}/run`, { method: "POST" });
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

  return (
    <div className="min-h-screen bg-slate-900 text-slate-200">
      <div className="mx-auto max-w-6xl px-6 py-8">
        {/* Header */}
        <header className="mb-8 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h1 className="text-2xl font-bold text-white">AMnova Commerce OS</h1>
            <p className="text-sm text-slate-400">
              Multi-agent e-commerce operations · Orchestrator → Triage → Inventory → Support
            </p>
            {results?.llm && (
              <p className="mt-1 text-xs text-slate-500">LLM engine: {results.llm}</p>
            )}
          </div>
          <button
            onClick={runAgents}
            disabled={loading}
            className="rounded-xl bg-indigo-500 px-6 py-3 text-sm font-semibold text-white shadow-lg transition hover:bg-indigo-400 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {loading ? "Running agents…" : "▶ Run Agents"}
          </button>
        </header>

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
            <h2 className="text-lg font-semibold text-white">Agent activity</h2>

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
