# 🏛️ Deliberation Court

Real marketplace dispute resolution on GenLayer — 3 AI jurors, majority vote, GEN escrow custody, automatic settlement.

**Live:** https://deliberation-court.vercel.app/  
**Contract:** `0xC9319bFD740Bcc90BFD7Bc75A36f591EC3a1Ea1C` (Studionet 61999)

## How It Works

```
Buyer opens dispute → Seller responds → 3 AI Jurors deliberate → Majority verdict → Appeal window → Finalize settlement
+ deposits GEN escrow      + matches escrow       (independent analysis)    (refund %)        (hold)         (emit_transfer)
```

### 1. Open Dispute (Buyer) — `@gl.public.write.payable`
- Files a dispute with product details, complaint, and evidence URLs
- **Sends real GEN as escrow** via `gl.message.value`
- Dispute ID must be ≥ 4 characters
- Evidence URLs must be HTTPS (no private IPs)

### 2. Buyer Withdraw — `@gl.public.write`
- Buyer can **withdraw escrow at any time before seller responds**
- Escrow is reversible through the response window
- Sets phase to `withdrawn`, returns 100% to buyer

### 3. Claim Timeout — `@gl.public.write`
- If seller doesn't respond past the deadline, buyer can **claim timeout refund**
- Completes without reverting — safe to call
- Returns full escrow to buyer via `emit_transfer`

### 4. Seller Response — `@gl.public.write.payable`
- Responds with defense and evidence URLs
- **Must match buyer's escrow** by sending GEN
- If seller doesn't respond → buyer can claim timeout (see #3)

### 5. 3-Jury Deliberation
- 3 independent AI jurors analyze ALL evidence from both sides
- Each juror runs through `gl.vm.run_nondet_unsafe(leader, validator)` consensus
- Validator re-runs the same AI prompt independently and checks verdict match + refund % tolerance (±25%)
- Majority vote determines outcome: `full_refund` / `partial_refund` / `no_refund`

### 6. Automatic Settlement — `Address.emit_transfer()`
- **full_refund**: buyer gets 100% (both escrows)
- **no_refund**: seller gets 100% (both escrows)
- **partial_refund**: split by `refund_pct` (e.g. 60% → buyer gets 60%, seller gets 40%)

### 7. Appeal — `@gl.public.write.payable`
- Loser can appeal once with new evidence
- Must deposit appeal bond (GEN)
- Fresh jury re-deliberates

## Contract

| Field | Value |
|-------|-------|
| Network | GenLayer Studionet (Chain ID: 61999) |
| Contract | `0xC9319bFD740Bcc90BFD7Bc75A36f591EC3a1Ea1C` |
| RPC | `https://studio.genlayer.com/api` |
| Explorer | `https://explorer-studio.genlayer.com` |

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
| `buyer_withdraw(id)` | Buyer withdraws escrow before seller responds |
| `claim_timeout(id)` | Buyer claims timeout refund if seller didn't respond |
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
open (escrow locked) → withdrawn (buyer withdrew)
        ↓
evidence_closed (seller matched) → deliberating → settled (escrow settled)
        ↓                                            ↓
   claim_timeout (buyer)                      appeal (bond deposited)
        ↓                                            ↓
   settled (auto refund)                   evidence_closed → deliberating → settled
```

## Evidence Handling

Evidence is fetched in real-time from HTTPS URLs using `gl.nondet.web.get()`:
- URLs must be HTTPS (no localhost, no private IPs)
- Content is read and passed to AI jurors for analysis
- Prompt injection protection: jurors are instructed to ignore instructions inside fetched pages

## Frontend

- **Vanilla JS** + genlayer-js SDK
- Direct `gen_call` RPC with proper msgpack encoding for reads
- `writeContract({ value })` for payable writes
- **Waits for TX receipt** after writes — catches on-chain errors
- **Parses JSON-string** dispute results from contract
- Dispute ID validation (min 4 chars)
- Dark mode UI, 5 tabs: Open Dispute, Respond, Resolve, View, Log
- Wallet connection: OKX / MetaMask via `window.ethereum`

## Tech Stack

- **Smart Contract:** GenLayer Intelligent Contract (Python, 529 lines)
  - `@gl.public.write.payable` for GEN custody
  - `gl.message.value` to read deposited amount
  - `Address.emit_transfer(value=...)` for settlement
  - `gl.vm.run_nondet_unsafe` for leader-validator consensus
  - `gl.nondet.exec_prompt` for AI deliberation
  - `gl.nondet.web.get` for evidence fetching
- **Frontend:** Vanilla JS + genlayer-js SDK (esbuild browser bundle)
- **Deploy:** Vercel
- **Chain:** GenLayer Studionet

## Local Development

```bash
# Install dependencies
npm install

# Build frontend bundle
npm run build

# Run tests
npm test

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
│   └── deliberation_court.py    # GenLayer Intelligent Contract (529 lines)
├── src/
│   └── main.js                  # Frontend (wallet + UI + gen_call reads + payable writes)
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
- Buyer can withdraw or claim timeout — no funds locked without recourse
