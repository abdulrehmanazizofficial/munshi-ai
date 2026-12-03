# Munshi.ai — System Architecture

Munshi.ai is an Urdu-native AI operating system for Pakistani kiryana stores. It combines a Vite + React + TypeScript frontend, a real-time Web Audio + SpeechRecognition voice pipeline, a server-side Gemini API command interpreter, and 9 deterministic backend business tools backed by an atomic, store-isolated JSON persistence layer.

---

## 1. Clear Separation of Concerns

- **Google Antigravity**: Used as the agentic engineering and development environment during build and verification — **not** a runtime dependency or runtime API.
- **Google Gemini API (`@google/genai`)**: Runs exclusively on the server side (`server/munshiApiPlugin.ts`) using `GEMINI_API_KEY` from `.env` (never exposed to the client bundle) to interpret natural Urdu, Roman Urdu, and English shopkeeper commands and emit structured tool-call intents.
- **Deterministic Backend Business Tools (`server/tools.ts`)**: All inventory mutations, sales, udhaar (credit) ledger updates, payments, verification checks, and supplier reorder drafts are executed deterministically on the server. The LLM never mutates the database or computes authoritative financial balances.

---

## 2. End-to-End Command Flow

```mermaid
flowchart TD
    A["Voice / Text Input (Urdu / Roman Urdu / English)"] --> B["MunshiHero (Web Audio Waveform + SpeechRecognition + Editable Input)"]
    B --> C["POST /api/munshi-interpret (Server-side Gemini API + Catalog Grounding)"]
    C --> D["Confidence-Aware Entity Resolution (src/services/aiMunshiService.ts)"]
    D -->|"Ambiguous / Unknown / Missing Qty"| E["CLARIFICATION_NEEDED (Clickable Options, Zero Guessing)"]
    D -->|"Resolved + Unit Normalized"| F["ActionPreviewCard + Live Urdu Activity Trace"]
    F -->|"User Clicks Confirm"| G["Deterministic Backend Endpoint (/api/sales, /api/restock, /api/payments)"]
    G --> H["In-Process Mutex + Idempotency Check + Atomic File Write (server/storeDb.ts)"]
    H --> I["verify_transaction Tool + SSE Broadcast (/api/events)"]
    I --> J["UI State Hydrated & Activity Steps Marked مکمل"]
```

---

## 3. Frontend Architecture (`src/`)

- **UI Fidelity**: Preserves the approved mockup layout (`Sidebar`, `Header`, `StatCards`, `MunshiHero`, `ActionPreviewCard`, `RecentTransactionsCard`, `LowStockCard`) with full Urdu/English toggle (`rtl` / `ltr`).
- **Voice Pipeline (`src/hooks/useVoiceRecorder.ts`)**:
  - Uses `navigator.mediaDevices.getUserMedia` + `AudioContext` `AnalyserNode` for real-time audio-reactive waveform bars (active only while recording).
  - Uses `SpeechRecognition` (`ur-PK`) for live speech transcription, mirrored into the editable input bar in `src/components/MunshiHero.tsx`.
- **Entity Resolution & Unit Conversion (`src/services/aiMunshiService.ts`)**:
  - Confidence-aware `resolveProduct` and `resolveCustomer` with scored alias matching (Urdu script, inflected forms like `آٹے`/`اٹے`, Roman Urdu, English).
  - Never silently substitutes an unknown or ambiguous product/customer; returns `CLARIFICATION_NEEDED` with selectable options.
  - `normalizeQuantityForProduct` converts weight/volume commands into the product's inventory unit using `conversionFactor` (e.g., `Atta 5kg`: `5 kg` -> `1 packet`; non-multiples like `3 kg` prompt for clarification).
- **Smart Reorder Modal (`src/components/modals/SmartReorderModal.tsx`)**:
  - Triggered from `LowStockCard`, fetches `/api/tools/reorder-draft`, allows quantity edits, saves approved drafts via `/api/tools/approve-order`, and builds a pre-filled WhatsApp `wa.me` supplier order link.
- **Agent & Tool Trace (`src/components/ActionPreviewCard.tsx`)**:
  - Displays real-time Urdu execution steps via SSE (`/api/events`) and a collapsible Agent & Tool Trace panel showing `modelUsed` and `toolCalls`.

---

## 4. Backend Middleware & Persistence (`server/`)

The Vite middleware plugin (`server/munshiApiPlugin.ts`) attaches via both `configureServer` (dev) and `configurePreviewServer` (preview):

### Authentication & Store Isolation
- PIN-based login (`POST /api/auth/login`) hashes PINs with SHA-256 and issues session tokens stored in `sessions`.
- All API routes (`/api/state`, `/api/sales`, `/api/payments`, `/api/restock`, `/api/customers`, `/api/products`, `/api/store`, `/api/reset`, `/api/events`, `/api/tools/*`, `/api/munshi-interpret`) enforce `requireAuth` via `x-store-token` header (or `?token=` for SSE).
- Pre-seeded stores: `store-al-rehman` (PIN `1234`, demo token `demo-al-rehman-session`) and `store-karachi-mart` (PIN `5678`) for cross-store isolation verification.

### 9 Deterministic Business Tools (`server/tools.ts`)
1. `get_inventory` — Read current stock levels and low-stock flags for the authenticated store.
2. `update_inventory` — Restock a product with audit movement record.
3. `create_sale` — Record a cash or udhaar sale, decrement stock atomically, and update daily sales.
4. `update_khata` — Append an udhaar or payment entry to a customer's ledger.
5. `record_customer_payment` — Record cash wasooli and reduce customer udhaar balance.
6. `get_customer_ledger` — Retrieve a customer's balance and recent khata entries.
7. `get_daily_sales` — Summarize today's sales count and total revenue.
8. `verify_transaction` — Post-mutation consistency check verifying stock, balance, and ledger invariants.
9. `generate_supplier_order_draft` — Analyze low-stock thresholds and sales velocity to draft a supplier reorder list.

### Persistence & Concurrency (`server/storeDb.ts`)
- Persists multi-store state to `data/munshi-db.json` using atomic write-to-temp + `renameSync`.
- Serializes mutations with an in-process async mutex (`withLock`) and enforces idempotency via `processedActionIds` (returning `409 Conflict` on duplicate `actionId`).
- Automatically migrates legacy v1 single-store `munshi-db.json` files to the v2 multi-store schema.
- **Known Limitation**: JSON file storage with an in-process mutex is designed for single-instance local/demo deployments rather than multi-node horizontal scaling.
