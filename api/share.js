// A member's own page, the one their sticker opens. Only made after they say OK. No contact info and no private name in it.
const L = require('./_lib.js'), { get } = require('@vercel/blob');
module.exports = async (req, res) => {
  const u = new URL(req.url, 'http://x').searchParams, s = String(u.get('s') || '').toLowerCase(), i = u.get('i');
  if (req.method !== 'GET' || !/^[a-z0-9-]{3,40}$/.test(s) || (i && !/^(logo|sticker|pic(?:[1-9]|1[0-2]))$/.test(i))) return res.status(404).json({ ok: false });
  try {
    if (!i) { const d = await L.read(`share/${s}/page.json`); res.setHeader('Cache-Control', 'no-store'); return d ? res.status(200).json({ ok: true, page: d.data }) : res.status(404).json({ ok: false }); }
    const r = await get(`share/${s}/${i}`, { access: 'private' }).catch(() => null);
    if (!r || !r.stream) return res.status(404).json({ ok: false });
    const c = []; for await (const x of r.stream) c.push(Buffer.from(x)); const b = Buffer.concat(c);
    res.setHeader('Content-Type', b[0] === 0xff ? 'image/jpeg' : 'image/png'); res.setHeader('X-Content-Type-Options', 'nosniff'); res.setHeader('Cache-Control', 'public, max-age=3600'); return res.end(b);
  } catch (e) { console.error('share failed', e && e.message); return res.status(502).json({ ok: false }); }
};
