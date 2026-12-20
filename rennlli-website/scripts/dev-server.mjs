// Local dev server for rennlli-website: static files + /api functions + vercel.json rewrites, like Vercel.
// (Use when `vercel dev` can't run, e.g. Windows without Developer Mode.)
//   node scripts/dev-server.mjs [port]      env: reads .env.local (BLOB_READ_WRITE_TOKEN etc.)
import http from 'node:http';
import { readFileSync, existsSync, statSync } from 'node:fs';
import { join, extname, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = dirname(dirname(fileURLToPath(import.meta.url)));
const PORT = Number(process.argv[2] || 3010);
for (const line of (existsSync(join(ROOT, '.env.local')) ? readFileSync(join(ROOT, '.env.local'), 'utf8') : '').split(/\r?\n/)) {
  const m = line.match(/^([A-Z0-9_]+)=(.*)$/); if (m && !(m[1] in process.env)) process.env[m[1]] = m[2].replace(/^"|"$/g, '');
}
process.env.SITE_URL = process.env.SITE_URL || `http://localhost:${PORT}`;
process.env.LINK_SECRET = process.env.LINK_SECRET || 'local-dev-only-link-secret-0123456789abcdef';

const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.gif': 'image/gif', '.json': 'application/json', '.txt': 'text/plain; charset=utf-8', '.xml': 'application/xml; charset=utf-8','.woff': 'font/woff', '.woff2': 'font/woff2' };
const vercel = JSON.parse(readFileSync(join(ROOT, 'vercel.json'), 'utf8'));
const rules = (vercel.rewrites || []).map((r) => {
  const names = [];
  const re = new RegExp('^' + r.source.replace(/:(\w+)\(([^)]+)\)/g, (_, n, p) => { names.push(n); return `(${p})`; }).replace(/\(\.\*\)/g, () => { names.push(String(names.length + 1)); return '(.*)'; }) + '$');
  return { re, names, dest: r.destination };
});
function rewrite(pathname) {
  for (const r of rules) {
    const m = pathname.match(r.re); if (!m) continue;
    let d = r.dest; r.names.forEach((n, i) => { d = d.replace(new RegExp(':' + n + '\\b', 'g'), m[i + 1]).replace('$' + (i + 1), m[i + 1]); });
    return d;
  }
  return null;
}

http.createServer(async (req, res) => {
  const url = new URL(req.url, `http://localhost:${PORT}`);
  let path = url.pathname, query = Object.fromEntries(url.searchParams);
  const fileFor = (p) => { const f = join(ROOT, p === '/' ? 'index.html' : p); return existsSync(f) && statSync(f).isFile() ? f : (existsSync(f + '.html') ? f + '.html' : null); };
  if (!path.startsWith('/api/') && !fileFor(path)) {
    const d = rewrite(path); if (d) { const u = new URL(d, 'http://x'); path = u.pathname; query = { ...Object.fromEntries(u.searchParams), ...query }; }
  }
  if (path.startsWith('/api/') && !path.slice(5).startsWith('_')) {
    const fn = join(ROOT, 'api', path.slice(5).replace(/\/$/, '') + '.js');
    if (!existsSync(fn)) { res.writeHead(404); return res.end(); }
    const chunks = []; for await (const c of req) chunks.push(c);
    const raw = Buffer.concat(chunks).toString('utf8');
    let body = raw; if ((req.headers['content-type'] || '').includes('json')) { try { body = JSON.parse(raw); } catch {} }
    const vres = Object.assign(res, {
      status(s) { res.statusCode = s; return vres; },
      json(o) { if (!res.getHeader('content-type')) res.setHeader('content-type', 'application/json'); res.end(JSON.stringify(o)); },
      send(b) { res.end(b); },
    });
    try { const mod = await import(pathToFileURL(fn).href + `?t=${statSync(fn).mtimeMs}`); await mod.default({ method: req.method, headers: req.headers, query, body }, vres); }
    catch (e) { console.error(e); if (!res.headersSent) { res.statusCode = 500; res.end('error'); } }
    return;
  }
  const f = fileFor(path);
  if (!f) { res.writeHead(404); return res.end('not found'); }
  res.writeHead(200, { 'content-type': TYPES[extname(f)] || 'application/octet-stream', 'cache-control': 'no-store' });
  res.end(readFileSync(f));
}).listen(PORT, '127.0.0.1', () => console.log(`rennlli dev server on http://localhost:${PORT}`));
