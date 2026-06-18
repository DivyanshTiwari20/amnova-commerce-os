import { useEffect, useState } from "react";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { KeyRound, CheckCircle2, XCircle, Loader2, ExternalLink } from "lucide-react";

export default function Settings({ apiKey, onSave, apiUrl }) {
  const [draft, setDraft] = useState(apiKey || "");
  const [testing, setTesting] = useState(false);
  const [result, setResult] = useState(null);

  useEffect(() => setDraft(apiKey || ""), [apiKey]);

  async function testKey() {
    setTesting(true);
    setResult(null);
    try {
      const res = await fetch(`${apiUrl}/test-key`, {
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
    <div className="max-w-2xl space-y-6">
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <KeyRound className="h-4 w-4 text-primary" /> Gemini API key
          </CardTitle>
          <CardDescription>
            Connect a Google Gemini API key to power the agents with live AI reasoning. Without a
            key, the app runs in demo mode using built-in rules.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex items-center gap-2">
            <span className="text-sm text-muted-foreground">Status:</span>
            {apiKey ? (
              <Badge variant="success" className="gap-1">
                <CheckCircle2 className="h-3 w-3" /> Key saved in this browser
              </Badge>
            ) : (
              <Badge variant="secondary">Not set — demo mode</Badge>
            )}
          </div>

          <div className="space-y-1.5">
            <label className="text-sm font-medium">API key</label>
            <Input
              type="password"
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              placeholder="Paste your Gemini API key"
            />
            <p className="text-xs text-muted-foreground">
              Stored only in your browser (localStorage) and sent to the backend with each run. It
              is never committed to the project.
            </p>
          </div>

          {result && (
            <div
              className={`flex items-start gap-2 rounded-lg border p-3 text-sm ${
                result.ok
                  ? "border-green-200 bg-green-50 text-green-800"
                  : "border-red-200 bg-red-50 text-red-800"
              }`}
            >
              {result.ok ? (
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
              ) : (
                <XCircle className="mt-0.5 h-4 w-4 shrink-0" />
              )}
              <span className="break-words">{result.message}</span>
            </div>
          )}

          <div className="flex flex-wrap gap-2">
            <Button variant="outline" onClick={testKey} disabled={testing || !draft.trim()}>
              {testing ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
              {testing ? "Testing…" : "Test key"}
            </Button>
            <Button onClick={() => onSave(draft.trim())} disabled={!draft.trim()}>
              Save key
            </Button>
            {apiKey && (
              <Button
                variant="ghost"
                className="text-red-600 hover:text-red-700"
                onClick={() => {
                  setDraft("");
                  setResult(null);
                  onSave("");
                }}
              >
                Remove key
              </Button>
            )}
          </div>

          <a
            href="https://aistudio.google.com/app/apikey"
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1 text-sm text-primary hover:underline"
          >
            Get a free Gemini API key <ExternalLink className="h-3.5 w-3.5" />
          </a>
        </CardContent>
      </Card>
    </div>
  );
}
