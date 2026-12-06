/* 설정: 환경변수(운영) 또는 server/api/.env(개발). 비밀값은 이 파일·저장소에 적지 않는다 */
'use strict';
const fs = require('fs');
const path = require('path');

function loadDotEnv(file) {
  if (!fs.existsSync(file)) return;
  for (const line of fs.readFileSync(file, 'utf8').split(/\r?\n/)) {
    const m = /^\s*([A-Z0-9_]+)\s*=\s*(.*?)\s*$/.exec(line);
    if (!m || line.trim().startsWith('#')) continue;
    let v = m[2];
    if ((v.startsWith('"') && v.endsWith('"')) || (v.startsWith("'") && v.endsWith("'"))) v = v.slice(1, -1);
    if (process.env[m[1]] === undefined) process.env[m[1]] = v;   // 이미 들어온 환경변수가 이김
  }
}
loadDotEnv(path.join(__dirname, '..', '.env'));

const env = process.env;
function key32(name) {
  const v = env[name] || '';
  const b = Buffer.from(v, 'base64');
  if (b.length !== 32) throw new Error(name + ' 가 비었거나 32바이트(base64)가 아닙니다. .env.example 을 보십시오');
  return b;
}
const bool = (v, d) => (v === undefined || v === '' ? d : /^(1|true|yes|on)$/i.test(v));

function load() {
  return {
    port: +(env.PORT || 8788),
    trustProxy: bool(env.TRUST_PROXY, false),
    // 사서함 예약(대표 지시 12/7): '아이디:번호,…' — 그 아이디로 가입하면 그 번호(PW0 등), 다른 회원은 예약 번호를 건너뜀
    boxReserve: String(env.BOX_RESERVE || '').split(',').map(s => s.trim().split(':')).filter(x => x.length === 2 && /^[a-z0-9_]+$/i.test(x[0]) && /^\d+$/.test(x[1]))
      .reduce((o, x) => { o[x[0].toLowerCase()] = Number(x[1]); return o; }, {}),
    db: {
      host: env.DB_HOST || '127.0.0.1',
      port: +(env.DB_PORT || 3306),
      user: env.DB_USER || '',
      password: env.DB_PASSWORD || '',
      database: env.DB_NAME || 'postwing',
      connectionLimit: +(env.DB_POOL || 10),
      ssl: bool(env.DB_SSL, false) ? { rejectUnauthorized: true } : undefined,
      // MySQL 8.4 기본 인증(caching_sha2)을 TLS 없이 쓸 때: 서버 공개키 파일을 미리 읽어 둠(네트워크로 받지 않음 — 바꿔치기 막음)
      serverPublicKey: env.DB_PUBKEY_FILE && fs.existsSync(env.DB_PUBKEY_FILE) ? fs.readFileSync(env.DB_PUBKEY_FILE, 'utf8') : undefined
    },
    encKey: key32('PW_ENC_KEY'),          // 개인정보 AES-256-GCM
    hmacKey: key32('PW_HMAC_KEY'),        // 휴대폰 중복 확인용 HMAC
    sessionKey: key32('PW_SESSION_KEY'),  // 세션 토큰을 DB 에 둘 때 HMAC
    cookieSecure: bool(env.COOKIE_SECURE, true),
    cookieDomain: env.COOKIE_DOMAIN || '',              // 운영: .postwing.co.kr (api. 와 www. 가 함께 씀)
    origins: (env.CORS_ORIGINS || 'https://postwing.co.kr,https://www.postwing.co.kr').split(',').map(s => s.trim()).filter(Boolean),
    allowLocalhost: bool(env.CORS_LOCALHOST, false),    // http://localhost:* · http://127.0.0.1:* (개발 PC 에서만 1)
    memberHours: +(env.SESSION_HOURS_MEMBER || 12),
    adminHours: +(env.SESSION_HOURS_ADMIN || 8),
    loginMaxFail: +(env.LOGIN_MAX_FAIL || 5),            // 아이디별 15분 안 실패 허용 횟수
    loginIpMaxFail: +(env.LOGIN_IP_MAX_FAIL || 30),      // IP 별 15분 안 실패 허용 횟수
    loginWindowMin: +(env.LOGIN_WINDOW_MIN || 15),
    checkPerMin: +(env.CHECK_PER_MIN || 30),             // 아이디·휴대폰 중복 확인: IP 당 1분
    registerPerMin: +(env.REGISTER_PER_MIN || 10),       // 가입: IP 당 1분
    findPerMin: +(env.FIND_PER_MIN || 10),               // 아이디·비밀번호 찾기·본인 확인 번호·공개 배송 조회: IP 당 1분
    pwPerMin: +(env.PW_PER_MIN || 300),                  // 업무 길(/api/pw/*): IP 당 1분(자료 번호 3초 확인 = 20번/분/창)
    // 바깥 발송(운영 연결 필요): server/notify 주소와 접속 토큰. 비우면 보내지 않고 서버 기록(outbox MOCK·알림 '모의')만
    notifyUrl: (env.NOTIFY_URL || '').replace(/\/+$/, ''),
    notifyToken: env.NOTIFY_TOKEN || '',
    siteUrl: (env.SITE_URL || 'https://postwing.co.kr').replace(/\/+$/, ''),
    // 사진·파일: 기본은 이 서버 디스크(암호화). 운영에서 객체 저장소를 쓰면 FILES_S3_BUCKET(연결 자리 — src/files.js)
    filesDir: env.FILES_DIR || require('path').join(__dirname, '..', 'data', 'files'),
    filesS3Bucket: env.FILES_S3_BUCKET || '',
    // 카드 결제(운영 연결 필요): PG 계약 뒤 PG_PROVIDER·PG_MID·PG_API_KEY 를 넣고 src/pg.js 어댑터를 채움
    pgProvider: env.PG_PROVIDER || '',
    pgMid: env.PG_MID || '',
    pgApiKey: env.PG_API_KEY || ''
  };
}
module.exports = { load };
