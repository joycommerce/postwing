/* 통관부호 검증: window.PWCustoms.checkPccc(이름, 부호, 휴대폰) → Promise<{ok, why, real}>
   API 주소가 있으면 관세청(유니패스)에 실제로 조회하고, 없으면 형식만 검사한다(real:false).
   서버 코드: server/pccc-worker.js. 고객 신청서와 관리자 수취인 수정이 함께 씀. 인증키가 나와 서버를 띄우면 아래 API 에 주소만 넣으면 된다. */
(function () {
  'use strict';
  var API = '';   // 예: 'https://postwing-pccc.<계정>.workers.dev'
  function format(pccc) { return /^P\d{12}$/.test(String(pccc || '').trim().toUpperCase()); }
  window.PWCustoms = {
    live: function () { return !!API; },
    format: format,
    checkPccc: function (name, pccc, tel) {
      if (!format(pccc)) return Promise.resolve({ ok: false, real: false, why: '개인통관고유부호는 P 와 숫자 12자리입니다' });
      if (!String(name || '').trim()) return Promise.resolve({ ok: false, real: false, why: '받는 사람 이름을 먼저 적어 주십시오' });
      if (!API) return Promise.resolve({ ok: true, real: false, why: '형식만 확인했습니다. 실제 서비스에서는 관세청에 조회합니다' });
      return fetch(API, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name: name, pccc: pccc, tel: tel }) })
        .then(function (r) { return r.json(); })
        .then(function (d) { return { ok: !!d.ok, real: true, why: d.why || (d.ok ? '관세청 등록 정보와 일치합니다' : '일치하지 않습니다') }; })
        .catch(function () { return { ok: false, real: true, why: '관세청 조회가 지금 되지 않습니다. 잠시 뒤 다시 눌러 주십시오' }; });
    }
  };
})();
