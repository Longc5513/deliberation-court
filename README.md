# 🏛️ Deliberation Court

Marketplace dispute resolution on GenLayer — 3 AI jurors, majority vote, dual escrow, automatic settlement.

**Live:** https://deliberation-court.vercel.app/

## How It Works

```
Buyer opens dispute  →  Seller responds  →  3 AI Jurors deliberate  →  Majority verdict  →  Auto settlement
     + escrow              + escrow           (independent analysis)      (refund %)          (escrow split)
```

### 1. Open Dispute (Buyer)
- Files a dispute against a seller with product details, complaint, and evidence URLs
- Deposits GEN escrow (skin in the game)

### 2. Seller Response
- Seller responds with defense, evidence, and matching escrow
- If seller doesn't respond within deadline → automatic full refund to buyer

### 3. 3-Jury Deliberation
- 3 independent AI jurors analyze ALL evidence from both sides
- Each juror delivers: verdict, confidence, refund %, credibility scores, reasoning
- Majority vote determines outcome (full_refund / partial_refund / no_refund)

### 4. Settlement
- Winner gets escrow automatically
- Reputation updated for both parties (wins/losses/draws)

### 5. Appeal
- Loser can appeal once with new evidence
- Fresh jury re-deliberates

## Contract

| Field | Value |
|-------|-------|
| Network | GenLayer Studionet (Chain ID: 61999) |
| Contract | `0x8F1b58cBeADC7F02E69893fFa691739A2a1205A6` |
| RPC | `https://studio.genlayer.com/api` |

## Contract Functions

### Write (state-changing)
| Function | Description |
|----------|-------------|
| `open_dispute(id, seller, product, amount, complaint, evidence_csv, escrow)` | Buyer files dispute |
| `seller_respond(id, defense, evidence_csv, escrow)` | Seller responds |
| `resolve(id)` | Run 3-jury deliberation |
| `appeal(id, new_evidence_url)` | Appeal with new evidence |

### Read (view)
| Function | Description |
|----------|-------------|
| `get_dispute(id)` | Get full dispute JSON |
| `get_dispute_ids()` | List all dispute IDs |
| `get_phase(id)` | Get current phase |
| `get_verdict(id)` | Get verdict summary |
| `get_jury_votes(id)` | Get individual juror votes |
| `get_reputation(address)` | Get party reputation |
| `summary(id)` | One-line summary |

## Dispute Lifecycle

```
open → evidence_closed → deliberating → settled
                                          ↓
                                     appeal (optional)
                                          ↓
                                   evidence_closed → deliberating → settled
```

## Tech Stack

- **Smart Contract:** GenLayer Intelligent Contract (Python)
- **Frontend:** Vanilla JS + genlayer-js SDK
- **Build:** esbuild (browser bundle)
- **Deploy:** Vercel
- **Chain:** GenLayer Studionet

## Local Development

```bash
# Install dependencies
npm install

# Build frontend bundle
npx esbuild src/main.js --bundle --format=esm --outfile=dist/main.js --platform=browser

# Serve locally
npx serve dist
```

## Contract Deployment

```bash
genlayer network studionet
genlayer deploy --contract contracts/deliberation_court.py
```

## Project Structure

```
├── contracts/
│   └── deliberation_court.py    # GenLayer Intelligent Contract
├── src/
│   ├── main.js                  # Frontend app (wallet + UI + contract calls)
│   └── deliberation-court-client.ts  # TypeScript client library
├── deploy/
│   └── 001_deploy.mjs           # Deployment script
├── tests/
│   └── submission-proof.test.mjs
├── index.html                   # Single-page app
├── package.json
├── vercel.json
└── LICENSE                      # MIT
```
