import http from "node:http";
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const dir = path.dirname(fileURLToPath(import.meta.url));
const html = fs.readFileSync(path.join(dir, "index.html"), "utf8");

// MemeVeil — private launch plans for Four.meme creators.
// The creator locks team allocation + unlock schedule into a salted SHA-256
// commitment. Public sees only: token, commitment hash, status, milestone
// dates. Allocation numbers stay hidden until the creator grants a one-time
// reveal code (selective disclosure). Anyone holding revealed data + salt can
// re-verify the commitment — the creator cannot quietly change the plan.
// HONEST LABEL: demo commitments live offchain in memory; no token is launched
// and no funds move. The production anchor is contracts/MemeVeilAnchor.sol
// (commitment registry on BSC). Live Four.meme token data below is read-only
// from the public Four.meme API (no login, no trading).
const hash = (s) => crypto.createHash("sha256").update(s).digest("hex");
const canonical = (p) => JSON.stringify({
  creator: p.creator, tokenName: p.tokenName, symbol: p.symbol,
  tokenAddress: p.tokenAddress || "", teamAllocPct: p.teamAllocPct,
  tranches: p.tranches.map(t => ({ label: t.label, date: t.date, pct: t.pct })),
});
const commit = (p, salt) => hash(canonical(p) + ":" + salt);

const plans = new Map(); // id -> { plan, salt, commitment, ownerHash, createdAt, reveals }
const revealCodes = new Map(); // codeHash -> { planId, expiry }
let seq = 0;

const json = (res, code, obj) => { res.writeHead(code, { "content-type": "application/json" }); res.end(JSON.stringify(obj)); };
const body = (req) => new Promise((r) => { let b = ""; req.on("data", (c) => b += c); req.on("end", () => { try { r(JSON.parse(b || "{}")); } catch { r({}); } }); });
const publicView = (id, e) => ({
  id, tokenName: e.plan.tokenName, symbol: e.plan.symbol,
  tokenAddress: e.plan.tokenAddress || null,
  fourmeme: e.plan.tokenAddress ? `https://four.meme/token/${e.plan.tokenAddress}` : null,
  commitment: e.commitment, status: "sealed",
  milestones: e.plan.tranches.map(t => ({ label: t.label, date: t.date })), // dates public, pct hidden
  reveals: e.reveals, createdAt: e.createdAt,
  hidden: "team allocation % and tranche sizes",
});

export const handler = async (req, res) => {
  const u = new URL(req.url, "http://x");
  if (u.pathname === "/") { res.writeHead(200, { "content-type": "text/html" }); return res.end(html); }
  if (u.pathname === "/api/health")
    return json(res, 200, { ok: true, app: "MemeVeil", track: "Four.meme — Private Moves, Public Memes", plans: plans.size, demo: "offchain commitments, no launch, no funds" });
  if (u.pathname === "/api/public") // what the world sees: hash + dates, never allocation
    return json(res, 200, { plans: [...plans.entries()].map(([id, e]) => publicView(id, e)) });
  if (u.pathname === "/api/plan" && req.method === "POST") {
    const p = await body(req);
    const tranches = Array.isArray(p.tranches) ? p.tranches.filter(t => t && t.label && t.date && t.pct > 0) : [];
    if (!p.creator || !p.tokenName || !p.symbol || !(p.teamAllocPct > 0 && p.teamAllocPct <= 100) || !tranches.length)
      return json(res, 400, { error: "creator, tokenName, symbol, teamAllocPct (0-100) and >=1 tranche required" });
    const sum = tranches.reduce((a, t) => a + Number(t.pct), 0);
    if (Math.abs(sum - 100) > 0.001) return json(res, 400, { error: `tranche pct must sum to 100 (got ${sum})` });
    if (p.tokenAddress && !/^0x[0-9a-fA-F]{40}$/.test(p.tokenAddress))
      return json(res, 400, { error: "tokenAddress must be a BSC address" });
    const plan = { creator: String(p.creator), tokenName: String(p.tokenName), symbol: String(p.symbol),
      tokenAddress: p.tokenAddress || "", teamAllocPct: Number(p.teamAllocPct),
      tranches: tranches.map(t => ({ label: String(t.label), date: String(t.date), pct: Number(t.pct) })) };
    const salt = crypto.randomBytes(16).toString("hex");
    const ownerCode = crypto.randomBytes(6).toString("hex");
    const id = "mv-" + (++seq);
    const e = { plan, salt, commitment: commit(plan, salt), ownerHash: hash(ownerCode), createdAt: new Date().toISOString(), reveals: 0 };
    plans.set(id, e);
    return json(res, 200, { ...publicView(id, e), ownerCode,
      note: "keep ownerCode: it grants reveal codes. Allocation is NOT in the public view." });
  }
  if (u.pathname === "/api/grant" && req.method === "POST") { // creator issues one-time reveal code
    const { id, ownerCode } = await body(req);
    const e = plans.get(id);
    if (!e) return json(res, 404, { error: "plan not found" });
    if (hash(ownerCode || "") !== e.ownerHash) return json(res, 403, { error: "owner code invalid" });
    const code = crypto.randomBytes(4).toString("hex");
    revealCodes.set(hash(code), { planId: id, expiry: Date.now() + 10 * 60 * 1000 });
    return json(res, 200, { revealCode: code, expiresInMinutes: 10, scope: "one plan, one reveal, read-only" });
  }
  if (u.pathname === "/api/reveal" && req.method === "POST") { // selective disclosure
    const { code } = await body(req);
    const grant = revealCodes.get(hash(code || ""));
    if (!grant || grant.expiry < Date.now()) return json(res, 403, { error: "reveal code invalid or expired" });
    revealCodes.delete(hash(code)); // one-time
    const e = plans.get(grant.planId);
    e.reveals++;
    return json(res, 200, { id: grant.planId, plan: e.plan, salt: e.salt, commitment: e.commitment,
      verified: commit(e.plan, e.salt) === e.commitment,
      note: "verify it yourself: POST /api/verify with this plan + salt + commitment" });
  }
  if (u.pathname === "/api/verify" && req.method === "POST") { // anyone can check revealed data
    const { plan, salt, commitment } = await body(req);
    if (!plan || !salt || !commitment) return json(res, 400, { error: "plan, salt, commitment required" });
    return json(res, 200, { verified: commit(plan, salt) === commitment });
  }
  if (u.pathname === "/api/fourmeme/hot") { // live read-only Four.meme data, no login
    try {
      const r = await fetch("https://four.meme/meme-api/v1/public/token/search", {
        method: "POST", headers: { "content-type": "application/json", accept: "application/json",
          "user-agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36",
          origin: "https://four.meme", referer: "https://four.meme/" },
        body: JSON.stringify({ type: "HOT", listType: "NOR", pageIndex: 1, pageSize: 5, status: "ALL", sort: "DESC" }),
        signal: AbortSignal.timeout(8000),
      });
      const d = await r.json();
      if (!Array.isArray(d.data)) throw new Error("unexpected four.meme response");
      const tokens = (d.data || []).map(t => ({ name: String(t.name).slice(0, 40), symbol: String(t.symbol).slice(0, 16),
        tokenAddress: t.tokenAddress, progress: Number(t.progress), holders: t.hold, status: t.status }));
      return json(res, 200, { source: "four.meme public API (read-only)", tokens });
    } catch (err) { // honest fallback: real snapshot, labelled with fetch time
      try {
        const snap = JSON.parse(fs.readFileSync(path.join(dir, "snapshot.json"), "utf8"));
        return json(res, 200, { source: `four.meme public API snapshot ${snap.fetchedAt} (live fetch blocked from this host)`, tokens: snap.tokens });
      } catch { return json(res, 502, { error: "four.meme API unreachable", detail: String(err).slice(0, 120) }); }
    }
  }
  json(res, 404, { error: "not found" });
};

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const port = process.env.PORT || 3200;
  http.createServer(handler).listen(port, () => console.log("MemeVeil on", port));
}
