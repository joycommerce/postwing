/* 비밀번호 해시(argon2id — Node 내장 crypto.argon2) · 개인정보 암호화(AES-256-GCM) · HMAC · 토큰 · 가리기 */
'use strict';
const crypto = require('crypto');

// OWASP 권장 최소값(m=19MiB, t=2, p=1)
const A2 = { memory: 19456, passes: 2, parallelism: 1, tagLength: 32 };
const b64 = b => b.toString('base64').replace(/=+$/, '');

function argon2(message, nonce, p) {
  return new Promise((ok, no) => crypto.argon2('argon2id', { message, nonce, parallelism: p.parallelism, tagLength: p.tagLength, memory: p.memory, passes: p.passes }, (e, r) => (e ? no(e) : ok(r))));
}
async function hashPassword(pw) {
  const salt = crypto.randomBytes(16);
  const h = await argon2(String(pw), salt, A2);
  return `$argon2id$v=19$m=${A2.memory},t=${A2.passes},p=${A2.parallelism}$${b64(salt)}$${b64(h)}`;
}
async function verifyPassword(pw, phc) {
  const m = /^\$argon2id\$v=19\$m=(\d+),t=(\d+),p=(\d+)\$([A-Za-z0-9+/]+)\$([A-Za-z0-9+/]+)$/.exec(String(phc || ''));
  if (!m) return false;
  const want = Buffer.from(m[5], 'base64');
  const got = await argon2(String(pw), Buffer.from(m[4], 'base64'), { memory: +m[1], passes: +m[2], parallelism: +m[3], tagLength: want.length });
  return want.length === got.length && crypto.timingSafeEqual(want, got);
}
// 없는 아이디도 같은 시간이 걸리게 견줄 가짜 해시(시작할 때 한 번 만듦)
let dummy = null;
async function dummyVerify(pw) { if (!dummy) dummy = await hashPassword('dummy-' + crypto.randomBytes(8).toString('hex')); await verifyPassword(pw, dummy); return false; }

function makeCipher(cfg) {
  const VER = 1;
  return {
    /* aad: 어느 표·칸의 값인지(예 'members.phone') — 다른 칸으로 옮겨 붙인 암호문은 풀리지 않음 */
    enc(plain, aad) {
      if (plain == null || plain === '') return null;
      const iv = crypto.randomBytes(12);
      const c = crypto.createCipheriv('aes-256-gcm', cfg.encKey, iv);
      if (aad) c.setAAD(Buffer.from(aad));
      const ct = Buffer.concat([c.update(String(plain), 'utf8'), c.final()]);
      return Buffer.concat([Buffer.from([VER]), iv, c.getAuthTag(), ct]);
    },
    dec(buf, aad) {
      if (!buf || !buf.length) return '';
      if (buf[0] !== VER) throw new Error('알 수 없는 암호문 판');
      const d = crypto.createDecipheriv('aes-256-gcm', cfg.encKey, buf.subarray(1, 13));
      d.setAuthTag(buf.subarray(13, 29));
      if (aad) d.setAAD(Buffer.from(aad));
      return Buffer.concat([d.update(buf.subarray(29)), d.final()]).toString('utf8');
    },
    hmac(v) { return v ? crypto.createHmac('sha256', cfg.hmacKey).update(String(v)).digest() : null; },
    tokenHash(t) { return crypto.createHmac('sha256', cfg.sessionKey).update(String(t)).digest(); }
  };
}

const newToken = () => crypto.randomBytes(32).toString('base64url');
const uid = p => p + Date.now().toString(36) + crypto.randomBytes(4).toString('hex');

/* 화면에 보일 때 가리기 */
const mask = {
  phone(v) { const d = String(v || '').replace(/\D/g, ''); if (!d) return ''; if (d.length < 7) return d.slice(0, 2) + '****'; return d.slice(0, 3) + '-****-' + d.slice(-4); },
  pccc(v) { const s = String(v || ''); return s ? s.slice(0, 1) + '********' + s.slice(-4) : ''; },
  addr(v) { const s = String(v || '').trim(); if (!s) return ''; const w = s.split(/\s+/); return w.slice(0, Math.min(3, Math.max(1, w.length - 1))).join(' ') + ' ***'; }
};

module.exports = { hashPassword, verifyPassword, dummyVerify, makeCipher, newToken, uid, mask };
