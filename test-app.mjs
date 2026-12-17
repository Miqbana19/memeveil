import { handler } from "./app/server.mjs";
import http from "node:http";
const srv = http.createServer(handler).listen(0);
const base = `http://127.0.0.1:${srv.address().port}`;
const post = async (p, b) => (await fetch(base + p, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(b) })).json();
const get = async (p) => (await fetch(base + p)).json();
const checks = [];
const t = (name, ok) => checks.push([name, !!ok]);

t("health", (await get("/api/health")).ok);
const sealed = await post("/api/plan", { creator: "ana", tokenName: "VeilCat", symbol: "VCAT", teamAllocPct: 12,
  tranches: [{ label: "TGE", date: "2027-01-20", pct: 25 }, { label: "M6", date: "2027-07-20", pct: 75 }] });
t("seal returns commitment+ownerCode", sealed.commitment?.length === 64 && !!sealed.ownerCode);
t("seal response hides alloc", sealed.teamAllocPct===undefined && sealed.milestones.every(m=>m.pct===undefined));
const pub = await get("/api/public");
t("public lists plan", pub.plans.length === 1 && pub.plans[0].symbol === "VCAT");
t("public hides allocation", pub.plans[0].teamAllocPct===undefined && pub.plans[0].milestones.every(m=>m.pct===undefined));
t("public shows dates+hash", pub.plans[0].milestones[0].date === "2027-01-20" && pub.plans[0].commitment === sealed.commitment);
t("bad tranche sum rejected", !!(await post("/api/plan", { creator: "x", tokenName: "y", symbol: "Y", teamAllocPct: 5,
  tranches: [{ label: "a", date: "2027-01-01", pct: 50 }] })).error);
t("grant wrong owner denied", !!(await post("/api/grant", { id: sealed.id, ownerCode: "wrong" })).error);
const { revealCode } = await post("/api/grant", { id: sealed.id, ownerCode: sealed.ownerCode });
const rev = await post("/api/reveal", { code: revealCode });
t("reveal shows alloc 12", rev.plan.teamAllocPct === 12 && rev.plan.tranches[1].pct === 75);
t("reveal verified", rev.verified === true);
t("reveal code one-time", !!(await post("/api/reveal", { code: revealCode })).error);
t("verify endpoint true", (await post("/api/verify", { plan: rev.plan, salt: rev.salt, commitment: rev.commitment })).verified);
const tampered = { ...rev.plan, teamAllocPct: 40 };
t("tampered plan fails verify", !(await post("/api/verify", { plan: tampered, salt: rev.salt, commitment: rev.commitment })).verified);
checks.forEach(([n, ok]) => console.log(ok, n));
console.log(`${checks.filter(c => c[1]).length}/${checks.length}`);
srv.close();
process.exit(checks.every(c => c[1]) ? 0 : 1);
