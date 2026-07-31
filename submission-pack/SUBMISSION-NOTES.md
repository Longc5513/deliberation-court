# Submission Notes — Deliberation Court

**Type:** Project
**Contract:** 0x8F1b58cBeADC7F02E69893fFa691739A2a1205A6
**Network:** GenLayer Studionet (Chain ID: 61999)
**Live:** https://deliberation-court.vercel.app/
**Repo:** https://github.com/Longc5513/deliberation-court

---

## What It Is

Deliberation Court is a marketplace dispute resolution platform where3 independent AI jurors analyze evidence from both sides, deliberate through GenLayer consensus, and automatically settle real GEN escrow based on majority vote.

A buyer opens a dispute and deposits GEN. The seller matches the escrow. Three AI jurors independently fetch and analyze all evidence URLs, then each juror runs through leader/validator consensus (`gl.vm.run_nondet_unsafe`). A majority verdict determines the split — full refund, partial refund, or no refund — and `emit_transfer` distributes the escrow trustlessly.

## Why GenLayer

This project cannot exist without GenLayer:

- **3-jury AI consensus** — Each juror runs independent leader/validator deliberation. The validator re-runs the same AI prompt and checks verdict match + refund % tolerance (±25%). No single AI call decides the outcome.
- **Real GEN custody** — `@gl.public.write.payable` locks buyer and seller GEN in the contract. Not internal accounting. Not counters. Real value.
- **Automatic settlement** — `Address.emit_transfer(value=...)` distributes escrow to winner. No intermediary. No manual withdrawal.
- **On-chain evidence analysis** — `gl.nondet.web.get()` fetches HTTPS evidence URLs in real-time. AI jurors analyze actual content, not just stored hashes.
- **Non-deterministic outcomes** — The same dispute can produce different verdicts across runs because each juror independently reasons through the evidence. This is the core of what GenLayer consensus enables.

## Contract Architecture (477 lines)

**Payable writes (GEN custody):**
- `open_dispute(id, seller, product, amount, complaint, evidence_csv)` — Buyer files complaint + deposits GEN escrow
- `seller_respond(id, defense, evidence_csv)` — Seller defends + must match buyer escrow
- `appeal(id, new_evidence_url)` — Loser appeals with new evidence + appeal bond

**Non-payable write:**
- `resolve(id)` — Runs 3-jury deliberation, settles escrow via `emit_transfer`

**View functions:**
- `get_dispute`, `get_dispute_ids`, `get_phase`, `get_verdict`, `get_jury_votes`, `get_reputation`, `get_balance`, `summary`

**Security:**
- URL validation: HTTPS-only, blocks localhost/private IPs (127.x, 192.168.x, 10.x, 172.16-31.x)
- Prompt injection protection: jurors instructed to ignore instructions inside fetched pages
- Role enforcement: only buyer can open, only seller can respond, only losing party can appeal
- Phase enforcement: actions locked to correct lifecycle stage
- Auto-refund if seller misses deadline

## Dispute Lifecycle

```
open (GEN locked) → evidence_closed (seller matched) → deliberating → settled (escrow distributed)
                                                                    ↓
                                                               appeal (bond deposited)
                                                                    ↓
                                                         evidence_closed → deliberating → settled
```

## Frontend

Single-page app with 5 tabs: Open Dispute, Respond, Resolve, View, Log.
- Real wallet connection (OKX / MetaMask) via `window.ethereum`
- GenLayer Studionet chain switching (`wallet_addEthereumChain`)
- Reads via direct `gen_call` RPC with msgpack encoding (not viem)
- Writes via `genlayer-js` `createClient.writeContract`
- Retry logic with exponential backoff for rate limits
- Dark mode UI, toast notifications, transaction log

## Test Suite

70 tests across 14 suites covering:
- Contract config validation
- Dispute ID normalization
- Evidence URL validation (HTTPS enforcement, private IP blocking)
- Verdict parsing (all fields, clamping, truncation)
- Majority voting (unanimous, split, tie scenarios)
- Escrow settlement math (no-lost-funds invariant)
- Validator consensus rules (verdict match + 25% tolerance)
- Dispute lifecycle phases and appeal limits
- Input validation for all write functions
- Reputation tracking (wins/losses/draws)
- GenLayer native feature verification

## Tech Stack

- **Contract:** Python GenLayer Intelligent Contract
- **Frontend:** Vanilla JS + genlayer-js SDK + esbuild
- **Deploy:** Vercel
- **Chain:** GenLayer Studionet
