# AMnova Commerce OS

A multi-agent **e-commerce operations system**. It ingests a store's open orders
and inventory, then runs a team of cooperating AI agents that triage order risk,
check stock, and draft customer replies — each step aware of the decisions made
before it.

---

## The problem it solves

Running a store means making the same operational judgment calls over and over,
all day:

- **Is this order safe to fulfill?** A $2,480 order from a brand-new customer,
  billed in the US but shipping to a different country, with a disposable email
  address — fulfill, hold, or review?
- **Can we even ship it?** Which SKUs are running low, and what should we reorder?
- **What do we tell the customer?** Especially when an order is held for review or
  already delayed.

These decisions are connected — Support can't write a good reply without knowing
*why* Triage held an order, or whether Inventory can actually ship it. AMnova
Commerce OS models this as a small team of agents that **share one memory** so
each decision informs the next.

---

## Architecture

```
                 ┌────────────────────────────────────────────┐
                 │            Shared State (OpsState)           │
                 │  store_data · triage · inventory · support   │
                 │            final · log                       │
                 └────────────────────────────────────────────┘
                        ▲          ▲          ▲          ▲
   START ─► Orchestrator ─► TriageAgent ─► InventoryAgent ─► SupportAgent ─► END
```

**Orchestrator** loads the store data, initializes the shared state, and sets the
run plan. Then three agents run in sequence, each reading and writing the same
state object (a LangGraph `StateGraph`):

1. **TriageAgent** — scores each order's fraud/risk (address mismatch, order
   value, new vs. returning customer, email quality) and decides
   `fulfill` / `review` / `hold`, with a one-line reason.
2. **InventoryAgent** — reads only the *approved* orders (anything not held),
   checks line items against stock, flags low/at-risk SKUs, and drafts reorder
   notes.
3. **SupportAgent** — drafts a customer reply per order. Because it reads the
   shared state, it knows the **Triage decision** *and* the **Inventory status**
   — so a held order gets a reassuring "we're verifying" message, while a delayed
   order gets an apology.

Every agent uses **Gemini** to reason and returns a structured decision plus a
short reasoning string. If `GEMINI_API_KEY` is not set (or a call fails), the
system falls back to a deterministic heuristic and labels every result
`engine: "fallback"` so the source of each decision is always transparent.

### Stack (exactly this — nothing more)

| Layer     | Technology                                                        |
| --------- | ----------------------------------------------------------------- |
| Backend   | Python · FastAPI · LangGraph                                       |
| LLM       | Google Gemini (`gemini-2.5-flash-lite`) via `google-generativeai`      |
| Frontend  | React (Vite) + Tailwind CSS + shadcn/ui (light SaaS theme)        |
| State     | In-memory Python dict (no database)                               |

### Project structure

```
AMnova Commerce OS/
├── backend/
│   ├── store_data.json   # mock Shopify-shaped orders + inventory
│   ├── llm.py            # Gemini helper + labeled fallback
│   ├── agents.py         # LangGraph graph: orchestrator + 3 agents + shared state
│   ├── main.py           # CLI entry point AND FastAPI app (`app`)
│   ├── requirements.txt
│   └── .env.example      # GEMINI_API_KEY
├── frontend/             # React + Tailwind + shadcn/ui (light theme, sidebar)
│   ├── src/App.jsx       # app shell: sidebar + topbar + page routing
│   ├── src/pages/        # Dashboard (stats, orders, agent results) + Settings
│   ├── src/components/   # Sidebar, DecisionBadge, ui/ (shadcn primitives)
│   └── .env.example      # VITE_API_URL
├── render.yaml           # Render Blueprint (both services)
└── README.md
```

---

## API

| Method | Endpoint    | Description                                                        |
| ------ | ----------- | ----------------------------------------------------------------- |
| `GET`  | `/data`     | Raw store data (orders + inventory).                              |
| `POST` | `/run`      | Runs the LangGraph pipeline; returns every agent's decisions, reasoning, and final order statuses. Accepts an optional `{ "api_key": "..." }` body. |
| `POST` | `/test-key` | Validates a Gemini key with one tiny live call (used by Settings).|
| `GET`  | `/`         | Service info + current LLM engine.                                |

### Bring-your-own-key (in-app Settings)

You don't have to touch any files or environment variables to use a live key.
Open the **⚙ Settings** panel in the dashboard, paste a Google Gemini API key,
**Test key**, and **Save**. The key is stored only in your **browser**
(`localStorage`) and sent with each `POST /run`. This means anyone using a
deployed instance can supply their own key if the server's key is missing or out
of quota. Leave it empty to run on the deterministic fallback.

Key priority on the backend: **request key (Settings) → `GEMINI_API_KEY` env /
`backend/.env`**.

---

## Run locally

### 1. Backend

```bash
cd backend
python -m venv .venv
# Windows: .venv\Scripts\activate   |   macOS/Linux: source .venv/bin/activate
pip install -r requirements.txt

# Optional — enables live Gemini reasoning. Without it, the labeled fallback runs.
cp .env.example .env        # then edit GEMINI_API_KEY
# (env var must be exported; e.g. set GEMINI_API_KEY=... on Windows)

# Try the agents from the CLI:
python main.py

# Or run the API (from the repo root):
cd ..
uvicorn backend.main:app --reload
# -> http://localhost:8000  (try GET /data, POST /run)
```

### 2. Frontend

```bash
cd frontend
npm install
cp .env.example .env        # VITE_API_URL=http://localhost:8000
npm run dev
# -> http://localhost:5173 — click "Run Agents"
```

---

## Deploy (Render)

This repo includes a **`render.yaml`** Blueprint that provisions both services:

- **Backend** (Python web service)
  - Build: `pip install -r requirements.txt`
  - **Start command:** `uvicorn main:app --host 0.0.0.0 --port $PORT`
  - Env var: `GEMINI_API_KEY` (set as a secret in the dashboard)
- **Frontend** (static site)
  - Build: `npm install && npm run build`, publish `dist`
  - Env var: `VITE_API_URL` = the deployed backend URL

---

## Roadmap

- **V2 — Live Shopify API integration.** Replace `store_data.json` with real-time
  orders and inventory pulled from the Shopify Admin API; write fulfillment/hold
  decisions back to Shopify.
- **V3 — RAG over store policies/FAQs for SupportAgent.** Ground customer replies
  in the merchant's actual return policy, shipping terms, and FAQ content via
  retrieval, so responses are accurate and on-brand.
- **V4 — Persistent memory (database) across runs.** Move shared state into a
  database so decisions, risk history, and customer context survive between runs
  and accumulate over time.
- **V5 — Self-optimizing agents that learn from merchant feedback.** Capture the
  merchant's overrides ("this hold was wrong") and feed them back so the agents
  tune their thresholds and reasoning over time.
```
