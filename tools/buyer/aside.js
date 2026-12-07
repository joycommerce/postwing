/* 자동구매 일꾼 — Aside 브라우저 부르기
   `aside repl "<js>"` 한 번 = 새 REPL 묶음(앞 호출의 변수·탭은 남지 않음, 120초 제한). 그래서 한 단계(상품 하나 담기 등)를 한 번에 보냄.
   repl 코드는 결과를 console.log('@@PW@@' + JSON) 한 줄로 찍고, 여기서 그 줄을 읽는다. 저장 로그인(보관함) 값은 화면에 넣기만 하고 읽어 찍지 않는다 */
'use strict';
const { execFile } = require('child_process');

const MARK = '@@PW@@';
/* code: repl 에서 돌릴 JS(마지막에 out(값) 을 부를 것). → {ok, value, why, raw} */
function repl(code, opt) {
  opt = opt || {};
  const wrapped = 'const out = v => console.log(' + JSON.stringify(MARK) + ' + JSON.stringify(v));\ntry {\n' + code + '\n} catch (e) { out({ ok: false, why: "화면 처리 오류: " + String(e && e.message || e).slice(0, 300) }); }';
  return new Promise(resolve => {
    execFile(opt.bin || 'aside', ['repl', wrapped], { timeout: opt.timeout || 170000, maxBuffer: 16 * 1024 * 1024, windowsHide: true }, (err, stdout, stderr) => {
      const text = String(stdout || '') + '\n' + String(stderr || '');
      const line = text.split(/\r?\n/).reverse().find(l => l.indexOf(MARK) >= 0);
      if (line) { try { const v = JSON.parse(line.slice(line.indexOf(MARK) + MARK.length)); return resolve(Object.assign({ ok: v.ok !== false, raw: '' }, { value: v, why: v.why || '' })); } catch (e) { /* 아래로 */ } }
      const why = err && err.killed ? 'Aside 응답 시간 초과' : err && err.code === 'ENOENT' ? 'aside 명령을 찾지 못했습니다(Aside CLI 설치 확인)' : '화면 결과를 읽지 못했습니다';
      resolve({ ok: false, value: null, why, raw: text.replace(/\x1b\[[0-9;]*m/g, '').slice(-1500) });
    });
  });
}
module.exports = { repl, MARK };
