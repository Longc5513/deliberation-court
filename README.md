# 🏛️ Deliberation Court

Real marketplace dispute resolution on GenLayer — 3 AI jurors, majority vote, GEN escrow custody, automatic settlement.

**Live:** https://deliberation-court.vercel.app/

## How It Works

```
Buyer opens dispute     →  Seller responds      →  3 AI Jurors deliberate  →  Majority verdict  →  Auto settlement
+ deposits GEN escrow        + matches escrow         (independent analysis)      (refund %)          (emit_transfer)
```

### 1. Open Dispute (Buyer) — `@gl.public.write.payable`
- Files a dispute with product details, complaint, and evidence URLs
- **Sends real GEN as escrow** via `gl.message.value`
- GEN is locked in the contract

### 2. Seller Response — `@gl.public.write.payable`
- Responds with defense and evidence URLs
- **Must match buyer's escrow** by sending GEN
- If seller doesn't respond → automatic full refund to buyer via `emit_transfer`

### 3. 3-Jury Deliberation
- 3 independent AI jurors analyze ALL evidence from both sides
- Each juror runs through `gl.vm.run_nondet_unsafe(leader, validator)` consensus
- Validator re-runs the same AI prompt independently and checks verdict match + refund % tolerance (±25%)
- Majority vote determines outcome: full_refund / partial_refund / no_refund

### 4. Automatic Settlement — `Address.emit_transfer()`
- **full_refund**: buyer gets 100% (both escrows)
- **no_refund**: seller gets 100% (both escrows)
- **partial_refund**: split by `refund_pct` (e.g. 60% → buyer gets 60%, seller gets 40%)

### 5. Appeal — `@gl.public.write.payable`
- Loser can appeal once with new evidence
- Must deposit appeal bond (GEN)
- Fresh jury re-deliberates

## Contract

| Field | Value |
|-------|-------|
| Network | GenLayer Studionet (Chain ID: 61999) |
| Contract | `0x8F1b58cBeADC7F02E69893fFa691739A2a1205A6` |
| RPC | `https://studio.genlayer.com/api` |
| Explorer | `https://genlayer-explorer.vercel.app` |

## Contract Functions

### Write (payable — sends GEN)
| Function | Description |
|----------|-------------|
| `open_dispute(id, seller, product, amount, complaint, evidence_csv)` | Buyer files dispute + deposits GEN escrow |
| `seller_respond(id, defense, evidence_csv)` | Seller responds + matches escrow |
| `appeal(id, new_evidence_url)` | Appeal with new evidence + bond |

### Write (no value)
| Function | Description |
|----------|-------------|
| `resolve(id)` | Run 3-jury deliberation + settle escrow |

### Read (view)
| Function | Description |
|----------|-------------|
| `get_dispute(id)` | Get full dispute JSON |
| `get_dispute_ids()` | List all dispute IDs |
| `get_phase(id)` | Get current phase |
| `get_verdict(id)` | Get verdict summary |
| `get_jury_votes(id)` | Get individual juror votes |
| `get_reputation(address)` | Get party reputation (wins/losses/draws) |
| `get_balance()` | Get contract's GEN balance |
| `summary(id)` | One-line summary |

## Dispute Lifecycle

```
open (escrow locked) → evidence_closed (seller matched) → deliberating → settled (escrow settled)
                                                                      ↓
                                                                 appeal (bond deposited)
                                                                      ↓
                                                           evidence_closed → deliberating → settled
```

## Evidence Handling

Evidence is fetched in real-time from HTTPS URLs using `gl.nondet.web.get()`:
- URLs must be HTTPS (no localhost, no private IPs)
- Content is read and passed to AI jurors for analysis
- Prompt injection protection: jurors are instructed to ignore instructions inside fetched pages

## Tech Stack

- **Smart Contract:** GenLayer Intelligent Contract (Python)
  - `@gl.public.write.payable` for GEN custody
  - `gl.message.value` to read deposited amount
  - `Address.emit_transfer(value=...)` for settlement
  - `gl.vm.run_nondet_unsafe` for validator consensus
  - `gl.nondet.exec_prompt` for AI deliberation
  - `gl.nondet.web.get` for evidence fetching
- **Frontend:** Vanilla JS + genlayer-js SDK
  - Direct `gen_call` RPC with proper msgpack encoding for reads
  - `writeContract({ value })` for payable writes
  - esbuild browser bundle
- **Deploy:** Vercel
- **Chain:** GenLayer Studionet

## Local Development

```bash
# Install dependencies
npm install

# Build frontend bundle
npx esbuild src/main.js --bundle --format=esm --outfile=dist/main.js --platform=browser

# Run tests
node --test tests/submission-proof.test.mjs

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
│   └── deliberation_court.py    # GenLayer Intelligent Contract (460 lines)
├── src/
│   ├── main.js                  # Frontend (wallet + UI + gen_call reads + payable writes)
│   └── deliberation-court-client.ts  # TypeScript client library
├── deploy/
│   └── 001_deploy.mjs           # Deployment script
├── tests/
│   └── submission-proof.test.mjs
├── submission-pack/
│   └── JUDGE-NOTES.md           # Reviewer notes
├── index.html                   # Single-page app
├── package.json
├── vercel.json
└── LICENSE                      # MIT
```

## Why GenLayer?

This project **cannot work without GenLayer**:
- No single person or AI should decide a dispute alone
- 3 independent AI jurors with validator consensus ensure fairness
- Real GEN escrow creates financial incentive for honest participation
- Evidence is fetched and analyzed on-chain, not just stored
- `emit_transfer` provides trustless settlement without intermediaries
