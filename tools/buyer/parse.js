/* 자동구매 일꾼 — 화면 글자 읽기(순수 함수)
   쇼핑몰 화면에서 locator.innerText() 로 읽은 글자를 받아 값으로 바꾼다. 브라우저 안(aside repl)에서도 그대로 쓰도록 함수마다 바깥 값을 쓰지 않는다
   (steps.js 가 fn.toString() 으로 repl 코드에 넣음). node 시험: server/api/test/flow_buyauto.js [C] (tools/buyer/test/fixtures 의 예시 HTML — 직접 만든 꼴) */
'use strict';

/* 글자 고르기: 빈칸·괄호·기호를 빼고 소문자로(전각 괄호·쉼표도) */
function normText(s) {
  return String(s == null ? '' : s).toLowerCase().replace(/[\s　（）()【】\[\]{}<>《》,，、/／\\|;；:：·•\-_+*#~'"“”‘’]/g, '');
}

/* 가격 글자 → 숫자. '¥0.48' '￥ 1,299.00' '0 .19' → 0.48 · 1299 · 0.19. 범위('¥0.48 ~ ¥3.70')면 첫 값 */
function parsePrice(s) {
  var t = String(s == null ? '' : s).replace(/,/g, '').replace(/(\d)\s+\.\s*(\d)/g, '$1.$2');
  var m = /[¥￥]\s*(\d+(?:\.\d+)?)/.exec(t) || /(\d+(?:\.\d+)?)/.exec(t);
  return m ? Math.round(parseFloat(m[1]) * 100) / 100 : 0;
}

/* 1688 상품 페이지 규격 줄 하나: '银色回形针（80枚/盒装） ¥0.48 库存769098盒' → {name, price, stock} (재고 글자가 없으면 stock -1) */
function parseSkuRow(text) {
  var t = String(text == null ? '' : text).replace(/\s+/g, ' ').replace(/(\d),(\d{3})/g, '$1$2').trim();
  var pm = /[¥￥]\s*(\d+(?:\.\d+)?)/.exec(t), sm = /库存\s*(\d+)/.exec(t);
  var name = (pm ? t.slice(0, pm.index) : sm ? t.slice(0, sm.index) : t).trim();
  return { name: name, price: pm ? Math.round(parseFloat(pm[1]) * 100) / 100 : 0, stock: sm ? parseInt(sm[1], 10) : -1 };
}

/* 옵션 글(고객이 적은 색상/사이즈 · 'option' 칸)과 규격 줄 이름들을 맞춰 고름.
   names: ['银色回形针（80枚/盒装）', …], option: '银色 / 80枚' → {idx, why}
   · 옵션 글이 비었고 줄이 하나면 그 줄, 여럿이면 못 고름
   · 옵션을 조각(/ , 공백)으로 나눠 이름에 든 조각 수가 가장 많은 줄 하나. 같은 점수가 둘 이상이면 못 고름(엉뚱한 옵션을 사지 않게) */
function pickSku(names, option) {
  var norm = function (s) { return String(s == null ? '' : s).toLowerCase().replace(/[\s　（）()【】\[\]{}<>《》,，、/／\\|;；:：·•\-_+*#~'"“”‘’]/g, ''); };
  names = (names || []).map(function (x) { return String(x || ''); });
  var opt = String(option == null ? '' : option).trim();
  if (!names.length) return { idx: -1, why: '고를 규격이 없습니다' };
  if (!opt) return names.length === 1 ? { idx: 0, why: '' } : { idx: -1, why: '옵션이 ' + names.length + '개인 상품인데 고객 옵션 글이 없습니다' };
  var whole = norm(opt), exact = -1;
  names.forEach(function (n, i) { if (exact < 0 && norm(n) === whole) exact = i; });
  if (exact >= 0) return { idx: exact, why: '' };
  var parts = opt.split(/[\/／,，、;；|\s]+/).map(norm).filter(function (p) { return p.length > 0; });
  var best = -1, bestScore = 0, tie = false;
  names.forEach(function (n, i) {
    var nn = norm(n), sc = 0;
    parts.forEach(function (p) { if (nn.indexOf(p) >= 0) sc += 1 + p.length / 100; });
    if (sc > bestScore + 1e-9) { best = i; bestScore = sc; tie = false; } else if (sc > 0 && Math.abs(sc - bestScore) < 1e-9) tie = true;
  });
  if (best < 0) return { idx: -1, why: '옵션(' + opt + ')을 상품 규격에서 찾지 못했습니다' };
  if (tie) return { idx: -1, why: '옵션(' + opt + ')에 맞는 규격이 여러 개입니다' };
  return { idx: best, why: '' };
}

/* 판매자 묶음 키(같은 쇼핑몰 · 같은 판매자 · 같은 사서함 = 주문서 하나) */
function groupKey(job) { return [job.platform, String(job.seller || '').trim(), job.box || ''].join('|'); }

/* 주문 상세·목록 글자에서 상태 읽기 → 'WAIT_PAY' | 'PAID' | 'SHIPPED' | 'DONE' | 'CLOSED' | '' */
function orderStatus(text) {
  var t = String(text == null ? '' : text);
  if (/交易关闭|已关闭|订单已取消|交易已取消/.test(t)) return 'CLOSED';
  if (/等待买家付款|待付款|等待付款|未付款/.test(t)) return 'WAIT_PAY';
  if (/交易成功|已收货|确认收货完成/.test(t)) return 'DONE';
  if (/卖家已发货|等待买家收货|已发货|待收货|运输中|派送中/.test(t)) return 'SHIPPED';
  if (/买家已付款|等待卖家发货|待发货|已付款/.test(t)) return 'PAID';
  return '';
}

/* 물류 글자에서 중국 운송장 읽기 → {tracking, carrier} | null
   '运单号：YT7700000000001' · '快递单号 75123456789012' · '物流公司：圆通速递' */
function parseTracking(text) {
  var t = String(text == null ? '' : text).replace(/ /g, ' ');
  var m = /(?:运单号码|运单号|快递单号|物流单号|运单编号)\s*[:：]?\s*([A-Za-z0-9]{8,30})/.exec(t);
  if (!m) return null;
  var CAR = [['顺丰', '顺丰(SF)'], ['中通', '中通(ZTO)'], ['圆通', '圆通(YTO)'], ['韵达', '韵达(Yunda)'], ['申通', '申通(STO)'], ['京东', '京东(JD)'], ['极兔', '极兔(J&T)'], ['德邦', '德邦(Deppon)'], ['EMS', 'EMS'], ['邮政', 'EMS']];
  var carrier = '';
  for (var i = 0; i < CAR.length && !carrier; i++) if (t.indexOf(CAR[i][0]) >= 0) carrier = CAR[i][1];
  return { tracking: m[1].toUpperCase(), carrier: carrier };
}

/* 주문서 제출 뒤 주소·글자에서 플랫폼 주문번호 읽기(결제 화면으로 넘어간 주소의 orderId=… · 글자의 订单号：…) */
function parseOrderNo(url, text) {
  var u = String(url || ''), t = String(text || '');
  var m = /[?&](?:orderId|orderIds|order_id|bizOrderId|biz_order_id|outOrderId)=(\d{8,24})/.exec(u) || /(?:订单号|订单编号)\s*[:：]?\s*(\d{8,24})/.exec(t);
  return m ? m[1] : '';
}

/* 결제와 관련된 단추 글자인지(일꾼은 절대 누르지 않음) */
function isPayButton(text) { return /支付|付款|去付款|立即付款|确认付款|收银台|pay\b|결제/i.test(String(text || '')); }

module.exports = { normText, parsePrice, parseSkuRow, pickSku, groupKey, orderStatus, parseTracking, parseOrderNo, isPayButton };
