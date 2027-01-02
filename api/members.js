// For the owner only: a job in the private inbox repository can add a member who signed up earlier, or make a one-time sign-in link.
const L = require('./_lib.js');
module.exports = async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'POST' || !(await L.owner(req.headers.authorization))) return res.status(404).json({ ok: false });
  try {
    const b = req.body || {}, v = L.contact(b.who), ptr = v && await L.read(L.loginPath(v));
    if (b.do === 'add') { if (ptr) return res.status(200).json({ ok: true, had: true }); await L.enroll(b.info || {}, b.ref || '', null); return res.status(200).json({ ok: true }); }
    if (b.do === 'link') { if (!ptr) return res.status(200).json({ ok: false, why: 'nobody' }); return res.status(200).json({ ok: true, link: 'https://www.hello-tex.com/login.html#' + await L.makeLink(ptr.data.id) }); }
    if (b.do === 'draft') return res.status(200).json({ ok: true, link: 'https://www.hello-tex.com/yours.html#' + await L.makeDraft(b.page || {}, b.token) });
    // a private link that asks one person about another: know.html#TOKEN. Names only, no contact info
    if (b.do === 'ask') {
      const c = v => String(v || '').replace(/[<>]/g, '').trim().slice(0, 60), ask = { to: c((b.ask || {}).to), from: c((b.ask || {}).from) }; if (!ask.to || !ask.from) return res.status(400).json({ ok: false });
      const t = L.token(); await L.write('know/' + L.sha(t) + '.json', { ask, exp: Date.now() + 30 * 864e5 }, { fresh: 1 }); return res.status(200).json({ ok: true, link: 'https://www.hello-tex.com/know.html#' + t });
    }
    // Tex's Trading Post: shelf = the whole list of approved ads, shelfpic = one picture
    if (b.do === 'shelf') {
      const c = (v, n) => String(v || '').replace(/[<>]/g, '').trim().slice(0, n), items = (Array.isArray(b.items) ? b.items : []).slice(0, 300).filter(i => /^[a-f0-9]{16}$/.test(i.id || '') && /^\d{4}-\d{2}-\d{2}$/.test(i.until || '')).map(i => ({ id: i.id, kind: i.kind === 'open' ? 'open' : 'sell', t: c(i.t, 60), k: c(i.k, 20), c: c(i.c, 30), q: c(i.q, 40), p: c(i.p, 40), w: c(i.w, 40), b: c(i.b, 300), s: c(i.s, 60), own: c(i.s, 60), d: c(i.d, 10), l: c(i.l, 20), n: c(i.n, 20), wk: c(i.wk, 40), until: i.until, pub: i.pub && i.kind !== 'open' ? 1 : 0, pics: Math.min(6, Math.max(0, Math.floor(Number(i.pics)) || 0)) }));
      await L.write('shelf/main.json', { items }); return res.status(200).json({ ok: true, count: items.length });
    }
    if (b.do === 'shelfpic') {
      const p = Buffer.from(String(b.data || ''), 'base64'); if (!/^[a-f0-9]{16}$/.test(b.id || '') || !/^[1-6]$/.test(String(b.n || '')) || p[0] !== 0xff || p[1] !== 0xd8) return res.status(400).json({ ok: false });
      await L.put(`shelf/${b.id}/pic${b.n}`, p, { access: 'private', addRandomSuffix: false, allowOverwrite: true, contentType: 'image/jpeg' }); return res.status(200).json({ ok: true });
    }
    // a member's own page, for their sticker: hello-tex.com/t/SLUG. share = the words, sharepic = one picture, unshare = take it down
    if (/^(un)?share(pic)?$/.test(b.do)) {
      const g = String(b.slug || ''); if (!/^[a-z0-9-]{3,40}$/.test(g)) return res.status(400).json({ ok: false });
      if (b.do === 'share') { await L.write(`share/${g}/page.json`, L.sharePage(b.page || {})); return res.status(200).json({ ok: true, link: 'https://www.hello-tex.com/t/' + g }); }
      if (b.do === 'unshare') { for (const f of ['page.json', 'logo', 'sticker', ...Array.from({ length: 12 }, (_, n) => 'pic' + (n + 1))]) await L.wipe(`share/${g}/${f}`); return res.status(200).json({ ok: true }); }
      const p = Buffer.from(String(b.data || ''), 'base64'), jpg = p[0] === 0xff && p[1] === 0xd8, png = p.subarray(1, 4).toString() === 'PNG';
      if (!/^(logo|sticker|pic(?:[1-9]|1[0-2]))$/.test(b.slot || '') || !(jpg || png)) return res.status(400).json({ ok: false });
      await L.put(`share/${g}/${b.slot}`, p, { access: 'private', addRandomSuffix: false, allowOverwrite: true, contentType: jpg ? 'image/jpeg' : 'image/png' }); return res.status(200).json({ ok: true });
    }
    if (b.do === 'check') { // does the store really refuse a stale write? Uses a throwaway file, no accounts
      const p = 'check/' + L.token() + '.json', out = {};
      await L.write(p, { n: 1 }, { fresh: 1 }); const one = await L.read(p); out.read = one.data.n === 1; out.etag = !!one.etag;
      out.fresh = await L.write(p, { n: 9 }, { fresh: 1 }).then(() => false, () => true);
      const w = await L.write(p, { n: 2 }, { etag: one.etag }); out.update = (await L.read(p)).data.n === 2;
      out.stale = await L.write(p, { n: 3 }, { etag: one.etag }).then(() => false, () => true);
      out.chain = await L.write(p, { n: 4 }, { etag: w.etag }).then(() => true, e => String(e && e.message));
      await L.wipe(p); out.gone = !(await L.read(p)); return res.status(200).json({ ok: true, ...out });
    }
    return res.status(400).json({ ok: false });
  } catch (e) { console.error('members failed', e && e.message); return res.status(502).json({ ok: false }); }
};
