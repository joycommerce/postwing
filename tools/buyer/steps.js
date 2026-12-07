/* 자동구매 일꾼 — 쇼핑몰 화면 단계(aside repl 로 보낼 JS 만들기)
   한 함수 = repl 한 번(120초 안). 결과는 out({...}) 한 번. 읽기 함수(parse.js)는 toString() 으로 함께 넣어 node 시험과 같은 규칙을 쓴다.
   ★ 결제 금지: 어떤 단계도 支付·付款·收银台 단추를 누르지 않는다. 주문서 제출(提交订单) 뒤 결제 화면으로 넘어가면 주문번호만 읽고 멈춘다.
   화면 구조(12/8 실제 확인 — 1688 상품 페이지 · 采购车):
     1688 상품: 규격 줄 .expand-view-item(이름 ¥가격 库存N) 안의 spinbutton(수량) · 담기 button[data-click="ADD_CART"](加采购车)
     1688 采购车: 상품 줄 tr[class*="item--container"] · 줄 고르기 label[class*="item--checkbox"] · 아래 「删除 N」 → .next-dialog 확인(删除)
     타오바오 상품(12/8 읽기만 확인, 담기 미시험): 옵션 값 [class*="valueItem--"] · 수량 input[class*="countValue"] · 가격 [class*="highlightPrice--"]
       · 담기 = 아이콘 단추 [class*="btnItem--"] 안의 i[class*="jiarugouwuche"](加入购物车 아이콘) — 못 찾으면 실패(사유)로 보고 */
'use strict';
const P = require('./parse');

const LIB = [P.parseSkuRow, P.pickSku, P.parsePrice, P.isPayButton].map(f => 'const ' + f.name + ' = ' + f.toString() + ';').join('\n');
const J = v => JSON.stringify(v);

/* 로그인: 타오바오·1688 은 같은 계정(로그인 화면 login.taobao.com). Aside 보관함이 아이디·비밀번호를 채워 주면 로그인 단추만 누른다.
   보관함 값은 읽어 찍지 않는다(길이로 채워졌는지만). 캡차·문자 인증이 나오면 실패로 돌려줌 */
function loginCode() {
  return `
await openTab('https://login.taobao.com/havanaone/login/login.htm?bizName=taobao');
if (!/login\\./.test(page.url())) { out({ ok: true, already: true }); }
else {
  const idBox = page.locator('input[placeholder*="账号"], input[name="fm-login-id"]').first();
  await idBox.click();
  const filled = (await page.locator('input[type="password"]').first().inputValue().catch(() => '')).length > 0;
  if (!filled) out({ ok: false, why: 'Aside 저장 로그인(보관함)에 타오바오 계정이 없습니다' });
  else {
    await page.locator('button:has-text("登录")').first().click();
    const agree = page.locator('[role="dialog"] button:has-text("同意")').last();
    if (await agree.count()) await agree.click();
    const keep = page.locator('[role="dialog"] button:has-text("知道了")');
    if (await keep.count()) await keep.first().click();
    await page.waitForTimeout(2500);
    if (/login\\./.test(page.url())) {
      const body = await page.locator('body').innerText().catch(() => '');
      out({ ok: false, why: /验证|滑块|短信|校验/.test(body) ? '로그인에 추가 인증(캡차·문자)이 필요합니다' : '로그인하지 못했습니다' });
    } else out({ ok: true, already: false });
  }
}`;
}

/* 1688 상품 하나 담기. job: {url, option, qty, maxUnitCny}. dry=true 면 수량만 넣고 담지 않음
   → {ok, unitCny, skuName, title, seller, over(단가가 허용보다 높아 담지 않음), login(로그인 필요)} */
function cart1688Code(job, dry) {
  return `${LIB}
const job = ${J({ url: job.url, option: job.option || '', qty: job.qty, maxUnitCny: job.maxUnitCny || 0 })};
await openTab(job.url);
if (/login\\.(taobao|1688)\\.com/.test(page.url())) out({ ok: false, login: true, why: '로그인이 필요합니다' });
else {
  const title = (await page.title()).replace(/\\s*-\\s*阿里巴巴.*$/, '');
  const links = await page.locator('a').evaluateAll(as => as.slice(0, 120).map(a => (a.innerText || '').trim()).filter(Boolean));
  const seller = links.find(t => /(有限公司|商行|经营部|工厂|厂$|工作室|旗舰店|专营店)/.test(t) && t.length <= 40) || '';
  const rows = page.locator('.expand-view-item');
  const n = await rows.count();
  let unit = 0, skuName = '', box = null;
  if (n > 0) {
    const info = [];
    for (let i = 0; i < n; i++) info.push(parseSkuRow(await rows.nth(i).innerText()));
    const pick = pickSku(info.map(x => x.name), job.option);
    if (pick.idx < 0) { out({ ok: false, why: pick.why, skus: info.map(x => x.name).slice(0, 30), title, seller }); }
    else if (info[pick.idx].stock === 0) { out({ ok: false, why: '품절된 규격입니다 (' + info[pick.idx].name + ')', title, seller }); }
    else { unit = info[pick.idx].price; skuName = info[pick.idx].name; box = rows.nth(pick.idx).getByRole('spinbutton'); }
  } else {
    const sp = page.getByRole('spinbutton');
    if (await sp.count() === 1) { box = sp.first(); const pt = await page.locator('[class*="price"]').first().innerText().catch(() => ''); unit = parsePrice(pt); }
    else out({ ok: false, why: '수량 칸을 찾지 못했습니다(화면 구조가 다름)', title, seller });
  }
  if (box) {
    if (job.maxUnitCny > 0 && unit > job.maxUnitCny + 1e-9) out({ ok: true, over: true, unitCny: unit, skuName, title, seller });
    else {
      await box.click(); await box.fill(String(job.qty)); await box.press('Tab');
      const v = await box.inputValue();
      if (String(+v) !== String(job.qty)) out({ ok: false, why: '수량을 넣지 못했습니다 (' + v + ')', title, seller });
      else if (${dry ? 'true' : 'false'}) out({ ok: true, dry: true, unitCny: unit, skuName, title, seller });
      else {
        const add = page.locator('button[data-click="ADD_CART"]').first();
        if (!(await add.count())) out({ ok: false, why: '담기(加采购车) 단추를 찾지 못했습니다', title, seller });
        else {
          const label = (await add.innerText()).trim();
          if (isPayButton(label)) out({ ok: false, why: '담기 단추 글자가 결제와 비슷해 누르지 않았습니다 (' + label + ')' });
          else {
            await add.click();
            await openTab('https://cart.1688.com/cart.htm');
            const hit = page.locator('tr[class*="item--container"]').filter({ hasText: skuName || title.slice(0, 12) });
            const cnt = await hit.count();
            out(cnt > 0 ? { ok: true, unitCny: unit, skuName, title, seller } : { ok: false, why: '담기를 눌렀지만 采购车에서 상품을 찾지 못했습니다', title, seller });
          }
        }
      }
    }
  }
}`;
}

/* 1688 采购车에서 상품 줄 지우기(시험·정리용). match: {sku, title} — 그 줄만 골라 지움 → {ok, removed, left} */
function remove1688Code(match) {
  return `
const m = ${J({ sku: match.sku || '', title: match.title || '' })};
await openTab('https://cart.1688.com/cart.htm');
let rowsR = page.locator('tr[class*="item--container"]');
if (m.sku) rowsR = rowsR.filter({ hasText: m.sku });
const n = await rowsR.count();
if (!n) out({ ok: true, removed: 0, left: await page.locator('tr[class*="item--container"]').count() });
else {
  for (let i = 0; i < n; i++) await rowsR.nth(i).locator('label[class*="item--checkbox"]').first().click();
  await page.getByRole('button', { name: /^删除\\s*\\d+$/ }).first().click();
  const dlg = page.locator('.next-dialog:visible').first();
  await dlg.locator('button', { hasText: '删除' }).first().click({ force: true });
  await openTab('https://cart.1688.com/cart.htm');
  let after = page.locator('tr[class*="item--container"]'); if (m.sku) after = after.filter({ hasText: m.sku });
  const still = await after.count();
  out(still === 0 ? { ok: true, removed: n, left: await page.locator('tr[class*="item--container"]').count() } : { ok: false, why: '采购车에서 지우지 못했습니다', removed: n - still });
}`;
}

/* 1688 주문서(待付款) 만들기 — 같은 판매자·같은 사서함 묶음. jobs: [{skuName, title, box}] → {ok, orderNo, amountCny}
   ★ 미시험(대표님 승인 전 실제 주문 생성 금지). 받는 곳: 주소록에서 사서함번호(box)가 든 주소를 고름 — 없으면 실패(주소록에 「받는 사람 = 사서함번호」 주소를 먼저 넣어야 함).
   提交订单 만 누르고, 그 뒤 결제 화면(收银台)에서는 아무것도 누르지 않고 주소·글자에서 주문번호만 읽는다 */
function order1688Code(group) {
  return `${LIB}
const g = ${J({ box: group.box, rows: group.jobs.map(j => ({ sku: j.skuName || '', title: (j.title || '').slice(0, 12) })) })};
await openTab('https://cart.1688.com/cart.htm');
const all = page.locator('tr[class*="item--container"]');
let picked = 0, miss = [];
for (const r of g.rows) {
  let row = all; if (r.sku) row = row.filter({ hasText: r.sku }); if (r.title) row = row.filter({ hasText: r.title });
  if (await row.count() !== 1) { miss.push(r.sku || r.title); continue; }
  const cb = row.first().locator('input[type=checkbox]').first();
  if (!(await cb.isChecked())) await row.first().locator('label[class*="item--checkbox"]').first().click();
  picked++;
}
if (miss.length) out({ ok: false, why: '采购车에서 상품 줄을 찾지 못했습니다: ' + miss.join(', ') });
else {
  const go = page.getByRole('button', { name: /^结算/ }).first();
  await go.click();
  await page.waitForTimeout(3000);
  const addr = page.locator('[class*="address"], [class*="Address"]').filter({ hasText: g.box });
  if (!(await addr.count())) out({ ok: false, why: '주문서 주소록에 사서함 ' + g.box + ' 주소가 없습니다 (받는 사람 = 사서함번호로 주소를 먼저 넣어 주십시오)' });
  else {
    await addr.first().click();
    const sub = page.locator('button, a').filter({ hasText: '提交订单' }).first();
    const label = (await sub.innerText().catch(() => '')).trim();
    if (!(await sub.count()) || isPayButton(label)) out({ ok: false, why: '주문서 제출(提交订单) 단추를 찾지 못했습니다' });
    else {
      const body0 = await page.locator('body').innerText();
      const m0 = /实付款?\\s*[:：]?\\s*[¥￥]\\s*([\\d,.]+)/.exec(body0) || /应付总额\\s*[:：]?\\s*[¥￥]\\s*([\\d,.]+)/.exec(body0);
      await sub.click();
      await page.waitForTimeout(4000);
      const url = page.url(), body = await page.locator('body').innerText().catch(() => '');
      out({ ok: true, url, text: body.slice(0, 4000), amountCny: m0 ? parseFloat(m0[1].replace(/,/g, '')) : 0, picked });
    }
  }
}`;
}

/* 타오바오·티몰 상품 하나 담기(★ 담기 미시험 — 12/8 상품 화면 구조만 읽어 확인). 옵션 값 단추를 이름으로 고르고 수량·담기(아이콘 단추) → 购物车 글자에서 확인 */
function cartTaobaoCode(job, dry) {
  return `${LIB}
const job = ${J({ url: job.url, option: job.option || '', qty: job.qty, maxUnitCny: job.maxUnitCny || 0 })};
await openTab(job.url);
if (/login\\.(taobao|tmall)\\.com/.test(page.url())) out({ ok: false, login: true, why: '로그인이 필요합니다' });
else {
  const title = (await page.title()).replace(/-淘宝网.*$|-tmall.*$|-天猫.*$/i, '').trim();
  const vals = page.locator('[class*="valueItem--"]');
  const n = await vals.count(), names = [];
  for (let i = 0; i < n; i++) names.push((await vals.nth(i).innerText().catch(() => '')).replace(/\\s+/g, ' ').trim());
  const hasOpt = n > 0 && String(job.option).trim() !== '';
  let bad = '', picked = [];
  if (n > 0 && !hasOpt) bad = '옵션이 있는 상품인데 고객 옵션 글이 없습니다';
  if (!bad && hasOpt) { const pk = pickSku(names, job.option); if (pk.idx >= 0) { picked.push(names[pk.idx]); await vals.nth(pk.idx).click(); } else bad = pk.why; }
  if (bad) out({ ok: false, why: bad, skus: names.slice(0, 40), title });
  else {
    const pt = await page.locator('[class*="highlightPrice--"], [class*="priceText"]').first().innerText().catch(() => '');
    const unit = parsePrice(pt);
    if (job.maxUnitCny > 0 && unit > job.maxUnitCny + 1e-9) out({ ok: true, over: true, unitCny: unit, title });
    else {
      const q = page.locator('input[class*="countValue"]').first();
      if (await q.count()) { await q.click(); await q.fill(String(job.qty)); await q.press('Tab'); }
      let add = page.locator('[class*="btnItem--"]').filter({ has: page.locator('i[class*="jiarugouwuche"]') }).first();
      if (!(await add.count())) add = page.locator('[class*="btnItem--"], button').filter({ hasText: '加入购物车' }).first();
      if (!(await add.count())) out({ ok: false, why: '담기(加入购物车) 단추를 찾지 못했습니다(화면 구조가 다름)', title });
      else if (isPayButton(await add.innerText().catch(() => ''))) out({ ok: false, why: '담기 단추 글자가 결제와 비슷해 누르지 않았습니다', title });
      else if (${dry ? 'true' : 'false'}) out({ ok: true, dry: true, unitCny: unit, title, skuName: picked.join(' ') });
      else {
        await add.click();
        await openTab('https://cart.taobao.com/cart.htm');
        const body = await page.locator('body').innerText().catch(() => '');
        out(body.indexOf(title.slice(0, 10)) >= 0 ? { ok: true, unitCny: unit, title, skuName: picked.join(' ') } : { ok: false, why: '담기를 눌렀지만 购物车에서 상품을 찾지 못했습니다', title });
      }
    }
  }
}`;
}

/* 플랫폼 주문 상세 글자 읽기(결제·운송장 거두기). url: PW.buyOrderUrl 꼴 → {ok, text} (읽기만) */
function readOrderCode(url) {
  return `
await openTab(${J(url)});
if (/login\\./.test(page.url())) out({ ok: false, login: true, why: '로그인이 필요합니다' });
else { const t = await page.locator('body').innerText().catch(() => ''); out({ ok: true, url: page.url(), text: t.slice(0, 20000) }); }`;
}

module.exports = { loginCode, cart1688Code, remove1688Code, order1688Code, cartTaobaoCode, readOrderCode, LIB };
