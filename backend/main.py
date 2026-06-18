"""
AMnova Commerce OS — CLI entry point (Layer 1).

Runs the LangGraph multi-agent pipeline on the mock store data and prints each
agent's decisions and reasoning.

    python backend/main.py

(Layer 2 adds a FastAPI app named `app` in this same module.)
"""

import os
import sys

# Windows consoles default to cp1252, which can't encode the status icons /
# box-drawing characters below. Force UTF-8 so the CLI report renders anywhere.
try:
    sys.stdout.reconfigure(encoding="utf-8")
except (AttributeError, ValueError):
    pass

# Make sibling modules importable whether launched as `python backend/main.py`
# or `uvicorn backend.main:app` (run from the project root).
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

from typing import Optional

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel

from agents import load_store_data, run_pipeline
from llm import MODEL_NAME, check_key, llm_status

DATA_PATH = os.path.join(os.path.dirname(__file__), "store_data.json")

_STATUS_ICON = {"fulfill": "🟢", "review": "🟡", "hold": "🔴"}


def _hr(char="─", n=70):
    return char * n


def print_report(state):
    print(_hr("="))
    print("  AMnova Commerce OS — Multi-Agent Run")
    print(f"  LLM engine: {llm_status()}")
    print(_hr("="))

    print("\nORCHESTRATOR LOG")
    print(_hr())
    for line in state["log"]:
        print(f"  {line}")

    print("\n[1] TriageAgent — risk scoring")
    print(_hr())
    for r in state["triage"]:
        icon = _STATUS_ICON.get(r["decision"], "•")
        print(f"  {icon} {r['order_number']:<7} {r['decision'].upper():<8} "
              f"risk={r['risk_score']:<3} [{r['engine']}]")
        print(f"      reason: {r['reason']}")

    print("\n[2] InventoryAgent — stock checks & reorder notes")
    print(_hr())
    inv = state["inventory"]
    print(f"  skipped (held by triage): {', '.join(inv['skipped_held_orders']) or 'none'}")
    short = [p for p in inv["per_order"] if not p["fulfillable"]]
    if short:
        for p in short:
            print(f"  ⚠ {p['order_number']} shortfall: {', '.join(p['shortfalls'])}")
    else:
        print("  all approved orders are fulfillable from stock")
    print("  low-stock flags / reorder notes:")
    if inv["low_stock_flags"]:
        for f in inv["low_stock_flags"]:
            print(f"    • {f['sku']} (on hand {f['on_hand']}, projected {f['projected']}) [{f['engine']}]")
            print(f"      {f['reorder_note']}")
    else:
        print("    none")

    print("\n[3] SupportAgent — drafted customer replies")
    print(_hr())
    for s in state["support"]:
        print(f"  ✉ {s['order_number']} [{s['engine']}]")
        print(f"      reply : {s['reply']}")
        print(f"      why   : {s['reasoning']}")

    print("\nFINAL ORDER STATUSES")
    print(_hr())
    for f in state["final"]:
        icon = _STATUS_ICON.get(f["status"], "•")
        fulfill = {True: "fulfillable", False: "shortfall", None: "n/a"}[f["fulfillable"]]
        print(f"  {icon} {f['order_number']:<7} {f['status'].upper():<8} "
              f"risk={f['risk_score']:<3} stock={fulfill}")
    print(_hr("="))


# --------------------------------------------------------------------------- #
# FastAPI app (Layer 2) — `uvicorn backend.main:app`
# --------------------------------------------------------------------------- #
app = FastAPI(title="AMnova Commerce OS", version="0.2.0")

# CORS open so the Vite dev server (and a deployed frontend) can call us.
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=False,
    allow_methods=["*"],
    allow_headers=["*"],
)


class KeyBody(BaseModel):
    api_key: Optional[str] = None


def _engine_summary(state) -> dict:
    """Report which engine actually produced the run's decisions (and any error),
    rather than just whether a key was present."""
    engines, error = set(), None
    items = list(state["triage"]) + list(state["support"]) + list(state["inventory"]["low_stock_flags"])
    for it in items:
        engines.add(it.get("engine"))
        if it.get("engine_error") and not error:
            error = it["engine_error"]
    if "gemini" in engines:
        return {"engine": "gemini", "label": f"Gemini live ({MODEL_NAME})", "error": None}
    if error:
        short = error.splitlines()[0][:160]
        return {"engine": "fallback", "label": f"Fallback used — Gemini call failed: {short}", "error": error}
    return {"engine": "fallback", "label": "Fallback heuristic (no API key set)", "error": None}


@app.get("/")
def root():
    return {"service": "AMnova Commerce OS", "llm": llm_status(), "endpoints": ["/data", "/run", "/test-key"]}


@app.get("/data")
def get_data():
    """Return the raw store data (orders + inventory)."""
    return load_store_data(DATA_PATH)


@app.post("/test-key")
def test_key(body: Optional[KeyBody] = None):
    """Validate a Gemini API key with one tiny live call (used by Settings)."""
    api_key = body.api_key if body else None
    return check_key(api_key)


@app.post("/run")
def run(body: Optional[KeyBody] = None):
    """Run the LangGraph multi-agent pipeline and return structured results.

    An optional `api_key` in the JSON body (from the in-app Settings page) is
    used for this run; otherwise the server key / backend/.env applies.
    """
    api_key = body.api_key if body and body.api_key else None
    store_data = load_store_data(DATA_PATH)
    state = run_pipeline(store_data, api_key=api_key)
    summary = _engine_summary(state)
    return {
        "llm": summary["label"],
        "engine": summary["engine"],
        "engine_error": summary["error"],
        "log": state["log"],
        "triage": state["triage"],
        "inventory": state["inventory"],
        "support": state["support"],
        "final": state["final"],
    }


def main():
    store_data = load_store_data(DATA_PATH)
    state = run_pipeline(store_data)
    print_report(state)


if __name__ == "__main__":
    main()
