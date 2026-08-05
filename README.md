# 🏛️ Deliberation Court

Real marketplace dispute resolution on GenLayer — 3 AI jurors, majority vote, GEN escrow custody with appeal window, automatic settlement.

**Live:** https://deliberation-court-six.vercel.app/  
**Contract:** `0x7Cb72B9FB830d454Ff822D21663ED1a277Dfc7fF` (Studionet 61999)  
**Explorer:** https://explorer-studio.genlayer.com/address/0x7Cb72B9FB830d454Ff822D21663ED1a277Dfc7fF  
**Deploy TX:** https://explorer-studio.genlayer.com/tx/0xff0a78b0418cf48f2a14c3e71891c558101c4fcf9a300ae85e7d3a70e38e665a

## How It Works

```
Buyer opens dispute → Seller responds → 3 AI Jurors deliberate → Majority verdict → Appeal window → Finalize settlement
+ deposits GEN escrow      + matches escrow       (independent analysis)    (refund %)        (hold 1440 blocks) (emit_transfer)
```

## Escrow Lifecycle (Fail-Closed)

The escrow is NEVER settled immediately after verdict. Funds are held during an appeal window:

1. **resolve()** → sets phase to `resolved`, records `appeal_deadline` (1440 blocks). Escrow stays locked.
2. **appeal()** → loser can appeal within the window. Must deposit appeal bond. Re-triggers deliberation.
3. **finalize()** → anyone can call AFTER appeal window expires. Settles escrow to winner via `emit_transfer`.
4. **claim_timeout()** → ONLY works when phase is `open` AND deadline passed. Seller response prevents timeout.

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
- **Only callable when phase is `open`** — seller response prevents timeout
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
- **Escrow is NOT settled here** — sets phase to `resolved` with appeal deadline

### 6. Appeal Window
- After verdict, escrow is held for `APPEAL_WINDOW = 1440` blocks (~24 hours)
- Loser can appeal once with new evidence + appeal bond
- Fresh jury re-deliberates with new evidence
- If window expires without appeal → call `finalize()`

### 7. Finalize Settlement — `@gl.public.write`
- Settles escrow AFTER appeal window expires
- **full_refund**: buyer gets 100% (both escrows)
- **no_refund**: seller gets 100% (both escrows)
- **partial_refund**: split by `refund_pct` (e.g. 60% → buyer gets 60%, seller gets 40%)
- Anyone can call this — permissionless finalization

## Contract

| Field | Value |
|-------|-------|
| Network | GenLayer Studionet (Chain ID: 61999) |
| Contract | `0x7Cb72B9FB830d454Ff822D21663ED1a277Dfc7fF` |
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
| `claim_timeout(id)` | Buyer claims timeout refund if seller didn't respond (open phase only) |
| `resolve(id)` | Run 3-jury deliberation → sets resolved phase (no settlement) |
| `finalize(id)` | Settle escrow after appeal window expires |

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
evidence_closed (seller matched) → deliberating → resolved (escrow HELD, appeal window starts)
        ↓                                                        ↓
   claim_timeout (buyer only)                           appeal (bond deposited)
   (open phase only)                                           ↓
                                                       evidence_closed → deliberating → resolved
                                                                                        ↓
                                                                                finalize (escrow settled)
```

## Key Safety Properties

1. **Escrow never settles before appeal window** — `resolve()` only sets verdict, doesn't transfer funds
2. **claim_timeout scoped to open phase** — seller response prevents timeout claim
3. **Appeal window enforced** — `appeal()` checks `block_number <= appeal_deadline`
4. **finalize() is permissionless** — anyone can settle after window expires
5. **Real GEN transfers** — `emit_transfer()` on every settlement path

## Project Structure

```
deliberation-court/
├── contracts/
│   └── deliberation_court.py    # Intelligent Contract
├── src/
│   └── main.js                  # Frontend (standalone HTML+JS)
├── index.html                   # UI
├── dist/                        # Built output
├── tests/
│   └── test_deliberation.py     # Contract tests
├── README.md
└── vercel.json
```

## Author

- **Longc5513** — [GitHub](https://github.com/Longc5513)
