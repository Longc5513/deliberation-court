# Judge Notes — Deliberation Court

## Architecture
- 3 independent AI jurors analyze ALL evidence
- Majority vote determines outcome
- **Real GEN escrow**: buyer + seller both deposit GEN (payable methods)
- **Automatic settlement**: winner gets escrow via `emit_transfer`
- Reputation tracking per address
- Appeal with new evidence (1 chance, must deposit bond)

## Key Differentiators
- NOT a token betting market
- NOT a single-AI-call verdict
- Each juror runs separate consensus (`gl.vm.run_nondet_unsafe`)
- Evidence fetched from URLs in real-time (`gl.nondet.web.get`)
- Fair, transparent, trustless resolution
- **Real value custody**: GEN locked in contract, settled automatically

## Escrow Flow
1. Buyer calls `open_dispute` + sends GEN → locked in contract
2. Seller calls `seller_respond` + matches escrow → locked in contract
3. `resolve` runs 3-jury deliberation → verdict determines split:
   - `full_refund`: buyer gets 100% (both escrows)
   - `no_refund`: seller gets 100% (both escrows)
   - `partial_refund`: split by `refund_pct`
4. Appeal: loser deposits new bond, fresh jury re-deliberates

## Contract Functions
- `open_dispute` (payable) — Buyer files complaint + deposits GEN escrow
- `seller_respond` (payable) — Seller defends + matches escrow
- `resolve` — 3-jury deliberation + automatic settlement via `emit_transfer`
- `appeal` (payable) — Loser appeals with new evidence + bond
- `get_dispute` — Read dispute state
- `get_dispute_ids` — List all disputes
- `get_reputation` — Check address reputation
- `get_balance` — Check contract's GEN balance

## Validator Consensus
Each juror runs through `gl.vm.run_nondet_unsafe(leader_fn, validator_fn)`:
- Leader produces verdict from AI prompt
- Validator re-runs same prompt independently
- Passes only if verdicts match AND refund % within 25%

## Technical Stack
- GenLayer Intelligent Contract (Python)
- `@gl.public.write.payable` for real GEN custody
- `gl.message.value` to read deposited amount
- `Address.emit_transfer(value=...)` for settlement
- genlayer-js SDK for browser interaction
- Direct `gen_call` RPC for reads (proper msgpack encoding)
- Vercel deployment with esbuild bundling
- OKX Wallet / MetaMask support
