/* 포스트윙 관리자 3판 — 공통 틀 (아름솔루션과 같은 구성: 위 큰 메뉴 → 작은 메뉴 → 화면)
   화면은 admin/js/*.js 가 ADM.screen({...}) 으로 등록한다. 규약: 기획/관리자_제작규약.md */
(function () {
  'use strict';
  const ADM = window.ADM = {};
  ADM.ME = localStorage.getItem('pw_admin_name') || '관리자';

  /* ---------- 도구 ---------- */
  const $ = ADM.$ = (s, el = document) => el.querySelector(s);
  const $$ = ADM.$$ = (s, el = document) => [...el.querySelectorAll(s)];
  const esc = ADM.esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  ADM.won = n => '₩' + Math.round(n || 0).toLocaleString('ko-KR');
  ADM.num = n => Math.round(n || 0).toLocaleString('ko-KR');
  ADM.norm = PW.norm;
  ADM.toast = function (msg, bad) {
    const t = $('#toast'); t.textContent = msg; t.className = 'toast' + (bad ? ' bad' : ''); t.hidden = false;
    clearTimeout(ADM.toast._t); ADM.toast._t = setTimeout(() => (t.hidden = true), 2800);
  };
  /* PW 함수 결과({ok:false, why})를 받아 실패면 알리고 false */
  ADM.say = r => { if (r && r.ok === false) { ADM.toast(r.why, true); return false; } return true; };
  ADM.opts = (list, sel, first) => (first != null ? `<option value="">${esc(first)}</option>` : '') + list.map(x => { const v = Array.isArray(x) ? x[0] : x, n = Array.isArray(x) ? x[1] : x; return `<option value="${esc(v)}" ${String(v) === String(sel ?? '') ? 'selected' : ''}>${esc(n)}</option>`; }).join('');
  /* 쪽 나누기: rows 를 size 씩. 돌려줌 {rows, html} — html 안의 [data-page] 는 틀이 묶어 준다(params.page) */
  ADM.paginate = function (rows, page, size) {
    size = size || 20; const total = rows.length, pages = Math.max(1, Math.ceil(total / size)); page = Math.min(Math.max(1, +page || 1), pages);
    let nums = ''; for (let i = Math.max(1, page - 4); i <= Math.min(pages, page + 4); i++) nums += `<button data-page="${i}" class="${i === page ? 'on' : ''}">${i}</button>`;
    return { rows: rows.slice((page - 1) * size, page * size), page, pages, total,
      html: `<div class="pager"><button data-page="${page - 1}" ${page <= 1 ? 'disabled' : ''}>‹</button>${nums}<button data-page="${page + 1}" ${page >= pages ? 'disabled' : ''}>›</button><span class="pager__n">total count ${total} / page ${page} / total ${pages}</span></div>` };
  };
  /* 엑셀(xlsx) 파일 만들기 — 외부 부품 없이 zip(무압축) 안에 시트 xml 을 넣는다. rows = [[칸,…],…] 첫 줄이 머리글. 숫자는 숫자 칸으로 */
  ADM.xlsx = function (rows) {
    const te = new TextEncoder(), col = i => { let s = ''; for (i += 1; i > 0; i = Math.floor((i - 1) / 26)) s = String.fromCharCode(65 + (i - 1) % 26) + s; return s; };
    const x = v => String(v).replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
    const cell = (v, ci, ri) => { const r = col(ci) + (ri + 1); if (v == null || v === '') return ''; return typeof v === 'number' && isFinite(v) ? `<c r="${r}"><v>${v}</v></c>` : `<c r="${r}" t="inlineStr"><is><t xml:space="preserve">${x(v)}</t></is></c>`; };
    const H = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>', NS = 'http://schemas.openxmlformats.org/', RT = NS + 'officeDocument/2006/relationships';
    const sheet = H + `<worksheet xmlns="${NS}spreadsheetml/2006/main"><sheetData>` + rows.map((r, ri) => `<row r="${ri + 1}">${r.map((v, ci) => cell(v, ci, ri)).join('')}</row>`).join('') + '</sheetData></worksheet>';
    const files = [
      ['[Content_Types].xml', H + `<Types xmlns="${NS}package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/></Types>`],
      ['_rels/.rels', H + `<Relationships xmlns="${NS}package/2006/relationships"><Relationship Id="rId1" Type="${RT}/officeDocument" Target="xl/workbook.xml"/></Relationships>`],
      ['xl/workbook.xml', H + `<workbook xmlns="${NS}spreadsheetml/2006/main" xmlns:r="${RT}"><sheets><sheet name="Sheet1" sheetId="1" r:id="rId1"/></sheets></workbook>`],
      ['xl/_rels/workbook.xml.rels', H + `<Relationships xmlns="${NS}package/2006/relationships"><Relationship Id="rId1" Type="${RT}/worksheet" Target="worksheets/sheet1.xml"/></Relationships>`],
      ['xl/worksheets/sheet1.xml', sheet]];
    const T = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; T[n] = c >>> 0; }
    const crc = d => { let c = 0xFFFFFFFF; for (const b of d) c = T[(c ^ b) & 255] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; };
    const parts = [], cen = []; let pos = 0;
    files.forEach(([name, text]) => {
      const nb = te.encode(name), d = te.encode(text), c = crc(d), h = new DataView(new ArrayBuffer(30));
      h.setUint32(0, 0x04034b50, true); h.setUint16(4, 20, true); h.setUint16(6, 0x0800, true); h.setUint32(14, c, true); h.setUint32(18, d.length, true); h.setUint32(22, d.length, true); h.setUint16(26, nb.length, true);
      parts.push(new Uint8Array(h.buffer), nb, d);
      const g = new DataView(new ArrayBuffer(46));
      g.setUint32(0, 0x02014b50, true); g.setUint16(4, 20, true); g.setUint16(6, 20, true); g.setUint16(8, 0x0800, true); g.setUint32(16, c, true); g.setUint32(20, d.length, true); g.setUint32(24, d.length, true); g.setUint16(28, nb.length, true); g.setUint32(42, pos, true);
      cen.push(new Uint8Array(g.buffer), nb); pos += 30 + nb.length + d.length;
    });
    const csz = cen.reduce((a, y) => a + y.length, 0), end = new DataView(new ArrayBuffer(22));
    end.setUint32(0, 0x06054b50, true); end.setUint16(8, files.length, true); end.setUint16(10, files.length, true); end.setUint32(12, csz, true); end.setUint32(16, pos, true);
    return new Blob([...parts, ...cen, new Uint8Array(end.buffer)], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
  };
  /* 엑셀로 내려받기(아름과 같이 엑셀 파일 .xlsx). rows = [[칸,…],…] 첫 줄이 머리글. 이름이 .csv 로 와도 .xlsx 로 바꿔 내려준다 */
  ADM.download = function (name, rows) {
    name = String(name || '내려받기').replace(/\.(csv|xls)$/i, '') ; if (!/\.xlsx$/i.test(name)) name += '.xlsx';
    rows = (rows || []).map(r => (r || []).map(c => (c == null ? '' : typeof c === 'number' ? c : String(c))));
    const blob = ADM.xlsx(rows), a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 4000);
    ADM.lastDownload = { name, rows, blob };
  };
  /* 엑셀에서 복사해 붙인 글 → [[칸,…],…] */
  ADM.parsePaste = text => String(text || '').split(/\r?\n/).map(l => l.split(/\t|,/).map(s => s.trim())).filter(r => r.some(Boolean));

  /* ---------- 팝업(모달) — 아름의 새 창 팝업 자리. 겹쳐 열 수 있음 ---------- */
  const stack = [];
  ADM.modal = function (title, html, opt) {
    opt = opt || {};
    const el = document.createElement('div'); el.className = 'modal';
    el.innerHTML = `<div class="modal__bg"></div><div class="modal__box" style="width:${opt.width || 900}px" role="dialog" aria-modal="true"><div class="modal__head"><h3>${esc(title)}</h3><button class="modal__x" aria-label="닫기">×</button></div><div class="modal__body">${html}</div></div>`;
    if (opt.live) el.dataset.live = '1';
    document.body.appendChild(el); stack.push({ el, opt });
    const close = () => ADM.closeModal(el);
    $('.modal__x', el).onclick = close; $('.modal__bg', el).onclick = close;
    $$('[data-close]', el).forEach(b => (b.onclick = close));
    return $('.modal__body', el);
  };
  ADM.closeModal = function (el) {
    const i = el ? stack.findIndex(s => s.el === el || s.el.contains(el)) : stack.length - 1; if (i < 0) return;
    const s = stack.splice(i, 1)[0]; s.el.remove(); if (s.opt.onClose) s.opt.onClose();
  };
  ADM.modalOpen = () => stack.length > 0;
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && stack.length) ADM.closeModal(); });

  /* ---------- 메뉴·화면 등록 ---------- */
  ADM.MENUS = ['대행종합관리', '미니몰', '회원관리', '게시판관리', '홈페이지관리', '쿠폰관리', 'SMS관리', '환경설정', '랙관리', '통계관리', '개발관리'];
  const ICON = { '대행종합관리': '▣', '미니몰': '🛍', '회원관리': '👤', '게시판관리': '☰', '홈페이지관리': '🖥', '쿠폰관리': '🏷', 'SMS관리': '✉', '환경설정': '⚙', '랙관리': '▤', '통계관리': '◔', '개발관리': '🛠' };
  ADM.screens = {};
  /* def: {id:'order/all', menu:'대행종합관리', sub:'주문전체', order:1, hidden:false, render(params)→html, after(params, root)} */
  ADM.screen = function (def) { ADM.screens[def.id] = def; };
  ADM.pop = {};   // 팝업 함수 모음: ADM.pop.charge(orderId) 처럼 다른 파일에서 부름
  /* 화면 파일 전용 꾸밈: admin/css/<name>.css */
  ADM.css = function (name) { const l = document.createElement('link'); l.rel = 'stylesheet'; l.href = 'css/' + name + '.css?v=11301056'; document.head.appendChild(l); };
  ADM.subs = menu => Object.values(ADM.screens).filter(s => s.menu === menu && !s.hidden).sort((a, b) => (a.order || 0) - (b.order || 0));

  /* ---------- 길 찾기 ---------- */
  function parse() {
    const h = location.hash.replace(/^#\/?/, ''), [path, qs] = h.split('?'), params = {};
    (qs || '').split('&').filter(Boolean).forEach(kv => { const i = kv.indexOf('='); params[decodeURIComponent(kv.slice(0, i))] = decodeURIComponent(kv.slice(i + 1)); });
    return { id: path, params };
  }
  ADM.params = () => parse().params;
  /* 화면 옮기기. params 를 주면 주소에 실린다(검색 조건·쪽 번호를 주소에 둬서 새로고침해도 남게) */
  ADM.go = function (id, params) {
    const qs = Object.entries(params || {}).filter(([, v]) => v !== '' && v != null).map(([k, v]) => encodeURIComponent(k) + '=' + encodeURIComponent(v)).join('&');
    const h = '#/' + id + (qs ? '?' + qs : '');
    if (location.hash === h) ADM.render(); else location.hash = h;
  };
  /* 지금 화면의 조건만 바꾸기 */
  ADM.setParams = function (patch) { const r = parse(); ADM.go(ADM.cur || r.id, Object.assign({}, r.params, patch)); };

  ADM.render = function () {
    let { id, params } = parse();
    if (!ADM.screens[id]) { const first = ADM.subs(ADM.MENUS[0])[0]; if (!first) return; id = first.id; }
    ADM.cur = id;
    const scr = ADM.screens[id], subs = ADM.subs(scr.menu);
    $('#gnb').innerHTML = ADM.MENUS.filter(m => ADM.subs(m).length).map(m => `<a href="#/${ADM.subs(m)[0].id}" class="${m === scr.menu ? 'on' : ''}"><i>${ICON[m] || ''}</i>${esc(m)}</a>`).join('');
    $('#snb').innerHTML = subs.map(s => `<a href="#/${s.id}" class="${s.id === id || (scr.hidden && s.sub === scr.sub) ? 'on' : ''}">${esc(s.sub)}</a>`).join('');
    $('#crumb').textContent = scr.menu + ' > ' + scr.sub;
    $('#title').textContent = scr.title || scr.sub;
    const view = $('#view'), y = ADM._keepScroll ? window.scrollY : 0; ADM._keepScroll = false;
    const fr = $('#fresh'); if (fr) fr.hidden = true;
    try { view.innerHTML = scr.render(params) || ''; if (scr.after) scr.after(params, view); }
    catch (e) { console.error(e); view.innerHTML = `<p class="empty">화면을 그리다 오류가 났습니다: ${esc(e.message)}</p>`; }
    $$('[data-page]', view).forEach(b => (b.onclick = () => { if (!b.disabled) ADM.setParams({ page: b.dataset.page }); }));
    window.scrollTo(0, y);
    ADM.topbar();
  };
  /* 자료가 바뀌면(저장·다른 탭) 다시 그림. 팝업이 열려 있으면 뒤 화면만 조용히 다시 그림 */
  ADM.refresh = function () { ADM._keepScroll = true; ADM.render(); };

  /* ---------- 맨 위 띠 ---------- */
  ADM.topCounts = [];  // [{label, count:()=>n, href, unit}] — 화면 파일이 넣음(1:1문의, 주문문의, 무통장결제, SMS 잔여 포인트)
  ADM.topbar = function () {
    $('#who').innerHTML = `<b>${esc(ADM.ME)}</b> 관리자님 접속중`;
    const AR = ['1:1문의 문의중', '주문문의 문의중', '무통장결제', 'SMS 잔여 포인트'], rank = c => { const i = AR.indexOf(c.label); return i < 0 ? AR.length : i; };
    $('#topcounts').innerHTML = ADM.topCounts.map((c, i) => [c, i]).sort((a, b) => rank(a[0]) - rank(b[0]) || a[1] - b[1]).map(x => x[0]).map(c => { let n = 0; try { n = c.count(); } catch (e) { n = 0; } if (rank(c) >= AR.length && !(+n > 0)) return '';   // 우리가 더한 칸은 0 이면 싣지 않음(아름 4칸은 늘 보임)
      return `<a href="${c.href}" class="${rank(c) < AR.length ? '' : 'top__ours'}">${esc(c.label)} : <b>${ADM.num(+n || 0)}</b> ${esc(c.unit || '개')}</a>`; }).join('');
  };

  /* ---------- 관리자 번역 (한국어 ↔ 中文) ----------
     위 띠의 언어 선택(#lang)을 中文 으로 두면 큰 메뉴·작은 메뉴·공통 단추·주문 상태·대행종합관리 화면의 표 머리와 검색 칸 이름을 중국어(간체)로 바꾼다.
     화면 파일은 한국어로만 그리고, 그려진 글자 노드를 여기서 바꾼다(MutationObserver). 원문은 노드마다 기억해 두었다가 한국어로 돌아갈 때 그대로 되돌린다.
     글자 덩어리 전체가 사전에 있는 말로만 이루어졌을 때만 바꾼다 — 고객 이름·상품명·메모·입력값은 사전에 없으니 그대로 남는다.
     낱말은 작업자 모바일(admin/m/m.js)의 한·중 낱말과 같게 맞춘다. */
  ADM.T = {
    /* 큰 메뉴 */
    '대행종합관리': '综合管理', '미니몰': '迷你商城', '회원관리': '会员管理', '게시판관리': '公告板管理', '홈페이지관리': '网站管理', '쿠폰관리': '优惠券管理', 'SMS관리': '短信管理', '환경설정': '设置', '랙관리': '货架管理', '통계관리': '统计管理', '개발관리': '开发管理',
    /* 작은 메뉴 */
    '주문전체': '全部订单', '상품전체': '全部商品', '입금(결제)확인': '查看付款记录', '노데이터': '无主包裹', '주문문의': '订单咨询',
    '회원목록': '会员列表', '탈퇴회원': '已注销会员', '예치금신청내역': '预付款申请记录', '예치금사용내역': '预付款使用记录', '무통장자동확인': '汇款自动确认', '알림메시지': '通知消息', '회원등업관리': '会员升级管理', '예치금환불신청': '预付款退款申请', '1:1문의': '1:1咨询', '세금계산서요청': '税务发票申请', '세무정산': '税务结算',
    '쿠폰발급내역': '优惠券发放记录', '이벤트쿠폰': '活动优惠券',
    'SMS 발송': '发送短信', '알림톡 발송내역': '通知发送记录', '알림톡(SMS) 관리': '通知(短信)管理', 'SMS 문구관리': '短信文案管理', '포인트내역': '积分记录', '발송 연동 설정': '发送接口设置',
    '회원등급관리': '会员等级管理', '센터관리': '仓库管理', '배송비요율': '运费价格表', '입금계좌관리': '收款账户管理', '관세청고시환율': '海关公告汇率', '적용환율': '适用汇率', '품목관리': '品类管理', '운송장대역폭관리': '运单号段管理', '부가서비스관리': '增值服务管理', '택배추가비용': '快递附加费', '도서산간배송비': '偏远地区运费', '관리자권한관리': '管理员权限管理', '출항일정': '开船日程', '직출고 센터': '直发仓库', '기본정보': '基本信息',
    '랙사용관리': '货架使用管理', '랙정보 로그': '货架日志',
    '게시판설정': '公告板设置', '공지사항': '公告', '서비스 문의/제안하기': '服务咨询/建议', '이용후기': '使用评价', '자주하는질문(FAQ)': '常见问题(FAQ)',
    '메인롤링배너': '首页轮播图', '추천상품관리': '推荐商品管理', '출항스케쥴관리': '开船日程管理', '쇼핑정보관리': '购物信息管理', '이벤트관리': '活动管理', '팝업관리': '弹窗管理', '페이지관리': '页面管理',
    '상품목록': '商品列表', '카테고리 관리': '分类管理', '주문통계': '订单统计', '회원별통계': '会员统计', '작업자통계': '操作员统计', '작업자로그': '操作员日志', '개발보드': '开发看板', '시스템 현황': '系统状态',
    /* 위 띠 */
    '배송대행 관리 –': '转运管理 –', '관리자님 접속중': '管理员已登录', '1:1문의 문의중': '1:1咨询 待回复', '주문문의 문의중': '订单咨询 待回复', '무통장결제': '汇款付款', 'SMS 잔여 포인트': '短信剩余点数', '배송대행 진행': '转运进行中', '구매대행 진행': '代购进行中', '리턴대행 진행': '退货进行中', '재고관리 진행': '库存进行中', '세금계산서 요청': '税务发票申请',
    '⚙ 정보수정': '⚙ 修改信息', '작업자 모바일': '操作员手机版', '개': '个', '건': '件', '다른 화면에서 자료가 바뀌었습니다.': '其他页面已更新数据。', '새로 보기': '刷新',
    /* 공통 단추·말 */
    '검색': '查询', '저장': '保存', '닫기': '关闭', '삭제': '删除', '수정': '修改', '등록': '登记', '취소': '取消', '확인': '确认', '추가': '添加', '초기화': '重置', '전체': '全部', '선택': '选择', '상세': '详情', '보기': '查看', '목록': '列表', '답변': '回复', '처리': '处理', '인쇄': '打印', '적용': '应用', '복사': '复制', '예': '是', '아니오': '否', '포함': '包含', '없음': '无',
    '엑셀다운로드': '下载Excel', '엑셀 다운로드': '下载Excel', '엑셀업로드': '上传Excel', '추가 검색': '更多查询条件', '일자': '日期', '내용': '内容', '번호': '编号', '사진': '照片', '결과': '结果', '작성자': '作者', '이미지': '图片', '메모': '备注', '제목': '标题', '사용여부': '是否使用', '사용': '使用', '사용안함': '不使用', '금액': '金额', '합계': '合计', '이름': '姓名', '연락처': '联系方式', '주소': '地址', '이메일': '邮箱',
    /* 주문 상태(상태판·목록·상태변경 선택지) */
    '구매대행': '代购', '구매견적': '代购报价', '결제대기': '待付款', '결제완료': '已付款', '구매완료': '已采购', '구매최종완료': '代购最终完成',
    '배송대행': '转运', '임시저장': '草稿', '접수신청': '已申请',
    '입/출고': '入库/出库', '입고처리중': '入库处理中', '입고완료': '已入库', '출고대기': '待出库', '출고완료': '已出库', '추가비용결제대기': '附加费待付款', '추가비용결제완료': '附加费已付款', '추가비용 결제대기': '附加费待付款', '추가비용 결제완료': '附加费已付款', '출고완료 30일후': '出库满30天',
    '오류': '异常', '오류입고': '异常入库', '오류무시': '忽略异常', '출고보류': '暂缓出库', '신청취소': '取消申请', '중국창고 임시보류': '中国仓库暂存', '미도착': '未到货', '포장준비중': '打包中', '포장중': '打包中',
    '반품관리': '退货管理', '반품신청': '申请退货', '반품완료': '退货完成', '반품 결제대기': '退货待付款', '반품 결제완료': '退货已付款', '환불완료': '已退款',
    '구매 견적요청': '代购报价', '구매 결제대기': '代购待付款', '구매 결제완료': '代购已付款',
    '재고관리': '库存管理', '재고전체내역': '全部库存记录', '재고신청': '库存申请', '사용가능': '可用', '재고소진': '库存用完', '재고배송내역': '库存发货记录', '재고입고': '库存入库', '재고등록': '库存登记', '재고 오류입고': '库存异常入库', '재고': '库存',
    '반품대행': '退货', '쇼핑몰': '商城', '리턴대행': '退货',
    /* 대행종합관리 > 주문전체: 상태판 아래 단추 · 검색 칸 */
    '상태판 접기': '收起状态栏', '상태판 펼치기': '展开状态栏', '입고스캔': '入库扫描', '접수라벨출력': '打印收货标签', '화물운송장 업로드': '上传货运单', '운송장업로드': '上传运单', '상품정보다운로드': '下载商品信息', '상품전체펼쳐보기': '展开全部商品', '상품전체보기': '查看全部商品', '출고완료1개월이동': '移至出库满1个月', '운송장대량등록': '批量登记运单',
    '센터': '仓库', '주문상태': '订单状态', '신청구분': '申请类型', '운송방식': '运输方式', '입고상태': '入库状态', '주문번호': '订单号', '운송장번호': '运单号', '회원명': '会员名', '사서함': '会员箱号', '사서함번호': '会员箱号', '수취인': '收件人', '수취인명': '收件人', '통관구분': '清关类型', '상품번호': '商品编号', '트래킹번호': '快递单号', '트레킹번호': '快递单号', '샵오더번호': '店铺订单号', '쇼핑몰오더번호': '商城订单号', '쇼핑몰 오더번호': '商城订单号', '서브트래킹': '子快递单号',
    '아이디': '账号', '영문상품': '英文品名', '상품명': '商品名', '상품명(옵션포함)': '商品名(含规格)', '자체관리코드': '自管编码', '바코드번호': '条码号', '진공포장팩': '真空包装袋', '노데이터구분': '无主包裹类型', '재고구분': '库存类型', '결제방식': '付款方式', '자동결제': '自动付款', '수동결제': '手动付款',
    '= 선택': '= 选择', '= 전체': '= 全部', '= 상태변경': '= 更改状态', '개인': '个人', '사업자': '企业', '입고예정': '待入库', '부분입고': '部分入库', '부분입고(수량)': '部分入库', '센터도착': '已到仓', '품절(배송)': '缺货(配送)', '폐기': '废弃',
    '해운': '海运', '항공': '空运', 'LCL해운': 'LCL海运', 'LCL 해운': 'LCL海运', '위해': '威海', '광저우': '广州', '이우': '义乌', '중국': '中国',
    '주문상태 클릭 또는 검색을 이용하십시오.': '请点击订单状态或使用查询。',
    /* 주문전체: 표 머리 */
    '출고여부': '是否出库', '이전 주문번호': '原订单号', '트래킹수': '快递单数', '입고수': '入库数', '수량': '数量', '총액': '总额', '결제금액(무게)': '付款金额(重量)', '출고일자': '出库日期', '랙번호': '货架号', '이전 랙번호': '原货架号', '진행상태': '进度', '등록일': '登记日', '수정일': '修改日',
    /* 주문전체: 줄 단추 · 덧줄 · 일괄 줄 */
    '주문보기': '查看订单', '주문로그': '订单日志', '주문복사': '复制订单', '주문 문의': '订单咨询', '구매비용': '代购费用', '수취인수정': '修改收件人', '고객메모': '客户备注', '랙발행': '分配货架', '부가서비스': '增值服务', '물류센터 요청사항': '仓库要求', '관리자 메모': '管理员备注', '박스 수': '箱数', '재고번호': '库存号', '원 주문번호': '原订单号',
    '묶음': '合箱', '나눔': '分箱', '배송묶음': '合箱发货', '나눔배송': '分箱发货', '화물운송장등록': '登记货运单', '배송비용': '运费', '운송장등록': '登记运单', '운송장번호등록': '登记运单号', '운송장출력': '打印运单', '운송장 박스수 변경': '修改运单箱数', '서브운송장 수정': '修改子运单', '반품비용': '退货费用', '반품정보': '退货信息', '반품 운송장등록': '登记退货运单', '구매전체환불': '代购全额退款', '결제취소': '取消付款', '통관조회': '清关查询', '출고취소': '取消出库', '재고 배송신청': '库存发货申请', '입금요청': '催款', '예치금결제': '预付款支付', '예치금 결제': '预付款支付', '추가결제비용': '附加付款费用', '비용리셋': '重置费用',
    '국제 배송비용': '国际运费', '추가비용': '附加费', '통관비용': '清关费', '미입금': '未付款', '리셋': '重置', '무통장 처리': '汇款处理', '국제 배송비용 리셋': '重置国际运费', '국제 배송비용 무통장 처리': '国际运费汇款处理', '구매비용 리셋': '重置代购费用', '구매비용 무통장 처리': '代购费用汇款处理',
    '상태변경': '更改状态', '주문상태변경': '更改订单状态', 'SMS 발송': '发送短信', 'SMS 발송안함': '不发送短信', 'SMS 회원발송': '向会员发送短信', '발송안함': '不发送', '유효': '有效', '실사촬영': '实拍', '실사보기': '查看实拍', '재고주문건': '库存订单',
    /* 상품전체 · 입금(결제)확인 · 노데이터 · 주문문의 */
    '통관품목': '清关品类', '단가 * 수량': '单价 * 数量', '입고스캔일': '入库扫描日', '상품로그': '商品日志', '상품 메모': '商品备注', '회원명·아이디': '会员名·账号', '오더번호 입력': '输入订单号',
    '결제수단': '付款方式', '무통장입금': '银行汇款', '신용카드': '信用卡', '신청일': '申请日', '결제여부': '付款状态', '입금대기중': '等待汇款', '결제번호': '付款编号', '검색항목': '查询项', '회원이름': '会员姓名', '회원아이디': '会员账号', '입금자명': '汇款人', '비용 종류': '费用类型', '신청일자': '申请日期', '결제비용': '付款费用', '사용예치금': '使用预付款', '무통장금액': '汇款金额', '결제주문번호': '付款订单号', '결제일자': '付款日期', '내역': '明细', '입금확인': '确认到账', '입금 확인': '确认到账', '청구취소': '取消收费', '무통장입금 취소': '取消银行汇款', '입금 금액': '汇款金额', '입금예정일': '预计汇款日', '입금 계좌': '收款账户', '걸린 주문': '关联订单',
    '일자검색': '日期查询', '노데이터번호': '无主包裹编号', '매칭여부': '匹配状态', '미매칭': '未匹配', '매칭완료': '已匹配', '최종완료': '最终完成', '오래된 노데이터 삭제': '删除旧无主包裹', '자동 매칭': '自动匹配', '노데이터 등록': '登记无主包裹', '착불비': '到付费', '입고자': '入库人', '무게 · 메모': '重量 · 备注', '매칭': '匹配', '회원지정': '指定会员', '랙': '货架',
    '확인여부': '确认状态', '미확인': '未确认', '문의중': '咨询中', '답변완료': '已回复', '문의 상태(주문 기준)': '咨询状态(按订单)',
    /* 세무정산 */
    '결제일': '付款日', '회원': '会员', '회원구분': '会员类型', '증빙': '凭证', '발행상태': '开票状态', '발행일': '开票日', '사업자등록번호': '营业执照号', '상호': '公司名', '공급가액': '不含税金额', '부가세': '增值税', '세금계산서': '税务发票', '현금영수증': '现金收据', '미발행': '未开票', '요청': '已申请', '발행완료': '已开票', '미요청': '未申请', '발행완료 처리': '标记已开票', '발행취소': '取消开票', '홈택스 일괄발행 양식 다운로드': '下载Hometax批量开票表', '배송비': '运费', '구매비': '代购费', '관세': '关税', '반품': '退货', '예치금': '预付款', '무통장': '汇款', '카드': '银行卡', '카드전표': '刷卡凭证'
  };
  const LANG_KEY = 'pw_admin_lang', HAN = /[가-힣]/;
  ADM.lang = (() => { try { return localStorage.getItem(LANG_KEY) === 'zh' ? 'zh' : 'ko'; } catch (e) { return 'ko'; } })();
  /* 글 하나를 中文 으로. 통째로 사전에 있으면 그대로, 아니면 꾸밈 글자([ ] ( ) | > : · / , × = 와 끝의 숫자)로 쪼개 조각마다 찾는다.
     한글이 든 조각 가운데 하나라도 사전에 없으면 손대지 않고 원문을 돌려준다 */
  const SEP = /(\s*[\[\]()|>:·\/,×=]\s*|\s+[\d.,]+(?=\s|$))/;
  ADM.t = function (text) {
    const s = String(text == null ? '' : text); if (!HAN.test(s)) return s;
    const T = ADM.T, m = /^(\s*)([\s\S]*?)(\s*)$/.exec(s), core = m[2];
    if (T[core]) return m[1] + T[core] + m[3];
    const parts = core.split(SEP);
    for (let i = 0; i < parts.length; i += 2) {
      const piece = parts[i]; if (!HAN.test(piece)) continue;
      const k = piece.trim(); if (!T[k]) return s;
      parts[i] = piece.replace(k, T[k]);
    }
    return m[1] + parts.join('') + m[3];
  };
  const tMemo = new WeakMap(), aMemo = new WeakMap();   // 글자 노드 → {ko, zh} / 요소 → {속성: {ko, zh}}
  const ATTRS = ['placeholder', 'title'], SKIP = 'script,style,textarea,[contenteditable],[data-noi18n],#lang';
  const skip = el => !el || !!el.closest(SKIP);
  function trText(n) {
    const v = n.nodeValue, r = tMemo.get(n); if (r && r.zh === v) return;   // 이미 바꾼 글
    if (skip(n.parentElement)) return;
    const z = ADM.t(v); if (z !== v) { tMemo.set(n, { ko: v, zh: z }); n.nodeValue = z; } else if (r) tMemo.delete(n);
  }
  function trAttrs(el) {
    if (skip(el)) return;
    const names = /^(button|submit|reset)$/.test(el.type || '') && el.tagName === 'INPUT' ? ATTRS.concat('value') : ATTRS;
    names.forEach(a => {
      const v = el.getAttribute(a); if (v == null) return;
      const rec = aMemo.get(el) || {}, r = rec[a]; if (r && r.zh === v) return;
      const z = ADM.t(v); if (z !== v) { rec[a] = { ko: v, zh: z }; aMemo.set(el, rec); el.setAttribute(a, z); }
    });
  }
  const A_SEL = '[placeholder],[title],input[type=button],input[type=submit]';
  function trTree(root) {
    if (root.nodeType === 3) return trText(root);
    if (root.nodeType !== 1) return;
    const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT); let n; const list = []; while ((n = w.nextNode())) list.push(n);
    list.forEach(trText);
    if (root.matches(A_SEL)) trAttrs(root); root.querySelectorAll(A_SEL).forEach(trAttrs);
  }
  function restoreTree(root) {
    const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT); let n;
    while ((n = w.nextNode())) { const r = tMemo.get(n); if (r) { if (n.nodeValue === r.zh) n.nodeValue = r.ko; tMemo.delete(n); } }
    root.querySelectorAll(A_SEL).forEach(el => { const rec = aMemo.get(el); if (!rec) return; Object.keys(rec).forEach(a => { if (el.getAttribute(a) === rec[a].zh) el.setAttribute(a, rec[a].ko); }); aMemo.delete(el); });
  }
  const langWatch = new MutationObserver(list => {
    if (ADM.lang !== 'zh') return;
    list.forEach(mu => {
      if (mu.type === 'characterData') trText(mu.target);
      else if (mu.type === 'attributes') trAttrs(mu.target);
      else mu.addedNodes.forEach(trTree);
    });
  });
  /* 언어 바꾸기: 'ko' | 'zh'. 고른 값은 이 브라우저에 기억한다 */
  ADM.setLang = function (lang) {
    lang = lang === 'zh' ? 'zh' : 'ko'; ADM.lang = lang;
    try { localStorage.setItem(LANG_KEY, lang); } catch (e) { /* 저장 못 해도 화면은 바꾼다 */ }
    document.documentElement.lang = lang === 'zh' ? 'zh-CN' : 'ko';
    const sel = $('#lang'); if (sel) sel.value = lang;
    langWatch.disconnect();
    if (lang === 'zh') { trTree(document.body); langWatch.observe(document.body, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ATTRS.concat('value') }); }
    else restoreTree(document.body);
  };

  ADM.start = function () {
    window.addEventListener('hashchange', ADM.render);
    /* 자료가 바뀌면 다시 그림.
       내가 저장한 것(local)이면 바로 다시 그린다.
       다른 화면(고객 사이트·작업자 모바일·다른 탭)이 저장한 것(remote)이면:
         - 열려 있는 팝업은 옛 자료를 들고 있으니 저장을 막고 "다시 열어 주십시오" 를 띄운다
         - 화면에서 글을 치는 중이면 다시 그리지 않고 위에 [새로 보기] 띠를 띄운다(치던 글이 날아가지 않게) */
    PW.on(() => {
      if (ADM._quiet) return;
      if (PW.changeSource !== 'remote') return ADM.refresh();
      stack.forEach(s => {
        if (s.opt.live || s.el.dataset.live === '1' || s.el.querySelector('[data-live]') || s.el.querySelector('.modal__stale')) return;   // {live:true} 팝업은 잠그지 않음
        const body = s.el.querySelector('.modal__body'), n = document.createElement('div');
        n.className = 'modal__stale'; n.textContent = '다른 화면에서 자료가 바뀌었습니다. 이 창을 닫고 다시 열어 주십시오.';
        body.insertBefore(n, body.firstChild);
        s.el.querySelectorAll('.modal__body button:not([data-close]), .modal__body input[type=submit]').forEach(x => (x.disabled = true));
        s.el.querySelectorAll('.modal__body form').forEach(f => f.addEventListener('submit', e => { e.preventDefault(); e.stopImmediatePropagation(); }, true));
      });
      const a = document.activeElement, typing = a && $('#view').contains(a) && /^(INPUT|TEXTAREA)$/.test(a.tagName) && !/^(checkbox|radio|button|submit)$/.test(a.type || '') && a.value !== (a.defaultValue || '');
      if (typing || stack.length) { $('#fresh').hidden = false; return; }
      ADM.refresh();
    });
    $('#freshGo').onclick = () => { $('#fresh').hidden = true; ADM.refresh(); };
    $('#navToggle').onclick = () => document.body.classList.toggle('nav-hide');
    const lang = $('#lang'); if (lang) { lang.onchange = () => ADM.setLang(lang.value); lang.value = ADM.lang; }
    $('#logout').onclick = e => { e.preventDefault(); ADM.toast('목업에서는 로그아웃이 없습니다'); };
    $('#myinfo').onclick = e => { e.preventDefault(); const n = prompt('관리자 이름(기록에 남는 이름)', ADM.ME); if (n) { ADM.ME = n.trim(); localStorage.setItem('pw_admin_name', ADM.ME); ADM.topbar(); } };
    ADM.render();
    if (ADM.lang === 'zh') ADM.setLang('zh');
  };
})();
