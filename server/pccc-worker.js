/* 포스트윙 통관부호 검증 서버 (Cloudflare Workers 용)
   하는 일: 고객 화면이 보낸 이름·개인통관고유부호·휴대폰을 관세청 유니패스 오픈API(개인통관고유부호 검증)에 대신 물어 보고 맞는지 돌려준다.
   왜 서버가 필요한가: 인증키를 고객 브라우저에 내보이면 안 되고, 관세청 API 는 브라우저에서 직접 부를 수 없다.
   준비: ① 유니패스(unipass.customs.go.kr) 사업자 회원 로그인 → 오픈API 사용 신청 → "개인통관고유부호 검증" 인증키 발급
         ② wrangler secret put UNIPASS_KEY  (인증키는 코드·저장소에 적지 않음)
         ③ wrangler deploy  → 나온 주소를 shared/customs.js 의 API 자리에 넣음
   상태: 미시험(인증키가 아직 없음). 키가 나오면 실제 응답으로 태그 이름(tCnt, errMsgCn)을 확인할 것. */
const ALLOW = ['https://postwing.co.kr', 'https://www.postwing.co.kr', 'http://localhost:8790'];
const cors = o => ({ 'Access-Control-Allow-Origin': ALLOW.includes(o) ? o : ALLOW[0], 'Access-Control-Allow-Methods': 'POST, OPTIONS', 'Access-Control-Allow-Headers': 'Content-Type', 'Vary': 'Origin' });
const json = (body, status, o) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json; charset=utf-8', ...cors(o) } });
const tag = (xml, name) => { const m = xml.match(new RegExp('<' + name + '>([\s\S]*?)</' + name + '>')); return m ? m[1].trim() : ''; };

export default {
  async fetch(req, env) {
    const o = req.headers.get('Origin') || '';
    if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors(o) });
    if (req.method !== 'POST') return json({ ok: false, why: 'POST 만 받습니다' }, 405, o);
    if (o && !ALLOW.includes(o)) return json({ ok: false, why: '허용되지 않은 곳에서 온 요청입니다' }, 403, o);
    let b; try { b = await req.json(); } catch { return json({ ok: false, why: '요청 형식이 맞지 않습니다' }, 400, o); }
    const pccc = String(b.pccc || '').trim().toUpperCase(), name = String(b.name || '').trim(), tel = String(b.tel || '').replace(/\D/g, '');
    if (!/^P\d{12}$/.test(pccc)) return json({ ok: false, why: '개인통관고유부호는 P 와 숫자 12자리입니다' }, 200, o);
    if (!name) return json({ ok: false, why: '받는 사람 이름을 적어 주십시오' }, 200, o);
    if (!env.UNIPASS_KEY) return json({ ok: false, why: '검증 서버에 인증키가 아직 없습니다' }, 503, o);
    const u = new URL('https://unipass.customs.go.kr:38010/ext/rest/persEcmQry/retrievePersEcm');
    u.searchParams.set('crkyCn', env.UNIPASS_KEY); u.searchParams.set('persEcm', pccc); u.searchParams.set('pltxNm', name);
    if (tel) u.searchParams.set('cralTelno', tel);
    let xml;
    try { const r = await fetch(u, { cf: { cacheTtl: 0 } }); xml = await r.text(); }
    catch { return json({ ok: false, why: '관세청 조회가 지금 되지 않습니다. 잠시 뒤 다시 눌러 주십시오' }, 502, o); }
    const count = tag(xml, 'tCnt'), err = tag(xml, 'errMsgCn');
    if (count === '1') return json({ ok: true }, 200, o);
    return json({ ok: false, why: err || '이름·통관부호·휴대폰이 관세청 등록 정보와 맞지 않습니다' }, 200, o);
  }
};
