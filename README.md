# MemeVeil — Private Launch Plans for Four.meme Creators

**BNB Chain Privacy Hackathon · Four.meme track ("Private Moves, Public Memes")**

Memecoins are public. Team allocation plans usually are not — until a creator
quietly dumps. MemeVeil flips the default: the creator **seals the team
allocation + unlock schedule into a cryptographic commitment before launch**,
and reveals it selectively at milestones, with proof it never changed.

## How it works

1. **Seal** — creator enters token, team allocation %, and unlock tranches
   (label, date, %). The app stores a salted SHA-256 commitment and returns an
   owner code. The public view shows only token, commitment hash, status, and
   milestone **dates** — never allocation numbers.
2. **Grant** — at a milestone the creator issues a **one-time reveal code**
   (10-minute expiry, read-only, one plan).
3. **Reveal + verify** — the community member sees the full plan plus salt and
   can re-verify: `POST /api/verify` recomputes the commitment. A tampered
   plan (e.g. allocation quietly raised) fails verification.

Optional binding: paste the Four.meme token address and the public plan links
straight to `four.meme/token/<address>`. The app also shows **live hot tokens**
read-only from the public Four.meme API (`POST /meme-api/v1/public/token/search`,
no login) so judges see real ecosystem data next to sealed plans.

## Who sees what

| | Public | Community w/ reveal code | Creator |
|---|---|---|---|
| Token + milestone dates | ✅ | ✅ | ✅ |
| Commitment hash | ✅ | ✅ | ✅ |
| Team allocation % | 🔒 hidden | ✅ after reveal | ✅ |
| Tranche sizes | 🔒 hidden | ✅ after reveal | ✅ |
| Verify plan unchanged | — | ✅ commitment check | ✅ |
| Change the plan | ❌ | ❌ | ❌ commitment binds |

**What is private:** allocation % and tranche sizes until reveal.
**Who can still see:** the creator always; code holders after a grant.
**How rules are verified:** commitment recomputation (`/api/verify`) — no trust
in the creator or in MemeVeil's server copy of the plan.

## Honest demo label

Demo commitments live **offchain in memory**; no token is launched and no funds
move. The production anchor is `contracts/MemeVeilAnchor.sol` — a BSC commitment
registry (`anchor` / `verify` / `markRevealed`) so the hash is timestamped
onchain before launch. A real Four.meme launch needs mainnet BNB and is
deliberately out of scope for this demo.

## Run / test

```bash
npm start        # http://localhost:3200
npm test         # 13 checks: seal hides alloc, reveal, one-time code, tamper fails
```

## Architecture

```mermaid
flowchart LR
  C[Creator] -->|seal plan| A[MemeVeil]
  A -->|public| P[Hash + dates only]
  C -->|one-time code| M[Community]
  M -->|reveal + verify| A
  A -->|read-only| F[Four.meme public API]
  A -.->|production| B[MemeVeilAnchor on BSC]
```
