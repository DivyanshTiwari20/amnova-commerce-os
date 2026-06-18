"""
AMnova Commerce OS — multi-agent operations pipeline (LangGraph).

Topology:

    START -> orchestrator -> triage_agent -> inventory_agent -> support_agent -> END

A single shared state object (`OpsState`) is threaded through every node, so
each agent can read what the previous agents decided. SupportAgent, for
example, sees both the TriageAgent decision AND the InventoryAgent stock
result for an order, which is how it knows *why* an order was held.

Each agent uses Gemini to reason (see llm.reason_json) and always emits a
structured decision plus a short reasoning string. A deterministic fallback
keeps the pipeline runnable without an API key.
"""

import json
from typing import Any, Dict, List, TypedDict

from langgraph.graph import END, START, StateGraph

from llm import reason_json


# --------------------------------------------------------------------------- #
# Shared state
# --------------------------------------------------------------------------- #
class OpsState(TypedDict, total=False):
    store_data: Dict[str, Any]          # raw store data (orders + inventory)
    api_key: str                        # optional request-supplied Gemini key
    triage: List[Dict[str, Any]]        # per-order risk decisions
    inventory: Dict[str, Any]           # stock checks + reorder notes
    support: List[Dict[str, Any]]       # drafted customer replies
    final: List[Dict[str, Any]]         # consolidated final statuses
    log: List[str]                      # human-readable orchestrator trail


def _order_brief(order: Dict[str, Any]) -> str:
    """Compact one-order summary used inside prompts."""
    bill = order["billing_address"]
    ship = order["shipping_address"]
    items = ", ".join(f'{li["quantity"]}x {li["sku"]}' for li in order["line_items"])
    return (
        f'Order {order["order_number"]} | total ${order["total_price"]} '
        f'{order["currency"]} | financial={order["financial_status"]} '
        f'fulfillment={order["fulfillment_status"]} | '
        f'customer={order["customer"]["first_name"]} {order["customer"]["last_name"]} '
        f'(prior orders={order["customer"].get("orders_count", 0)}, email={order["customer"]["email"]}) | '
        f'bill_to={bill["city"]},{bill["country"]} ship_to={ship["city"]},{ship["country"]} | '
        f"items=[{items}]"
    )


# --------------------------------------------------------------------------- #
# Node 0 — Orchestrator
# --------------------------------------------------------------------------- #
def orchestrator(state: OpsState) -> OpsState:
    """Initialise shared state and announce the run plan."""
    data = state["store_data"]
    log = [
        "ORCHESTRATOR: starting AMnova Commerce OS pipeline",
        f"  loaded {len(data['orders'])} orders and {len(data['inventory'])} inventory SKUs",
        "  plan: TriageAgent -> InventoryAgent -> SupportAgent (shared memory)",
    ]
    return {"log": log, "triage": [], "inventory": {}, "support": [], "final": []}


# --------------------------------------------------------------------------- #
# Node 1 — TriageAgent (risk scoring)
# --------------------------------------------------------------------------- #
def _triage_fallback(order: Dict[str, Any]) -> Dict[str, Any]:
    bill = order["billing_address"]
    ship = order["shipping_address"]
    total = float(order["total_price"])
    score = 0
    signals = []

    if bill.get("country") != ship.get("country"):
        score += 50
        signals.append("billing/shipping country mismatch")
    if bill.get("name") != ship.get("name"):
        score += 15
        signals.append("billing/shipping name mismatch")
    if total >= 1000:
        score += 25
        signals.append(f"high order value (${total:.0f})")
    if order["customer"].get("orders_count", 0) == 0:
        score += 15
        signals.append("first-time customer")
    if "mailinator" in order["customer"]["email"]:
        score += 20
        signals.append("disposable email domain")

    score = min(score, 100)
    if score >= 60:
        decision = "hold"
    elif score >= 30:
        decision = "review"
    else:
        decision = "fulfill"

    reason = (
        f"Risk {score}/100; " + ("; ".join(signals) if signals else "no notable risk signals")
    )
    return {"decision": decision, "risk_score": score, "reason": reason}


def triage_agent(state: OpsState) -> OpsState:
    orders = state["store_data"]["orders"]
    api_key = state.get("api_key")
    results: List[Dict[str, Any]] = []

    for order in orders:
        fallback = _triage_fallback(order)
        prompt = (
            "You are TriageAgent, a fraud and order-risk analyst for an e-commerce store.\n"
            "Assess the order below and decide one action: 'fulfill', 'review', or 'hold'.\n"
            "Consider address mismatches, order value, new vs returning customers, and email quality.\n\n"
            f"ORDER:\n{_order_brief(order)}\n\n"
            "Reply with JSON only: "
            '{"decision":"fulfill|review|hold","risk_score":0-100,"reason":"one short sentence"}'
        )
        out = reason_json(prompt, fallback, api_key)
        results.append(
            {
                "order_number": order["order_number"],
                "decision": str(out.get("decision", fallback["decision"])).lower(),
                "risk_score": out.get("risk_score", fallback["risk_score"]),
                "reason": out.get("reason", fallback["reason"]),
                "engine": out.get("engine", "fallback"),
                "engine_error": out.get("engine_error"),
            }
        )

    log = state["log"] + [
        f"TRIAGE: scored {len(results)} orders "
        f"({sum(r['decision'] == 'hold' for r in results)} hold, "
        f"{sum(r['decision'] == 'review' for r in results)} review, "
        f"{sum(r['decision'] == 'fulfill' for r in results)} fulfill)"
    ]
    return {"triage": results, "log": log}


# --------------------------------------------------------------------------- #
# Node 2 — InventoryAgent (stock checks + reorder notes)
# --------------------------------------------------------------------------- #
def inventory_agent(state: OpsState) -> OpsState:
    data = state["store_data"]
    api_key = state.get("api_key")
    stock = {item["sku"]: dict(item) for item in data["inventory"]}
    triage_by_order = {t["order_number"]: t for t in state["triage"]}

    # Only orders NOT held by triage consume / reserve stock.
    approved = [o for o in data["orders"] if triage_by_order[o["order_number"]]["decision"] != "hold"]

    # Tally demand from approved orders against on-hand stock.
    demand: Dict[str, int] = {}
    per_order: List[Dict[str, Any]] = []
    for order in approved:
        shortfalls = []
        for li in order["line_items"]:
            demand[li["sku"]] = demand.get(li["sku"], 0) + li["quantity"]
            on_hand = stock.get(li["sku"], {}).get("stock", 0)
            if li["quantity"] > on_hand:
                shortfalls.append(f'{li["sku"]} (need {li["quantity"]}, have {on_hand})')
        per_order.append(
            {
                "order_number": order["order_number"],
                "fulfillable": len(shortfalls) == 0,
                "shortfalls": shortfalls,
            }
        )

    # Flag low / at-risk SKUs and draft a reorder note for each.
    flags: List[Dict[str, Any]] = []
    for sku, item in stock.items():
        projected = item["stock"] - demand.get(sku, 0)
        if item["stock"] <= item["reorder_threshold"] or projected <= item["reorder_threshold"]:
            fallback = {
                "note": (
                    f'Reorder {item["reorder_qty"]} units of {sku} ({item["title"]}). '
                    f'On hand {item["stock"]}, projected {projected} after current demand, '
                    f'threshold {item["reorder_threshold"]}.'
                )
            }
            prompt = (
                "You are InventoryAgent for an e-commerce store. Write a one-sentence reorder note "
                "for a purchasing manager about the SKU below.\n\n"
                f'SKU={sku} title="{item["title"]}" on_hand={item["stock"]} '
                f'demand_from_open_orders={demand.get(sku, 0)} projected={projected} '
                f'reorder_threshold={item["reorder_threshold"]} suggested_reorder_qty={item["reorder_qty"]}\n\n'
                'Reply with JSON only: {"note":"one short sentence"}'
            )
            out = reason_json(prompt, fallback, api_key)
            flags.append(
                {
                    "sku": sku,
                    "title": item["title"],
                    "on_hand": item["stock"],
                    "projected": projected,
                    "reorder_qty": item["reorder_qty"],
                    "reorder_note": out.get("note", fallback["note"]),
                    "engine": out.get("engine", "fallback"),
                    "engine_error": out.get("engine_error"),
                }
            )

    inventory_result = {
        "per_order": per_order,
        "low_stock_flags": flags,
        "skipped_held_orders": [
            o["order_number"]
            for o in data["orders"]
            if triage_by_order[o["order_number"]]["decision"] == "hold"
        ],
    }
    log = state["log"] + [
        f"INVENTORY: checked {len(approved)} approved orders, "
        f"flagged {len(flags)} low-stock SKU(s), "
        f"{sum(not p['fulfillable'] for p in per_order)} order(s) with shortfalls"
    ]
    return {"inventory": inventory_result, "log": log}


# --------------------------------------------------------------------------- #
# Node 3 — SupportAgent (customer replies, aware of upstream decisions)
# --------------------------------------------------------------------------- #
def support_agent(state: OpsState) -> OpsState:
    api_key = state.get("api_key")
    triage_by_order = {t["order_number"]: t for t in state["triage"]}
    inv_by_order = {p["order_number"]: p for p in state["inventory"]["per_order"]}
    orders = state["store_data"]["orders"]
    results: List[Dict[str, Any]] = []

    for order in orders:
        on = order["order_number"]
        t = triage_by_order[on]
        inv = inv_by_order.get(on)  # None if order was held (not stock-checked)

        if inv is None:
            inv_summary = "order held by triage; not yet stock-checked"
        elif inv["fulfillable"]:
            inv_summary = "all items in stock, ready to ship"
        else:
            inv_summary = "stock shortfall: " + "; ".join(inv["shortfalls"])

        delayed = order["fulfillment_status"] == "delayed"

        fallback_reply = {
            "fulfill": f'Hi {order["customer"]["first_name"]}, good news — your order {on} is confirmed and shipping now. Thanks for shopping with us!',
            "review": f'Hi {order["customer"]["first_name"]}, your order {on} is being verified by our team and will ship shortly. Thanks for your patience.',
            "hold": f'Hi {order["customer"]["first_name"]}, we\'ve paused order {on} for a quick security check and may reach out to confirm a few details. Thank you for understanding.',
        }[t["decision"]]
        if delayed:
            fallback_reply = (
                f'Hi {order["customer"]["first_name"]}, apologies for the delay on order {on}. '
                "It is now prioritised and we'll share tracking as soon as it ships."
            )

        fallback = {
            "reply": fallback_reply,
            "reasoning": f'Triage={t["decision"]} ({t["reason"]}); inventory={inv_summary}'
            + ("; order already delayed" if delayed else ""),
        }
        prompt = (
            "You are SupportAgent for an e-commerce store. Draft a short, friendly customer reply "
            "(2-3 sentences) for the order below, consistent with the triage decision and stock status. "
            "If held, be reassuring but mention a verification step. If delayed, apologise. "
            "Do NOT invent tracking numbers or dates.\n\n"
            f"Order: {on}, customer first name: {order['customer']['first_name']}\n"
            f"Triage decision: {t['decision']} — {t['reason']}\n"
            f"Inventory status: {inv_summary}\n"
            f"Already delayed: {delayed}\n\n"
            'Reply with JSON only: {"reply":"customer-facing message","reasoning":"why this reply, citing triage + inventory"}'
        )
        out = reason_json(prompt, fallback, api_key)
        results.append(
            {
                "order_number": on,
                "reply": out.get("reply", fallback["reply"]),
                "reasoning": out.get("reasoning", fallback["reasoning"]),
                "engine": out.get("engine", "fallback"),
                "engine_error": out.get("engine_error"),
            }
        )

    # Consolidate a final per-order status for downstream consumers / UI.
    final: List[Dict[str, Any]] = []
    for order in orders:
        on = order["order_number"]
        t = triage_by_order[on]
        inv = inv_by_order.get(on)
        final.append(
            {
                "order_number": on,
                "status": t["decision"],
                "risk_score": t["risk_score"],
                "fulfillable": (inv["fulfillable"] if inv else None),
                "triage_reason": t["reason"],
            }
        )

    log = state["log"] + [
        f"SUPPORT: drafted {len(results)} customer replies",
        "ORCHESTRATOR: pipeline complete",
    ]
    return {"support": results, "final": final, "log": log}


# --------------------------------------------------------------------------- #
# Graph assembly
# --------------------------------------------------------------------------- #
def build_graph():
    graph = StateGraph(OpsState)
    graph.add_node("orchestrator", orchestrator)
    graph.add_node("triage_agent", triage_agent)
    graph.add_node("inventory_agent", inventory_agent)
    graph.add_node("support_agent", support_agent)

    graph.add_edge(START, "orchestrator")
    graph.add_edge("orchestrator", "triage_agent")
    graph.add_edge("triage_agent", "inventory_agent")
    graph.add_edge("inventory_agent", "support_agent")
    graph.add_edge("support_agent", END)
    return graph.compile()


def run_pipeline(store_data: Dict[str, Any], api_key: str | None = None) -> OpsState:
    """Execute the full multi-agent pipeline on a store-data dict.

    `api_key` (optional) is a request-supplied Gemini key from the Settings page;
    when omitted the server key / backend/.env is used.
    """
    app = build_graph()
    return app.invoke({"store_data": store_data, "api_key": api_key})


def load_store_data(path: str) -> Dict[str, Any]:
    with open(path, "r", encoding="utf-8") as f:
        return json.load(f)
