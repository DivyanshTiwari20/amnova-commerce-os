import { Fragment, useState } from "react";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import {
  ShieldCheck,
  Package,
  MessageSquare,
  Inbox,
  Activity,
  CheckCircle2,
  Sparkles,
  ChevronDown,
  ChevronRight,
  Zap,
} from "lucide-react";

/* ---------- tiny visual helpers (no chart lib) ---------- */

function toneFor(score) {
  // higher = safer/better
  if (score >= 80) return { ring: "#10b981", text: "text-emerald-600" };
  if (score >= 50) return { ring: "#f59e0b", text: "text-amber-600" };
  return { ring: "#ef4444", text: "text-red-600" };
}

function ScoreGauge({ value, size = 40 }) {
  if (value == null) return <span className="text-muted-foreground">—</span>;
  const r = (size - 6) / 2;
  const c = 2 * Math.PI * r;
  const pct = Math.max(0, Math.min(100, value));
  const { ring, text } = toneFor(value);
  return (
    <div className="relative" style={{ width: size, height: size }}>
      <svg width={size} height={size} className="-rotate-90">
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="#e5e7eb" strokeWidth="4" />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke={ring}
          strokeWidth="4"
          strokeLinecap="round"
          strokeDasharray={c}
          strokeDashoffset={c - (pct / 100) * c}
        />
      </svg>
      <span className={`absolute inset-0 flex items-center justify-center text-xs font-semibold ${text}`}>
        {Math.round(value)}
      </span>
    </div>
  );
}

function Sparkbars({ seed = 4, className = "bg-primary/30" }) {
  const bars = Array.from({ length: 10 }, (_, i) => 25 + (Math.sin(seed * (i + 1.3)) * 0.5 + 0.5) * 70);
  return (
    <div className="flex h-10 items-end gap-0.5">
      {bars.map((h, i) => (
        <span key={i} className={`w-1.5 rounded-sm ${className}`} style={{ height: `${h}%` }} />
      ))}
    </div>
  );
}

function StatCard({ label, value, sub, Icon, sparkClass, seed }) {
  return (
    <Card>
      <CardContent className="p-5">
        <div className="flex items-center justify-between">
          <span className="text-sm text-muted-foreground">{label}</span>
          <Icon className="h-4 w-4 text-muted-foreground" />
        </div>
        <div className="mt-2 flex items-end justify-between">
          <div>
            <p className="text-3xl font-semibold tracking-tight">{value}</p>
            {sub && <p className="mt-0.5 text-xs text-muted-foreground">{sub}</p>}
          </div>
          <Sparkbars seed={seed} className={sparkClass} />
        </div>
      </CardContent>
    </Card>
  );
}

function MeterBar({ value, tone }) {
  const colors = { risk: "bg-red-500", ok: "bg-emerald-500", warn: "bg-amber-500" };
  return (
    <div className="flex items-center gap-2">
      <div className="h-1.5 w-20 overflow-hidden rounded-full bg-muted">
        <div className={`h-full rounded-full ${colors[tone]}`} style={{ width: `${Math.min(100, value)}%` }} />
      </div>
      <span className="w-7 text-xs text-muted-foreground">{Math.round(value)}</span>
    </div>
  );
}

/* ---------- page ---------- */

export default function Dashboard({ data, results, loading, onRun }) {
  const [open, setOpen] = useState({});
  const orders = data?.orders || [];
  const inventory = data?.inventory || [];
  const lowStockFromData = inventory.filter((i) => i.stock <= i.reorder_threshold).length;

  const triageByOrder = {};
  (results?.triage || []).forEach((t) => (triageByOrder[t.order_number] = t));
  const invByOrder = {};
  (results?.inventory?.per_order || []).forEach((p) => (invByOrder[p.order_number] = p));
  const replyByOrder = {};
  (results?.support || []).forEach((s) => (replyByOrder[s.order_number] = s));

  const counts = { fulfill: 0, review: 0, hold: 0 };
  (results?.triage || []).forEach((t) => (counts[t.decision] = (counts[t.decision] || 0) + 1));
  const avgScore = results
    ? Math.round(results.triage.reduce((a, t) => a + (100 - t.risk_score), 0) / (results.triage.length || 1))
    : null;
  const activeIssues = results
    ? counts.hold + counts.review + results.inventory.low_stock_flags.length
    : null;

  function issuePills(o) {
    const on = o.order_number;
    const t = triageByOrder[on];
    if (!t) return <span className="text-muted-foreground">—</span>;
    const pills = [];
    if (t.decision === "hold") pills.push(["destructive", "On hold"]);
    else if (t.decision === "review") pills.push(["warning", "Needs review"]);
    else pills.push(["success", "Cleared"]);
    if (o.fulfillment_status === "delayed") pills.push(["warning", "Delayed"]);
    const inv = invByOrder[on];
    if (inv && !inv.fulfillable) pills.push(["destructive", "Stock short"]);
    return (
      <div className="flex flex-wrap gap-1.5">
        {pills.map(([v, label]) => (
          <Badge key={label} variant={v}>
            {label}
          </Badge>
        ))}
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* KPI cards */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard label="Orders monitored" value={orders.length} sub="this session" Icon={Inbox} seed={3} sparkClass="bg-primary/30" />
        <StatCard label="Avg. safety score" value={avgScore ?? "—"} sub={results ? "higher is safer" : "run agents to see"} Icon={ShieldCheck} seed={7} sparkClass="bg-emerald-400/40" />
        <StatCard label="Active issues" value={activeIssues ?? "—"} sub={results ? "holds, reviews, low stock" : "run agents to see"} Icon={Activity} seed={5} sparkClass="bg-amber-400/40" />
        <StatCard label="Ready to fulfill" value={results ? counts.fulfill : "—"} sub="cleared orders" Icon={CheckCircle2} seed={9} sparkClass="bg-primary/30" />
      </div>

      {/* Action bar (reference-style) */}
      <Card className="border-primary/15 bg-primary/[0.03]">
        <CardContent className="flex flex-col gap-4 p-5 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
              <Sparkles className="h-5 w-5" />
            </div>
            <div>
              <p className="font-semibold">Run the AI ops pipeline</p>
              <p className="text-sm text-muted-foreground">
                Triage screens orders for fraud → Inventory checks stock → Support drafts replies.
              </p>
            </div>
          </div>
          <Button
            onClick={onRun}
            disabled={loading || !data}
            className="bg-amber-400 font-semibold text-slate-900 hover:bg-amber-500"
          >
            <Zap className="h-4 w-4" />
            {loading ? "Running…" : "Run agents"}
          </Button>
        </CardContent>
      </Card>

      {/* Orders table (reference-style: gauge + meter + issue pills) */}
      <Card>
        <CardContent className="p-0">
          <div className="flex items-center justify-between border-b px-5 py-4">
            <div>
              <h2 className="font-semibold">Monitored orders</h2>
              <p className="text-xs text-muted-foreground">
                {results ? "Risk-scored by the Triage agent. Click a row for the customer reply." : "Run the agents to score these orders."}
              </p>
            </div>
            {results && (
              <Badge variant={results.engine === "gemini" ? "success" : "secondary"}>
                {results.engine === "gemini" ? "Live · Gemini" : "Demo mode"}
              </Badge>
            )}
          </div>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="pl-5">Order</TableHead>
                <TableHead>Score</TableHead>
                <TableHead>Risk</TableHead>
                <TableHead>Total</TableHead>
                <TableHead>Issues</TableHead>
                <TableHead className="pr-5 text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {orders.map((o) => {
                const on = o.order_number;
                const t = triageByOrder[on];
                const safety = t ? 100 - t.risk_score : null;
                const isOpen = open[on];
                const reply = replyByOrder[on];
                return (
                  <Fragment key={on}>
                    <TableRow className="cursor-pointer" onClick={() => setOpen((s) => ({ ...s, [on]: !s[on] }))}>
                      <TableCell className="pl-5">
                        <div className="flex items-center gap-3">
                          <div className="flex h-9 w-9 items-center justify-center rounded-full bg-muted text-sm font-semibold text-muted-foreground">
                            {o.customer.first_name[0]}
                          </div>
                          <div>
                            <p className="font-medium leading-tight">{on}</p>
                            <p className="text-xs text-muted-foreground">
                              {o.customer.first_name} {o.customer.last_name}
                            </p>
                          </div>
                        </div>
                      </TableCell>
                      <TableCell><ScoreGauge value={safety} /></TableCell>
                      <TableCell>
                        {t ? <MeterBar value={t.risk_score} tone={t.risk_score >= 60 ? "risk" : t.risk_score >= 30 ? "warn" : "ok"} /> : <span className="text-muted-foreground">—</span>}
                      </TableCell>
                      <TableCell className="font-medium">${o.total_price}</TableCell>
                      <TableCell>{issuePills(o)}</TableCell>
                      <TableCell className="pr-5 text-right">
                        <Button variant="outline" size="sm" disabled={!t} onClick={(e) => { e.stopPropagation(); setOpen((s) => ({ ...s, [on]: !s[on] })); }}>
                          {isOpen ? <ChevronDown className="h-4 w-4" /> : <ChevronRight className="h-4 w-4" />}
                          Details
                        </Button>
                      </TableCell>
                    </TableRow>
                    {isOpen && t && (
                      <TableRow className="bg-muted/30 hover:bg-muted/30">
                        <TableCell colSpan={6} className="px-5">
                          <div className="grid gap-4 py-2 md:grid-cols-2">
                            <div>
                              <p className="mb-1 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                                <ShieldCheck className="h-3.5 w-3.5" /> Triage reasoning
                              </p>
                              <p className="text-sm">{t.reason}</p>
                            </div>
                            <div>
                              <p className="mb-1 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                                <MessageSquare className="h-3.5 w-3.5" /> Draft customer reply
                              </p>
                              <p className="text-sm">{reply ? reply.reply : "—"}</p>
                            </div>
                          </div>
                        </TableCell>
                      </TableRow>
                    )}
                  </Fragment>
                );
              })}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      {/* Inventory reorder alerts */}
      {results && (
        <Card>
          <CardContent className="p-0">
            <div className="flex items-center gap-2 border-b px-5 py-4">
              <Package className="h-4 w-4 text-primary" />
              <h2 className="font-semibold">Inventory · reorder alerts</h2>
            </div>
            <div className="p-5">
              {results.inventory.low_stock_flags.length === 0 ? (
                <p className="text-sm text-muted-foreground">All stock levels are healthy.</p>
              ) : (
                <div className="grid gap-3 sm:grid-cols-2">
                  {results.inventory.low_stock_flags.map((f) => (
                    <div key={f.sku} className="rounded-lg border p-3">
                      <div className="flex items-center justify-between">
                        <span className="font-mono text-xs font-medium">{f.sku}</span>
                        <Badge variant={f.projected <= 0 ? "destructive" : "warning"}>{f.on_hand} in stock</Badge>
                      </div>
                      <p className="mt-1 text-xs text-muted-foreground">{f.reorder_note}</p>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
