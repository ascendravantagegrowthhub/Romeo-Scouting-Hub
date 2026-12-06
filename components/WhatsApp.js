"use client";
import { useEffect, useRef, useState } from "react";

const DAY = 864e5;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const post = async (path, body) => {
  const r = await fetch(path, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body || {}) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.error || "Request failed (" + r.status + ")");
  return j;
};

export default function WhatsApp({ leads, patch, isBlocked, onScan, queuedCount, scanning, prog }) {
  const [s, setS] = useState({ offer: "", signature: "", optout: "", tone: "friendly", langMode: "auto", baseWa: "" });
  const [loaded, setLoaded] = useState(false);
  const [incl, setIncl] = useState(true);
  const [msg, setMsg] = useState("");
  const [prep, setPrep] = useState(false);
  const [pp, setPp] = useState({ done: 0, total: 0 });
  const [sendMode, setSendMode] = useState(false);
  const leadsRef = useRef(leads);
  const stopRef = useRef(false);
  leadsRef.current = leads;

  useEffect(() => { try { const v = localStorage.getItem("ss-out"); if (v) setS((x) => ({ ...x, ...JSON.parse(v) })); } catch {} setLoaded(true); }, []);
  useEffect(() => { if (!loaded) return; try { const cur = JSON.parse(localStorage.getItem("ss-out") || "{}"); cur.baseWa = s.baseWa; localStorage.setItem("ss-out", JSON.stringify(cur)); } catch {} }, [s.baseWa, loaded]);

  const bad = (l) => l.badNums || [];
  const nums = (l) => [l.wa, ...(l.phones || []), l.phone].filter((n, i, a) => n && a.indexOf(n) === i && !bad(l).includes(n));
  const num = (l) => nums(l)[0] || "";
  const confirmed = (l) => !!l.wa && num(l) === l.wa;
  const st = (l) => l.w?.status || "none";

  const shop = leads.filter((l) => l.isShopify && l.scan === "done" && !l.waStage && !isBlocked(l));
  const list = shop.filter((l) => num(l) && (confirmed(l) || incl)).sort((a, b) => (confirmed(b) ? 1 : 0) - (confirmed(a) ? 1 : 0) || (b.score ?? 0) - (a.score ?? 0));
  const ready = list.filter((l) => ["ready", "opened"].includes(st(l)));
  const todo = list.filter((l) => ["none", "error"].includes(st(l)));
  const nWa = shop.filter((l) => confirmed(l)).length;
  const nPhone = shop.filter((l) => num(l) && !confirmed(l)).length;
  const nNone = shop.filter((l) => !num(l)).length;
  const today = leads.filter((l) => l.waAt && Date.now() - l.waAt < DAY).length;
  const sender = (s.signature || "").split("\n")[0].trim();
  const setW = (l, f) => patch(l.domain, { w: { ...(leadsRef.current.find((x) => x.domain === l.domain)?.w || {}), ...f } });
  const cur = ready[0];

  async function draft(l) {
    setW(l, { status: "drafting", error: "" });
    try {
      const d = await post("/api/draft", { channel: "whatsapp", domain: l.site || l.domain, name: l.name, niche: l.niche, title: l.title, profile: l.profile, offer: s.offer, tone: s.tone, langMode: s.langMode, optout: s.optout, sender, base: s.baseWa });
      const opt = s.langMode === "auto" && d.optout ? d.optout : s.optout;
      setW(l, { status: "ready", body: [d.body.trim(), (opt || "").trim()].filter(Boolean).join("\n\n"), angle: d.angle, error: "" });
    } catch (e) { setW(l, { status: "error", error: e.message }); }
  }

  async function prepareAll() {
    if ((s.offer || "").trim().length < 15) return setMsg("Fill in “Your offer” in the Outreach tab first. WhatsApp messages use the same offer.");
    setMsg(""); setPrep(true); stopRef.current = false;
    const items = todo.slice();
    setPp({ done: 0, total: items.length });
    let i = 0;
    for (const l of items) {
      if (stopRef.current) break;
      await draft(l);
      setPp({ done: ++i, total: items.length });
      await sleep(3000);
    }
    setPrep(false);
  }

  async function makeBase() {
    if ((s.offer || "").trim().length < 15) return setMsg("Fill in “Your offer” in the Outreach tab first.");
    setMsg("Writing your base message…");
    try { const d = await post("/api/draft", { mode: "base", channel: "whatsapp", offer: s.offer, tone: s.tone }); setS((x) => ({ ...x, baseWa: d.body })); setMsg("Base message ready. Edit it to sound like you."); }
    catch (e) { setMsg(e.message); }
  }

  function open(l) {
    window.open(`https://wa.me/${num(l).replace(/\D/g, "")}?text=${encodeURIComponent(l.w.body)}`, "_blank", "noopener");
    setW(l, { status: "opened" });
  }
  const sent = (l) => patch(l.domain, { waStage: "done", waAt: Date.now(), stage: l.stage === "new" ? "contacted" : l.stage, contactedAt: l.contactedAt || Date.now() });
  // Not on WhatsApp: move on to the store's next number, or finish with the store if there is none.
  const notOn = (l) => patch(l.domain, { badNums: [...bad(l), num(l)], ...(nums(l).length > 1 ? { w: { ...(l.w || {}), status: "ready" } } : { waStage: "skip" }) });

  return (
    <>
      <div className="card">
        <h2>1. Scan and check</h2>
        <p className="h">Romeo Hub scans each store and collects the phone and WhatsApp numbers it lists. A store that publishes a WhatsApp link is confirmed on WhatsApp. Other numbers are tried when you open them.</p>
        <div className="stat"><div><b>{nWa}</b>list WhatsApp</div><div><b>{nPhone}</b>phone only</div><div><b>{nNone}</b>no number found</div><div><b>{queuedCount}</b>waiting to scan</div></div>
        {(scanning || prog?.total > 0) && <div className="bar"><i style={{ width: (prog.total ? (prog.done / prog.total) * 100 : 0) + "%" }} /></div>}
        <button className="b" disabled={scanning || !queuedCount} onClick={onScan}>{scanning ? `Scanning ${prog.done} of ${prog.total}…` : `Scan ${queuedCount} stores`}</button>
        <label><input type="checkbox" checked={incl} onChange={(e) => setIncl(e.target.checked)} /> Include stores that only list a phone number</label>
      </div>

      <div className="card">
        <h2>2. Prepare the messages</h2>
        <label htmlFor="bw">Your base message (every store’s message is built from it)</label>
        <textarea id="bw" style={{ minHeight: 110 }} value={s.baseWa} onChange={(e) => setS({ ...s, baseWa: e.target.value })} placeholder={"Hi {{name}}, it’s Romeo.\n\n[STORE-SPECIFIC DETAIL]\n\nI help Shopify stores…\n\nWant me to send the idea?"} />
        <button className="b g" onClick={makeBase}>Draft it for me</button>
        <p className="h" style={{ margin: "0 0 8px" }}>Each message keeps your wording, adds one true detail about that store, and is written in the store’s language.</p>
        {msg && <div className="msg">{msg}</div>}
        <div className="stat"><div><b>{todo.length}</b>to write</div><div><b>{ready.length}</b>ready to send</div></div>
        {prep && <div className="bar"><i style={{ width: (pp.total ? (pp.done / pp.total) * 100 : 0) + "%" }} /></div>}
        <button className="b" disabled={prep || !todo.length} onClick={prepareAll}>{prep ? `Writing ${pp.done} of ${pp.total}…` : `Write all messages (${todo.length})`}</button>
        {prep && <button className="b g" onClick={() => { stopRef.current = true; }}>Stop</button>}
      </div>

      <div className="card">
        <h2>3. Send one by one</h2>
        <p className="h">{today} messaged in the last 24 hours. Keep it to about 20 to 30 a day and stop for anyone who asks.</p>
        {!sendMode && <button className="b" disabled={!ready.length} onClick={() => setSendMode(true)}>{ready.length ? `Start sending (${ready.length} ready)` : "Nothing ready yet"}</button>}
        {sendMode && (
          <>
            <button className="b g" onClick={() => setSendMode(false)}>Exit sending</button>
            {!cur ? <div className="empty">All prepared messages are done. Write more in step 2.</div> : (
              <div style={{ borderTop: "1px solid var(--line)", paddingTop: 12, marginTop: 6 }}>
                <div style={{ display: "flex", justifyContent: "space-between", gap: 8, flexWrap: "wrap" }}>
                  <div><span className="dom">{cur.site || cur.domain}</span> <span style={{ color: "var(--mute)", fontSize: 13 }}>{num(cur)}{nums(cur).length > 1 ? ` (+${nums(cur).length - 1} more)` : ""}</span></div>
                  <span className={"badge " + (confirmed(cur) ? "ok" : "warn")}>{confirmed(cur) ? "lists WhatsApp" : "phone only"}</span>
                </div>
                <p className="h" style={{ margin: "4px 0 0" }}>{ready.length} left including this one</p>
                <label>Message</label>
                <textarea style={{ minHeight: 170 }} value={cur.w?.body || ""} onChange={(e) => setW(cur, { body: e.target.value, status: "ready" })} />
                <div style={{ marginTop: 10 }}>
                  {st(cur) === "ready" && <button className="b" onClick={() => open(cur)}>Open in WhatsApp</button>}
                  {st(cur) === "opened" && <><button className="b" onClick={() => sent(cur)}>I sent it</button><button className="b g" onClick={() => open(cur)}>Open again</button></>}
                  <button className="b g" onClick={() => notOn(cur)}>Not on WhatsApp</button>
                  <button className="b g" onClick={() => patch(cur.domain, { waStage: "skip" })}>Skip</button>
                </div>
              </div>
            )}
          </>
        )}
      </div>

      {!sendMode && list.length > 0 && (
        <div className="card tw">
          <table style={{ minWidth: 420 }}>
            <thead><tr><th>Store</th><th>Number</th><th>Message</th></tr></thead>
            <tbody>{list.slice(0, 30).map((l) => (
              <tr key={l.domain}>
                <td><span className="dom">{l.site || l.domain}</span></td>
                <td style={{ fontSize: 13 }}>{num(l)} <span className={"badge " + (confirmed(l) ? "ok" : "warn")}>{confirmed(l) ? "WA" : "tel"}</span></td>
                <td style={{ fontSize: 13 }}>{st(l) === "error" ? <span title={l.w?.error} style={{ color: "var(--bad)" }}>failed</span> : st(l) === "none" ? "not written" : st(l)}</td>
              </tr>))}</tbody>
          </table>
        </div>
      )}
      {!list.length && <div className="card"><div className="empty">No numbers yet. Scan stores in step 1. Stores scanned before this update need scanning again.</div></div>}
    </>
  );
}
