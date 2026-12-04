/* =========================================================
   utils.js — DOM, 날짜, 숫자 포맷, 다운로드 공통 함수
   ========================================================= */
(function (global) {
  'use strict';
  const U = {};

  /* ---------- DOM ---------- */
  U.$ = (s, r = document) => r.querySelector(s);
  U.$$ = (s, r = document) => Array.from(r.querySelectorAll(s));

  /**
   * h('div', {class:'x', onclick:fn, text:'안전한 텍스트'}, child1, child2)
   * - 텍스트는 항상 textContent로 들어갑니다(업로드 데이터 XSS 방지).
   * - html 속성은 내부에서 만든 정적 SVG 아이콘에만 사용합니다.
   */
  U.h = function (tag, attrs, ...children) {
    const el = document.createElement(tag);
    if (attrs) {
      for (const k in attrs) {
        const v = attrs[k];
        if (v == null || v === false) continue;
        if (k === 'class') el.className = v;
        else if (k === 'text') el.textContent = v;
        else if (k === 'html') el.innerHTML = v;
        else if (k === 'style' && typeof v === 'object') Object.assign(el.style, v);
        else if (k === 'dataset') Object.assign(el.dataset, v);
        else if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2), v);
        else if (v === true) el.setAttribute(k, '');
        else el.setAttribute(k, v);
      }
    }
    U.append(el, children);
    return el;
  };
  U.append = function (el, children) {
    for (const c of children.flat(Infinity)) {
      if (c == null || c === false) continue;
      el.appendChild(c instanceof Node ? c : document.createTextNode(String(c)));
    }
    return el;
  };
  U.svg = function (tag, attrs) {
    const el = document.createElementNS('http://www.w3.org/2000/svg', tag);
    if (attrs) for (const k in attrs) if (attrs[k] != null) el.setAttribute(k, attrs[k]);
    return el;
  };
  U.clear = (el) => { while (el.firstChild) el.removeChild(el.firstChild); return el; };

  /* ---------- 날짜 (YYYY-MM-DD 문자열 키, UTC 기준 연산으로 시간대 오차 제거) ---------- */
  const pad = (n) => String(n).padStart(2, '0');
  U.pad = pad;
  U.dkey = (d) => `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;
  U.mkKey = (y, m, d) => {
    const dt = new Date(Date.UTC(y, m - 1, d));
    if (dt.getUTCFullYear() !== +y || dt.getUTCMonth() !== m - 1 || dt.getUTCDate() !== +d) return null;
    return U.dkey(dt);
  };
  U.dparse = (k) => new Date(Date.UTC(+k.slice(0, 4), +k.slice(5, 7) - 1, +k.slice(8, 10)));
  U.addDays = (k, n) => U.dkey(new Date(U.dparse(k).getTime() + n * 864e5));
  U.diffDays = (a, b) => Math.round((U.dparse(b) - U.dparse(a)) / 864e5); // b - a
  U.weekday = (k) => U.dparse(k).getUTCDay(); // 0=일
  U.weekStart = (k) => U.addDays(k, -((U.weekday(k) + 6) % 7)); // 월요일 시작
  U.monthKey = (k) => k.slice(0, 7);
  U.addMonths = (mk, n) => {
    let y = +mk.slice(0, 4), m = +mk.slice(5, 7) + n;
    while (m > 12) { m -= 12; y++; }
    while (m < 1) { m += 12; y--; }
    return `${y}-${pad(m)}`;
  };
  U.daysInMonth = (mk) => new Date(Date.UTC(+mk.slice(0, 4), +mk.slice(5, 7), 0)).getUTCDate();
  U.rangeDays = (a, b) => {
    const out = [];
    if (!a || !b || a > b) return out;
    let k = a, guard = 0;
    while (k <= b && guard++ < 4000) { out.push(k); k = U.addDays(k, 1); }
    return out;
  };
  U.WD = ['일', '월', '화', '수', '목', '금', '토'];
  U.todayKey = () => {
    const d = new Date();
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  };
  U.fmtDate = (k, style) => {
    if (!k) return '–';
    const y = k.slice(0, 4), m = +k.slice(5, 7), d = +k.slice(8, 10);
    switch (style) {
      case 'md': return `${m}/${d}`;
      case 'mdw': return `${m}/${d}(${U.WD[U.weekday(k)]})`;
      case 'kmd': return `${m}월 ${d}일`;
      case 'kmdw': return `${m}월 ${d}일 (${U.WD[U.weekday(k)]})`;
      case 'ym': return `${y}.${pad(m)}`;
      case 'kym': return `${y}년 ${m}월`;
      case 'dot': return `${y}.${pad(m)}.${pad(d)}`;
      default: return k;
    }
  };

  /* ---------- 숫자 ---------- */
  const nf = new Intl.NumberFormat('ko-KR');
  U.n = (v) => (v == null || !isFinite(v)) ? '–' : nf.format(Math.round(v));
  U.n1 = (v) => (v == null || !isFinite(v)) ? '–' : (Math.round(v * 10) / 10).toLocaleString('ko-KR', { maximumFractionDigits: 1 });
  U.won = (v) => (v == null || !isFinite(v)) ? '–' : '₩' + nf.format(Math.round(v));
  /** 한국식 축약: ₩8,500 / ₩364.9만 / ₩1.23억 */
  U.wonShort = (v) => {
    if (v == null || !isFinite(v)) return '–';
    const s = v < 0 ? '-' : '', a = Math.abs(v);
    if (a < 1e4) return s + '₩' + nf.format(Math.round(a));
    if (a < 1e8) {
      const m = a / 1e4;
      return s + '₩' + (m >= 1000 ? nf.format(Math.round(m)) : (Math.round(m * 10) / 10).toLocaleString('ko-KR')) + '만';
    }
    return s + '₩' + (Math.round(a / 1e6) / 100).toLocaleString('ko-KR') + '억';
  };
  /** 축 눈금용(통화 기호 없음) */
  U.axisNum = (v, isWon) => {
    if (v === 0) return '0';
    const a = Math.abs(v);
    if (isWon) {
      if (a >= 1e8) return (Math.round(v / 1e6) / 100) + '억';
      if (a >= 1e4) return nf.format(Math.round(v / 1e4 * 10) / 10) + '만';
      return nf.format(v);
    }
    if (a >= 1e4) return (Math.round(v / 1e3) / 10) + '만';
    return nf.format(v);
  };
  U.pct = (v, d = 1) => (v == null || !isFinite(v)) ? '–' : (v * 100).toFixed(d) + '%';
  U.signedPct = (v, d = 1) => (v == null || !isFinite(v)) ? '–' : (v > 0 ? '+' : v < 0 ? '−' : '') + Math.abs(v * 100).toFixed(d) + '%';
  U.signedPP = (v, d = 1) => (v == null || !isFinite(v)) ? '–' : (v > 0 ? '+' : v < 0 ? '−' : '') + Math.abs(v * 100).toFixed(d) + '%p';
  U.sum = (arr, f) => { let s = 0; for (const x of arr) { const v = f ? f(x) : x; if (v) s += v; } return s; };
  U.avg = (arr, f) => arr.length ? U.sum(arr, f) / arr.length : null;
  U.median = (vals) => {
    const a = vals.filter((v) => v != null && isFinite(v)).sort((x, y) => x - y);
    if (!a.length) return null;
    const m = Math.floor(a.length / 2);
    return a.length % 2 ? a[m] : (a[m - 1] + a[m]) / 2;
  };
  U.groupBy = (arr, keyFn) => {
    const m = new Map();
    for (const x of arr) {
      const k = keyFn(x);
      if (!m.has(k)) m.set(k, []);
      m.get(k).push(x);
    }
    return m;
  };
  U.niceStep = (raw) => {
    if (raw <= 0) return 1;
    const p = Math.pow(10, Math.floor(Math.log10(raw)));
    const f = raw / p;
    return (f <= 1 ? 1 : f <= 2 ? 2 : f <= 2.5 ? 2.5 : f <= 5 ? 5 : 10) * p;
  };
  /** 0부터 시작하는 깔끔한 눈금 */
  U.niceTicks = (max, count = 4, integer = true) => {
    if (!max || max <= 0) return [0, 1];
    let step = U.niceStep(max / count);
    if (integer && step < 1) step = 1;
    const top = Math.ceil(max / step) * step;
    const ticks = [];
    for (let v = 0; v <= top + step * 1e-9; v += step) ticks.push(Math.round(v * 1e6) / 1e6);
    return ticks;
  };

  /* ---------- 개인정보 마스킹 ---------- */
  U.mask = (s) => {
    if (s == null || s === '') return '';
    const t = String(s).trim();
    if (t.includes('*')) return t;
    const a = Array.from(t);
    if (a.length <= 2) return a[0] + '*';
    return a[0] + '*'.repeat(a.length - 2) + a[a.length - 1];
  };

  /* ---------- 다운로드 ---------- */
  U.csvCell = (v) => {
    if (v == null) return '';
    const s = String(v);
    return /[",\n\r]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
  };
  U.toCSV = (headers, rows) =>
    '﻿' + [headers, ...rows].map((r) => r.map(U.csvCell).join(',')).join('\r\n');
  U.download = (name, text, mime = 'text/csv;charset=utf-8') => {
    if (global.STAY_PREVIEW) {
      // 미리보기(샌드박스) 환경은 파일 저장을 막으므로 안내만 표시
      const t = document.getElementById('toast');
      if (t) { t.textContent = `미리보기에서는 파일 저장이 차단됩니다 (${name}). GitHub Pages에 배포하면 정상 동작합니다.`; t.classList.add('show'); setTimeout(() => t.classList.remove('show'), 3500); }
      return;
    }
    const blob = new Blob([text], { type: mime });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = name;
    document.body.appendChild(a);
    a.click();
    setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 500);
  };

  U.debounce = (fn, ms) => {
    let t;
    return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); };
  };

  /* ---------- 저장소(사용 불가 환경 대비 try/catch) ---------- */
  U.store = {
    get(k, fallback) {
      try { const v = localStorage.getItem(k); return v == null ? fallback : JSON.parse(v); } catch (e) { return fallback; }
    },
    set(k, v) {
      try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch (e) { return false; }
    },
    del(k) { try { localStorage.removeItem(k); } catch (e) { /* noop */ } },
  };

  global.U = U;
})(window);
