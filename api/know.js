// People I Know. A signed-in member names somebody. The owner checks it and sends that person a private link: know.html#TOKEN.
// Answers go only to the owner's inbox. The member who asked is never told what the other person picked.
const L = require('./_lib.js');
const c = (v, n) => String(v || '').replace(/[<>]/g, '').trim().slice(0, n);
const HOW = ['Worked together', 'They did work for me', 'I did work for them', 'Friend or family', 'Heard about them'];
const CON = { yes: 'YES, CONNECT', later: 'not right now', never: "NO, AND DON'T ASK AGAIN" };
const BAD = ['Stole or broke something', "Didn't pay or paid late", "Didn't show up or finish", 'Bad work', 'Disrespect or threats', 'Something else'];
const note = async (name, member, message) => { const d = new Date().toISOString(); await L.write(`new/${d.slice(0, 10)}/${L.crypto.randomBytes(8).toString('hex')}/info.json`, { kind: 'message', received: d, name, member, message }, { fresh: 1 }); };
const thumb = b => {
  const why = c(b.why, 900);
  if (b.thumb === 'up') return ` THUMBS UP. Why: ${why || '(blank)'}. ${b.okWords ? 'OK to use their words and first name.' : 'NOT OK to quote.'}`;
  if (b.thumb === 'down') return ` THUMBS DOWN, PRIVATE. ${BAD.includes(b.bad) ? b.bad : 'No reason picked'}. ${b.first === 'heard' ? 'Heard about it, not firsthand' : b.first === 'me' ? 'Happened to them' : 'Firsthand not answered'}. What happened: ${why || '(blank)'}. Proof or police report number: ${c(b.proof, 300) || 'none given'}.`;
  return ' No thumb.';
};
module.exports = async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'POST' || !L.sameSite(req)) return res.status(404).json({ ok: false });
  if (L.tooMany(req)) return res.status(429).json({ ok: false, why: 'busy' });
  const b = req.body && typeof req.body === 'object' ? req.body : {};
  try {
    if (b.do === 'send') {
      const me = await L.who(req); if (!me) return res.status(401).json({ ok: false, why: 'in' });
      const p = me.acct.profiles.find(x => x.path !== 'home' && x.path !== 'job'); if (!p) return res.status(403).json({ ok: false, why: 'pro' });
      const name = c(b.name, 60), v = L.contact(b.reach); if (!name || !v) return res.status(400).json({ ok: false, why: 'need' });
      if ([p.phone, p.mail].some(x => L.contact(x) === v)) return res.status(400).json({ ok: false, why: 'self' });
      const here = !!(await L.read(L.loginPath(v)));
      await note(p.name, p.priv || p.name, `PEOPLE I KNOW. ${p.name} (${p.priv || p.comp || 'member'}) knows ${name}, ${c(b.trade, 60) || 'trade not given'}, ${v}. How: ${HOW.includes(b.how) ? b.how : 'not given'}. Wants to connect: ${b.connect ? 'yes' : 'no'}. That number or email ${here ? 'IS' : 'is NOT'} on a member account.${thumb(b)}`);
      return res.status(200).json({ ok: true }); // the same answer whether or not that person is a member
    }
    const t = String(b.t || ''); if (!/^[\w-]{43}$/.test(t)) return res.status(404).json({ ok: false });
    const path = 'know/' + L.sha(t) + '.json', d = await L.read(path);
    if (!d || d.data.used || d.data.exp < Date.now()) return res.status(404).json({ ok: false });
    const a = d.data.ask;
    if (b.do === 'open') return res.status(200).json({ ok: true, to: a.to, from: a.from });
    if (b.do === 'answer') {
      if (!['yes', 'no'].includes(b.knows) || (b.knows === 'yes' && !CON[b.connect])) return res.status(400).json({ ok: false });
      try { await L.write(path, { ...d.data, used: true }, { etag: d.etag }); } catch { return res.status(404).json({ ok: false }); }
      try { await note(a.to, '', `ANSWER ABOUT SOMEBODY THEY KNOW, PRIVATE. ${a.to} was asked about ${a.from}. Knows them: ${b.knows}.` + (b.knows === 'yes' ? ` Connect: ${CON[b.connect]}.${thumb(b)}` : '')); }
      catch (e) { await L.write(path, d.data).catch(() => {}); throw e; }
      return res.status(200).json({ ok: true });
    }
    return res.status(400).json({ ok: false });
  } catch (e) { console.error('know failed', e && e.message); return res.status(502).json({ ok: false, why: 'busy' }); }
};
