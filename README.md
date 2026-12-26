# Cart Optimizer

**Spend smarter at checkout.**

| | |
| --- | --- |
| **Team** | Null Theory |
| **Hackathon** | Sarvam Year-End Hackathon 2026 |
| **Track** | Save More Money |
| **Sarvam Product** | Document AI (Extract API) |
| **Participation** | Solo |
| **License** | MIT ([LICENSE](LICENSE)) |

Cart Optimizer is a full-stack checkout decision assistant that helps online shoppers compare **checking out immediately** against **adding items to unlock a fee waiver** (such as a surge charge waiver or free delivery). It uses **Sarvam Document AI** to extract bill details from cart screenshots and a **deterministic JavaScript optimization engine** to calculate the actual cash difference.

---

## Demo Video

> **[Demo Video — Placeholder]**  
> Add the recorded walkthrough link here before final submission (e.g., YouTube / Loom / Drive URL).

---

## Problem Statement

Quick-commerce, grocery, and food-delivery checkouts frequently nudge shoppers with prompts such as *"Add ₹310 more to avoid a ₹30 surge charge."* In practice, shoppers often confuse **avoiding a fee** with **saving money**, ending up spending far more on extra items than the fee they avoided.

Basic OCR alone only reads text — it does not verify ambiguous threshold rules, preserve missing values safely, avoid double counting overlapping waivers, or compute which option produces the lower total bill.

### Target Users
- Everyday online shoppers ordering from quick-commerce, grocery, and food-delivery apps
- Budget-conscious students and households comparing fee-waiver thresholds at checkout

---

## Solution & Current Working Features

Cart Optimizer pairs **Sarvam Document AI Extract** with explicit user confirmation and deterministic arithmetic so every recommendation is traceable and transparent.

### Implemented Features
- **Screenshot Upload & Validation**
  - Drag-and-drop or file picker for `PNG`, `JPG`, and `JPEG` screenshots (default 10 MB limit)
  - Image preview, file replacement, removal, loading state, and clear error banners
  - Server-side MIME type, extension, size, and PNG/JPEG magic-byte validation
  - In-memory upload handling (`multer` `memoryStorage`) — screenshots are never saved to disk
- **Sarvam Document AI Extract Integration (Server-Side)**
  - Uses the documented `/doc-ai/v1` asynchronous workflow (`upload` → `PUT` presigned URL → `extract` → bounded `status` polling → `results`), plus an optional `direct` multipart upload mode
  - Uses `api-subscription-key` authentication strictly on the backend (`server/.env`) and strips it before uploading to presigned cloud storage URLs
  - Flexible field mapper (`cartFieldMapper.js`) translating Sarvam JSON output and confidence annotations into 11 canonical cart fields (`originalItemsTotal`, `discountedItemsTotal`, `grandTotal`, `deliveryCharge`, `handlingCharge`, `surgeCharge`, `otherFees`, `offerConditions`, `surgeWaiverThreshold`, `freeDeliveryThreshold`, `advertisedSavings`)
  - Never silently replaces a failed live API request with fake or demo data
- **Null-Safe Editable Review Screen**
  - Shows **Discounted items total**, **Grand total**, and applicable fees, with **Original total (MRP)**, **Advertised savings**, and manual threshold entry tucked under an optional **More details** toggle
  - Missing fee fields (`deliveryCharge`, `handlingCharge`, `surgeCharge`, `otherFees`) remain `null` internally (`extractedFees`) while defaulting to `₹0` for calculation (`effectiveFees`), with the note: *"Unlisted fees are assumed to be ₹0."*
  - Defaulted/unlisted fees can still be edited via **Edit other fees**
  - Essential cart totals (`discountedItemsTotal`, `originalItemsTotal`, `grandTotal`) are never defaulted to `₹0`
  - Shows a reconciliation warning whenever `items + effective fees` differs from `grandTotal`
- **Explicit Offer Confirmation & Bug Safeguards**
  - Missing or `₹0` offer thresholds never generate offers
  - Only detected, applicable offers (threshold `> 0` and target fee `> 0`) are shown and require confirmation
  - Explicit **Discounted** vs **Original** subtotal toggle plus a clear waiver checkbox with **Confirmed**, **Needs confirmation**, and **Excluded** status indicators
  - Unchecking an offer records it in `excludedOffers` and explains the exclusion instead of silently dropping it
  - A surge charge waiver cannot be assigned to a free delivery rule (enforced in both UI and backend validation)
- **Deterministic Optimization Engine**
  - Pure, unit-tested JavaScript engine comparing **Scenario A (Checkout now)** against **Scenario B (Add minimum items to unlock applicable waiver(s))**
  - Supports multiple thresholds and fees without double counting overlapping waivers
  - Rejects negative prices, invalid strings, unknown fee keys, and fees exceeding the grand total
  - Clearly distinguishes extra products purchased from actual net cash saved or spent
- **Simplified Recommendation Dashboard**
  - Single verdict card displaying **Checkout now** or **Add items**, short plain-language explanation, and one compact metric row (**Current total**, **Alternative total**, **Additional items**, **Fees waived**, and **Net extra spend / Net savings**; shows only **Current total** when no applicable offer exists)
  - Simple two-bar Recharts comparison chart (`Checkout now` vs `Add items`), shown when an applicable offer exists
  - Short arithmetic breakdown tucked inside a collapsed **View calculation** section
  - Clean separation between **Demo Cart**, **Manual**, and **Extracted** screenshot flows
  - Clean user interface without API config IDs, secrets, or developer-only diagnostics

---

## Workflow

```mermaid
flowchart LR
    A["Upload Cart Screenshot\n(PNG / JPG / JPEG)"] --> B["Express Backend\n(Memory-Only Validation)"]
    B --> C["Sarvam Document AI Extract\n(Upload → Extract → Poll → Results)"]
    C --> D["Editable Review\n(Verify Totals, Fees & Offer Rules)"]
    D --> E["Deterministic Engine\n(Scenario A vs Scenario B)"]
    E --> F["Recommendation Dashboard\n(Verdict, Chart & Breakdown)"]
    G["Demo Cart / Manual Entry"] --> D
```

1. **Extract** — Upload a checkout screenshot to send it through the backend to Sarvam Document AI Extract (or launch **Demo Cart** / **Manual** entry without an API call).
2. **Review & Confirm** — Verify extracted totals and applicable fees. Confirm whether any detected offer threshold applies to the **Discounted** or **Original** subtotal and confirm its waived fee checkbox.
3. **Compare** — The optimization engine calculates Scenario A (`Checkout now`) versus Scenario B (`Add minimum items to unlock waiver`), preventing double counting and flagging grand total discrepancies.
4. **Decide** — The dashboard recommends the lower-cost option with one clear explanation, a two-bar spending comparison chart, and a collapsible **View calculation** ledger.

---

## Worked Example (Current Demo Cart)

Clicking **Demo Cart** loads an illustrative sample cart (no API key or upload required; unlisted fees remain `null` and default to `₹0` for calculation):

| Field / Metric | Value |
| --- | ---: |
| Discounted items total | ₹189 |
| Handling charge | ₹14 |
| Surge charge | ₹30 |
| Delivery charge / Other fees | Unlisted (`null`, assumed ₹0) |
| **Current total (Scenario A: Checkout now)** | **₹233** |
| Surge waiver threshold (on discounted total) | ₹499 |
| Additional items required (`₹499 − ₹189`) | ₹310 |
| Fees waived (surge charge only) | −₹30 |
| **Alternative total (Scenario B: Add items)** | **₹513** |
| **Net extra spending (`₹513 − ₹233`)** | **+₹280** |
| **Recommendation** | **Checkout now** |

> Adding ₹310 of items to waive a ₹30 surge charge increases your total by ₹280.

---

## Tech Stack & Architecture

- **Frontend:** React 18, Vite 6, Tailwind CSS 3, Recharts 2, Lucide Icons
- **Backend:** Node.js (ESM, `>=20`), Express 4, Multer 2 (in-memory storage), CORS, dotenv
- **AI Extraction:** Sarvam Document AI Extract API (`/doc-ai/v1`)
- **Optimization Engine:** Pure deterministic JavaScript module (`server/src/engine/optimizationEngine.js`)
- **Testing:** Node.js built-in test runner (`node:test` + `node:assert/strict`)
- **Database / Auth / Payments:** None (stateless MVP)

### Repository Structure

```text
CartOptimizer/
├── .gitignore
├── LICENSE                           # MIT License
├── package.json                      # Root helper scripts
├── README.md
├── server/
│   ├── .env.example                  # Backend env template (no real secrets)
│   ├── package.json
│   ├── src/
│   │   ├── index.js                  # Server bootstrap
│   │   ├── app.js                    # Express app factory
│   │   ├── config/
│   │   │   └── env.js                # Environment variable loader
│   │   ├── middleware/
│   │   │   ├── upload.js             # Memory-only upload & magic-byte validation
│   │   │   └── errorHandler.js       # Safe JSON error responses
│   │   ├── routes/
│   │   │   ├── health.js             # GET /api/health
│   │   │   ├── extract.js            # POST /api/extract, GET /api/extract/demo
│   │   │   └── optimize.js           # POST /api/optimize
│   │   ├── services/
│   │   │   ├── sarvamClient.js       # Sarvam Document AI async workflow client
│   │   │   └── cartFieldMapper.js    # Alias mapper + annotation preservation
│   │   ├── engine/
│   │   │   └── optimizationEngine.js # Deterministic scenario comparison engine
│   │   └── utils/
│   │       ├── demoCart.js           # Sample cart for Demo Mode
│   │       ├── parseMoney.js         # Null-safe INR parser
│   │       └── validation.js         # Input & offer-rule validation
│   └── tests/
│       ├── api.test.js
│       ├── cartFieldMapper.test.js
│       ├── optimizationEngine.test.js
│       └── sarvamClient.test.js
└── client/
    ├── index.html
    ├── package.json
    ├── postcss.config.js
    ├── tailwind.config.js
    ├── vite.config.js                # Proxies /api -> http://localhost:3001
    └── src/
        ├── App.jsx
        ├── index.css
        ├── main.jsx
        ├── services/
        │   └── api.js                # API client layer
        ├── utils/
        │   ├── format.js             # INR and file size formatters
        │   └── validation.js         # File and numeric form validation
        └── components/
            ├── Header.jsx
            ├── StatusBanner.jsx
            ├── UploadCard.jsx
            ├── ExtractionReview.jsx
            ├── RecommendationHero.jsx
            ├── SpendingChart.jsx
            └── CalculationBreakdown.jsx
```

---

## Sarvam Document AI Integration

The backend (`server/src/services/sarvamClient.js`) connects to `https://api.sarvam.ai` using the `api-subscription-key` header (kept strictly server-side):

1. `POST /doc-ai/v1/job/upload` — Requests a presigned upload slot with `{ content_type, filename }`.
2. `PUT <presigned url>` — Uploads the in-memory screenshot buffer using only storage headers (`api-subscription-key` is never forwarded).
3. `POST /doc-ai/v1/job/extract` — Starts the extraction job via `multipart/form-data` with `upload_ids`, `config_id`, `output_format=json`, and an `Idempotency-Key`.
4. `GET /doc-ai/v1/job/{job_id}/status` — Polls with bounded attempts and total timeout until a terminal status (`completed`, `partially_completed`, `failed`, `rejected`, or `cancelled`).
5. `GET /doc-ai/v1/job/{job_id}/results` — Retrieves extracted `result` fields and `annotations`.

Set `SARVAM_UPLOAD_MODE=direct` in `server/.env` to bypass steps 1–2 and post multipart `file` directly to `POST /doc-ai/v1/job/extract`.

All upstream error messages redact `SARVAM_API_KEY` before returning to the client.

---

## Installation & Environment Setup

### Prerequisites
- **Node.js 20+** (verified on Node `v24.17.0`)
- **npm 10+**

### 1. Clone and install dependencies

```bash
git clone https://github.com/hemalishatagore715/CartOptimizer.git
cd CartOptimizer
npm run install:all
```

### 2. Configure environment variables

Copy `server/.env.example` to `server/.env`:

```powershell
# PowerShell
Copy-Item server\.env.example server\.env
```

```bash
# macOS / Linux
cp server/.env.example server/.env
```

Edit `server/.env` and set your Sarvam API subscription key (never commit `server/.env` or expose the key in `client/`):

```env
SARVAM_API_KEY=your_sarvam_api_subscription_key_here
SARVAM_CONFIG_ID=01a2a98c-4337-74eb-9b30-26bf75db2739
SARVAM_BASE_URL=https://api.sarvam.ai
SARVAM_UPLOAD_MODE=presigned
SARVAM_REQUEST_TIMEOUT_MS=20000
SARVAM_POLL_INTERVAL_MS=2000
SARVAM_MAX_POLL_ATTEMPTS=30
SARVAM_TOTAL_TIMEOUT_MS=90000
PORT=3001
CORS_ORIGIN=http://localhost:5173
MAX_UPLOAD_MB=10
```

> **Note:** Demo Cart and Manual entry work without setting `SARVAM_API_KEY`. Live screenshot extraction requires a valid key in `server/.env`.

### 3. Run locally

Start the backend (Terminal 1):

```bash
npm run dev:server
```
API listens on `http://localhost:3001`. Health check: `GET http://localhost:3001/api/health`.

Start the frontend (Terminal 2):

```bash
npm run dev:client
```
App opens on `http://localhost:5173` (proxying `/api` to port `3001`).

### 4. Tests & production build

```bash
# Run backend unit & API tests
npm test

# Build frontend production bundle
npm run build
```

Current test suite (`node --test`) covers `optimizationEngine.test.js`, `cartFieldMapper.test.js`, `sarvamClient.test.js`, and `api.test.js` (27 tests passing).

---

## Current Limitations

- **Saved configuration key mapping:** Exact output field names inside Sarvam workspace configuration `01a2a98c-4337-74eb-9b30-26bf75db2739` depend on the saved template. `cartFieldMapper.js` covers common snake_case, camelCase, nested, and label aliases; any unmatched keys are returned in the API payload (`unmappedFields` / `rawResult`) rather than guessed.
- **Single-screenshot extraction:** One screenshot is processed per extraction request; multi-page or stitched scrolling carts are not handled yet.
- **Supported fee-waiver model:** Currently models surge waiver and free delivery thresholds. Complex offers such as percentage coupons, bank/UPI cashbacks, or item-category exclusions are not modeled automatically.
- **Static remaining fees assumption:** Calculations assume non-waived fees do not increase when additional items are added to the cart.
- **No persistence or user history:** Stateless prototype with no database, authentication, or saved cart history.
- **Local prototype:** Configured for local development; not yet deployed to a hosted environment.

---

## Future Improvements

- Support percentage coupons, flat-off promo codes, and conditional bank/UPI discounts
- Handle multi-screenshot stitching for long checkout screens
- Add item-level price awareness so users can evaluate realistic add-on items instead of abstract rupee gaps
- Support regional-language cart screenshots end to end (leveraging Sarvam Document AI language options)
- Add automated frontend component and end-to-end tests alongside CI checks
- Deploy a hosted demo environment with rate limiting and request logging

---

## License

Licensed under the [MIT License](LICENSE) © 2026 Hemalisha Tagore.
