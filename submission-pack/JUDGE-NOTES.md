# Judge Notes — Deliberation Court

## Architecture
- 3 independent AI jurors analyze ALL evidence
- Majority vote determines outcome
- Dual escrow: buyer + seller both deposit
- Reputation tracking per address
- Automatic settlement on resolution

## Key Differentiators
- NOT a token betting market
- NOT a single-AI-call verdict
- Each juror runs separate consensus
- Evidence fetched from URLs in real-time
- Fair, transparent, trustless resolution

## Contract Functions
- `open_dispute` — Buyer files complaint + escrow
- `seller_respond` — Seller defends + matches escrow
- `resolve` — 3-jury deliberation + settlement
- `appeal` — Loser appeals with new evidence
- `get_dispute` — Read dispute state
- `get_dispute_ids` — List all disputes
- `get_reputation` — Check address reputation

## Technical Stack
- GenLayer Intelligent Contract (Python)
- genlayer-js SDK for browser interaction
- Vercel deployment with esbuild bundling
- OKX Wallet / MetaMask support
