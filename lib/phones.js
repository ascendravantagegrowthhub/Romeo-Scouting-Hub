// Finds business phone numbers and WhatsApp links a store publishes on its own pages.
const CC = { no: "47", de: "49", at: "43", ch: "41", fr: "33", es: "34", it: "39", nl: "31", be: "32", se: "46", dk: "45", fi: "358", pl: "48", pt: "351", uk: "44", ie: "353", au: "61", nz: "64", ng: "234", za: "27", in: "91", ae: "971", tr: "90", br: "55", mx: "52", sg: "65", my: "60", ph: "63", id: "62", gh: "233", ke: "254", eg: "20", sa: "966", is: "354" };
// Typical length of a national number without the leading 0, to place local numbers by country domain.
const LEN = { no: [8], dk: [8], is: [7], pl: [9], es: [9], fr: [9], pt: [9], ch: [9], nl: [9], be: [8, 9], se: [7, 8, 9], fi: [8, 9, 10], ie: [7, 9], ng: [10], za: [9], in: [10], ae: [8, 9], au: [9], nz: [8, 9], gh: [9], ke: [9], de: [10, 11], it: [9, 10], at: [10, 11], tr: [10], br: [10, 11], mx: [10] };
const NANP = new Set(["com", "net", "org", "co", "shop", "store", "us", "ca", "io", "app", "online", "site", "xyz"]);

function norm(raw, tld, loose) {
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
  if (loose) {
    if (CC[tld] && (LEN[tld] || []).includes(d.length)) return "+" + CC[tld] + d;
    if (NANP.has(tld) || !CC[tld]) {
      if (d.length === 10 && /^[2-9]/.test(d)) return "+1" + d;
      if (d.length === 11 && d[0] === "1") return "+" + d;
    }
  }
  return "";
}

const WA_RES = [/wa\.me\/\+?(\d{7,15})/gi, /whatsapp\.com\/send\/?\?[^"'\s>]*?phone=\+?(\d{7,15})/gi, /whatsapp:\/\/send\?[^"'\s>]*?phone=\+?(\d{7,15})/gi];

export function extractPhones(html, tld) {
  const wa = new Set(), phones = new Set();
  for (const re of WA_RES) for (const m of html.matchAll(re)) { const n = norm("+" + m[1], tld); if (n) wa.add(n); }
  // WhatsApp numbers stored in widget settings or data attributes (always international)
  for (const m of html.matchAll(/(?:whatsapp|wa[_-]?number|whatsapp[_-]?number)["']?\s*[:=]\s*["']\+?(\d[\d\s().-]{7,17}\d)["']/gi)) { const n = norm("+" + m[1].replace(/\D/g, ""), tld); if (n) wa.add(n); }
  for (const m of html.matchAll(/data-(?:whatsapp|wa)(?:-number|-phone)?=["']\+?([\d\s().-]{8,20})["']/gi)) { const n = norm("+" + m[1].replace(/\D/g, ""), tld); if (n) wa.add(n); }
  const add = (v, loose) => { let x = v; try { x = decodeURIComponent(v); } catch {} const n = norm(x, tld, loose); if (n) phones.add(n); };
  for (const m of html.matchAll(/href=["']tel:([^"']+)["']/gi)) add(m[1], true);
  for (const m of html.matchAll(/"(?:telephone|phone|phoneNumber|phone_number|tel)"\s*:\s*"([^"]{7,25})"/gi)) add(m[1], true);
  for (const m of html.matchAll(/data-(?:phone|tel)=["']([^"']{7,25})["']/gi)) add(m[1], true);
  const text = html.replace(/<(script|style|noscript|svg)[\s\S]*?<\/\1>/gi, " ").replace(/<[^>]+>/g, " ");
  for (const m of text.matchAll(/(?:\+|00)\d[\d\s().-]{7,17}\d/g)) add(m[0], false);
  return { wa: [...wa], phones: [...phones].filter((p) => !wa.has(p)) };
}
