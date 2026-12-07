#!/usr/bin/env node
/* 포스트윙 자동구매 일꾼 — 대표님 PC 에서 돌림(Aside 브라우저의 저장 로그인 사용)
   하는 일: 서버(구매 큐)에서 결제완료된 구매대행 상품을 받아 1688·타오바오 장바구니에 담고, (--order 일 때) 결제 직전(待付款) 주문서까지 만든 뒤 결과를 서버에 보고.
           결제는 대표님이 쇼핑몰에서 직접(카드). 이 프로그램은 결제 단추를 누르지 않는다.
   명령
     node tools/buyer/buyer.js cart    [--limit 5] [--platform 1688|taobao|tmall] [--dry]   담기대기 → 장바구니(담고 단가 보고, 견적보다 비싸면 담지 않고 가격변동으로 멈춤)
     node tools/buyer/buyer.js order   [--limit 10] [--platform 1688]                        장바구니에 담긴 작업 → 판매자·사서함 묶음별 주문서 제출(待付款) → 주문번호 보고  ★ 대표님 승인 뒤에만
     node tools/buyer/buyer.js collect [--platform …]                                         결제대기·결제완료 작업의 주문 상세를 읽어 결제완료·중국 운송장 보고(→ 상품 줄 트래킹 · 구매완료)
     node tools/buyer/buyer.js try-cart <1688 상품 URL> [--option 글] [--qty 1] [--dry]      시험: 실제로 담고 采购车에서 확인한 뒤 바로 지움(서버에 보고하지 않음) · --dry 는 읽기만(타오바오·티몰 URL 도)
     node tools/buyer/buyer.js login                                                          Aside 저장 로그인으로 타오바오·1688 로그인
     node tools/buyer/buyer.js ping                                                           서버 연결·토큰 확인
   설정(환경변수 — 값은 어디에도 적지 않음)
     PW_API            서버 주소(기본 https://api.postwing.co.kr)
     BUYER_TOKEN       일꾼 토큰(서버 /etc/postwing/api.env 의 BUYER_TOKEN 과 같은 값). 없으면 BUYER_TOKEN_FILE(기본 %USERPROFILE%\.postwing\buyer_token) 파일에서 읽음
   기록: 화면 글자·토큰·로그인 값은 찍지 않는다. 결과 한 줄씩만 */
'use strict';
const fs = require('fs');
const os = require('os');
const path = require('path');
const { repl } = require('./aside');
const S = require('./steps');
const P = require('./parse');

const argv = process.argv.slice(2), cmd = argv[0] || '';
const flag = (k, d) => { const i = argv.indexOf('--' + k); if (i < 0) return d; const v = argv[i + 1]; return v === undefined || v.startsWith('--') ? true : v; };
const say = s => console.log(new Date().toTimeString().slice(0, 8) + ' ' + s);

function token() {
  if (process.env.BUYER_TOKEN) return process.env.BUYER_TOKEN.trim();
  const f = process.env.BUYER_TOKEN_FILE || path.join(os.homedir(), '.postwing', 'buyer_token');
  try { return fs.readFileSync(f, 'utf8').trim(); } catch (e) { return ''; }
}
async function api(method, p, body) {
  const base = (process.env.PW_API || 'https://api.postwing.co.kr').replace(/\/+$/, ''), t = token();
  if (!t) throw new Error('일꾼 토큰이 없습니다 (BUYER_TOKEN 또는 토큰 파일)');
  const r = await fetch(base + p, { method, headers: { Authorization: 'Bearer ' + t, 'Content-Type': 'application/json', Accept: 'application/json' }, body: body === undefined ? undefined : JSON.stringify(body) });
  let j = null; try { j = await r.json(); } catch (e) { j = { ok: false, why: '서버 답을 읽지 못했습니다 (' + r.status + ')' }; }
  if (!r.ok && j && j.ok !== false) j.ok = false;
  return j || { ok: false };
}
const report = (jobId, rep) => api('POST', '/api/buyer/report', Object.assign({ jobId }, rep));

let loggedIn = false;
async function ensureLogin(force) {
  if (loggedIn && !force) return true;
  const r = await repl(S.loginCode());
  if (r.ok) { loggedIn = true; say('로그인 ' + (r.value.already ? '되어 있음' : '함')); return true; }
  say('로그인 실패 · ' + r.why); return false;
}
/* 한 단계 실행 — 로그인이 풀려 있으면 한 번 다시 로그인하고 다시 */
async function step(code) {
  let r = await repl(code);
  if (!r.ok && r.value && r.value.login) { if (await ensureLogin(true)) r = await repl(code); }
  return r;
}

async function cmdCart() {
  const platform = flag('platform', ''), dry = !!flag('dry', false);
  const t = await api('POST', '/api/buyer/take', { limit: +flag('limit', 5), platform: platform === true ? '' : platform, states: ['WAIT'] });
  if (!t.ok) { say('작업 받기 실패 · ' + t.why); process.exitCode = 1; return; }
  if (!t.jobs.length) { say('성공 · 처리 대상 0건'); return; }
  let done = 0, failed = 0, stopped = 0;
  for (const j of t.jobs) {
    const code = j.platform === '1688' ? S.cart1688Code(j, dry) : S.cartTaobaoCode(j, dry);
    const r = await step(code), v = r.value || {};
    const tag = '#' + j.no + ' ' + j.orderId + ' ' + (j.name || '').slice(0, 20);
    if (dry) { say(tag + ' (시험) ' + (r.ok ? '담을 수 있음 · 단가 ¥' + v.unitCny + (v.over ? ' · 허용 단가 넘음' : '') : '못 담음 · ' + r.why)); continue; }
    if (!r.ok) { const x = await report(j.id, { state: 'FAIL', reason: r.why, seller: v.seller || '' }); failed++; say(tag + ' 실패 · ' + r.why + (x.ok ? '' : ' (보고 실패: ' + x.why + ')')); continue; }
    const x = await report(j.id, { state: 'CART', unitCny: v.unitCny || 0, seller: v.seller || '' });
    if (x.state === 'PRICE') { stopped++; say(tag + ' 가격변동으로 멈춤 · ' + (x.why || '')); }
    else if (x.ok) { done++; say(tag + ' 장바구니 담음 · ¥' + v.unitCny + ' × ' + j.qty); }
    else { failed++; say(tag + ' 담았으나 보고 실패 · ' + x.why); }
  }
  if (!dry) say((failed ? '실패' : '성공') + ' · 대상 ' + t.jobs.length + '건 · 담음 ' + done + ' · 가격변동 ' + stopped + ' · 못 함 ' + failed);
  if (failed) process.exitCode = 1;
}

async function cmdOrder() {
  const platform = flag('platform', '1688');
  if (platform !== '1688') { say('주문서 만들기는 지금 1688 만 됩니다'); process.exitCode = 1; return; }
  const t = await api('POST', '/api/buyer/take', { limit: +flag('limit', 10), platform, states: ['CART'] });
  if (!t.ok) { say('작업 받기 실패 · ' + t.why); process.exitCode = 1; return; }
  if (!t.jobs.length) { say('성공 · 처리 대상 0건'); return; }
  const groups = new Map();
  t.jobs.forEach(j => { const k = P.groupKey(j); if (!groups.has(k)) groups.set(k, { box: j.box, jobs: [] }); groups.get(k).jobs.push(j); });
  let made = 0, failed = 0;
  for (const g of groups.values()) {
    // 장바구니 줄 이름(규격)은 담을 때 보고하지 않았으므로 옵션 글로 다시 고름: 상품 페이지를 다시 읽어 규격 이름을 얻음(담지 않음)
    for (const j of g.jobs) { const d = await step(S.cart1688Code(j, true)); j.skuName = d.value && d.value.skuName; j.title = d.value && d.value.title; }
    const r = await step(S.order1688Code(g)), v = r.value || {};
    const no = r.ok ? P.parseOrderNo(v.url, v.text) : '';
    for (const j of g.jobs) {
      const x = no ? await report(j.id, { state: 'ORDERED', platformOrderNo: no, unitCny: j.unitCny || 0, amountCny: v.amountCny || 0 }) : await report(j.id, { state: 'FAIL', reason: r.ok ? '주문서를 냈지만 주문번호를 읽지 못했습니다 — 1688 주문 목록 확인 필요' : r.why });
      if (no && x.ok) made++; else failed++;
    }
    say('사서함 ' + g.box + ' · ' + g.jobs.length + '건 · ' + (no ? '주문서(待付款) ' + no : '실패 · ' + (r.ok ? '주문번호 없음' : r.why)));
  }
  say((failed ? '실패' : '성공') + ' · 대상 ' + t.jobs.length + '건 · 주문서 ' + made + ' · 못 함 ' + failed + ' (결제는 대표님이 1688 待付款 목록에서)');
  if (failed) process.exitCode = 1;
}

async function cmdCollect() {
  const platform = flag('platform', '');
  const w = await api('GET', '/api/buyer/watch' + (platform && platform !== true ? '?platform=' + encodeURIComponent(platform) : ''));
  if (!w.ok) { say('작업 받기 실패 · ' + w.why); process.exitCode = 1; return; }
  if (!w.jobs.length) { say('성공 · 처리 대상 0건'); return; }
  const seen = new Map(); let paid = 0, shipped = 0, wait = 0, failed = 0;
  for (const j of w.jobs) {
    const url = j.platform === '1688' ? 'https://trade.1688.com/order/new_step_order_detail.htm?orderId=' + encodeURIComponent(j.platformOrderNo) : 'https://trade.taobao.com/trade/detail/trade_order_detail.htm?biz_order_id=' + encodeURIComponent(j.platformOrderNo);
    let r = seen.get(url); if (!r) { r = await step(S.readOrderCode(url)); seen.set(url, r); }
    if (!r.ok) { failed++; say('#' + j.no + ' 주문 ' + j.platformOrderNo + ' 읽기 실패 · ' + r.why); continue; }
    const st = P.orderStatus(r.value.text), trk = P.parseTracking(r.value.text);
    let x = { ok: true };
    if (trk && (st === 'SHIPPED' || st === 'DONE')) { x = await report(j.id, { state: 'SHIPPED', platformOrderNo: j.platformOrderNo, cnTracking: trk.tracking, cnCarrier: trk.carrier }); if (x.ok) shipped++; }
    else if (st === 'PAID' || st === 'SHIPPED' || st === 'DONE') { if (j.state === 'ORDERED') { x = await report(j.id, { state: 'PAID', platformOrderNo: j.platformOrderNo }); if (x.ok) paid++; } }
    else if (st === 'WAIT_PAY') wait++;
    else if (st === 'CLOSED') say('#' + j.no + ' 주문 ' + j.platformOrderNo + ' 이 닫혔습니다(交易关闭) — 관리자 확인 필요');
    if (!x.ok) { failed++; say('#' + j.no + ' 보고 실패 · ' + x.why); }
  }
  say((failed ? '실패' : '성공') + ' · 대상 ' + w.jobs.length + '건 · 결제완료 ' + paid + ' · 중국발송 ' + shipped + ' · 아직 결제 전 ' + wait + ' · 못 함 ' + failed);
  if (failed) process.exitCode = 1;
}

/* 실제 담기 시험: 담고 → 采购车에서 확인 → 바로 지움. 서버에는 보고하지 않음 */
async function cmdTryCart() {
  const url = argv[1], dry = !!flag('dry', false);
  const is1688 = /^https:\/\/detail\.1688\.com\/offer\/\d+\.html/.test(String(url || '')), isTb = /^https:\/\/(item\.taobao\.com|detail\.tmall\.com)\/item\.htm\?/.test(String(url || ''));
  if (!is1688 && !(isTb && dry)) { say('1688 상품 URL(https://detail.1688.com/offer/숫자.html)을 주십시오 — 타오바오·티몰은 --dry(읽기만)로만'); process.exitCode = 1; return; }
  const job = { url, option: flag('option', '') === true ? '' : flag('option', ''), qty: Math.max(1, +flag('qty', 1)), maxUnitCny: +flag('max', 0) };
  if (!(await ensureLogin())) { process.exitCode = 1; return; }
  if (dry) {
    const d = await step(is1688 ? S.cart1688Code(job, true) : S.cartTaobaoCode(job, true)), w = d.value || {};
    say(d.ok ? '(읽기만) 담을 수 있음 · ' + String(w.title || '').slice(0, 30) + ' · 규격 ' + (w.skuName || '-') + ' · ¥' + w.unitCny + (w.over ? ' · 허용 단가 넘음' : '') : '(읽기만) 못 담음 · ' + d.why + (w.skus ? ' · 규격: ' + w.skus.slice(0, 8).join(' | ') : ''));
    if (!d.ok) process.exitCode = 1; return;
  }
  const r = await step(S.cart1688Code(job, false)), v = r.value || {};
  if (!r.ok) { say('담기 실패 · ' + r.why + (v.skus ? ' · 규격: ' + v.skus.slice(0, 8).join(' | ') : '')); process.exitCode = 1; return; }
  if (v.over) { say('허용 단가 넘음 · ¥' + v.unitCny + ' (담지 않음)'); return; }
  say('담음 · ' + v.title.slice(0, 30) + ' · 규격 ' + v.skuName + ' · ¥' + v.unitCny + ' × ' + job.qty + ' · 판매자 ' + (v.seller || '?') + ' · 采购车에서 확인됨');
  const d = await step(S.remove1688Code({ sku: v.skuName, title: v.title }));
  if (d.ok) say('지움 · 采购车에서 ' + d.value.removed + '줄 지움 · 남은 줄 ' + d.value.left);
  else { say('지우기 실패 · ' + d.why + ' — 采购车에서 손으로 지워 주십시오'); process.exitCode = 1; }
}

(async () => {
  try {
    if (cmd === 'ping') { const r = await api('GET', '/api/buyer/ping'); say(r.ok ? '서버 연결됨 (' + r.who.kind + ')' : '실패 · ' + r.why); if (!r.ok) process.exitCode = 1; return; }
    if (cmd === 'login') { if (!(await ensureLogin(true))) process.exitCode = 1; return; }
    if (cmd === 'cart') { if (await ensureLogin()) await cmdCart(); else process.exitCode = 1; return; }
    if (cmd === 'order') { if (!flag('yes', false)) { say('주문서(待付款)를 실제로 만듭니다. 대표님 승인 뒤 --yes 를 붙여 다시 실행해 주십시오'); return; } if (await ensureLogin()) await cmdOrder(); else process.exitCode = 1; return; }
    if (cmd === 'collect') { if (await ensureLogin()) await cmdCollect(); else process.exitCode = 1; return; }
    if (cmd === 'try-cart') { await cmdTryCart(); return; }
    console.log(fs.readFileSync(__filename, 'utf8').split('\n').slice(1, 18).join('\n'));
  } catch (e) { say('오류 · ' + (e && e.message || e)); process.exitCode = 1; }
})();
