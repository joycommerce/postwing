// 모바일 메뉴
const menuBtn = document.querySelector('.menu');
const mnav = document.getElementById('mnav');
function setMenu(open) {
  menuBtn.setAttribute('aria-expanded', String(open));
  mnav.hidden = !open;
  menuBtn.querySelector('i').className = open ? 'ph ph-x' : 'ph ph-list';
}
menuBtn.addEventListener('click', () => setMenu(menuBtn.getAttribute('aria-expanded') !== 'true'));
mnav.addEventListener('click', e => { if (e.target.tagName === 'A') setMenu(false); });

// 견적 받기 (서버 연결 전: 화면 확인만)
const form = document.querySelector('.qform');
const msg = form.querySelector('.qform__msg');
const ERR = { item: '상품 링크나 상품명을 적어 주세요.', qty: '수량을 숫자로 적어 주세요.', tel: '연락받을 전화번호를 적어 주세요.' };
form.addEventListener('submit', e => {
  e.preventDefault();
  let firstBad = null;
  form.querySelectorAll('.err').forEach(n => n.remove());
  for (const [name, text] of Object.entries(ERR)) {
    const input = form.elements[name];
    const bad = !input.value.trim() || (name === 'qty' && !/^\d+$/.test(input.value.trim()));
    input.setAttribute('aria-invalid', String(bad));
    if (bad) {
      const p = document.createElement('p');
      p.className = 'err'; p.id = 'err-' + name; p.textContent = text;
      input.setAttribute('aria-describedby', p.id);
      input.after(p);
      firstBad ??= input;
    } else input.removeAttribute('aria-describedby');
  }
  if (firstBad) { msg.textContent = ''; firstBad.focus(); return; }
  msg.textContent = '견적 요청을 받았습니다. 영업일 하루 안에 연락드립니다.';
  form.reset();
});

// 색 시안 고르기 (?theme=sky 처럼 주소로도 지정)
const root = document.documentElement;
const btns = document.querySelectorAll('.themes button');
function setTheme(t) {
  root.dataset.theme = t;
  btns.forEach(b => b.setAttribute('aria-pressed', String(b.dataset.t === t)));
  history.replaceState(null, '', '?theme=' + t + location.hash);
}
btns.forEach(b => b.addEventListener('click', () => setTheme(b.dataset.t)));
setTheme(new URLSearchParams(location.search).get('theme') || 'sky');

// 펼침 메뉴: 아래 메뉴를 누르면 닫힘
document.querySelectorAll('.nav__item').forEach(it => {
  it.addEventListener('click', e => { if (e.target.closest('.nav__sub a')) { it.classList.add('is-shut'); document.activeElement && document.activeElement.blur(); } });
  it.addEventListener('mouseleave', () => it.classList.remove('is-shut'));
});
