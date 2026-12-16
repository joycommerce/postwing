"""약관 글 만들기: 기획/약관초안/*.md(빈칸 초안, git 밖) + 아래 채움 값 → shared/store.site.js 의 약관 글(TERMS_HTML·PRIVACY_HTML) 자리.
12/16 대표 결정: 빈칸은 아름 기반 배대지 약관의 숫자로 채움. 아름 약관에 없는 칸은 표의 '근거' 칸에 적은 값. 실행: python -X utf8 tools/build_terms.py"""
import re, os, html, json
ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..'))
D = os.path.join(ROOT, '기획', '약관초안')
B = '[   ]'
# (파일, 줄 안의 찾을 글, 바꿀 글, 근거)
FILL = {
 '이용약관.md': [
  ('알리고 [   ]일 이상 소명', '알리고 15일 이상 소명', '아름 15일'),
  ('되풀이되거나 [   ]일 안에 고쳐지지', '되풀이되거나 15일 안에 고쳐지지', '소명 기간과 같게'),
  ('보완 요청 뒤 [   ]일이 지나도', '보완 요청 뒤 7일이 지나도', '아름 반송 결제 기한 7일에 맞춤'),
  ('회원이 [   ]일 안에 정하지 않으면', '회원이 7일 안에 정하지 않으면', '위와 같게'),
  ('청구를 받은 날부터 [   ]일 안에 결제해야 합니다. 결제된', '청구를 받은 날부터 30일 안에 결제해야 합니다. 결제된', '아름 30일'),
  ('신청일부터 [   ]영업일 안에 돌려드립니다. 송금 수수료는 [   ](회사 / 회원)이 부담합니다.', '신청일부터 7영업일 안에 돌려드립니다. 송금 수수료는 회사가 부담합니다.', '아름에 없음 — 7영업일·회사 부담'),
  ('합배송 중 일부가 [   ]일이 지나도', '합배송 중 일부가 30일이 지나도', '아름에 없음 — 무료 보관 30일에 맞춤'),
  ('게시일부터 [   ]일이 지나도 주인이 나타나지 않으면 회사는 사이트에 처리 예정을 다시 [   ]일 이상 게시한 뒤', '게시일부터 60일이 지나도 주인이 나타나지 않으면 회사는 사이트에 처리 예정을 다시 30일 이상 게시한 뒤', '아름 60일·30일'),
  ('입고된 날부터 [   ]일입니다. 이를 넘기면 요금표에 따라 하루 [   ]원(또는 [   ]CBM 당 [   ]원)의 보관료를 받습니다.', '입고된 날부터 30일입니다. 이를 넘기면 31일째에 5,000원, 그 뒤 하루 500원의 보관료를 받습니다. 부피가 큰 화물(LCL 등)의 보관료는 요금표에 따릅니다.', '아름 31일째 5,000원 + 하루 500원'),
  ('회사는 [   ]일 이상의 기간을 정하여 결제를 요청합니다', '회사는 15일 이상의 기간을 정하여 결제를 요청합니다', '아름 청구 뒤 45일 보관(30일 + 15일)'),
  ('처분 예정일을 [   ]일 전에 다시 알린 뒤', '처분 예정일을 15일 전에 다시 알린 뒤', '아름 연장 시 최대 60일(45일 + 15일)'),
  ('반송 수수료(건당 [   ]원)와 중국 내 반송비가 들며, 회원은 청구를 받은 날부터 [   ]일 안에', '반송 수수료(건당 2,000원)와 중국 내 반송비가 들며, 회원은 청구를 받은 날부터 7일 안에', '아름 2,000원·7일'),
  ('판매자 환불 확인일부터 [   ]영업일 안에', '판매자 환불 확인일부터 7영업일 안에', '아름에 없음 — 예치금 환급과 같게'),
  ('입고 알림을 받은 날부터 [   ]일 안에 이의', '입고 알림을 받은 날부터 7일 안에 이의', '아름에 없음'),
  ('재고 보관료는 요금표에 따라 [   ](개수 / 부피 / 팔레트) 기준으로 [   ](일 / 월) 단위로 받습니다.', '재고 보관료의 기준과 단위는 요금표에 따릅니다.', '아름에 없음 — 요금표로 넘김'),
  ('마지막 출고일부터 [   ]일 동안 출고가 없고 보관료도 [   ]개월 이상 밀린', '마지막 출고일부터 90일 동안 출고가 없고 보관료도 3개월 이상 밀린', '아름에 없음'),
  ('3. 1건당 배상 한도는 [   ]원으로 하되, 회원이 출고 전에 요금표에 따른 보험(추가 보상)에 든 경우에는 그 보장 금액까지 배상합니다. 이 한도는 회사에 고의 또는 중대한 과실이 있는 경우에는 적용하지 않습니다.', '3. 회원이 출고 전에 요금표에 따른 보험(추가 보상)에 든 경우에는 그 보장 금액까지 배상합니다.', '아름은 한도 없음(구매가+관부가세+대행요금) — 한도 문장을 뺌'),
  ('확정일부터 [   ]일 안에 지급합니다', '확정일부터 14일 안에 지급합니다', '아름에 없음'),
  ('배송 예정일부터 [   ]일 안에 알려야', '배송 예정일부터 30일 안에 알려야', '아름에 없음'),
  ('계속할 수 없게 되면 [   ]일 전에 알리고', '계속할 수 없게 되면 30일 전에 알리고', '아름에 없음 — 약관 변경 통지 30일에 맞춤'),
  ('고객센터(전화 [   ], 1:1 문의)를 두고, 받은 날부터 [   ]영업일 안에', '고객센터(사이트 1:1 문의)를 두고, 받은 날부터 3영업일 안에', '전화번호 미정 — 1:1 문의만'),
  ('이 약관은 2026년 [   ]월 [   ]일부터 시행합니다.', '이 약관은 2026년 12월 16일부터 시행합니다.', '게시일'),
 ],
 '개인정보수집동의.md': [
  ('관세사·통관 업체 [   ] |', '관세사·통관 업체(회사와 계약한 관세사) |', '업체 이름 미정'),
  ('국제 운송사(해운·항공 포워더) [   ] |', '국제 운송사(회사와 계약한 해운·항공 포워더) |', '업체 이름 미정'),
  ('운송 완료 후 [   ] |', '운송 완료 후 1년 |', '아름에 없음'),
  ('| [   ] (위해·광저우·이우 센터 운영자) · 연락처 [   ] |', '| 회사의 중국 현지 센터 운영사(위해·광저우·이우) · 연락처: 회사 고객센터(사이트 1:1 문의) |', '운영사 이름 미정'),
  ('출고 완료 후 [   ]일 (이후 지움)', '출고 완료 후 90일 (이후 지움)', '아름에 없음'),
  ('| [   ] (문자·알림톡 발송 업체, 미정) |', '| 문자·알림톡 발송 업체(정해지면 이 표에 이름을 올립니다) |', '업체 미정'),
 ],
 '개인정보처리방침.md': [
  ('4. 1년 넘게 로그인하지 않은 회원에게는 [   ](휴면 전환 / 별도 조치 없음) 합니다. ※ 대표님 결정 사항', '4. 1년 넘게 로그인하지 않은 회원의 정보도 따로 나누지 않고, 탈퇴할 때까지 위 기간에 따라 보관합니다.', '휴면 전환 없음'),
  ('관세사·통관 업체 [   ] |', '관세사·통관 업체(회사와 계약한 관세사) |', '업체 이름 미정'),
  ('국제 운송사 [   ] |', '국제 운송사(회사와 계약한 해운·항공 포워더) |', '업체 이름 미정'),
  ('운송 완료 후 [   ] |', '운송 완료 후 1년 |', '아름에 없음'),
  ('| [   ] (위해·광저우·이우 센터 운영자) |', '| 회사의 중국 현지 센터 운영사(위해·광저우·이우) |', '운영사 이름 미정'),
  ('| 이전받는 자의 연락처 (개인정보 담당) | [   ] |', '| 이전받는 자의 연락처 (개인정보 담당) | 회사 고객센터(사이트 1:1 문의)를 통해 연락 |', '연락처 미정'),
  ('출고 완료 후 [   ]일 |', '출고 완료 후 90일 |', '아름에 없음'),
  ('| [   ] (문자·알림톡 발송 업체, 미정) |', '| 문자·알림톡 발송 업체(정해지면 이 표에 이름을 올립니다) |', '업체 미정'),
  ('접속 기록을 [   ](1년 / 2년) 이상', '접속 기록을 1년 이상', '법정 최소'),
  ('이름 [   ] · 직책 [   ] · 연락처 [   ] · 이메일 [   ] |', '이름 김지은 · 직책 대표 · 연락처: 사이트 1:1 문의(고객센터) |', '대표 결정 12/16'),
  ('부서 [   ] · 담당자 [   ] · 연락처 [   ] · 이메일 [   ] |', '부서 고객센터 · 연락처: 사이트 1:1 문의 |', '대표 결정 12/16'),
  ('고객센터 (전화 [   ], 사이트 1:1 문의)', '고객센터 (사이트 1:1 문의)', '전화번호 미정'),
  ('이 방침은 2026년 [   ]월 [   ]일부터 적용합니다.', '이 방침은 2026년 12월 16일부터 적용합니다.', '게시일'),
  ('경기도 김포시 [   ] · 고객센터 [   ]', '경기도 김포시 · 고객센터: 사이트 1:1 문의', '상세 주소·전화 미정'),
 ],
}
def load(name):
    s = open(os.path.join(D, name), encoding='utf-8').read().replace('\r\n', '\n')
    for a, b, _ in FILL[name]:
        assert s.count(a) == 1, (name, s.count(a), a[:40])
        s = s.replace(a, b)
    s = '\n'.join(l for l in s.split('\n') if not l.startswith('> '))   # 검토용 머리말 빼기
    s = s.replace(' (초안)', '')
    assert B not in s, (name, [l for l in s.split('\n') if B in l][:3])
    assert '초안' not in s and '대표님' not in s, name
    return s
def inline(t):
    t = html.escape(t, quote=False)
    t = re.sub(r'\*\*(.+?)\*\*', r'<b>\1</b>', t)
    return re.sub(r'`(.+?)`', r'\1', t)
def md2html(s, top=True):
    out, tbl = [], []
    def flush():
        if not tbl: return
        rows = [r for r in tbl if not re.match(r'^\|[\s\-|:]+\|$', r)]
        h = '<table class="tbl" style="width:100%;border-collapse:collapse;margin:8px 0">'
        for i, r in enumerate(rows):
            cells = [c.strip() for c in r.strip().strip('|').split('|')]
            tag = 'th' if i == 0 else 'td'
            h += '<tr>' + ''.join('<%s style="border:1px solid #ddd;padding:6px 8px;text-align:left;vertical-align:top">%s</%s>' % (tag, inline(c), tag) for c in cells) + '</tr>'
        out.append(h + '</table>'); tbl.clear()
    for l in s.split('\n'):
        if l.startswith('|'): tbl.append(l); continue
        flush()
        if not l.strip() or l.strip() == '---': continue
        if l.startswith('# '): out.append('<h3>%s</h3>' % inline(l[2:])) if not top else None; continue
        if l.startswith('## '): out.append('<h3>%s</h3>' % inline(l[3:])); continue
        if l.startswith('### '): out.append('<h4>%s</h4>' % inline(l[4:])); continue
        ind = len(l) - len(l.lstrip())
        out.append('<p%s>%s</p>' % (' style="padding-left:%dpx"' % (ind * 6 + 14) if ind else '', inline(l.strip())))
    flush()
    return ''.join(out)
terms = md2html(load('이용약관.md'))
privacy = md2html(load('개인정보수집동의.md'), top=False) + '<hr>' + md2html(load('개인정보처리방침.md'), top=False)
p = os.path.join(ROOT, 'shared', 'store.site.js')
raw = open(p, 'rb').read().decode('utf-8'); nl = '\r\n' if '\r\n' in raw else '\n'
block = '  /* TERMS-BEGIN (tools/build_terms.py 가 만든 글 — 손으로 고치지 말고 그 파일의 값을 고쳐 다시 만들 것) */' + nl + '  var TERMS_VER = "2026-12-16";' + nl + '  var TERMS_HTML = ' + json.dumps(terms, ensure_ascii=False) + ';' + nl + '  var PRIVACY_HTML = ' + json.dumps(privacy, ensure_ascii=False) + ';' + nl + '  /* TERMS-END */' + nl
if 'TERMS-BEGIN' in raw:
    raw = re.sub(r'  /\* TERMS-BEGIN[\s\S]*?/\* TERMS-END \*/\r?\n', lambda m: block, raw)
else:
    raise SystemExit('store.site.js 에 TERMS-BEGIN 자리가 없습니다')
open(p, 'wb').write(raw.encode('utf-8'))
print('약관 %d자 · 개인정보 %d자' % (len(re.sub('<[^>]+>', '', terms)), len(re.sub('<[^>]+>', '', privacy))))
# 대표님께 보낼 채움 표
rows = ''.join('<tr><td>%s</td><td>%s</td><td>%s</td></tr>' % (n.replace('.md', ''), html.escape(b[:80]), html.escape(c)) for n in FILL for a, b, c in FILL[n])
open(os.path.join(ROOT, 'tools', 'out', 'terms_fill.html'), 'w', encoding='utf-8').write('<table border="1" cellpadding="4" style="border-collapse:collapse;font-size:13px"><tr><th>문서</th><th>넣은 글</th><th>근거</th></tr>' + rows + '</table>')
