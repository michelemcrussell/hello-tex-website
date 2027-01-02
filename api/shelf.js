// Tex's Trading Post. Trade members who are logged in see everything and can post. Anybody can look at ads the seller opened to homeowners (pub); asking about one takes logging in.
// The owner decides what goes up: a submitted ad lands in the inbox, and the shelf itself is written by members.js.
const L = require('./_lib.js'), { get } = require('@vercel/blob');
const c = (v, n) => String(v || '').replace(/[<>]/g, '').trim().slice(0, n);
const REACH = /(?:\d[\s().-]*){10}|\S+@\S+\.\S|https?:|www\.|\b[\w-]+\.(?:com|net|org|biz|us|info|co)\b/i;
const trade = me => me && me.acct.profiles.find(p => p.path === 'pro' || p.path === 'co');
const today = () => new Date().toLocaleDateString('en-CA', { timeZone: 'America/Chicago' });
const shelf = async () => ((await L.read('shelf/main.json')) || { data: { items: [] } }).data.items.filter(i => i.until >= today());
const note = async o => { const d = new Date().toISOString(), id = L.crypto.randomBytes(8).toString('hex'), day = d.slice(0, 10); await L.write(`new/${day}/${id}/info.json`, { kind: 'message', received: d, ...o }, { fresh: 1 }); return { id, day }; };
module.exports = async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  try {
    const me = await L.who(req).catch(() => null), p = trade(me);
    if (req.method === 'GET') {
      const u = new URL(req.url, 'http://x').searchParams, i = u.get('i'), n = u.get('n');
      if (!i) return res.status(200).json(p ? { ok: true, in: true, trade: true, items: (await shelf()).map(({ own, ...x }) => ({ ...x, mine: !!own && me.acct.profiles.some(q => q.priv === own) })) } : { ok: true, in: !!me, trade: false, items: (await shelf()).filter(x => x.pub && x.kind === 'sell').map(({ own, ...x }) => x) });
      if (!/^[a-f0-9]{16}$/.test(i) || !/^[1-6]$/.test(n || '') || !(await shelf()).some(x => x.id === i && (p || x.pub))) return res.status(404).json({ ok: false });
      const r = await get(`shelf/${i}/pic${n}`, { access: 'private' }).catch(() => null); if (!r || !r.stream) return res.status(404).json({ ok: false });
      const k = []; for await (const x of r.stream) k.push(Buffer.from(x)); res.setHeader('Content-Type', 'image/jpeg'); res.setHeader('X-Content-Type-Options', 'nosniff'); res.setHeader('Cache-Control', 'private, max-age=3600'); return res.end(Buffer.concat(k));
    }
    if (req.method !== 'POST' || !L.sameSite(req)) return res.status(404).json({ ok: false });
    if (L.tooMany(req)) return res.status(429).json({ ok: false, why: 'busy' });
    if (!me) return res.status(401).json({ ok: false, why: 'in' });
    const b = req.body && typeof req.body === 'object' ? req.body : {}, q = p || me.acct.profiles[0], who = q.priv || q.name;
    if (b.do === 'ask') {
      const i = (await shelf()).find(x => x.id === b.id && (p || x.pub)), m = c(b.msg, 400); if (!i || !m || REACH.test(m)) return res.status(400).json({ ok: false });
      await note({ name: q.name, member: who, message: `TRADING POST QUESTION about "${i.t}" (${i.id}), posted by ${i.s}. From ${who}: ${m}` }); return res.status(200).json({ ok: true });
    }
    if (b.do === 'submit') {
      if (!p) return res.status(403).json({ ok: false, why: 'trade' });
      const a = b.ad || {}, k = a.kind === 'open' ? 'open' : 'sell', ad = { kind: k, t: c(a.t, 60), w: c(a.w, 40), b: c(a.b, 300), s: who };
      if (k === 'open') Object.assign(ad, { d: /^\d{4}-\d{2}-\d{2}$/.test(a.d) ? a.d : '', l: c(a.l, 20), n: c(a.n, 20), wk: c(a.wk, 40) }); else Object.assign(ad, { k: c(a.k, 20), c: c(a.c, 30), q: c(a.q, 40), p: c(a.p, 40), pub: a.pub ? 1 : 0 });
      if (!ad.t || (k === 'open' ? !ad.d : !ad.p) || REACH.test(Object.values(ad).join(' | '))) return res.status(400).json({ ok: false, why: 'need' });
      const n = Math.min(6, Math.max(0, Math.floor(Number(b.pics)) || 0)), r = await note({ name: p.name, member: who, ad, serial: c(a.sn, 60), message: `TRADING POST AD TO REVIEW from ${who}: ${k === 'open' ? `${ad.t}, open ${ad.d} for ${ad.l}` : `${ad.t}, ${ad.p}, ${ad.pub ? 'HOMEOWNERS CAN SEE IT, TOO' : 'trade only'}`}. ${n} pictures.` });
      return res.status(200).json({ ok: true, ...r });
    }
    return res.status(400).json({ ok: false });
  } catch (e) { console.error('shelf failed', e && e.message); return res.status(502).json({ ok: false }); }
};
