// v6.40: entrega os avisos com o Telão fechado (Web Push, RFC 8291 + VAPID RFC 8292), sem biblioteca externa.
// Quem chama é o próprio banco (gatilho das mensagens), mandando as inscrições e a chave VAPID.
// Só entrega para os serviços de push oficiais (Google, Mozilla, Microsoft, Apple); a mensagem vai criptografada
// e só o aparelho da pessoa consegue abrir. Inscrições que não existem mais são avisadas de volta ao banco.
const crypto = require('crypto');
const PUSH_HOSTS = [/^fcm\.googleapis\.com$/, /^android\.googleapis\.com$/, /(^|\.)push\.services\.mozilla\.com$/, /(^|\.)notify\.windows\.com$/, /(^|\.)push\.apple\.com$/];
const b64u = buf => Buffer.from(buf).toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const unb64u = s => Buffer.from(String(s).replace(/-/g, '+').replace(/_/g, '/'), 'base64');
const hmac = (key, data) => crypto.createHmac('sha256', key).update(data).digest();

function vapidHeader(endpoint, pub, privJwk, subject) {
  const aud = new URL(endpoint).origin;
  const head = b64u(JSON.stringify({ typ: 'JWT', alg: 'ES256' }));
  const body = b64u(JSON.stringify({ aud, exp: Math.floor(Date.now() / 1000) + 12 * 3600, sub: subject }));
  const key = crypto.createPrivateKey({ key: { kty: 'EC', crv: 'P-256', d: privJwk.d, x: privJwk.x, y: privJwk.y }, format: 'jwk' });
  const sig = crypto.sign('sha256', Buffer.from(head + '.' + body), { key, dsaEncoding: 'ieee-p1363' });
  return `vapid t=${head}.${body}.${b64u(sig)}, k=${pub}`;
}

// RFC 8291 (aes128gcm)
function encrypt(payload, p256dh, authSecret) {
  const uaPublic = unb64u(p256dh), auth = unb64u(authSecret);
  if (uaPublic.length !== 65 || auth.length < 16) throw new Error('chave do aparelho inválida');
  const ecdh = crypto.createECDH('prime256v1'); ecdh.generateKeys();
  const asPublic = ecdh.getPublicKey();
  const secret = ecdh.computeSecret(uaPublic);
  const prkKey = hmac(auth, secret);
  const ikm = hmac(prkKey, Buffer.concat([Buffer.from('WebPush: info\0'), uaPublic, asPublic, Buffer.from([1])]));
  const salt = crypto.randomBytes(16);
  const prk = hmac(salt, ikm);
  const cek = hmac(prk, Buffer.concat([Buffer.from('Content-Encoding: aes128gcm\0'), Buffer.from([1])])).subarray(0, 16);
  const nonce = hmac(prk, Buffer.concat([Buffer.from('Content-Encoding: nonce\0'), Buffer.from([1])])).subarray(0, 12);
  const c = crypto.createCipheriv('aes-128-gcm', cek, nonce);
  const ct = Buffer.concat([c.update(Buffer.concat([Buffer.from(payload), Buffer.from([2])])), c.final(), c.getAuthTag()]);
  const rs = Buffer.alloc(4); rs.writeUInt32BE(4096);
  return Buffer.concat([salt, rs, Buffer.from([65]), asPublic, ct]);
}

async function sendOne(it, payload, pub, priv, subject) {
  let u; try { u = new URL(it.ep); } catch (e) { return 'bad'; }
  if (u.protocol !== 'https:' || !PUSH_HOSTS.some(r => r.test(u.hostname))) return 'bad';
  const body = encrypt(payload, it.p256dh, it.auth);
  const r = await fetch(it.ep, {
    method: 'POST',
    headers: { Authorization: vapidHeader(it.ep, pub, priv, subject), 'Content-Encoding': 'aes128gcm', 'Content-Type': 'application/octet-stream', TTL: '86400', Urgency: 'high' },
    body,
  });
  return r.status;
}

module.exports = async (req, res) => {
  res.setHeader('Content-Type', 'application/json');
  if (req.method !== 'POST') { res.statusCode = 405; return res.end('{"ok":false}'); }
  let b = req.body;
  try { if (typeof b === 'string') b = JSON.parse(b); } catch (e) { b = null; }
  if (!b || typeof b.pub !== 'string' || !b.priv || !Array.isArray(b.items) || !b.payload) { res.statusCode = 400; return res.end('{"ok":false}'); }
  const items = b.items.slice(0, 300);
  const payload = JSON.stringify(b.payload).slice(0, 3000);
  const host = String(req.headers['x-forwarded-host'] || req.headers.host || 'telao.app');
  const subject = 'https://' + host.replace(/[^a-z0-9.:-]/gi, '');
  const gone = [];
  let ok = 0;
  await Promise.all(items.map(async it => {
    try {
      const st = await sendOne(it, payload, b.pub, b.priv, subject);
      if (st === 404 || st === 410) gone.push(it.ep); else if (st >= 200 && st < 300) ok++;
    } catch (e) {}
  }));
  // avisa o banco das inscrições que não existem mais (aparelho trocou, desinstalou, tirou a permissão…)
  if (gone.length && b.gone && /^https:\/\//.test(b.gone.url || '') && b.gone.key && b.gone.token) {
    try {
      await fetch(String(b.gone.url).replace(/\/+$/, '') + '/rest/v1/rpc/push_gone', {
        method: 'POST', headers: { apikey: b.gone.key, Authorization: 'Bearer ' + b.gone.key, 'Content-Type': 'application/json' },
        body: JSON.stringify({ p_token: b.gone.token, p_eps: gone }),
      });
    } catch (e) {}
  }
  res.end(JSON.stringify({ ok: true, sent: ok, gone: gone.length }));
};
module.exports._t = { encrypt, vapidHeader };
