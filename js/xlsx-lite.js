/* 포스트윙 — 엑셀(.xlsx) 읽기·쓰기 (바깥 라이브러리 없이, 첫 시트의 글자·숫자만)
   XL.read(ArrayBuffer) → Promise<[[칸, …], …]>   (날짜·서식·수식은 저장된 값 그대로)
   XL.blob([[칸, …], …], '시트이름') → Blob        XL.download('파일.xlsx', rows, '시트이름') */
(function () {
  'use strict';
  if (window.XL) return;
  var MIME = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';

  /* ---------- zip 읽기 ---------- */
  function inflate(bytes) {
    if (typeof DecompressionStream === 'undefined') return Promise.reject(new Error('이 브라우저는 엑셀 파일 풀기를 지원하지 않습니다'));
    var ds = new DecompressionStream('deflate-raw');
    return new Response(new Blob([bytes]).stream().pipeThrough(ds)).arrayBuffer().then(function (b) { return new Uint8Array(b); });
  }
  function unzip(buf) {
    var u = new Uint8Array(buf), v = new DataView(buf), i, eocd = -1;
    for (i = u.length - 22; i >= 0 && i >= u.length - 65557; i--) if (v.getUint32(i, true) === 0x06054b50) { eocd = i; break; }
    if (eocd < 0) return Promise.reject(new Error('엑셀(.xlsx) 파일이 아닙니다'));
    var n = v.getUint16(eocd + 10, true), p = v.getUint32(eocd + 16, true), dec = new TextDecoder('utf-8'), files = {}, jobs = [];
    for (i = 0; i < n; i++) {
      if (v.getUint32(p, true) !== 0x02014b50) break;
      var method = v.getUint16(p + 10, true), csize = v.getUint32(p + 20, true), nl = v.getUint16(p + 28, true), el = v.getUint16(p + 30, true), cl = v.getUint16(p + 32, true), off = v.getUint32(p + 42, true);
      var name = dec.decode(u.subarray(p + 46, p + 46 + nl));
      if (/^(xl\/sharedStrings\.xml|xl\/workbook\.xml|xl\/_rels\/workbook\.xml\.rels|xl\/worksheets\/[^\/]+\.xml)$/.test(name)) {
        var ds = off + 30 + v.getUint16(off + 26, true) + v.getUint16(off + 28, true), data = u.subarray(ds, ds + csize);
        jobs.push((function (nm, m, d) { return (m === 0 ? Promise.resolve(d) : inflate(d)).then(function (x) { files[nm] = dec.decode(x); }); })(name, method, data));
      }
      p += 46 + nl + el + cl;
    }
    return Promise.all(jobs).then(function () { return files; });
  }
  function colNo(ref) { var m = /^([A-Z]+)/.exec(ref || ''), n = 0, k; if (!m) return -1; for (k = 0; k < m[1].length; k++) n = n * 26 + (m[1].charCodeAt(k) - 64); return n - 1; }
  function texts(node) {   // <t> 를 모으되 발음 표기(rPh) 안의 것은 뺌
    var out = '', ts = node.getElementsByTagName('t'), i, p, skip;
    for (i = 0; i < ts.length; i++) { skip = false; for (p = ts[i].parentNode; p && p !== node; p = p.parentNode) if (p.localName === 'rPh') skip = true; if (!skip) out += ts[i].textContent; }
    return out;
  }
  function read(buf) {
    return unzip(buf).then(function (f) {
      var names = Object.keys(f).filter(function (k) { return /worksheets\/sheet\d+\.xml$/.test(k); }).sort(function (a, b) { return parseInt(a.replace(/\D/g, ''), 10) - parseInt(b.replace(/\D/g, ''), 10); });
      var px = new DOMParser(), shared = [];
      /* 화면에서 맨 앞에 있는 시트 = workbook.xml 의 첫 <sheet>. 그 r:id 를 관계 파일에서 찾아 실제 시트 파일을 고른다(파일 이름 번호 차례가 아님) */
      var first = '';
      try {
        var wb = px.parseFromString(f['xl/workbook.xml'] || '', 'application/xml'), sh = wb.getElementsByTagName('sheet')[0];
        var rid = sh ? (sh.getAttribute('r:id') || sh.getAttributeNS('http://schemas.openxmlformats.org/officeDocument/2006/relationships', 'id')) : '';
        var rels = px.parseFromString(f['xl/_rels/workbook.xml.rels'] || '', 'application/xml').getElementsByTagName('Relationship');
        for (var ri = 0; rid && ri < rels.length; ri++) if (rels[ri].getAttribute('Id') === rid) {
          var tg = String(rels[ri].getAttribute('Target') || '');
          tg = tg.charAt(0) === '/' ? tg.slice(1) : 'xl/' + tg.replace(/^\.\//, '');
          if (Object.prototype.hasOwnProperty.call(f, tg)) first = tg;
        }
      } catch (e) { first = ''; }
      if (!first) first = names[0];
      if (!first) throw new Error('엑셀 파일에서 시트를 찾지 못했습니다');
      if (f['xl/sharedStrings.xml']) { var sx = px.parseFromString(f['xl/sharedStrings.xml'], 'application/xml').getElementsByTagName('si'); for (var s = 0; s < sx.length; s++) shared.push(texts(sx[s])); }
      var doc = px.parseFromString(f[first], 'application/xml'), rs = doc.getElementsByTagName('row'), rows = [];
      for (var i = 0; i < rs.length; i++) {
        var cs = rs[i].getElementsByTagName('c'), row = [], next = 0;
        for (var k = 0; k < cs.length; k++) {
          var c = cs[k], ci = colNo(c.getAttribute('r')); if (ci < 0) ci = next; next = ci + 1;
          var t = c.getAttribute('t'), vn = c.getElementsByTagName('v')[0], val = vn ? vn.textContent : '';
          if (t === 's') val = shared[+val] == null ? '' : shared[+val];
          else if (t === 'inlineStr') val = texts(c);
          else if (t === 'b') val = val === '1' ? 'TRUE' : 'FALSE';
          else if (val !== '' && /^-?\d+\.\d{10,}$/.test(val)) val = String(Math.round(parseFloat(val) * 1e8) / 1e8);   // 0.1+0.2 꼴 꼬리 정리
          while (row.length < ci) row.push('');
          row[ci] = String(val).trim();
        }
        var rn = parseInt(rs[i].getAttribute('r'), 10); while (rn && rows.length < rn - 1) rows.push([]);
        rows.push(row);
      }
      return rows.filter(function (r) { return r.some(function (c) { return c !== '' && c != null; }); });
    });
  }

  /* ---------- zip 쓰기 (압축 없이 담음) ---------- */
  var CRC = (function () { var t = [], n, c, k; for (n = 0; n < 256; n++) { c = n; for (k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
  function crc32(u) { var c = 0xFFFFFFFF, i; for (i = 0; i < u.length; i++) c = CRC[(c ^ u[i]) & 0xFF] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; }
  function zip(list) {
    var enc = new TextEncoder(), parts = [], cen = [], off = 0;
    list.forEach(function (f) {
      var nm = enc.encode(f[0]), d = enc.encode(f[1]), crc = crc32(d), h = new DataView(new ArrayBuffer(30));
      h.setUint32(0, 0x04034b50, true); h.setUint16(4, 20, true); h.setUint16(6, 0x0800, true); h.setUint16(8, 0, true); h.setUint16(10, 0, true); h.setUint16(12, 0x21, true);
      h.setUint32(14, crc, true); h.setUint32(18, d.length, true); h.setUint32(22, d.length, true); h.setUint16(26, nm.length, true); h.setUint16(28, 0, true);
      parts.push(new Uint8Array(h.buffer), nm, d);
      var c = new DataView(new ArrayBuffer(46));
      c.setUint32(0, 0x02014b50, true); c.setUint16(4, 20, true); c.setUint16(6, 20, true); c.setUint16(8, 0x0800, true); c.setUint16(10, 0, true); c.setUint16(12, 0, true); c.setUint16(14, 0x21, true);
      c.setUint32(16, crc, true); c.setUint32(20, d.length, true); c.setUint32(24, d.length, true); c.setUint16(28, nm.length, true); c.setUint32(42, off, true);
      cen.push(new Uint8Array(c.buffer), nm);
      off += 30 + nm.length + d.length;
    });
    var csize = cen.reduce(function (a, x) { return a + x.length; }, 0), e = new DataView(new ArrayBuffer(22));
    e.setUint32(0, 0x06054b50, true); e.setUint16(8, list.length, true); e.setUint16(10, list.length, true); e.setUint32(12, csize, true); e.setUint32(16, off, true);
    return new Blob(parts.concat(cen, [new Uint8Array(e.buffer)]), { type: MIME });
  }
  function x(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }).replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, ''); }
  function colName(i) { var s = ''; i += 1; while (i > 0) { s = String.fromCharCode(65 + (i - 1) % 26) + s; i = Math.floor((i - 1) / 26); } return s; }
  function blob(rows, sheet) {
    var body = rows.map(function (r, ri) {
      return '<row r="' + (ri + 1) + '">' + r.map(function (v, ci) {
        var ref = colName(ci) + (ri + 1);
        if (v === '' || v == null) return '';
        if (typeof v === 'number' && isFinite(v)) return '<c r="' + ref + '"><v>' + v + '</v></c>';
        return '<c r="' + ref + '" t="inlineStr"><is><t xml:space="preserve">' + x(v) + '</t></is></c>';
      }).join('') + '</row>';
    }).join('');
    var H = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
    return zip([
      ['[Content_Types].xml', H + '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/></Types>'],
      ['_rels/.rels', H + '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>'],
      ['xl/workbook.xml', H + '<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="' + x(sheet || 'Sheet1') + '" sheetId="1" r:id="rId1"/></sheets></workbook>'],
      ['xl/_rels/workbook.xml.rels', H + '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/></Relationships>'],
      ['xl/worksheets/sheet1.xml', H + '<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData>' + body + '</sheetData></worksheet>']
    ]);
  }
  function download(name, rows, sheet) {
    var a = document.createElement('a'), url = URL.createObjectURL(blob(rows, sheet));
    a.href = url; a.download = name; document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 2000);
  }
  window.XL = { read: read, blob: blob, download: download, MIME: MIME };
})();
