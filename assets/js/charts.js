/* =========================================================
   charts.js — 의존성 없는 SVG/HTML 차트 컴포넌트
   라인·영역 / 필(pill) 막대 / 얇은 누적막대 / 수평 랭킹 / 비율 행 /
   세그먼트 막대 / 워터폴 / 캘린더 히트맵 / 데이터 테이블 / 카드(표 보기)
   ========================================================= */
(function (global) {
  'use strict';
  const U = global.U, I = global.ICONS;
  const h = U.h;
  const C = {};
  let uid = 0;

  /* ---------------- Tooltip ----------------
     - 마우스: 올리면 표시, 벗어나면 숨김 (포인터를 따라감)
     - 터치: 탭하면 요소 위에 고정 표시, 같은 요소를 다시 탭하거나 다른 곳을 탭하면 숨김.
             손가락으로 스크롤하는 동안에는 표시하지 않음
     - 키보드: 포커스(Tab)일 때만 표시
     - 공통: 페이지·가로 스크롤, 화면 크기 변경, 탭 전환 시 즉시 숨김 → 화면을 따라다니지 않음 */
  let tipEl = null;
  let owner = null;          // { el, onLeave }  현재 툴팁을 띄운 요소
  let lastPointer = 'mouse'; // 마지막 입력 방식
  let shownAt = 0;           // 표시 시각 (직전 스크롤 이벤트가 늦게 도착해 바로 닫히는 것 방지)
  function tip() {
    if (!tipEl) tipEl = document.getElementById('tooltip') || document.body.appendChild(h('div', { class: 'tooltip', id: 'tooltip', role: 'tooltip' }));
    return tipEl;
  }
  function fill(content) {
    const el = U.clear(tip());
    if (content.title) el.appendChild(h('div', { class: 'tt-title', text: content.title }));
    (content.rows || []).forEach((r) => {
      el.appendChild(h('div', { class: 'tt-row' },
        r.color ? h('span', { class: 'tt-key tt-key-' + (r.key || 'line'), style: { background: r.color } }) : h('span', { class: 'tt-key tt-key-none' }),
        h('strong', { class: 'tt-val', text: r.value }),
        h('span', { class: 'tt-lab', text: r.label || '' })));
    });
    if (content.foot) el.appendChild(h('div', { class: 'tt-foot', text: content.foot }));
    el.classList.toggle('touch', lastPointer === 'touch');
    el.classList.add('show');
    shownAt = performance.now();
    return el;
  }
  function place(el, left, top) {
    const r = el.getBoundingClientRect();
    left = Math.max(8, Math.min(window.innerWidth - r.width - 8, left));
    top = Math.max(8, Math.min(window.innerHeight - r.height - 8, top));
    el.style.left = left + 'px';
    el.style.top = top + 'px';
  }
  function setOwner(el, onLeave) {
    if (owner && owner.el !== el && owner.onLeave) { const o = owner; owner = null; o.onLeave(); }
    owner = { el, onLeave };
  }
  /** 포인터 옆에 표시 (마우스) */
  C.showTip = function (x, y, content) {
    const el = fill(content);
    const r = el.getBoundingClientRect();
    let left = x + 14, top = y - r.height - 12;
    if (left + r.width > window.innerWidth - 8) left = x - r.width - 14;
    if (top < 8) top = y + 16;
    place(el, left, top);
  };
  /** 요소(사각형) 위쪽 가운데에 고정 표시 (터치·키보드). 위에 자리가 없으면 아래 */
  C.showTipAt = function (rect, content) {
    const el = fill(content);
    const r = el.getBoundingClientRect();
    let top = rect.top - r.height - 10;
    if (top < 8) top = rect.bottom + 10;
    place(el, rect.left + rect.width / 2 - r.width / 2, top);
  };
  C.hideTip = () => {
    if (tipEl) tipEl.classList.remove('show');
    if (owner) { const o = owner; owner = null; if (o.onLeave) o.onLeave(); }
  };
  C.tipOwnedBy = (el) => !!owner && owner.el === el && tipEl && tipEl.classList.contains('show');
  C.isTouch = () => lastPointer === 'touch';
  C.setTipOwner = setOwner;

  // 전역: 입력 방식 추적, 바깥 탭·스크롤·크기 변경 시 숨김
  document.addEventListener('pointerdown', (e) => {
    lastPointer = e.pointerType === 'touch' ? 'touch' : 'mouse';
    if (owner && !(owner.el && owner.el.contains(e.target))) C.hideTip();
  }, true);
  document.addEventListener('scroll', () => {
    if (tipEl && tipEl.classList.contains('show') && performance.now() - shownAt > 60) C.hideTip();
  }, { capture: true, passive: true });
  window.addEventListener('resize', () => C.hideTip(), { passive: true });
  document.addEventListener('visibilitychange', () => { if (document.hidden) C.hideTip(); });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') C.hideTip(); });

  const isKeyboardFocus = (el) => { try { return el.matches(':focus-visible'); } catch (e) { return false; } };

  /** 요소에 툴팁 연결 */
  C.bindTip = function (el, getContent, onEnter, onLeave) {
    const showMouse = (e) => { setOwner(el, onLeave); C.showTip(e.clientX, e.clientY, getContent()); };
    el.addEventListener('pointerenter', (e) => { if (e.pointerType === 'touch') return; onEnter && onEnter(); showMouse(e); });
    el.addEventListener('pointermove', (e) => { if (e.pointerType === 'touch') return; showMouse(e); });
    el.addEventListener('pointerleave', (e) => { if (e.pointerType === 'touch') return; if (owner && owner.el === el) C.hideTip(); });
    // 터치: 탭(click)으로만 열고 닫음 — 스크롤 제스처에서는 click이 생기지 않음
    el.addEventListener('click', () => {
      if (lastPointer !== 'touch') return;
      if (C.tipOwnedBy(el)) { C.hideTip(); return; }
      setOwner(el, onLeave);
      onEnter && onEnter();
      C.showTipAt(el.getBoundingClientRect(), getContent());
    });
    // 키보드 포커스일 때만 (탭으로 생긴 포커스는 무시)
    el.addEventListener('focus', () => {
      if (!isKeyboardFocus(el)) return;
      setOwner(el, onLeave);
      onEnter && onEnter();
      C.showTipAt(el.getBoundingClientRect(), getContent());
    });
    el.addEventListener('blur', () => { if (owner && owner.el === el) C.hideTip(); });
  };

  C.empty = (host, text) => {
    U.clear(host).appendChild(h('div', { class: 'empty' }, h('span', { class: 'empty-ico', html: I.info }), h('span', { text: text || '조건에 맞는 데이터가 없습니다' })));
  };

  /* ---------------- 경로 헬퍼 ---------------- */
  function monotone(pts) {
    const n = pts.length;
    if (!n) return '';
    if (n === 1) return `M${pts[0][0]},${pts[0][1]}`;
    if (n === 2) return `M${pts[0][0]},${pts[0][1]}L${pts[1][0]},${pts[1][1]}`;
    const dx = [], m = [];
    for (let i = 0; i < n - 1; i++) { dx[i] = pts[i + 1][0] - pts[i][0]; m[i] = (pts[i + 1][1] - pts[i][1]) / dx[i]; }
    const t = [m[0]];
    for (let i = 1; i < n - 1; i++) {
      if (m[i - 1] * m[i] <= 0) t[i] = 0;
      else { const w1 = 2 * dx[i] + dx[i - 1], w2 = dx[i] + 2 * dx[i - 1]; t[i] = (w1 + w2) / (w1 / m[i - 1] + w2 / m[i]); }
    }
    t[n - 1] = m[n - 2];
    let d = `M${pts[0][0]},${pts[0][1]}`;
    for (let i = 0; i < n - 1; i++) {
      const k = dx[i] / 3;
      d += `C${pts[i][0] + k},${pts[i][1] + t[i] * k} ${pts[i + 1][0] - k},${pts[i + 1][1] - t[i + 1] * k} ${pts[i + 1][0]},${pts[i + 1][1]}`;
    }
    return d;
  }
  /** 위쪽 모서리만 둥근 막대 (기준선 쪽은 직각) */
  function barPath(x, y, w, hgt, r) {
    if (hgt <= 0 || w <= 0) return '';
    r = Math.max(0, Math.min(r, w / 2, hgt));
    return `M${x},${y + hgt}V${y + r}Q${x},${y} ${x + r},${y}H${x + w - r}Q${x + w},${y} ${x + w},${y + r}V${y + hgt}Z`;
  }
  const cssVar = (name) => getComputedStyle(document.documentElement).getPropertyValue(name).trim();
  C.color = (c) => (c && c.startsWith('--') ? cssVar(c) : c);

  /* ---------------- 라인 / 영역 / 막대 (시계열) ----------------
     o = {labels, series:[{name, color, values, area}], type:'line'|'bar',
          fmtX(label,i), fmtTipX(label,i), fmtY(v), won:boolean, height} */
  C.line = function (host, o) {
    U.clear(host);
    const labels = o.labels || [];
    const series = (o.series || []).filter((s) => !s.hidden);
    const n = labels.length;
    if (!n || !series.length) return C.empty(host);
    const W = Math.max(280, Math.floor(host.clientWidth || 600));
    const H = o.height || 260;
    const isBar = o.type === 'bar';
    const fmtY = o.fmtY || U.n;
    const axisY = (v) => U.axisNum(v, o.won);
    let max = 0;
    series.forEach((s) => s.values.forEach((v) => { if (v > max) max = v; }));
    const ticks = U.niceTicks(max || 1, 4);
    const top = ticks[ticks.length - 1] || 1;
    const yLabW = Math.max(...ticks.map((t) => axisY(t).length)) * 7 + 12;
    const pad = { l: Math.max(30, yLabW), r: 18, t: 30, b: 30 };
    const iw = W - pad.l - pad.r, ih = H - pad.t - pad.b;
    const band = iw / n;
    const x = isBar ? (i) => pad.l + band * (i + 0.5) : (i) => (n === 1 ? pad.l + iw / 2 : pad.l + (iw * i) / (n - 1));
    const y = (v) => pad.t + ih - ((v || 0) / top) * ih;
    const colors = series.map((s) => C.color(s.color));
    const svg = U.svg('svg', { width: W, height: H, viewBox: `0 0 ${W} ${H}`, class: 'chart-svg', role: 'img', tabindex: 0, 'aria-label': o.aria || '시계열 차트 — 좌우 화살표로 값 탐색' });

    const defs = U.svg('defs');
    svg.appendChild(defs);
    // 눈금
    const gGrid = U.svg('g', { class: 'g-grid' });
    ticks.forEach((t) => {
      gGrid.appendChild(U.svg('line', { x1: pad.l, x2: W - pad.r, y1: y(t), y2: y(t), class: t === 0 ? 'axis-base' : 'grid' }));
      const tx = U.svg('text', { x: pad.l - 10, y: y(t) + 4, 'text-anchor': 'end', class: 'tick' });
      tx.textContent = axisY(t);
      gGrid.appendChild(tx);
    });
    svg.appendChild(gGrid);
    // x 라벨
    const fmtX = o.fmtX || ((l) => l);
    const maxLabels = Math.max(2, Math.floor(iw / (o.xLabelW || 60)));
    const step = Math.max(1, Math.ceil(n / maxLabels));
    const gx = U.svg('g', { class: 'g-x' });
    for (let i = 0; i < n; i += step) {
      if (!isBar) gx.appendChild(U.svg('line', { x1: x(i), x2: x(i), y1: pad.t, y2: pad.t + ih, class: 'vgrid' }));
      const tx = U.svg('text', { x: x(i), y: H - 8, 'text-anchor': 'middle', class: 'tick tick-x' });
      tx.textContent = fmtX(labels[i], i);
      gx.appendChild(tx);
    }
    svg.appendChild(gx);

    const gData = U.svg('g', { class: 'g-data' });
    const barEls = [];
    if (isBar) {
      const k = series.length, gap = 2;
      const bw = Math.max(2, Math.min(24, (band * 0.66 - gap * (k - 1)) / k));
      for (let i = 0; i < n; i++) {
        const tot = k * bw + gap * (k - 1);
        const g = U.svg('g', { class: 'bar-g' });
        series.forEach((s, si) => {
          const v = s.values[i] || 0;
          const bx = x(i) - tot / 2 + si * (bw + gap);
          const p = barPath(bx, y(v), bw, pad.t + ih - y(v), Math.min(4, bw / 2));
          if (p) g.appendChild(U.svg('path', { d: p, fill: colors[si] }));
        });
        gData.appendChild(g);
        barEls.push(g);
      }
    } else {
      series.forEach((s, si) => {
        const pts = s.values.map((v, i) => [x(i), y(v)]);
        const d = monotone(pts);
        if (s.area) {
          const id = 'g' + (++uid);
          const lg = U.svg('linearGradient', { id, x1: 0, y1: 0, x2: 0, y2: 1 });
          lg.appendChild(U.svg('stop', { offset: '0%', 'stop-color': colors[si], 'stop-opacity': 0.16 }));
          lg.appendChild(U.svg('stop', { offset: '100%', 'stop-color': colors[si], 'stop-opacity': 0 }));
          defs.appendChild(lg);
          gData.appendChild(U.svg('path', { d: `${d}L${x(n - 1)},${pad.t + ih}L${x(0)},${pad.t + ih}Z`, fill: `url(#${id})`, stroke: 'none' }));
        }
        gData.appendChild(U.svg('path', { d, fill: 'none', stroke: colors[si], 'stroke-width': 2, 'stroke-linejoin': 'round', 'stroke-linecap': 'round', class: 'series-line' }));
      });
      // 선택적 마커: 1번 계열의 최댓값 + 마지막 값
      const s0 = series[0];
      let mi = 0;
      s0.values.forEach((v, i) => { if ((v || 0) > (s0.values[mi] || 0)) mi = i; });
      const marks = new Set([mi, n - 1]);
      marks.forEach((i) => {
        if (n < 2 && i !== mi) return;
        gData.appendChild(U.svg('circle', { cx: x(i), cy: y(s0.values[i]), r: 5, stroke: colors[0], 'stroke-width': 3, class: 'mark' }));
      });
      if ((s0.values[mi] || 0) > 0) {
        const lx = Math.min(Math.max(x(mi), pad.l + 20), W - pad.r - 20);
        const t = U.svg('text', { x: lx, y: y(s0.values[mi]) - 12, 'text-anchor': 'middle', class: 'mark-label' });
        t.textContent = fmtY(s0.values[mi]);
        gData.appendChild(t);
      }
    }
    svg.appendChild(gData);

    // 호버 레이어
    const gHover = U.svg('g', { class: 'g-hover', style: 'pointer-events:none' });
    const cross = U.svg('line', { y1: pad.t - 6, y2: pad.t + ih, class: 'crosshair', opacity: 0 });
    gHover.appendChild(cross);
    const dots = series.map((s, si) => {
      const c = U.svg('circle', { r: 4.5, fill: colors[si], 'stroke-width': 2, opacity: 0, class: 'hdot' });
      gHover.appendChild(c);
      return c;
    });
    svg.appendChild(gHover);
    const overlay = U.svg('rect', { x: pad.l - 6, y: pad.t - 10, width: iw + 12, height: ih + 10, fill: 'transparent' });
    svg.appendChild(overlay);
    const fmtTipX = o.fmtTipX || fmtX;
    let cur = -1;
    function clearMarks() {
      cur = -1;
      cross.setAttribute('opacity', 0);
      dots.forEach((d) => d.setAttribute('opacity', 0));
      barEls.forEach((g) => g.classList.remove('dim'));
    }
    /** mode: 'mouse' = 포인터 옆, 'anchor' = 데이터 지점 위에 고정(터치·키보드) */
    function showAt(i, mode, cx, cy) {
      cur = i;
      if (isBar) barEls.forEach((g, gi) => g.classList.toggle('dim', gi !== i));
      else {
        cross.setAttribute('x1', x(i)); cross.setAttribute('x2', x(i)); cross.setAttribute('opacity', 1);
        dots.forEach((d, si) => { d.setAttribute('cx', x(i)); d.setAttribute('cy', y(series[si].values[i])); d.setAttribute('opacity', 1); });
      }
      const rows = series.map((s, si) => ({ color: colors[si], label: s.name, value: fmtY(s.values[i] || 0), key: isBar ? 'rect' : 'line' }));
      const content = { title: fmtTipX(labels[i], i), rows };
      C.setTipOwner(svg, clearMarks);
      if (mode === 'mouse') C.showTip(cx, cy, content);
      else {
        const br = svg.getBoundingClientRect();
        const sx = br.width / W;
        const px = br.left + x(i) * sx, py = br.top + y(Math.max(...series.map((s) => s.values[i] || 0))) * sx;
        C.showTipAt({ left: px - 6, right: px + 6, width: 12, top: py - 6, bottom: py + 6, height: 12 }, content);
      }
    }
    const hide = () => { if (C.tipOwnedBy(svg)) C.hideTip(); else clearMarks(); };
    const idxAt = (clientX) => {
      const br = svg.getBoundingClientRect();
      const px = (clientX - br.left) * (W / br.width);
      if (isBar) return Math.max(0, Math.min(n - 1, Math.floor((px - pad.l) / band)));
      return n === 1 ? 0 : Math.max(0, Math.min(n - 1, Math.round(((px - pad.l) / iw) * (n - 1))));
    };
    overlay.addEventListener('pointermove', (e) => { if (e.pointerType !== 'touch') showAt(idxAt(e.clientX), 'mouse', e.clientX, e.clientY); });
    overlay.addEventListener('pointerleave', (e) => { if (e.pointerType !== 'touch') hide(); });
    // 터치: 탭한 위치의 값 표시, 같은 지점을 다시 탭하면 닫기
    overlay.addEventListener('click', (e) => {
      if (!C.isTouch()) return;
      const i = idxAt(e.clientX);
      if (C.tipOwnedBy(svg) && i === cur) { C.hideTip(); return; }
      showAt(i, 'anchor');
    });
    svg.addEventListener('keydown', (e) => {
      if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
        e.preventDefault();
        const ni = cur < 0 ? n - 1 : Math.max(0, Math.min(n - 1, cur + (e.key === 'ArrowRight' ? 1 : -1)));
        showAt(ni, 'anchor');
      } else if (e.key === 'Escape') hide();
    });
    svg.addEventListener('focus', () => { if (isKeyboardFocus(svg)) showAt(cur < 0 ? n - 1 : cur, 'anchor'); });
    svg.addEventListener('blur', hide);
    host.appendChild(svg);
  };

  /* ---------------- 필(pill) 막대 — 레퍼런스 'Device Traffic' 스타일 ----------------
     o = {items:[{label, value, sub, tipRows}], accent, fmt, height, active, valueLabel} */
  C.pills = function (host, o) {
    U.clear(host);
    const items = o.items || [];
    if (!items.length || items.every((it) => !it.value)) return C.empty(host);
    const fmt = o.fmt || U.n;
    const H = o.height || 168;
    const max = Math.max(...items.map((it) => it.value || 0), 1);
    let def = o.active;
    if (def == null) { def = 0; items.forEach((it, i) => { if ((it.value || 0) > (items[def].value || 0)) def = i; }); }
    const wrap = h('div', { class: 'pills accent-' + (o.accent || 'brand'), style: { '--track-h': H + 'px' } });
    const cols = [];
    const setActive = (i) => cols.forEach((c, ci) => c.classList.toggle('is-active', ci === i));
    items.forEach((it, i) => {
      const v = it.value || 0;
      const ph = v > 0 ? Math.max(14, (v / max) * (H - 44)) : 4;
      const col = h('div', { class: 'pill-col', tabindex: 0, role: 'img', 'aria-label': `${it.label} ${fmt(v)}${it.sub ? ' · ' + it.sub : ''}` },
        h('div', { class: 'pill-track' },
          h('div', { class: 'pill-bubble', text: fmt(v) }),
          h('div', { class: 'pill' + (v ? '' : ' is-zero'), style: { height: ph + 'px' } })),
        h('div', { class: 'pill-label', text: it.label, title: it.label }),
        it.sub != null ? h('div', { class: 'pill-sub', text: it.sub }) : null);
      C.bindTip(col, () => ({
        title: it.label,
        rows: [{ label: o.valueLabel || '', value: fmt(v) }].concat(it.tipRows || []),
      }), () => setActive(i), () => setActive(def));
      cols.push(col);
      wrap.appendChild(col);
    });
    setActive(def);
    host.appendChild(wrap);
  };

  /* ---------------- 얇은 누적 막대 — 'Product Traffic' 스타일 ----------------
     o = {labels, keys:[{key,name,color}], rows:[{key:value}], fmtX, fmtTipX, height, fmt} */
  C.stack = function (host, o) {
    U.clear(host);
    const labels = o.labels || [], n = labels.length;
    const keys = (o.keys || []).filter((k) => !(o.hidden && o.hidden.has(k.key)));
    if (!n || !keys.length) return C.empty(host);
    const fmt = o.fmt || U.n;
    const W = Math.max(280, Math.floor(host.clientWidth || 600));
    const H = o.height || 240;
    const totals = o.rows.map((r) => keys.reduce((s, k) => s + (r[k.key] || 0), 0));
    const ticks = U.niceTicks(Math.max(...totals, 1), 4);
    const top = ticks[ticks.length - 1];
    const yLabW = Math.max(...ticks.map((t) => U.axisNum(t, o.won).length)) * 7 + 12;
    const pad = { l: Math.max(28, yLabW), r: 12, t: 16, b: 30 };
    const iw = W - pad.l - pad.r, ih = H - pad.t - pad.b;
    const band = iw / n;
    const bw = Math.max(3, Math.min(12, band * 0.46));
    const GAP = 2;
    const y = (v) => pad.t + ih - (v / top) * ih;
    const colors = keys.map((k) => C.color(k.color));
    const svg = U.svg('svg', { width: W, height: H, viewBox: `0 0 ${W} ${H}`, class: 'chart-svg', role: 'img', 'aria-label': o.aria || '누적 막대 차트' });
    ticks.forEach((t) => {
      svg.appendChild(U.svg('line', { x1: pad.l, x2: W - pad.r, y1: y(t), y2: y(t), class: t === 0 ? 'axis-base' : 'grid' }));
      const tx = U.svg('text', { x: pad.l - 10, y: y(t) + 4, 'text-anchor': 'end', class: 'tick' });
      tx.textContent = U.axisNum(t, o.won);
      svg.appendChild(tx);
    });
    const fmtX = o.fmtX || ((l) => l);
    const maxLabels = Math.max(2, Math.floor(iw / (o.xLabelW || 54)));
    const step = Math.max(1, Math.ceil(n / maxLabels));
    for (let i = 0; i < n; i += step) {
      const tx = U.svg('text', { x: pad.l + band * (i + 0.5), y: H - 8, 'text-anchor': 'middle', class: 'tick tick-x' });
      tx.textContent = fmtX(labels[i], i);
      svg.appendChild(tx);
    }
    const groups = [];
    const fmtTipX = o.fmtTipX || fmtX;
    for (let i = 0; i < n; i++) {
      const g = U.svg('g', { class: 'bar-g', tabindex: 0, role: 'img' });
      const cx = pad.l + band * (i + 0.5);
      let cursor = pad.t + ih;
      const visible = keys.map((k, ki) => ({ k, ki, v: o.rows[i][k.key] || 0 })).filter((s) => s.v > 0);
      visible.forEach((s, vi) => {
        if (vi > 0) cursor -= GAP;
        const hh = Math.max(1.5, (s.v / top) * ih);
        const isTop = vi === visible.length - 1;
        const p = isTop ? barPath(cx - bw / 2, cursor - hh, bw, hh, Math.min(3, bw / 2)) : `M${cx - bw / 2},${cursor}V${cursor - hh}H${cx + bw / 2}V${cursor}Z`;
        g.appendChild(U.svg('path', { d: p, fill: colors[s.ki] }));
        cursor -= hh;
      });
      g.appendChild(U.svg('rect', { x: pad.l + band * i, y: pad.t, width: band, height: ih, fill: 'transparent' }));
      g.setAttribute('aria-label', `${fmtTipX(labels[i], i)} 합계 ${fmt(totals[i])}`);
      C.bindTip(g, () => ({
        title: fmtTipX(labels[i], i),
        rows: keys.map((k, ki) => ({ color: colors[ki], key: 'rect', label: k.name, value: fmt(o.rows[i][k.key] || 0) })),
        foot: `합계 ${fmt(totals[i])}`,
      }), () => { svg.classList.add('is-hovering'); g.classList.add('active'); }, () => { svg.classList.remove('is-hovering'); g.classList.remove('active'); });
      svg.appendChild(g);
      groups.push(g);
    }
    if (o.marker && o.marker.index >= 0 && o.marker.index < n) {
      const mx = pad.l + band * (o.marker.index + 0.5);
      const gm = U.svg('g', { class: 'ref-mark', style: 'pointer-events:none' });
      gm.appendChild(U.svg('line', { x1: mx, x2: mx, y1: pad.t - 2, y2: pad.t + ih, class: 'ref-line' }));
      const tx = U.svg('text', { x: mx + 5, y: pad.t + 8, class: 'ref-text' });
      tx.textContent = o.marker.label || '';
      gm.appendChild(tx);
      svg.insertBefore(gm, svg.firstChild.nextSibling);
    }
    host.appendChild(svg);
  };

  /* ---------------- 수평 랭킹 막대 ----------------
     o = {items:[{label, value, sub, tipRows, title}], fmt, accent, max, valueLabel, onClick} */
  C.hbars = function (host, o) {
    U.clear(host);
    const items = o.items || [];
    if (!items.length) return C.empty(host);
    const fmt = o.fmt || U.n;
    const max = o.max || Math.max(...items.map((it) => it.value || 0), 1);
    const list = h('div', { class: 'hbars accent-' + (o.accent || 'brand') });
    items.forEach((it) => {
      const v = it.value || 0;
      const row = h('div', { class: 'hbar-row' + (o.onClick ? ' clickable' : ''), tabindex: 0, role: o.onClick ? 'button' : 'img', 'aria-label': `${it.label} ${fmt(v)}` },
        h('div', { class: 'hbar-label', text: it.label, title: it.title || it.label }),
        h('div', { class: 'hbar-track' }, h('div', { class: 'hbar-fill', style: { width: Math.max(v > 0 ? 1.2 : 0, (v / max) * 100) + '%' } })),
        h('div', { class: 'hbar-val' }, h('strong', { text: fmt(v) }), it.sub ? h('span', { text: it.sub }) : null));
      C.bindTip(row, () => ({ title: it.title || it.label, rows: [{ label: o.valueLabel || '', value: fmt(v) }].concat(it.tipRows || []) }));
      if (o.onClick) {
        row.addEventListener('click', () => o.onClick(it));
        row.addEventListener('keydown', (e) => { if (e.key === 'Enter') o.onClick(it); });
      }
      list.appendChild(row);
    });
    host.appendChild(list);
  };

  /* ---------------- 비율 행 (얇은 세그먼트 막대 + 수치) ----------------
     o = {rows:[{label, parts:{key:n}, total}], keys:[{key,name,color}], metric(row)->string, metricLabel} */
  C.shareRows = function (host, o) {
    U.clear(host);
    const rows = o.rows || [];
    if (!rows.length) return C.empty(host);
    const colors = o.keys.map((k) => C.color(k.color));
    const wrap = h('div', { class: 'share' });
    wrap.appendChild(C.legend(o.keys.map((k) => ({ name: k.name, color: k.color, shape: 'rect' }))));
    const head = h('div', { class: 'share-row share-head' }, h('span', { text: o.labelHead || '구분' }), h('span'), h('span', { class: 'num', text: o.countHead || '예약' }), h('span', { class: 'num', text: o.metricLabel || '' }));
    wrap.appendChild(head);
    rows.forEach((r) => {
      const total = r.total != null ? r.total : o.keys.reduce((s, k) => s + (r.parts[k.key] || 0), 0);
      const bar = h('div', { class: 'seg-thin' });
      o.keys.forEach((k, ki) => {
        const v = r.parts[k.key] || 0;
        if (!v) return;
        const seg = h('span', { class: 'seg', tabindex: 0, style: { flexGrow: v, background: colors[ki] }, 'aria-label': `${r.label} ${k.name} ${v}건` });
        C.bindTip(seg, () => ({ title: r.label, rows: [{ color: colors[ki], key: 'rect', label: k.name, value: `${U.n(v)}${o.unit || '건'} (${U.pct(v / total)})` }] }));
        bar.appendChild(seg);
      });
      const rowEl = h('div', { class: 'share-row' + (o.onClick ? ' clickable' : ''), tabindex: o.onClick ? 0 : null, role: o.onClick ? 'button' : null, 'aria-label': o.onClick ? `${r.label} ${U.n(total)}` : null },
        h('span', { class: 'share-label', text: r.label, title: r.label }),
        bar,
        h('span', { class: 'num', text: U.n(total) }),
        h('span', { class: 'num strong', text: o.metric ? o.metric(r, total) : '' }));
      if (o.onClick) {
        rowEl.addEventListener('click', (e) => { if (C.isTouch && C.isTouch(e) && e.target.closest('.seg')) return; o.onClick(r); });
        rowEl.addEventListener('keydown', (e) => { if (e.key === 'Enter' && e.target === rowEl) o.onClick(r); });
      }
      wrap.appendChild(rowEl);
    });
    host.appendChild(wrap);
  };

  /* ---------------- 범례 ---------------- */
  C.legend = function (items, opts = {}) {
    const lg = h('div', { class: 'legend' + (opts.inline ? ' legend-inline' : '') });
    items.forEach((it) => {
      const b = h(opts.toggle ? 'button' : 'span', { class: 'lg-item' + (it.off ? ' off' : ''), type: opts.toggle ? 'button' : null, 'aria-pressed': opts.toggle ? String(!it.off) : null },
        h('span', { class: 'lg-key lg-' + (it.shape || 'dot'), style: { background: C.color(it.color) } }),
        h('span', { text: it.name }));
      if (opts.toggle) b.addEventListener('click', () => opts.toggle(it));
      lg.appendChild(b);
    });
    return lg;
  };

  /* ---------------- 세그먼트 막대(tall) — 하나의 전체를 나눔 ----------------
     o = {parts:[{label, value, color}], fmt, share:true} */
  let measureCtx = null;
  const textW = (t, font) => {
    if (!measureCtx) measureCtx = document.createElement('canvas').getContext('2d');
    measureCtx.font = font || '600 12px Pretendard, sans-serif';
    return measureCtx.measureText(t).width;
  };
  C.segbar = function (host, o) {
    U.clear(host);
    const parts = (o.parts || []).filter((p) => p.value > 0);
    const total = U.sum(parts, (p) => p.value);
    if (!total) return C.empty(host);
    const fmt = o.fmt || U.n;
    const wrap = h('div', { class: 'segbar-wrap' });
    const bar = h('div', { class: 'segbar' });
    wrap.appendChild(bar);
    host.appendChild(wrap);
    const W = bar.clientWidth || host.clientWidth || 400;
    parts.forEach((p) => {
      const share = p.value / total;
      const label = U.pct(share, share < 0.1 ? 1 : 0);
      const fits = textW(label) + 16 < W * share;
      const blk = h('span', { class: 'seg-blk' + (p.darkInk ? ' ink-dark' : ''), tabindex: 0, style: { flexGrow: p.value, background: C.color(p.color) }, 'aria-label': `${p.label} ${fmt(p.value)} (${label})` },
        fits ? h('span', { class: 'seg-blk-lab', text: label }) : null);
      C.bindTip(blk, () => ({ title: p.label, rows: [{ color: C.color(p.color), key: 'rect', label: '', value: `${fmt(p.value)} · ${label}` }] }));
      bar.appendChild(blk);
    });
    wrap.appendChild(C.legend(parts.map((p) => ({ name: `${p.label} ${fmt(p.value)}`, color: p.color, shape: 'rect' }))));
  };

  /* ---------------- 워터폴(금액 구성) ----------------
     o = {steps:[{label, value, kind:'total'|'minus'}], fmt} */
  C.waterfall = function (host, o) {
    U.clear(host);
    const steps = o.steps || [];
    const base = steps.length ? steps[0].value : 0;
    if (!base) return C.empty(host);
    const fmt = o.fmt || U.won;
    let running = base;
    const wrap = h('div', { class: 'wf' });
    steps.forEach((s, i) => {
      let left, width;
      if (s.kind === 'total') { left = 0; width = s.value / base; if (i > 0) running = s.value; }
      else { running -= s.value; left = running / base; width = s.value / base; }
      const share = s.value / base;
      const row = h('div', { class: 'wf-row', tabindex: 0 },
        h('span', { class: 'wf-label', text: s.label }),
        h('span', { class: 'wf-track' }, h('span', { class: 'wf-bar ' + (s.kind === 'total' ? 'is-total' : 'is-minus'), style: { left: left * 100 + '%', width: Math.max(s.value ? 0.6 : 0, width * 100) + '%' } })),
        h('span', { class: 'wf-val' }, h('strong', { text: (s.kind === 'minus' && s.value ? '−' : '') + fmt(s.value) }), h('span', { text: i === 0 ? '100%' : U.pct(share) })));
      C.bindTip(row, () => ({ title: s.label, rows: [{ label: '정가 대비', value: `${(s.kind === 'minus' ? '−' : '')}${fmt(s.value)} (${U.pct(share)})` }] }));
      wrap.appendChild(row);
    });
    host.appendChild(wrap);
  };

  /* ---------------- 캘린더 히트맵 ----------------
     o = {month:'YYYY-MM', values:{key:n}, tipRows(key)->rows, selected, refKey, onPick(key), unit} */
  C.calendar = function (host, o) {
    U.clear(host);
    const mk = o.month;
    const days = U.daysInMonth(mk);
    const first = mk + '-01';
    const lead = U.weekday(first);
    const vals = [];
    for (let d = 1; d <= days; d++) vals.push(o.values[`${mk}-${U.pad(d)}`] || 0);
    const max = Math.max(...vals, 0);
    const grid = h('div', { class: 'cal', role: 'grid' });
    U.WD.forEach((w, i) => grid.appendChild(h('div', { class: 'cal-wd' + (i === 0 ? ' sun' : i === 6 ? ' sat' : ''), text: w })));
    for (let i = 0; i < lead; i++) grid.appendChild(h('div', { class: 'cal-cell blank' }));
    for (let d = 1; d <= days; d++) {
      const key = `${mk}-${U.pad(d)}`;
      const v = o.values[key] || 0;
      const step = v > 0 && max > 0 ? Math.min(6, Math.max(1, Math.ceil((v / max) * 6))) : 0;
      const cell = h('button', {
        class: `cal-cell lv-${step}` + (key === o.selected ? ' selected' : '') + (key === o.refKey ? ' ref' : ''),
        type: 'button', 'aria-label': `${U.fmtDate(key, 'kmdw')} ${v}${o.unit || '건'}`,
      },
      h('span', { class: 'cal-day', text: String(d) }),
      v ? h('span', { class: 'cal-val', text: U.n(v) }) : null);
      C.bindTip(cell, () => ({ title: U.fmtDate(key, 'kmdw'), rows: o.tipRows ? o.tipRows(key) : [{ label: '', value: U.n(v) }] }));
      cell.addEventListener('click', () => o.onPick && o.onPick(key));
      grid.appendChild(cell);
    }
    host.appendChild(grid);
    const scale = h('div', { class: 'cal-scale' }, h('span', { text: '적음' }));
    for (let s = 1; s <= 6; s++) scale.appendChild(h('span', { class: `cal-sw lv-${s}` }));
    scale.appendChild(h('span', { text: `많음 (최대 ${U.n(max)}${o.unit || '건'})` }));
    host.appendChild(scale);
  };

  /* ---------------- 히트맵 (행 × 열 격자 + 위쪽 열 합계 막대 + 오른쪽 행 합계) ----------------
     o = {rows:[{label}], cols:[{label}], values:[[n]], tipRows(ri,ci)->rows, tipTitle(ri,ci),
          colTip(ci)->rows, unit, dense, labelEvery} */
  C.heatmap = function (host, o) {
    U.clear(host);
    const R = o.rows || [], K = o.cols || [], V = o.values || [];
    const unit = o.unit || '건';
    let max = 0;
    V.forEach((r) => r.forEach((v) => { if (v > max) max = v; }));
    if (!R.length || !K.length || !max) return C.empty(host, o.empty);
    const colTot = K.map((_, ci) => V.reduce((s, r) => s + (r[ci] || 0), 0));
    const rowTot = V.map((r) => r.reduce((s, v) => s + (v || 0), 0));
    const colMax = Math.max(...colTot, 1);
    const scroll = h('div', { class: 'heat-scroll' });
    const grid = h('div', { class: 'heat' + (o.dense ? ' dense' : ''), role: 'img', 'aria-label': o.aria || '히트맵', style: { gridTemplateColumns: `var(--heat-lab) repeat(${K.length}, minmax(0, 1fr)) var(--heat-tot)` } });
    if (o.labW) grid.style.setProperty('--heat-lab', o.labW + 'px');
    if (o.minW) grid.style.minWidth = o.minW + 'px';
    scroll.appendChild(grid);
    host.appendChild(scroll);
    // 셀 폭이 좁으면 숫자 숨김
    const W = Math.max(grid.clientWidth, o.minW || 620);
    const cellW = (W - (o.labW || 56) - 46) / K.length;
    if (cellW < 22) grid.classList.add('no-num');
    // 1행: 열 합계 막대
    grid.appendChild(h('div', { class: 'heat-corner', text: o.colTotLabel || '' }));
    K.forEach((k, ci) => {
      const bar = h('div', { class: 'heat-colbar' }, h('span', { style: { height: colTot[ci] ? Math.max(6, (colTot[ci] / colMax) * 100) + '%' : '0' } }));
      C.bindTip(bar, () => ({ title: k.tip || k.label, rows: o.colTip ? o.colTip(ci) : [{ label: '', value: U.n(colTot[ci]) + unit }] }));
      grid.appendChild(bar);
    });
    grid.appendChild(h('div', { class: 'heat-corner r', text: '합계' }));
    // 본문
    R.forEach((r, ri) => {
      grid.appendChild(h('div', { class: 'heat-lab' + (r.cls ? ' ' + r.cls : ''), text: r.label, title: r.title || r.label }));
      K.forEach((k, ci) => {
        const v = V[ri][ci] || 0;
        const lv = v > 0 ? Math.min(6, Math.max(1, Math.ceil((v / max) * 6))) : 0;
        const cell = h('div', { class: `heat-cell lv-${lv}` }, v ? h('span', { text: String(v) }) : null);
        C.bindTip(cell, () => ({ title: o.tipTitle ? o.tipTitle(ri, ci) : `${r.label} · ${k.label}`, rows: o.tipRows ? o.tipRows(ri, ci) : [{ label: '', value: U.n(v) + unit }] }));
        grid.appendChild(cell);
      });
      grid.appendChild(h('div', { class: 'heat-tot', text: U.n(rowTot[ri]) }));
    });
    // x 라벨
    grid.appendChild(h('div'));
    const every = o.labelEvery || (cellW < 30 ? 3 : 1);
    K.forEach((k, ci) => grid.appendChild(h('div', { class: 'heat-xlab', text: ci % every === 0 ? k.short || k.label : '' })));
    grid.appendChild(h('div'));
    const scale = h('div', { class: 'cal-scale' }, h('span', { text: '적음' }));
    for (let s2 = 1; s2 <= 6; s2++) scale.appendChild(h('span', { class: `cal-sw lv-${s2}` }));
    scale.appendChild(h('span', { text: `많음 (칸 최대 ${U.n(max)}${unit})` }));
    host.appendChild(scale);
  };

  /* ---------------- 데이터 테이블 ----------------
     o = {columns:[{key,label,align,fmt(row)->string|Node, sort(row), width, cls}], rows,
          pageSize, sortKey, sortDir, onRow(row), rowClass(row), empty} */
  C.table = function (host, o) {
    U.clear(host);
    const st = { page: 0, sortKey: o.sortKey || null, sortDir: o.sortDir || 'desc' };
    const wrap = h('div', { class: 'dtable-wrap' });
    host.appendChild(wrap);
    function sorted() {
      const rows = o.rows.slice();
      const col = o.columns.find((c) => c.key === st.sortKey);
      if (col) {
        const f = col.sort || ((r) => r[col.key]);
        rows.sort((a, b) => {
          const va = f(a), vb = f(b);
          if (va == null && vb == null) return 0;
          if (va == null) return 1;
          if (vb == null) return -1;
          const c = typeof va === 'number' && typeof vb === 'number' ? va - vb : String(va).localeCompare(String(vb), 'ko');
          return st.sortDir === 'asc' ? c : -c;
        });
      }
      return rows;
    }
    function render() {
      U.clear(wrap);
      if (!o.rows.length) { C.empty(wrap, o.empty); return; }
      const rows = sorted();
      const ps = o.pageSize || rows.length;
      const pages = Math.max(1, Math.ceil(rows.length / ps));
      st.page = Math.min(st.page, pages - 1);
      const slice = rows.slice(st.page * ps, st.page * ps + ps);
      const table = h('table', { class: 'dtable' + (o.compact ? ' compact' : '') });
      const trh = h('tr');
      o.columns.forEach((c) => {
        const sortable = c.sortable !== false;
        const th = h('th', { class: (c.align === 'right' ? 'r ' : c.align === 'center' ? 'c ' : '') + (c.cls || ''), style: c.width ? { width: c.width } : null, 'aria-sort': st.sortKey === c.key ? (st.sortDir === 'asc' ? 'ascending' : 'descending') : null });
        if (sortable) {
          const b = h('button', { type: 'button', class: 'th-btn' + (st.sortKey === c.key ? ' on' : '') }, h('span', { text: c.label }), h('span', { class: 'th-arrow', text: st.sortKey === c.key ? (st.sortDir === 'asc' ? '↑' : '↓') : '' }));
          b.addEventListener('click', () => {
            if (st.sortKey === c.key) st.sortDir = st.sortDir === 'asc' ? 'desc' : 'asc';
            else { st.sortKey = c.key; st.sortDir = c.align === 'right' ? 'desc' : 'asc'; }
            render();
          });
          th.appendChild(b);
        } else th.textContent = c.label;
        trh.appendChild(th);
      });
      table.appendChild(h('thead', null, trh));
      const tb = h('tbody');
      slice.forEach((r) => {
        const tr = h('tr', { class: (o.onRow ? 'clickable ' : '') + (o.rowClass ? o.rowClass(r) : ''), tabindex: o.onRow ? 0 : null });
        o.columns.forEach((c) => {
          const v = c.fmt ? c.fmt(r) : r[c.key];
          const td = h('td', { class: (c.align === 'right' ? 'r ' : c.align === 'center' ? 'c ' : '') + (c.cls || '') });
          if (v instanceof Node) td.appendChild(v); else td.textContent = v == null ? '–' : String(v);
          tr.appendChild(td);
        });
        if (o.onRow) {
          tr.addEventListener('click', () => o.onRow(r));
          tr.addEventListener('keydown', (e) => { if (e.key === 'Enter') o.onRow(r); });
        }
        tb.appendChild(tr);
      });
      table.appendChild(tb);
      wrap.appendChild(h('div', { class: 'dtable-scroll' }, table));
      if (pages > 1) {
        const pg = h('div', { class: 'pager' },
          h('span', { class: 'pager-info', text: `${U.n(st.page * ps + 1)}–${U.n(Math.min(rows.length, (st.page + 1) * ps))} / ${U.n(rows.length)}` }));
        const prev = h('button', { type: 'button', class: 'icon-btn sm', html: I.chevL, 'aria-label': '이전 페이지', disabled: st.page === 0 });
        const next = h('button', { type: 'button', class: 'icon-btn sm', html: I.chevR, 'aria-label': '다음 페이지', disabled: st.page >= pages - 1 });
        prev.addEventListener('click', () => { st.page--; render(); });
        next.addEventListener('click', () => { st.page++; render(); });
        pg.append(prev, h('span', { class: 'pager-num', text: `${st.page + 1} / ${pages}` }), next);
        wrap.appendChild(pg);
      }
    }
    render();
    return { render, state: st };
  };

  /* ---------------- 메뉴 팝오버 ---------------- */
  let menuEl = null;
  C.openMenu = function (anchor, items) {
    C.closeMenu();
    menuEl = h('div', { class: 'menu', role: 'menu' });
    items.forEach((it) => {
      if (it === '-') { menuEl.appendChild(h('div', { class: 'menu-sep' })); return; }
      const b = h('button', { type: 'button', class: 'menu-item', role: 'menuitem' }, it.icon ? h('span', { class: 'mi-ico', html: it.icon }) : null, h('span', { text: it.label }));
      b.addEventListener('click', () => { C.closeMenu(); it.action(); });
      menuEl.appendChild(b);
    });
    document.body.appendChild(menuEl);
    const r = anchor.getBoundingClientRect();
    const mw = menuEl.offsetWidth;
    menuEl.style.top = r.bottom + 6 + window.scrollY + 'px';
    menuEl.style.left = Math.max(8, Math.min(window.innerWidth - mw - 8, r.right - mw)) + window.scrollX + 'px';
    const first = menuEl.querySelector('button');
    if (first) first.focus();
    setTimeout(() => document.addEventListener('pointerdown', outside, { once: true }), 0);
  };
  function outside(e) { if (menuEl && !menuEl.contains(e.target)) C.closeMenu(); else if (menuEl) document.addEventListener('pointerdown', outside, { once: true }); }
  C.closeMenu = () => { if (menuEl) { menuEl.remove(); menuEl = null; } };
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') C.closeMenu(); });

  /* ---------------- 카드 ----------------
     o = {title, color, tabs:[{id,label}], tab, onTab(id), controls:[Node], headExtra:Node,
          render(body), table()->{headers, rows}, csv:'파일명', cls, sub} */
  C.card = function (o) {
    const root = h('section', { class: 'card ' + (o.cls || '') });
    const head = h('div', { class: 'card-head' });
    const left = h('div', { class: 'card-head-l' });
    if (o.tabs) {
      const tabs = h('div', { class: 'tabs', role: 'tablist' });
      o.tabs.forEach((t) => {
        const b = h('button', { type: 'button', role: 'tab', class: 'tab' + (t.id === o.tab ? ' on' : ''), 'aria-selected': String(t.id === o.tab), text: t.label });
        b.addEventListener('click', () => o.onTab && o.onTab(t.id));
        tabs.appendChild(b);
      });
      left.appendChild(tabs);
    } else {
      left.appendChild(h('h2', { class: 'card-title t-' + (o.color || 'ink'), text: o.title }));
    }
    if (o.sub) left.appendChild(h('span', { class: 'card-sub', text: o.sub }));
    head.appendChild(left);
    const right = h('div', { class: 'card-head-r' });
    (o.controls || []).forEach((c) => c && right.appendChild(c));
    let mode = 'chart';
    const body = h('div', { class: 'card-body' });
    if (o.table || o.csv) {
      const mb = h('button', { type: 'button', class: 'icon-btn sq', html: I.more, 'aria-label': '더보기 메뉴', title: '표로 보기 · CSV 저장' });
      mb.addEventListener('click', () => {
        const items = [];
        if (o.table) {
          items.push(mode === 'chart'
            ? { label: '표로 보기', icon: I.table, action: () => { mode = 'table'; draw(); } }
            : { label: '차트로 보기', icon: I.chart, action: () => { mode = 'chart'; draw(); } });
          items.push({ label: 'CSV로 저장', icon: I.download, action: () => { const t = o.table(); U.download((o.csv || o.title || 'data') + '.csv', U.toCSV(t.headers, t.rows)); } });
        }
        C.openMenu(mb, items);
      });
      right.appendChild(mb);
    }
    head.appendChild(right);
    root.appendChild(head);
    if (o.headExtra) root.appendChild(o.headExtra);
    root.appendChild(body);
    function draw() {
      if (mode === 'table' && o.table) {
        const t = o.table();
        U.clear(body);
        if (!t.rows.length) return C.empty(body);
        const sc = h('div', { class: 'dtable-scroll tv' });
        const table = h('table', { class: 'dtable compact' });
        const trh = h('tr');
        t.headers.forEach((x, i) => trh.appendChild(h('th', { class: i > 0 && typeof t.rows[0][i] === 'number' ? 'r' : '', text: x })));
        table.appendChild(h('thead', null, trh));
        const tb = h('tbody');
        t.rows.forEach((r) => {
          const tr = h('tr');
          r.forEach((v) => tr.appendChild(h('td', { class: typeof v === 'number' ? 'r' : '', text: typeof v === 'number' ? U.n1(v) : v == null ? '–' : String(v) })));
          tb.appendChild(tr);
        });
        table.appendChild(tb);
        sc.appendChild(table);
        body.appendChild(sc);
      } else {
        o.render(body);
      }
    }
    root.draw = draw;
    root.body = body;
    return root;
  };

  global.C = C;
})(window);
