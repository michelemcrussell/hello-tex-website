// Shared by the functions in this folder. Files that start with _ are not web addresses.
// Accounts live in the site's private Blob store:
//   acct/ID.json   the member   login/HASH.json  phone or email -> ID   sess/HASH.json  a signed-in device   link/HASH.json  a one-time sign-in link   draft/HASH.json  a page we started for somebody
//   share/SLUG/*   a member's own page and pictures, the one their sticker opens
// Only hashes of passcodes, sessions and links are saved, never the real thing.
const crypto = require('crypto');
const { put, get, del } = require('@vercel/blob');
const sha = s => crypto.createHash('sha256').update(String(s)).digest('hex');
const token = () => crypto.randomBytes(32).toString('base64url');
const COOKIE = '__Host-ht', DAYS = 180;

async function read(path) {
  const r = await get(path, { access: 'private', useCache: false }).catch(e => { if (/not.?found|does not exist/i.test(e && (e.name + ' ' + e.message))) return null; throw e; });
  if (!r || !r.stream) return null;
  const c = []; for await (const x of r.stream) c.push(Buffer.from(x));
  return { data: JSON.parse(Buffer.concat(c).toString()), etag: r.blob && r.blob.etag };
}
// how: {fresh:1} fails if it exists, {etag} fails if somebody else changed it first
const write = (path, data, how = {}) => put(path, JSON.stringify(data), { access: 'private', addRandomSuffix: false, contentType: 'application/json', ...(how.fresh ? {} : { allowOverwrite: true }), ...(how.etag ? { ifMatch: how.etag } : {}) });
const wipe = path => del(path).catch(() => {});

// one spelling for each phone or email
const contact = v => { v = String(v || '').trim(); if (/^\S+@\S+\.\S+$/.test(v)) return v.toLowerCase(); const d = v.replace(/\D/g, ''); return d.length === 10 ? d : d.length === 11 && d[0] === '1' ? d.slice(1) : ''; };
const loginPath = v => 'login/' + sha('contact:' + v) + '.json';

const sameSite = req => { try { return new URL(req.headers.origin).host === req.headers.host; } catch { return false; } };
const recent = new Map();
function tooMany(req, max = 40) { // best effort: resets whenever the server restarts
  const ip = String(req.headers['x-forwarded-for'] || '').split(',')[0], now = Date.now(), l = (recent.get(ip) || []).filter(t => now - t < 600000);
  l.push(now); recent.set(ip, l); if (recent.size > 5000) recent.clear(); return l.length > max;
}
const cookie = (res, v, age) => res.setHeader('Set-Cookie', `${COOKIE}=${v}; Path=/; Max-Age=${age}; HttpOnly; Secure; SameSite=Lax`);
const sessPath = req => { const m = String(req.headers.cookie || '').match(/(?:^|;\s*)__Host-ht=([\w-]{43})(?:;|$)/); return m ? 'sess/' + sha(m[1]) + '.json' : ''; };
async function signIn(res, id, extra = {}) { const t = token(); await write('sess/' + sha(t) + '.json', { id, exp: Date.now() + DAYS * 864e5, ...extra }, { fresh: 1 }); cookie(res, t, DAYS * 86400); }
async function who(req) { // -> {id, acct, etag, sess, path} or null
  const path = sessPath(req); if (!path) return null;
  const s = await read(path); if (!s) return null;
  const a = s.data.exp > Date.now() ? await read('acct/' + s.data.id + '.json') : null;
  if (!a || (a.data.since || 0) > (s.data.at || 0)) { await wipe(path); return null; }
  return { id: s.data.id, acct: a.data, etag: a.etag, sess: s.data, path };
}
async function signOut(req, res) { const p = sessPath(req); if (p) await wipe(p); cookie(res, '', 0); }

// makes the account, or adds this signup to the one they're signed in to
const KEEP = ['path', 'trade', 'best', 'yrs', 'work', 'area', 'area2', 'look', 'kind', 'need', 'name', 'comp', 'phone', 'mail', 'web', 'priv', 'vname', 'from', 'also', 'bio'];
async function enroll(info, ref, me) {
  const p = { ref, at: new Date().toISOString() }; for (const k of KEEP) if (info[k]) p[k] = String(info[k]).slice(0, 400);
  if (me) { if (me.acct.profiles.length < 6) me.acct.profiles.push(p); await write('acct/' + me.id + '.json', me.acct, { etag: me.etag }); return me.id; }
  const id = crypto.randomBytes(12).toString('hex'), acct = { id, made: p.at, linked: true, profiles: [p] };
  for (const v of new Set([contact(info.phone), contact(info.mail)])) if (v) {
    // a phone or email belongs to the first account that used it. A second one can't take it over
    try { await write(loginPath(v), { id }, { fresh: 1 }); } catch (e) { if (await read(loginPath(v))) acct.linked = false; else throw e; }
  }
  await write('acct/' + id + '.json', acct, { fresh: 1 });
  return id;
}
// a page we started for somebody, for them to look over. Good for 30 days
async function makeDraft(d, old) { // old = the token of a link to change in place
  const c = (v, n = 80) => String(v || '').replace(/[<>]/g, '').trim().slice(0, n), l = (v, n) => (Array.isArray(v) ? v : []).map(x => c(x)).filter(Boolean).slice(0, n);
  const page = { trade: c(d.trade), name: c(d.name), comp: c(d.comp), best: l(d.best, 5), work: c(d.work), towns: l(d.towns, 40), mo: +d.mo || 0, yr: c(d.yr, 4), from: c(d.from), text: d.text ? 1 : 0, inv: d.inv ? 1 : 0, bio: c(d.bio, 400) };
  if (old && !(/^[\w-]{43}$/.test(old) && await read('draft/' + sha(old) + '.json'))) throw new Error('no such draft');
  const t = old || token(); await write('draft/' + sha(t) + '.json', { page, exp: Date.now() + 30 * 864e5 }, old ? {} : { fresh: 1 }); return t;
}
const word = (v, n = 80) => String(v || '').replace(/[<>]/g, '').trim().slice(0, n), words = (v, n) => (Array.isArray(v) ? v : []).map(x => word(x)).filter(Boolean).slice(0, n);
const revs = v => (Array.isArray(v) ? v : []).slice(0, 12).map(r => ({ q: word(r?.q, 420), who: word(r?.who, 60), stars: Math.min(5, Math.max(1, Math.round(Number(r?.stars)) || 1)) })).filter(r => r.q);
const sharePage = d => ({ name: word(d.name, 40), trade: word(d.trade), bio: word(d.bio, 400), best: words(d.best, 10), work: word(d.work), towns: words(d.towns, 40), yrs: word(d.yrs, 20), logo: d.logo ? 1 : 0, v: Date.now(), pics: words(d.pics, 12), verified: d.verified ? 1 : 0, from: word(d.from, 40), vouch: word(d.vouch, 40), jwd: Math.min(999, Math.max(0, Math.floor(Number(d.jwd)) || 0)), revs: revs(d.revs), rec: Math.min(999, Math.max(0, Math.floor(Number(d.rec)) || 0)), draft: d.draft ? 1 : 0 });
async function makeLink(id) { const t = token(); await write('link/' + sha(t) + '.json', { id, exp: Date.now() + 48 * 36e5 }, { fresh: 1 }); return t; }

// proves a caller is a job in the owner's private inbox repository, with a short-lived token signed by GitHub
const ISS = 'https://token.actions.githubusercontent.com', AUD = 'hello-tex-inbox', REPO = 'michelemcrussell/hello-tex-inbox';
const part = s => JSON.parse(Buffer.from(s, 'base64url').toString());
async function owner(header) {
  try {
    const [h, p, sig] = String(header || '').replace(/^Bearer /, '').split('.');
    if (!sig) return false;
    const head = part(h), c = part(p), now = Date.now() / 1000;
    if (head.alg !== 'RS256' || c.iss !== ISS || c.aud !== AUD || !(c.exp > now) || !(c.nbf <= now + 60)) return false;
    if (String(c.repository).toLowerCase() !== REPO || c.ref !== 'refs/heads/main') return false;
    const keys = (await (await fetch(ISS + '/.well-known/jwks')).json()).keys;
    const jwk = keys.find(k => k.kid === head.kid && k.kty === 'RSA');
    return !!jwk && crypto.verify('RSA-SHA256', Buffer.from(h + '.' + p), crypto.createPublicKey({ key: jwk, format: 'jwk' }), Buffer.from(sig, 'base64url'));
  } catch { return false; }
}
module.exports = { crypto, sha, token, read, write, wipe, contact, loginPath, sameSite, tooMany, signIn, signOut, who, enroll, makeLink, makeDraft, sharePage, put, owner };
