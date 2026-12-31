// Lets one caller read the inbox: a GitHub Actions job in the owner's private inbox repository.
// The job proves who it is with a short-lived token signed by GitHub, so no password is stored anywhere.
const { list, get } = require('@vercel/blob');
const { owner: allowed } = require('./_lib.js');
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
