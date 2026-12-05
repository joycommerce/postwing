/* 건 단위 변경 추적(b4 3번): 업무 함수가 PW.db 를 고치는 동안 "어느 건(주문 1건·결제 1건 …)·어느 설정 칸"을 건드렸는지 적어 둔다.
   그 뒤 전체 자료를 직렬화해 견주지 않고, 건드린 건만 직렬화해 견준다(주문 3만 건이어도 바뀐 몇 건만).
   화면 쪽 같은 일은 shared/api.js 의 makeTracker(같은 규칙) — 두 곳을 함께 고칠 것.

   쓰는 법
     const T = makeTracker(k => 'rows' | 'kv')       // 그 칸이 건 자료(배열·id)인지 — 시작할 때의 저장 꼴로 판단(매번 30k 건을 훑지 않게)
     const proxied = T.wrap(rawDb)                    // PW.db 자리에 넣을 것. 업무 함수는 이 객체로 읽고 씀
     … 업무 함수 실행 …
     T.marks() → { rows: Map(coll → Set(원본 건 객체)), colls: Set(건이 들고 나거나 순서가 바뀐 배열), kv: Set(설정 등 칸), repl: Set(PW.db.x = … 로 통째 바뀐 칸) }
   규칙
     - 건 자료 배열에서 꺼낸 건(과 그 안의 상품·청구 …)은 감싼 객체로 돌려줌 → 고치면 그 건이 "바뀜"
     - 배열에 넣고 빼고 순서를 바꾸면(push·splice·sort·arr[i]=…) 그 배열이 "들고 남"(→ id 목록만 견줌)
     - 함수 안에서 새로 만든 객체를 넣으면 그 뒤로는 감싸지 않음(넣을 때 이미 그 건이 바뀜으로 적혔으므로) — 새 객체와 꺼낸 객체를 === 로 견주는 코드가 깨지지 않게
     - indexOf·includes·lastIndexOf 는 감싼 것·원래 것을 같은 것으로 봄 */
'use strict';

function makeTracker(kindOf) {
  const P2R = new WeakMap(), cache = new WeakMap();
  let M = blank(), fresh = new WeakSet();   // 감싼 객체는 엔진이 사는 동안 다시 씀(부를 때마다 3만 건을 새로 감싸지 않게). "새 객체"·적은 것은 부를 때마다 새로
  function blank() { return { rows: new Map(), colls: new Set(), kv: new Set(), repl: new Set() }; }
  const isObj = v => v !== null && typeof v === 'object';
  const unwrap = v => (isObj(v) && P2R.has(v) ? P2R.get(v) : v);
  function adopt(v) {   // 넣는 값: 감싼 것이면 원래 것으로, 처음 보는 객체면 "새 객체"로 적음
    const r = unwrap(v);
    if (isObj(r) && r === v && !cache.has(r)) fresh.add(r);
    return r;
  }
  function markRow(coll, row) { if (!isObj(row)) return; let s = M.rows.get(coll); if (!s) M.rows.set(coll, (s = new Set())); s.add(row); }
  function mark(tag) { if (tag.coll) markRow(tag.coll, tag.row); else if (tag.kv) M.kv.add(tag.kv); }
  const SEARCH = { indexOf: 1, includes: 1, lastIndexOf: 1 };
  function searchFn(target, key) { return function (x, i) { return Array.prototype[key].apply(target, [unwrap(x)].concat(arguments.length > 1 ? [i] : [])); }; }

  function wrapObj(raw, tag) {
    if (!isObj(raw) || fresh.has(raw)) return raw;
    const c = cache.get(raw); if (c) return c;
    const p = new Proxy(raw, {
      get(t, k) {
        if (Array.isArray(t) && SEARCH[k] && typeof k === 'string') return searchFn(t, k);
        const v = Reflect.get(t, k);
        return isObj(v) ? wrapObj(v, tag) : v;
      },
      set(t, k, v) { mark(tag); t[k] = adopt(v); return true; },
      deleteProperty(t, k) { mark(tag); return delete t[k]; },
      defineProperty(t, k, d) { mark(tag); if ('value' in d) d = Object.assign({}, d, { value: adopt(d.value) }); return Reflect.defineProperty(t, k, d); }
    });
    cache.set(raw, p); P2R.set(p, raw); return p;
  }
  /* 건 자료 배열: 들고 남을 적고, 꺼낸 건은 그 건의 꼬리표로 감쌈 */
  /* 배열을 바꾸는 함수는 원래 배열에 바로(감싼 채로 하나씩 옮기면 3만 건 unshift 가 느림). 옮기기만 한 건은 "바뀜"이 아니고, 새 객체만 그 건이 바뀜 */
  function mutFn(t, k, coll, p) {
    const addR = xs => xs.map(v => { const known = isObj(unwrap(v)) && cache.has(unwrap(v)); const r = adopt(v); if (isObj(r) && !known) markRow(coll, r); return r; });
    const rowOf = x => (isObj(x) ? wrapObj(x, { coll, row: x }) : x);
    if (k === 'push' || k === 'unshift') return function () { M.colls.add(coll); return Array.prototype[k].apply(t, addR([].slice.call(arguments))); };
    if (k === 'splice') return function (i, n) { M.colls.add(coll); const xs = addR([].slice.call(arguments, 2)); const args = arguments.length < 2 ? [i] : [i, n].concat(xs); return Array.prototype.splice.apply(t, args).map(rowOf); };
    if (k === 'pop' || k === 'shift') return function () { M.colls.add(coll); return rowOf(Array.prototype[k].call(t)); };
    if (k === 'reverse') return function () { M.colls.add(coll); Array.prototype.reverse.call(t); return p; };
    if (k === 'sort') return function (cmp) { M.colls.add(coll); Array.prototype.sort.call(t, typeof cmp === 'function' ? (a, b) => cmp(rowOf(a), rowOf(b)) : undefined); return p; };
    return null;
  }
  const MUT = { push: 1, unshift: 1, splice: 1, pop: 1, shift: 1, reverse: 1, sort: 1 };
  function wrapColl(arr, coll) {
    const c = cache.get(arr); if (c) return c;
    let p = null;
    p = new Proxy(arr, {
      get(t, k) {
        if (SEARCH[k] && typeof k === 'string') return searchFn(t, k);
        if (MUT[k] && typeof k === 'string') return mutFn(t, k, coll, p);
        const v = Reflect.get(t, k);
        if (isObj(v) && typeof k === 'string' && /^\d+$/.test(k)) return wrapObj(v, { coll, row: v });
        return v;
      },
      set(t, k, v) { M.colls.add(coll); const known = isObj(unwrap(v)) && cache.has(unwrap(v)); const r = adopt(v); if (isObj(r) && !known && /^\d+$/.test(String(k))) markRow(coll, r); t[k] = r; return true; },
      deleteProperty(t, k) { M.colls.add(coll); return delete t[k]; },
      defineProperty(t, k, d) { M.colls.add(coll); return Reflect.defineProperty(t, k, d); }
    });
    cache.set(arr, p); P2R.set(p, arr); return p;
  }
  function wrap(db) {
    const c = cache.get(db); if (c) return c;
    const p = new Proxy(db, {
      get(t, k) {
        const v = Reflect.get(t, k);
        if (!isObj(v) || typeof k !== 'string') return v;
        if (Array.isArray(v) && kindOf(k, v) === 'rows') return wrapColl(v, k);
        return wrapObj(v, { kv: k });
      },
      set(t, k, v) { M.repl.add(String(k)); t[k] = adopt(v); return true; },
      deleteProperty(t, k) { M.repl.add(String(k)); return delete t[k]; },
      defineProperty(t, k, d) { M.repl.add(String(k)); return Reflect.defineProperty(t, k, d); }
    });
    cache.set(db, p); P2R.set(p, db); return p;
  }
  return {
    wrap, unwrap,
    begin() { M = blank(); fresh = new WeakSet(); },   // 업무 함수 하나를 돌리기 전에
    marks() { return M; },
    take() { const m = M; M = blank(); return m; },   // 적은 것을 꺼내고 비움
    any() { return M.rows.size > 0 || M.colls.size > 0 || M.kv.size > 0 || M.repl.size > 0; }
  };
}

module.exports = { makeTracker };
