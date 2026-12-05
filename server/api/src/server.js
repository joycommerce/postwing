/* 실행: npm start (설정은 환경변수 또는 server/api/.env) */
'use strict';
const { load } = require('./config');
const { createApp } = require('./app');

const cfg = load();
if (!cfg.db.user) { console.error('DB_USER 가 비었습니다. .env.example 을 보고 .env 를 채우십시오'); process.exit(1); }
const app = createApp(cfg);
const srv = app.listen(cfg.port, () => console.log(`포스트윙 API 가 ${cfg.port} 번에서 돕니다`));
function stop() { srv.close(() => app.locals.pool.end().finally(() => process.exit(0))); }
process.on('SIGINT', stop); process.on('SIGTERM', stop);
