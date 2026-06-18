import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import DecisionBadge from "@/components/DecisionBadge";
import {
  ShieldCheck,
  Package,
  MessageSquare,
  Inbox,
  ShieldAlert,
  AlertCircle,
  PackageX,
  Sparkles,
  ArrowRight,
} from "lucide-react";

function Stat({ label, value, sub, Icon, tone = "default" }) {
  const toneCls = {
    default: "text-foreground",
    danger: "text-red-600",
    warning: "text-amber-600",
    success: "text-green-600",
  }[tone];
  return (
    <Card>
      <CardContent className="flex items-center justify-between p-5">
        <div>
          <p className="text-sm text-muted-foreground">{label}</p>
          <p className={`mt-1 text-3xl font-semibold ${toneCls}`}>{value}</p>
          {sub && <p className="mt-0.5 text-xs text-muted-foreground">{sub}</p>}
        </div>
        <div className="flex h-11 w-11 items-center justify-center rounded-lg bg-muted text-muted-foreground">
          <Icon className="h-5 w-5" />
        </div>
      </CardContent>
    </Card>
  );
}

const STEPS = [
  {
    Icon: ShieldCheck,
    title: "1 · Triage",
    body: "Screens every order for fraud risk and decides to fulfill, review, or hold it.",
  },
  {
    Icon: Package,
    title: "2 · Inventory",
    body: "Checks approved orders against stock and flags products to reorder.",
  },
  {
    Icon: MessageSquare,
    title: "3 · Support",
    body: "Drafts the customer reply, aware of why an order was held or delayed.",
  },
];

export default function Dashboard({ data, results, loading }) {
  const orders = data?.orders || [];
  const inventory = data?.inventory || [];
  const lowStockFromData = inventory.filter((i) => i.stock <= i.reorder_threshold).length;

  const counts = { fulfill: 0, review: 0, hold: 0 };
  (results?.triage || []).forEach((t) => (counts[t.decision] = (counts[t.decision] || 0) + 1));
  const reasonByOrder = {};
  (results?.triage || []).forEach((t) => (reasonByOrder[t.order_number] = t));
  const replyByOrder = {};
  (results?.support || []).forEach((s) => (replyByOrder[s.order_number] = s));

  return (
    <div className="space-y-6">
      {/* What it does */}
      <Card className="border-primary/20 bg-primary/[0.03]">
        <CardHeader className="pb-3">
          <CardTitle className="flex items-center gap-2 text-base">
            <Sparkles className="h-4 w-4 text-primary" />
            What this does
          </CardTitle>
          <CardDescription>
            Three AI agents process your orders as a team. Click <strong>Run agents</strong> to
            screen orders for fraud, check stock, and draft customer replies — automatically.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="grid gap-4 sm:grid-cols-3">
            {STEPS.map(({ Icon, title, body }, i) => (
              <div key={title} className="relative flex gap-3 rounded-lg border bg-white p-4">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
                  <Icon className="h-4 w-4" />
                </div>
                <div>
                  <p className="text-sm font-semibold">{title}</p>
                  <p className="mt-0.5 text-xs leading-relaxed text-muted-foreground">{body}</p>
                </div>
                {i < STEPS.length - 1 && (
                  <ArrowRight className="absolute -right-3 top-1/2 hidden h-4 w-4 -translate-y-1/2 text-muted-foreground/40 sm:block" />
                )}
              </div>
            ))}
          </div>
        </CardContent>
      </Card>

      {/* Stats */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Stat label="Total orders" value={orders.length} Icon={Inbox} />
        <Stat
          label="On hold"
          value={results ? counts.hold : "—"}
          sub={results ? "blocked for fraud check" : "run agents to see"}
          Icon={ShieldAlert}
          tone={results && counts.hold ? "danger" : "default"}
        />
        <Stat
          label="Needs review"
          value={results ? counts.review : "—"}
          sub={results ? "manual approval" : "run agents to see"}
          Icon={AlertCircle}
          tone={results && counts.review ? "warning" : "default"}
        />
        <Stat
          label="Low-stock SKUs"
          value={results ? results.inventory.low_stock_flags.length : lowStockFromData}
          sub="need reordering"
          Icon={PackageX}
          tone={lowStockFromData ? "warning" : "default"}
        />
      </div>

      {/* Empty / loading state */}
      {!results && (
        <Card>
          <CardContent className="flex flex-col items-center justify-center gap-3 py-16 text-center">
            <div className="flex h-12 w-12 items-center justify-center rounded-full bg-muted">
              <Sparkles className="h-6 w-6 text-muted-foreground" />
            </div>
            <div>
              <p className="font-medium">
                {loading ? "Agents are working…" : "No run yet"}
              </p>
              <p className="text-sm text-muted-foreground">
                {loading
                  ? "Screening orders, checking stock, and drafting replies."
                  : "Click “Run agents” in the top bar to process the orders below."}
              </p>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Order decisions */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-base">Orders</CardTitle>
          <CardDescription>
            {results
              ? "Triage decision and reason for each order."
              : "Live orders from the store. Decisions appear here after a run."}
          </CardDescription>
        </CardHeader>
        <CardContent className="pt-0">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Order</TableHead>
                <TableHead>Customer</TableHead>
                <TableHead>Total</TableHead>
                <TableHead>Fulfillment</TableHead>
                <TableHead>Decision</TableHead>
                <TableHead className="w-[38%]">Why</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {orders.map((o) => {
                const t = reasonByOrder[o.order_number];
                return (
                  <TableRow key={o.id}>
                    <TableCell className="font-medium">{o.order_number}</TableCell>
                    <TableCell>
                      {o.customer.first_name} {o.customer.last_name}
                    </TableCell>
                    <TableCell>${o.total_price}</TableCell>
                    <TableCell>
                      {o.fulfillment_status === "delayed" ? (
                        <Badge variant="warning">delayed</Badge>
                      ) : (
                        <span className="text-muted-foreground">{o.fulfillment_status}</span>
                      )}
                    </TableCell>
                    <TableCell>
                      {t ? <DecisionBadge decision={t.decision} /> : <span className="text-muted-foreground">—</span>}
                    </TableCell>
                    <TableCell className="text-xs text-muted-foreground">{t ? t.reason : "—"}</TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      {/* Inventory + Support, side by side after a run */}
      {results && (
        <div className="grid gap-6 lg:grid-cols-2">
          {/* Inventory */}
          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="flex items-center gap-2 text-base">
                <Package className="h-4 w-4 text-primary" /> Inventory agent
              </CardTitle>
              <CardDescription>Reorder alerts for low or at-risk stock.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-3 pt-0">
              {results.inventory.low_stock_flags.length === 0 ? (
                <p className="text-sm text-muted-foreground">All stock levels are healthy.</p>
              ) : (
                results.inventory.low_stock_flags.map((f) => (
                  <div key={f.sku} className="rounded-lg border p-3">
                    <div className="flex items-center justify-between">
                      <span className="font-mono text-xs font-medium">{f.sku}</span>
                      <Badge variant={f.projected <= 0 ? "destructive" : "warning"}>
                        {f.on_hand} in stock
                      </Badge>
                    </div>
                    <p className="mt-1 text-xs text-muted-foreground">{f.reorder_note}</p>
                  </div>
                ))
              )}
              {results.inventory.skipped_held_orders.length > 0 && (
                <p className="pt-1 text-xs text-muted-foreground">
                  Skipped (held by triage): {results.inventory.skipped_held_orders.join(", ")}
                </p>
              )}
            </CardContent>
          </Card>

          {/* Support */}
          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="flex items-center gap-2 text-base">
                <MessageSquare className="h-4 w-4 text-primary" /> Support agent
              </CardTitle>
              <CardDescription>Draft customer replies for each order.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-3 pt-0">
              <div className="max-h-[420px] space-y-3 overflow-y-auto pr-1">
                {results.support.map((s) => (
                  <div key={s.order_number} className="rounded-lg border p-3">
                    <div className="mb-1 flex items-center gap-2">
                      <span className="text-xs font-semibold">{s.order_number}</span>
                      {reasonByOrder[s.order_number] && (
                        <DecisionBadge decision={reasonByOrder[s.order_number].decision} />
                      )}
                    </div>
                    <p className="text-sm">{s.reply}</p>
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>
        </div>
      )}
    </div>
  );
}
