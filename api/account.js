// Log in, log out, My Page. GET says who's signed in on this device. POST {do: login | code | link | save | out}
const L = require('./_lib.js');
const scrypt = (code, salt) => new Promise((ok, no) => L.crypto.scrypt(code, salt, 32, { N: 16384 }, (e, k) => e ? no(e) : ok(k)));
const EASY = /^(\d)\1{5}$|^(012345|123456|234567|345678|456789|987654|876543|765432|654321|543210|123123|112233|121212)$/;
const good = c => /^\d{6}$/.test(c || '');
const show = me => ({ in: true, code: !!me.acct.hash, linked: me.acct.linked !== false, reset: !!me.sess.reset, profiles: me.acct.profiles.map(({ ref, ...p }) => p) });
const EDIT = { name: 60, comp: 80, best: 300, area: 400, web: 200, bio: 400 };

module.exports = async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  try {
    if (req.method === 'GET') { const me = await L.who(req); return res.status(200).json(me ? show(me) : { in: false }); }
    if (req.method !== 'POST') return res.status(405).json({ ok: false });
    if (!L.sameSite(req)) return res.status(403).json({ ok: false });
    if (L.tooMany(req)) return res.status(429).json({ ok: false, why: 'busy' });
    const b = req.body && typeof req.body === 'object' ? req.body : {};

    if (b.do === 'out') { await L.signOut(req, res); return res.status(200).json({ ok: true }); }

    if (b.do === 'login') {
      const v = L.contact(b.who), code = String(b.code || ''), no = () => res.status(401).json({ ok: false, why: 'match' });
      const ptr = v && good(code) ? await L.read(L.loginPath(v)) : null, a = ptr && await L.read('acct/' + ptr.data.id + '.json');
      if (!a || !a.data.hash) { await scrypt(code || '0', 'nobody'); return no(); }
      const A = a.data;
      if ((A.lock || 0) > Date.now()) return res.status(429).json({ ok: false, why: 'lock' });
      // count the try before checking it, so a burst of guesses can't slip through
      A.fails = (A.fails || 0) + 1; if (A.fails >= 5) A.lock = Date.now() + Math.min(24 * 36e5, 9e5 * 2 ** (A.fails - 5));
      let w; try { w = await L.write('acct/' + A.id + '.json', A, { etag: a.etag }); } catch { return res.status(429).json({ ok: false, why: 'busy' }); }
      if (!L.crypto.timingSafeEqual(await scrypt(code, A.salt), Buffer.from(A.hash, 'hex'))) return no();
      A.fails = 0; delete A.lock; await L.write('acct/' + A.id + '.json', A, w && w.etag ? { etag: w.etag } : {});
      await L.signIn(res, A.id, { at: Date.now() });
      return res.status(200).json({ ok: true });
    }
    if (b.do === 'link') {
      if (!/^[\w-]{43}$/.test(b.t || '')) return res.status(401).json({ ok: false, why: 'old' });
      const path = 'link/' + L.sha(b.t) + '.json', k = await L.read(path);
      if (!k || k.data.used || k.data.exp < Date.now()) return res.status(401).json({ ok: false, why: 'old' });
      try { await L.write(path, { ...k.data, used: true }, { etag: k.etag }); } catch { return res.status(401).json({ ok: false, why: 'old' }); }
      await L.signIn(res, k.data.id, { at: Date.now(), reset: true });
      return res.status(200).json({ ok: true });
    }

    const me = await L.who(req);
    if (!me) return res.status(401).json({ ok: false, why: 'in' });
    const A = me.acct, keep = () => L.write('acct/' + me.id + '.json', A, { etag: me.etag });
    if (b.do === 'code') {
      if (A.linked === false) return res.status(409).json({ ok: false, why: 'check' });
      if (!good(b.code)) return res.status(400).json({ ok: false, why: 'six' });
      if (EASY.test(b.code)) return res.status(400).json({ ok: false, why: 'easy' });
      if (A.hash && !me.sess.reset) {
        if ((A.lock || 0) > Date.now()) return res.status(429).json({ ok: false, why: 'lock' });
        if (!good(b.old) || !L.crypto.timingSafeEqual(await scrypt(b.old, A.salt), Buffer.from(A.hash, 'hex'))) {
          A.fails = (A.fails || 0) + 1; if (A.fails >= 5) A.lock = Date.now() + Math.min(24 * 36e5, 9e5 * 2 ** (A.fails - 5)); await keep();
          return res.status(401).json({ ok: false, why: 'old' });
        }
      }
      A.salt = L.crypto.randomBytes(16).toString('hex'); A.hash = (await scrypt(b.code, A.salt)).toString('hex'); A.fails = 0; delete A.lock;
      A.since = Date.now(); // a new passcode signs out every other device
      await keep(); await L.wipe(me.path); await L.signIn(res, me.id, { at: Date.now() });
      return res.status(200).json({ ok: true });
    }
    if (b.do === 'save') {
      const p = A.profiles[b.i]; if (!p) return res.status(400).json({ ok: false });
      const ch = []; for (const k in EDIT) if (b.data && typeof b.data[k] === 'string') { const v = b.data[k].trim().slice(0, EDIT[k]); if (k === 'name' && !v) continue; if (v !== (p[k] || '')) { ch.push(`${k}: ${v || '(blank)'}`); if (v) p[k] = v; else delete p[k]; } }
      if (ch.length) {
        await keep(); const now = new Date();
        await L.write(`new/${now.toISOString().slice(0, 10)}/${L.crypto.randomBytes(8).toString('hex')}/info.json`, { kind: 'message', received: now.toISOString(), name: p.name, member: p.priv, message: 'PAGE CHANGE by ' + (p.priv || p.name) + '. ' + ch.join('. ') }, { fresh: 1 }).catch(() => {});
      }
      return res.status(200).json({ ok: true });
    }
    return res.status(400).json({ ok: false });
  } catch (e) { console.error('account failed', e && e.message); return res.status(502).json({ ok: false, why: 'busy' }); }
};
