import {readFileSync} from 'node:fs';
import {join} from 'node:path';

const manifest = JSON.parse(readFileSync(join(process.cwd(), 'public', 'manifest-phone.webmanifest'), 'utf8'));

export default function installManifest(req, res) {
  const token = new URL(req.url, 'http://localhost').searchParams.get('start') || '';
  const start = /^[A-Za-z0-9_-]{1,700}$/.test(token) ? '/?install_start=' + token : '/';
  res.setHeader('content-type', 'application/manifest+json; charset=utf-8');
  res.setHeader('cache-control', 'private, no-store');
  res.setHeader('X-Robots-Tag', 'noindex');
  if (req.method !== 'HEAD' && req.method !== 'GET') {
    res.setHeader('Allow', 'GET, HEAD');
    res.statusCode = 405;
    return res.end();
  }
  res.end(req.method === 'HEAD' ? undefined : JSON.stringify({...manifest, start_url: start}));
}
