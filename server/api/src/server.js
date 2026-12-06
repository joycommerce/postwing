/* 실행: npm start (설정은 환경변수 또는 server/api/.env) */
'use strict';
const { load } = require('./config');
const { createApp } = require('./app');

const cfg = load();
if (!cfg.db.user) { console.error('DB_USER 가 비었습니다. .env.example 을 보고 .env 를 채우십시오'); process.exit(1); }
const app = createApp(cfg);
// 12/7 보안: nginx 뒤(TRUST_PROXY=1)에서는 서버 안쪽(127.0.0.1)에서만 받음 — 바깥에서 8788 로 바로 붙어 X-Forwarded-For 를 꾸미지 못하게. HOST 로 바꿀 수 있음
const host = process.env.HOST || (cfg.trustProxy ? '127.0.0.1' : undefined);
if (app.locals.visits) app.locals.visits.startJob();   // 접속 통계: 지난 날 묶기·180일 지난 원본 지우기(30분마다)
const srv = app.listen(cfg.port, host, () => console.log(`포스트윙 API 가 ${host || '*'}:${cfg.port} 에서 돕니다`));
function stop() { srv.close(() => app.locals.pool.end().finally(() => process.exit(0))); }
process.on('SIGINT', stop); process.on('SIGTERM', stop);
