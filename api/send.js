// Saves what people send from hello-tex.com into the site's private Vercel Blob store.
const { put } = require('@vercel/blob');
const L = require('./_lib.js');
const isReady = () => !!(process.env.BLOB_READ_WRITE_TOKEN || process.env.BLOB_STORE_ID);
const FIELDS = ['path','meet','also','trade','newt','wish','grow','best','yrs','bday','work','area','area2','look','proj','when','bud','zip','kind','need','often','help','hneed','hbud','hwhen','hloc','exp','deal','want','name','comp','phone','mail','web','soc','from','message','reach','vname','vhow','vreach','okPics','okText','okMail','okWords','promise','priv','bio','cap1','cap2','cap3','cap4','cap5','cap6'];
const recent = new Map();

function tooMany(ip) { // best effort: resets whenever the server restarts
  const now = Date.now(), list = (recent.get(ip) || []).filter(t => now - t < 600000);
  list.push(now); recent.set(ip, list);
  if (recent.size > 5000) recent.clear();
  return list.length > 40;
}
async function save(path, buf, contentType) {
  try { await put(path, buf, { access: 'private', addRandomSuffix: false, contentType }); return true; }
  catch (e) { console.error('inbox save failed', e && e.message); return false; }
}
module.exports = async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  const ready = isReady();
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
    if (!/^(logo|pic[1-6]|req[1-4])$/.test(b.slot || '') || typeof b.data !== 'string' || b.data.length > 4000000) return res.status(400).json({ ok: false });
    const buf = Buffer.from(b.data, 'base64');
    const ext = buf[0] === 0xff && buf[1] === 0xd8 ? 'jpg' : buf.subarray(1, 4).toString() === 'PNG' ? 'png' : '';
    if (!ext) return res.status(400).json({ ok: false });
    const ok = await save(`new/${b.day}/${b.id}/${b.slot}.${ext}`, buf, ext === 'jpg' ? 'image/jpeg' : 'image/png');
    return res.status(ok ? 200 : 502).json({ ok });
  }
  if (b.kind !== 'join' && b.kind !== 'message') return res.status(400).json({ ok: false });
  const out = { kind: b.kind, received: new Date().toISOString() };
  for (const k of FIELDS) if (b.data && b.data[k] != null && b.data[k] !== '') out[k] = String(b.data[k]).slice(0, k === 'message' ? 2000 : k === 'area' || k === 'bio' ? 400 : 300);
  if (!out.name && !out.message) return res.status(400).json({ ok: false });
  // who's signed in on this device, if anybody. The server says so, not the page
  const me = await L.who(req).catch(() => null);
  if (b.kind === 'message' && out.meet) {
    if (!me) return res.status(401).json({ ok: false, why: 'in' });
    out.message = `WANTS TO MEET ${out.meet}. Signed in as ${me.acct.profiles.map(p => p.priv || p.name).join(' and ')}. Needs: ${out.message || ''}`;
  }
  if (me) out.member = me.acct.profiles.map(p => p.priv || p.name).join(', ');
  const ok = await save(`new/${b.day}/${b.id}/info.json`, Buffer.from(JSON.stringify(out, null, 2)), 'application/json');
  // joining signs them in on this device. If that part fails, the signup still counts
  let signed = false;
  if (ok && b.kind === 'join') try { const id = await L.enroll(out, `${b.day}/${b.id}`, me); if (!me) await L.signIn(res, id, { at: Date.now() }); signed = true; } catch (e) { console.error('account not made', e && e.message); }
  return res.status(ok ? 200 : 502).json({ ok, signed });
};
