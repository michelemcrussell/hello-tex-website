// Saves what people send from hello-tex.com into a private GitHub repository.
// Needs INBOX_TOKEN (a GitHub token that can write only to that repository) in the Vercel project settings.
const REPO = process.env.INBOX_REPO || 'michelemcrussell/hello-tex-inbox';
const FIELDS = ['path','trade','best','work','area','proj','when','bud','zip','kind','need','often','exp','deal','want','name','comp','phone','mail','web','soc','from','message','reach','okText','okWords','priv'];
const recent = new Map();

function tooMany(ip) { // best effort: resets whenever the server restarts
  const now = Date.now(), list = (recent.get(ip) || []).filter(t => now - t < 600000);
  list.push(now); recent.set(ip, list);
  if (recent.size > 5000) recent.clear();
  return list.length > 40;
}
async function save(path, base64, message) {
  for (let i = 0; i < 4; i++) {
    const r = await fetch(`https://api.github.com/repos/${REPO}/contents/${path}`, {
      method: 'PUT',
      headers: { Authorization: `Bearer ${process.env.INBOX_TOKEN}`, Accept: 'application/vnd.github+json', 'User-Agent': 'hello-tex', 'X-GitHub-Api-Version': '2022-11-28' },
      body: JSON.stringify({ message, content: base64 })
    });
    if (r.ok) return true;
    if (r.status !== 409) { console.error('inbox save failed', r.status); return false; }
    await new Promise(ok => setTimeout(ok, 300 * (i + 1)));
  }
  return false;
}
module.exports = async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  const ready = !!process.env.INBOX_TOKEN;
  if (req.method === 'GET') return res.status(200).json({ ready });
  if (req.method !== 'POST') return res.status(405).json({ ok: false });
  if (!ready) return res.status(503).json({ ok: false });
  let host = ''; try { host = new URL(req.headers.origin).host } catch {}
  if (!host || host !== req.headers.host) return res.status(403).json({ ok: false });
  if (tooMany(String(req.headers['x-forwarded-for'] || '').split(',')[0])) return res.status(429).json({ ok: false });
  const b = req.body && typeof req.body === 'object' ? req.body : {};
  if (b.company_url) return res.status(200).json({ ok: true }); // hidden box that only bots fill in
  if (!/^[a-f0-9]{16}$/.test(b.id || '') || !/^\d{4}-\d{2}-\d{2}$/.test(b.day || '')) return res.status(400).json({ ok: false });
  if (b.kind === 'photo') {
    if (!/^(logo|pic[1-6])$/.test(b.slot || '') || typeof b.data !== 'string' || b.data.length > 4000000) return res.status(400).json({ ok: false });
    const buf = Buffer.from(b.data, 'base64');
    const ext = buf[0] === 0xff && buf[1] === 0xd8 ? 'jpg' : buf.subarray(1, 4).toString() === 'PNG' ? 'png' : '';
    if (!ext) return res.status(400).json({ ok: false });
    const ok = await save(`new/${b.day}/${b.id}/${b.slot}.${ext}`, buf.toString('base64'), 'New picture');
    return res.status(ok ? 200 : 502).json({ ok });
  }
  if (b.kind !== 'join' && b.kind !== 'message') return res.status(400).json({ ok: false });
  const out = { kind: b.kind, received: new Date().toISOString() };
  for (const k of FIELDS) if (b.data && b.data[k] != null && b.data[k] !== '') out[k] = String(b.data[k]).slice(0, k === 'message' ? 2000 : 300);
  if (!out.name && !out.message) return res.status(400).json({ ok: false });
  const ok = await save(`new/${b.day}/${b.id}/info.json`, Buffer.from(JSON.stringify(out, null, 2)).toString('base64'), b.kind === 'join' ? 'New founding member' : 'New message');
  return res.status(ok ? 200 : 502).json({ ok });
};
