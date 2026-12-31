// Lets one caller read the inbox: a GitHub Actions job in the owner's private inbox repository.
// The job proves who it is with a short-lived token signed by GitHub, so no password is stored anywhere.
const crypto = require('crypto');
const { list, get } = require('@vercel/blob');
const ISS = 'https://token.actions.githubusercontent.com', AUD = 'hello-tex-inbox', REPO = 'michelemcrussell/hello-tex-inbox';
const part = s => JSON.parse(Buffer.from(s, 'base64url').toString());

async function allowed(header) {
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
module.exports = async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'GET' || !(await allowed(req.headers.authorization))) return res.status(404).json({ ok: false });
  const path = req.query && req.query.path;
  if (!path) {
    const names = []; let cursor;
    do { const r = await list({ prefix: 'new/', cursor, limit: 1000 }); names.push(...r.blobs.map(b => b.pathname)); cursor = r.hasMore ? r.cursor : null; } while (cursor);
    return res.status(200).json({ names });
  }
  if (!/^new\/\d{4}-\d{2}-\d{2}\/[a-f0-9]{16}\/(info\.json|logo\.(jpg|png)|(pic[1-6]|req[1-4])\.(jpg|png))$/.test(path)) return res.status(400).json({ ok: false });
  const r = await get(path, { access: 'private' });
  if (!r || !r.stream) return res.status(404).json({ ok: false });
  const chunks = []; for await (const c of r.stream) chunks.push(Buffer.from(c));
  res.setHeader('Content-Type', 'application/octet-stream');
  return res.status(200).send(Buffer.concat(chunks));
};
