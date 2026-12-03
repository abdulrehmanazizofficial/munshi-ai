# Munshi.ai (منشی) — The Real-Time Urdu AI Voice Agent for Pakistani Kiryana Stores

> **Built with Google Gemini Live API (`gemini-3.8-live`), Google Antigravity, and Firebase Cloud Firestore.**  
> *Transforming millions of neighborhood kiryana and retail counters across Pakistan with zero-friction, natural spoken Urdu shopkeeping.*

---

## 🌟 The Kiryana Store Problem in Pakistan

Over 2.5 million micro and small neighborhood grocery stores (*kiryana stores*) drive Pakistan's retail economy. Yet, virtually all modern Point of Sale (POS) and inventory software fail them completely:

1. **Language & Literacy Barriers**: Almost every POS system is designed in English with complex nested menus, barcodes, and dropdowns. Kiryana shopkeepers think, speak, and negotiate in everyday Pakistani Urdu or regional languages.
2. **Chaotic Counter Pace**: A shopkeeper weighs sugar, packs lentils, talks to customers, and answers phone calls simultaneously. They cannot stop to type on a keyboard or search product codes.
3. **The Informal Udhaar (Khata) Dilemma**: More than 60% of neighborhood transactions are on informal credit (*udhaar*). Recorded in dog-eared paper notebooks (*parchi* / *laal khata*), records get water-damaged, misplaced, or disputed, leading to severe cash-flow losses.
4. **Silent Stockouts**: Shopkeepers only realize essentials (like *Atta 10kg*, *Cooking Oil*, or *Chai Patti*) are out of stock when an angry customer asks for them.
5. **Lack of Trust in AI**: Blind AI hallucinating financial balances or auto-deducting inventory without shopkeeper oversight destroys merchant trust.

**Munshi.ai solves this entirely** through a real-time, respectful, and voice-first Urdu digital shopkeeper ("Munshi Sahib") that listens to natural spoken instructions, reads back accurate previews in Urdu, and executes deterministic operations with complete auditability.

---

## 🚀 Key Architectural Pillars

### 1. Real-Time Urdu Voice Agent ("Live Baat")
Powered by **Gemini 3.8 Live API (`gemini-3.8-live`)** over bidirectional WebSockets:
- **Streaming Audio Pipeline**: Captures raw 16kHz 16-bit LE PCM audio from the merchant's microphone via custom AudioWorklet nodes and streams it directly to Gemini.
- **Hardware-Resampled 24kHz Playback**: Seamlessly receives 24kHz PCM chunks from Gemini and outputs natural spoken Urdu via Web Audio API without WASAPI audio clipping.
- **Natural Urdu Dialogue**: Understands everyday Pakistani kiryana terminology (*"cheeni"*, *"udhaar"*, *"wasooli"*, *"khata"*, *"kilo"*, *"dabba"*, *"packet"*, *"tota chawal"*).
- **True Interruption & Barge-in**: If the merchant speaks while Munshi is talking, Gemini's Voice Activity Detection (VAD) instantly pauses playback and attends to the merchant.
- **Live Script Normalization**: Real-time ASR phonetic transliteration converts Hindi Devanagari ASR outputs into clean, readable Roman Urdu in the UI.

---

### 2. Two-Phase Safe Mutation Architecture: `PREVIEW -> CONFIRM -> EXECUTE -> VERIFY`

Financial transactions and stock updates must **never** rely on generative guesswork. Munshi.ai enforces a strict two-phase state machine:

```
[Merchant Spoken Command]
           │
           ▼
[Gemini 3.8 Live Tool Call]
           │
           ▼
┌────────────────────────────────────────────────────────┐
│ Phase 1: PREVIEW                                       │
│ - Backend validates product IDs, units, & stock levels │
│ - Calculates exact rupee totals mathematically         │
│ - Checks customer credit limits                        │
│ - Generates UUID & creates pending lock                │
└────────────────────────────────────────────────────────┘
           │
           ▼
[Munshi Reads Preview Aloud in Urdu]
("Ahmed ko 2 kilo cheeni udhaar deni hai, kul 300 rupay ban rahe hain. Kya main confirm kar doon?")
           │
     ┌─────┴──────────────┐
     │                    │
[Confirmed]          [Cancelled / Rejected]
     │                    │
     ▼                    ▼
┌───────────────────────┐ ┌───────────────────────────┐
│ Phase 2: CONFIRM      │ │ Action CANCELLED          │
│ - Validates actionId  │ │ - Pending lock discarded  │
│ - Atomic DB write     │ │ - Zero changes committed  │
│ - Live Cloud sync     │ └───────────────────────────┘
│ - Verifies state      │
└───────────────────────┘
           │
           ▼
[Munshi Speaks Verified Outcome]
("Ji, invoice #1042 darj ho gaya. Ahmed ka baqaya khata 850 rupay hai.")
```

Zero hallucinated balances, zero duplicate bills, and zero unauthorized inventory deductions.

---

### 3. The 10 Deterministic Business Tools

Every capability is backed by a deterministic TypeScript business tool executed in isolated store context:

| # | Tool Name | Scope | Description |
|---|-----------|-------|-------------|
| 1 | `get_daily_sales` | Read-Only | Retrieves today's total sales, invoice breakdown, and cash vs udhaar split. |
| 2 | `get_inventory` | Read-Only | Real-time stock counts, category filtering, and inventory valuation. |
| 3 | `get_customer_ledger` | Read-Only | Customer credit history, pending balance, and last 5 transactions. |
| 4 | `get_low_stock_items` | Read-Only | Identifies items at or below reorder threshold with supplier contact details. |
| 5 | `generate_supplier_order_draft` | Read-Only / Draft | Auto-computes needed quantities based on sales velocity and formats a WhatsApp-ready reorder message. |
| 6 | `create_sale` | Two-Phase Mutation | Creates invoices (Cash / Udhaar), decrements inventory, and updates customer khata. |
| 7 | `update_inventory` | Two-Phase Mutation | Restocks items, adjusts broken/damaged goods, and logs inventory audit trails. |
| 8 | `record_customer_payment` | Two-Phase Mutation | Logs cash recovery (*wasooli*) and credits customer ledger balance. |
| 9 | `update_khata` | Read / Mutation | Adds new customers, adjusts credit limits, or retrieves ledger statements. |
| 10 | `print_receipt_or_report` | Utility | Generates thermal printer slips, PDF statements, and WhatsApp shareable receipts. |

---

### 4. Multi-Tenant Cloud Firestore Security

Munshi.ai provides enterprise-grade data isolation across multiple shops using **Firebase Custom Tokens** and **Firestore Security Rules**:

- **Store-Isolated Collections**:
  ```
  /stores/{storeId}
    ├── /products/{productId}
    ├── /customers/{customerId}
    ├── /sales/{saleId}
    ├── /khataEntries/{entryId}
    └── /inventoryMovements/{movementId}
  ```
- **Custom Claims Authentication**: Backend mints Firebase Custom Tokens containing verified `{ storeId }` claims.
- **Strict Firestore Rules**:
  - Store A (`store-al-rehman`) can **never** read or write Store B's data (`store-madina-kiryana`).
  - Cross-store requests return immediate `permission-denied`.
  - Transaction logs (`/sales` and `/inventoryMovements`) are strictly **immutable** once written.
- **Dual-Layer Synchronization**: Local fast state engine with optimistic UI updates combined with real-time Firebase Cloud Firestore snapshot synchronization.

---

## 🛠️ Tech Stack & Google Antigravity Workflow

- **AI & Real-Time Models**:
  - `gemini-3.8-live` (Low-latency bidirectional audio streaming over WebSockets, VAD, Async function calling)
  - `gemini-2.5-flash` (Multimodal image/handwritten receipt interpretation & fallback text-to-action engine)
  - `@google/genai` (Official modern Google GenAI SDK)
- **Frontend**:
  - React 18 with TypeScript
  - Tailwind CSS (Emerald & Dark Forest Pakistani Kiryana Aesthetic)
  - Lucide React Icons
  - Web Audio API (Live PCM capture at 16kHz & playback at 24kHz)
- **Backend & Serverless**:
  - Node.js ESM Architecture
  - Vercel Serverless Function Catch-All (`api/[...path].ts`)
  - Firebase Admin SDK (Custom token minting, store isolation)
  - Firebase Web SDK v13 (Firestore real-time listeners, offline persistence)
- **Development & Verification**:
  - **Google Antigravity Agentic IDE**: Complete iterative test-driven development, browser-based UI audit verification, and Firestore isolation testing.

---

## ⚙️ Environment Configuration

Create a `.env` file in the root directory (refer to `.env.example`):

```bash
# Gemini API Key (Required for Voice & Multimodal tools)
GEMINI_API_KEY=AIzaSy...

# Firebase Admin SDK (Service Account JSON path or inline string)
GOOGLE_APPLICATION_CREDENTIALS=./firebase-key.json

# Firebase Web Client Configuration
VITE_FIREBASE_API_KEY=AIzaSy...
VITE_FIREBASE_PROJECT_ID=munshi-ai-devfest-343ba
VITE_FIREBASE_AUTH_DOMAIN=munshi-ai-devfest-343ba.firebaseapp.com
VITE_FIREBASE_STORAGE_BUCKET=munshi-ai-devfest-343ba.firebasestorage.app
VITE_FIREBASE_MESSAGING_SENDER_ID=...
VITE_FIREBASE_APP_ID=...
```

---

## 🚦 Getting Started

### 1. Install Dependencies
```bash
npm install
```

### 2. Start Local Development Server
```bash
npm run dev
```
Open [http://localhost:5173](http://localhost:5173) in your browser.

### 3. Production Build
```bash
npm run build
```

### 4. Deploying to Vercel
Munshi.ai is pre-configured with `vercel.json` and a serverless handler in `api/[...path].ts`:
```bash
vercel deploy --prod
```
Ensure `GEMINI_API_KEY`, `FIREBASE_SERVICE_ACCOUNT`, and `VITE_FIREBASE_*` environment variables are configured in your Vercel Project Settings.

---

## 📋 Default Demo Stores

| Store Name | Store ID | Default PIN | Initial Inventory |
|------------|----------|-------------|-------------------|
| **Al-Rehman General Store** | `store-al-rehman` | `1234` | Cheeni (45kg), Cooking Oil (18L), Doodh (14L), Atta (4kg - Low Stock), Ghee (3kg - Low Stock) |
| **Madina Kiryana Store** | `store-madina-kiryana` | `1234` | Lipton Tea, Tapal Danedar, Daal Chana, Basmati Rice |

---

## 📜 License
Distributed under the MIT License. See `LICENSE` for more information.

---

## 🇵🇰 Dedicated to Pakistan's Kiryana Community
Built with passion for Google DevFest & Gemini Hackathons by [Abdul Rehman Aziz](https://github.com/abdulrehmanazizofficial).
