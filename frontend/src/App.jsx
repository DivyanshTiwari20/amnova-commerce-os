import { useEffect, useState } from "react";
import Sidebar from "@/components/Sidebar";
import Dashboard from "@/pages/Dashboard";
import Settings from "@/pages/Settings";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Play, Loader2, AlertTriangle } from "lucide-react";

const API_URL = import.meta.env.VITE_API_URL || "http://localhost:8000";
const KEY_STORE = "amnova_gemini_key";

const PAGE_META = {
  dashboard: { title: "Operations dashboard", subtitle: "AI agents that screen, stock-check, and reply." },
  settings: { title: "Settings", subtitle: "Connect your Gemini API key." },
};

export default function App() {
  const [page, setPage] = useState("dashboard");
  const [data, setData] = useState(null);
  const [results, setResults] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [apiKey, setApiKey] = useState("");

  async function loadData() {
    try {
      const res = await fetch(`${API_URL}/data`);
      if (!res.ok) throw new Error(`GET /data -> ${res.status}`);
      setData(await res.json());
      setError(null);
    } catch (e) {
      setError(`Could not reach the backend at ${API_URL}. Is it running? (${e.message})`);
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
    setPage("dashboard");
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
      setError(`The agent run failed. (${e.message})`);
    } finally {
      setLoading(false);
    }
  }

  const meta = PAGE_META[page];
  const usingLive = results?.engine === "gemini";

  return (
    <div className="flex min-h-screen bg-muted/40 text-foreground">
      <Sidebar current={page} onNavigate={setPage} keySet={!!apiKey} />

      <div className="flex min-w-0 flex-1 flex-col">
        {/* Top bar */}
        <header className="sticky top-0 z-10 flex h-16 items-center justify-between border-b bg-white/80 px-8 backdrop-blur">
          <div>
            <h1 className="text-lg font-semibold leading-tight">{meta.title}</h1>
            <p className="text-xs text-muted-foreground">{meta.subtitle}</p>
          </div>
          <div className="flex items-center gap-3">
            {results && (
              <Badge variant={usingLive ? "success" : "secondary"}>
                {usingLive ? "Live · Gemini" : "Demo mode"}
              </Badge>
            )}
            <Button
              onClick={runAgents}
              disabled={loading || !data}
              className="bg-amber-400 font-semibold text-slate-900 shadow-sm hover:bg-amber-500"
            >
              {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Play className="h-4 w-4" />}
              {loading ? "Running…" : "Run agents"}
            </Button>
          </div>
        </header>

        {/* Page content */}
        <main className="flex-1 p-8">
          {error && (
            <div className="mb-6 flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {!usingLive && results?.engine_error && page === "dashboard" && (
            <div className="mb-6 rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">
              <span className="font-medium">Demo mode: </span>
              the Gemini call didn't succeed, so built-in rules were used.{" "}
              {results.engine_error.split("\n")[0]}{" "}
              <button onClick={() => setPage("settings")} className="font-medium underline">
                Update your key
              </button>
            </div>
          )}

          {page === "dashboard" && (
            <Dashboard data={data} results={results} loading={loading} onRun={runAgents} />
          )}
          {page === "settings" && <Settings apiKey={apiKey} onSave={saveKey} apiUrl={API_URL} />}
        </main>
      </div>
    </div>
  );
}
