// A page we started for somebody. Only the private link opens it: yours.html#TOKEN. No phone numbers or emails are kept in it.
const L = require('./_lib.js');
module.exports = async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'POST' || !L.sameSite(req)) return res.status(404).json({ ok: false });
  if (L.tooMany(req)) return res.status(429).json({ ok: false });
  try {
    const t = String((req.body || {}).t || ''); if (!/^[\w-]{43}$/.test(t)) return res.status(404).json({ ok: false });
    const p = 'draft/' + L.sha(t) + '.json', d = await L.read(p);
    if (!d) return res.status(404).json({ ok: false });
    if (d.data.exp < Date.now()) { await L.wipe(p); return res.status(404).json({ ok: false }); }
    return res.status(200).json({ ok: true, page: d.data.page });
  } catch (e) { console.error('draft failed', e && e.message); return res.status(502).json({ ok: false }); }
};
