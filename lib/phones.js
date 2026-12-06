// Finds business phone numbers and WhatsApp links a store publishes on its own pages.
const CC = { no: "47", de: "49", at: "43", ch: "41", fr: "33", es: "34", it: "39", nl: "31", be: "32", se: "46", dk: "45", fi: "358", pl: "48", pt: "351", uk: "44", ie: "353", au: "61", nz: "64", ng: "234", za: "27", in: "91", ae: "971", tr: "90", br: "55", mx: "52", sg: "65", my: "60", ph: "63", id: "62", gh: "233", ke: "254", eg: "20", sa: "966" };

function norm(raw, tld) {
  const s = String(raw).trim();
  let d = s.replace(/\D/g, "");
  if (s.startsWith("+") || s.startsWith("00")) {
    if (s.startsWith("00")) d = d.slice(2);
    return d.length >= 8 && d.length <= 15 ? "+" + d : "";
  }
  if (d.startsWith("0") && CC[tld]) {
    d = CC[tld] + d.replace(/^0+/, "");
    return d.length >= 9 && d.length <= 15 ? "+" + d : "";
  }
  return "";
}

const WA_RES = [/wa\.me\/\+?(\d{7,15})/gi, /whatsapp\.com\/send\/?\?[^"'\s>]*?phone=\+?(\d{7,15})/gi, /whatsapp:\/\/send\?[^"'\s>]*?phone=\+?(\d{7,15})/gi];

export function extractPhones(html, tld) {
  const wa = new Set(), phones = new Set();
  for (const re of WA_RES) for (const m of html.matchAll(re)) { const n = norm("+" + m[1], tld); if (n) wa.add(n); }
  const add = (v) => { let x = v; try { x = decodeURIComponent(v); } catch {} const n = norm(x, tld); if (n) phones.add(n); };
  for (const m of html.matchAll(/href=["']tel:([^"']+)["']/gi)) add(m[1]);
  for (const m of html.matchAll(/"telephone"\s*:\s*"([^"]+)"/gi)) add(m[1]);
  const text = html.replace(/<(script|style|noscript|svg)[\s\S]*?<\/\1>/gi, " ").replace(/<[^>]+>/g, " ");
  for (const m of text.matchAll(/(?:\+|00)\d[\d\s().-]{7,17}\d/g)) add(m[0]);
  return { wa: [...wa], phones: [...phones].filter((p) => !wa.has(p)) };
}
