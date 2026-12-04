// A tiny fake push service, for the E2E server (PUSH_TEST_ENDPOINT points here). Specs register a
// device with POST /_register {id, private_key, public_key, auth} (base64url, the keys they gave the
// app), the app POSTs to /push/{id}, and the fake decrypts the payload (RFC 8291 / 8188) with Node's
// crypto, an independent check of the app's encryption. GET /_pushes?id= lists what arrived,
// DELETE /_pushes clears it, POST /_status {id, status} sets the next answer for a device (default 201).
const http = require('node:http');
const crypto = require('node:crypto');
const env = require('./env');

const b64u = (s) => Buffer.from(s, 'base64url');
const devices = new Map();
const nextStatus = new Map();
const pushes = [];

function send(res, status, body) {
  res.writeHead(status, { 'Content-Type': 'application/json' });
  res.end(body === undefined ? '' : JSON.stringify(body));
}

function readBody(req) {
  return new Promise((resolve) => {
    const chunks = [];
    req.on('data', (c) => chunks.push(c));
    req.on('end', () => resolve(Buffer.concat(chunks)));
  });
}

function decrypt(b, dev) {
  const salt = b.subarray(0, 16);
  const idlen = b[20];
  const asPub = b.subarray(21, 21 + idlen);
  const ct = b.subarray(21 + idlen);
  const ecdh = crypto.createECDH('prime256v1');
  ecdh.setPrivateKey(dev.priv);
  const secret = ecdh.computeSecret(asPub);
  const ikm = Buffer.from(crypto.hkdfSync('sha256', secret, dev.auth, Buffer.concat([Buffer.from('WebPush: info\0'), dev.pub, asPub]), 32));
  const cek = Buffer.from(crypto.hkdfSync('sha256', ikm, salt, Buffer.from('Content-Encoding: aes128gcm\0'), 16));
  const nonce = Buffer.from(crypto.hkdfSync('sha256', ikm, salt, Buffer.from('Content-Encoding: nonce\0'), 12));
  const d = crypto.createDecipheriv('aes-128-gcm', cek, nonce);
  d.setAuthTag(ct.subarray(-16));
  let pt = Buffer.concat([d.update(ct.subarray(0, -16)), d.final()]);
  let i = pt.length - 1;
  while (i >= 0 && pt[i] === 0) i--;
  if (pt[i] !== 2) throw new Error('bad padding delimiter');
  pt = pt.subarray(0, i);
  return JSON.parse(pt.toString('utf8'));
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://localhost');
  const path = url.pathname;
  const body = await readBody(req);
  let m;

  if (path === '/_health') return send(res, 200, { ok: true });
  if (path === '/_register' && req.method === 'POST') {
    const p = JSON.parse(body.toString() || '{}');
    devices.set(p.id, { priv: b64u(p.private_key), pub: b64u(p.public_key), auth: b64u(p.auth) });
    return send(res, 200, { ok: true });
  }
  if (path === '/_status' && req.method === 'POST') {
    const p = JSON.parse(body.toString() || '{}');
    nextStatus.set(p.id, p.status);
    return send(res, 200, { ok: true });
  }
  if (path === '/_pushes') {
    if (req.method === 'DELETE') {
      pushes.length = 0;
      return send(res, 200, { ok: true });
    }
    const id = url.searchParams.get('id');
    return send(res, 200, pushes.filter((p) => !id || p.id === id));
  }
  if ((m = path.match(/^\/push\/([^/]+)$/)) && req.method === 'POST') {
    const dev = devices.get(m[1]);
    if (!dev) return send(res, 404, { error: 'unknown device' });
    const status = nextStatus.get(m[1]) || 201;
    nextStatus.delete(m[1]);
    if (status >= 300) return send(res, status, { error: 'forced' });
    try {
      pushes.push({ id: m[1], ttl: req.headers.ttl, authorization: req.headers.authorization, payload: decrypt(body, dev) });
    } catch (e) {
      return send(res, 400, { error: String(e) });
    }
    return send(res, 201);
  }
  return send(res, 404, { error: 'not found' });
});

server.listen(Number(env.PUSH_PORT), () => {
  console.log(`fake push on :${env.PUSH_PORT}`);
});
for (const sig of ['SIGINT', 'SIGTERM']) process.on(sig, () => process.exit(0));
