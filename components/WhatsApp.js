"use client";
import { useEffect, useRef, useState } from "react";

const DAY = 864e5;
const post = async (path, body) => {
  const r = await fetch(path, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body || {}) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.error || "Request failed (" + r.status + ")");
  return j;
};

export default function WhatsApp({ leads, patch, isBlocked }) {
  const [s, setS] = useState({ offer: "", signature: "", optout: "", tone: "friendly", langMode: "auto" });
  const [incl, setIncl] = useState(false);
  const [vis, setVis] = useState(10);
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);
  const leadsRef = useRef(leads);
  leadsRef.current = leads;

  useEffect(() => { try { const v = localStorage.getItem("ss-out"); if (v) setS((x) => ({ ...x, ...JSON.parse(v) })); } catch {} }, []);

  const num = (l) => l.wa || l.phone;
  const list = leads
    .filter((l) => l.isShopify && !l.waStage && !isBlocked(l) && (l.wa || (incl && l.phone)))
    .sort((a, b) => (b.wa ? 1 : 0) - (a.wa ? 1 : 0) || (b.score ?? 0) - (a.score ?? 0));
  const nConfirmed = leads.filter((l) => l.isShopify && !l.waStage && l.wa).length;
  const nPhone = leads.filter((l) => l.isShopify && !l.waStage && !l.wa && l.phone).length;
  const today = leads.filter((l) => l.waAt && Date.now() - l.waAt < DAY).length;
  const sender = (s.signature || "").split("\n")[0].trim();
  const setW = (l, f) => patch(l.domain, { w: { ...(leadsRef.current.find((x) => x.domain === l.domain)?.w || {}), ...f } });

  async function draft(l) {
    if ((s.offer || "").trim().length < 15) return setMsg("Fill in “Your offer” in the Outreach tab first. WhatsApp messages use the same offer.");
    setMsg(""); setW(l, { status: "drafting", error: "" });
    try {
      const d = await post("/api/draft", { channel: "whatsapp", domain: l.site || l.domain, name: l.name, niche: l.niche, title: l.title, profile: l.profile, offer: s.offer, tone: s.tone, langMode: s.langMode, optout: s.optout, sender });
      const opt = s.langMode === "auto" && d.optout ? d.optout : s.optout;
      setW(l, { status: "ready", body: [d.body.trim(), (opt || "").trim()].filter(Boolean).join("\n\n"), angle: d.angle, error: "" });
    } catch (e) { setW(l, { status: "error", error: e.message }); }
  }

  async function draftAll() {
    setBusy(true);
    for (const l of list.slice(0, 10)) { if (!l.w?.body) { await draft(l); await new Promise((r) => setTimeout(r, 3000)); } }
    setBusy(false);
  }

  function open(l) {
    const digits = num(l).replace(/\D/g, "");
    window.open(`https://wa.me/${digits}?text=${encodeURIComponent(l.w.body)}`, "_blank", "noopener");
    setW(l, { status: "opened" });
  }

  const sent = (l) => patch(l.domain, { waStage: "done", waAt: Date.now(), stage: l.stage === "new" ? "contacted" : l.stage, contactedAt: l.contactedAt || Date.now() });
  const notOn = (l) => patch(l.domain, { waStage: "skip", wa: "", phone: l.wa === num(l) ? l.phone : "" });

  return (
    <>
      <div className="card">
        <h2>WhatsApp</h2>
        <p className="h">For each store, Romeo Hub finds the phone and WhatsApp numbers the store lists on its own site, writes a short personalized message in the store’s language, and opens it in your WhatsApp with the text ready. You tap send yourself.</p>
        <div className="stat"><div><b>{nConfirmed}</b>list WhatsApp</div><div><b>{nPhone}</b>phone only</div><div><b>{today}</b>messaged in 24h</div></div>
        <label><input type="checkbox" checked={incl} onChange={(e) => setIncl(e.target.checked)} /> Also show stores that only list a phone number</label>
        <p className="note"><b>List WhatsApp</b> means the store itself publishes a WhatsApp link, so the number is on WhatsApp. <b>Phone only</b> numbers may or may not be, and WhatsApp tells you when you tap Open. Message a few stores a day, one at a time, and respect anyone who asks you to stop. Mass messaging gets WhatsApp numbers banned.</p>
        {msg && <div className="msg">{msg}</div>}
        <button className="b" disabled={busy || !list.length} onClick={draftAll}>{busy ? "Writing…" : "Write the next 10 messages"}</button>
      </div>

      {list.slice(0, vis).map((l) => {
        const w = l.w || {}, k = w.status || "none";
        return (
          <div className="card" key={l.domain}>
            <div style={{ display: "flex", justifyContent: "space-between", gap: 8, flexWrap: "wrap" }}>
              <div><span className="dom">{l.site || l.domain}</span> <span style={{ color: "var(--mute)", fontSize: 13 }}>{num(l)}</span></div>
              <span className={"badge " + (l.wa ? "ok" : "warn")}>{l.wa ? "lists WhatsApp" : "phone only"}</span>
            </div>
            {w.angle && <p className="h" style={{ margin: "6px 0 0" }}>Hook: {w.angle}</p>}
            {w.error && <p className="note">{w.error}</p>}
            {["ready", "opened"].includes(k) && <><label>Message</label><textarea style={{ minHeight: 150 }} value={w.body || ""} onChange={(e) => setW(l, { body: e.target.value, status: "ready" })} /></>}
            <div style={{ marginTop: 10 }}>
              {["none", "error"].includes(k) && <button className="b" disabled={busy} onClick={() => draft(l)}>Write message</button>}
              {k === "drafting" && <span className="h">Writing…</span>}
              {k === "ready" && <><button className="b" onClick={() => open(l)}>Open in WhatsApp</button><button className="b g" onClick={() => draft(l)}>Rewrite</button></>}
              {k === "opened" && <><button className="b" onClick={() => sent(l)}>I sent it</button><button className="b g" onClick={() => open(l)}>Open again</button></>}
              {["ready", "opened"].includes(k) && <button className="b g" onClick={() => notOn(l)}>Not on WhatsApp</button>}
              <button className="b g" onClick={() => patch(l.domain, { waStage: "skip" })}>Skip</button>
            </div>
          </div>
        );
      })}
      {list.length > vis && <button className="b g" onClick={() => setVis(vis + 10)}>Show more ({list.length - vis})</button>}
      {!list.length && <div className="card"><div className="empty">No numbers yet. Scan stores, and any store that publishes a WhatsApp link shows up here. Stores scanned before this update need to be scanned again.</div></div>}
    </>
  );
}
