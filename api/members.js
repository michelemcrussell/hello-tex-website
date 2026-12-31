// For the owner only: a job in the private inbox repository can add a member who signed up earlier, or make a one-time sign-in link.
const L = require('./_lib.js');
module.exports = async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'POST' || !(await L.owner(req.headers.authorization))) return res.status(404).json({ ok: false });
  try {
    const b = req.body || {}, v = L.contact(b.who), ptr = v && await L.read(L.loginPath(v));
    if (b.do === 'add') { if (ptr) return res.status(200).json({ ok: true, had: true }); await L.enroll(b.info || {}, b.ref || '', null); return res.status(200).json({ ok: true }); }
    if (b.do === 'link') { if (!ptr) return res.status(200).json({ ok: false, why: 'nobody' }); return res.status(200).json({ ok: true, link: 'https://www.hello-tex.com/login.html#' + await L.makeLink(ptr.data.id) }); }
    return res.status(400).json({ ok: false });
  } catch (e) { console.error('members failed', e && e.message); return res.status(502).json({ ok: false }); }
};
