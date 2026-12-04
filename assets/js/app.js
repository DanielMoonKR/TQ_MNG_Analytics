/* =========================================================
   app.js — 상태, 필터, 라우팅, 화면 구성
   ========================================================= */
(function () {
  'use strict';
  const { h, $ } = U;
  const I = window.ICONS;

  /* ---------- 설정: 필요하면 여기만 바꾸세요 ---------- */
  const CONFIG = {
    product: 'Partners',                // 솔루션명 (ThankQ Camping 입점사 솔루션)
    edition: 'Analytics',               // 1·2단계: Analytics  →  3단계(입점사용): 'PMS'
    audience: '내부 관리자',              // 3단계: '파트너' 등
    company: 'ThankQ Camping',
    version: '1.2',
    title: 'Partners Analytics · ThankQ Camping',
    markSrc: (window.STAY_BRAND || {}).mark || 'assets/brand/thankq-mark.png',
    logoSrc: (window.STAY_BRAND || {}).logo || 'assets/brand/thankq-camping.png',
    logoDarkSrc: (window.STAY_BRAND || {}).logoDark || 'assets/brand/thankq-camping-dark.png',
    dataUrl: 'data/reservations.csv',   // 저장소에 커밋하는 기본 예약 데이터 경로
    usersUrl: 'data/users.csv',
    // (선택) 저장소의 1:1 문의 CSV를 접속 시 자동으로 불러오려면 'data/inquiries.csv' 로 바꾸세요.
    // 문의 본문은 자유 서술이라 공개 저장소(GitHub Pages)에 올릴 땐 tools/preprocess_inquiries.py 로 가린 뒤 검토하세요.
    inquiriesUrl: window.STAY_INQ_URL || '',         // 저장소에 커밋하는 비식별 모집단 데이터 경로 (없어도 됨)
    updateWeekday: 1,                   // 정기 갱신 요일 (1 = 월요일)
  };

  const STATUS_KEYS = [
    { key: 'confirmed', name: '확정', color: '--s-confirmed' },
    { key: 'pending', name: '대기', color: '--s-pending' },
    { key: 'cancelled', name: '취소', color: '--s-cancelled' },
  ];
  const OTHER_KEY = { key: 'other', name: '기타', color: '--purple' };

  const VIEWS = [
    { id: 'users', label: '모집단 현황', icon: 'users', group: '유저' },
    { id: 'inquiries', label: '1:1 문의 분석', icon: 'chat', group: '고객 문의' },
    { id: 'overview', label: '개요', icon: 'pie', group: '예약 분석' },
    { id: 'revenue', label: '매출·할인', icon: 'bag' },
    { id: 'cancel', label: '취소 분석', icon: 'xcircle' },
    { id: 'facility', label: '업체·지역', icon: 'folder' },
    { id: 'guests', label: '고객·이용패턴', icon: 'user' },
    { id: 'calendar', label: '입실 캘린더', icon: 'calendar' },
    { id: 'list', label: '예약 목록', icon: 'list' },
    { id: 'data', label: '데이터 관리', icon: 'database', group: '설정' },
  ];

  VIEWS.forEach((v, i) => { if (!v.group) v.group = VIEWS[i - 1].group; });

  const PRESETS = {
    booked: [
      { id: 'all', label: '전체 기간' }, { id: 'lastweek', label: '지난주' }, { id: 'thisweek', label: '이번 주' },
      { id: '7', label: '최근 7일' }, { id: '14', label: '최근 14일' },
      { id: '30', label: '최근 30일' }, { id: '90', label: '최근 90일' }, { id: 'custom', label: '직접 설정' },
    ],
    checkin: [
      { id: 'all', label: '전체 기간' }, { id: 'future', label: '기준일 이후' }, { id: 'n7', label: '향후 7일' },
      { id: 'n30', label: '향후 30일' }, { id: 'past', label: '기준일 이전' }, { id: 'custom', label: '직접 설정' },
    ],
  };
  const LEAD_BUCKETS = [
    { label: '당일', test: (d) => d <= 0 },
    { label: '1–3일', test: (d) => d >= 1 && d <= 3 },
    { label: '4–7일', test: (d) => d >= 4 && d <= 7 },
    { label: '8–14일', test: (d) => d >= 8 && d <= 14 },
    { label: '15–30일', test: (d) => d >= 15 && d <= 30 },
    { label: '31–60일', test: (d) => d >= 31 && d <= 60 },
    { label: '61일+', test: (d) => d >= 61 },
  ];

  const defaultUserFilters = () => ({ os: 'all', freq: 'all', resv: 'all', member: 'all', channel: 'all', noDup: false });
  const defaultInqFilters = () => ({ preset: 'all', from: null, to: null, cat: 'all', topic: 'all', status: 'all', incDup: false, incTest: false });
  const defaultFilters = () => ({ basis: 'booked', preset: 'all', from: null, to: null, status: 'all', roomType: 'all', region: 'all', facility: 'all', noAnomaly: false });

  const S = {
    ds: null,
    repo: null,
    ref: null,
    view: 'overview',
    f: defaultFilters(),
    users: null,       // 유저 모집단 데이터 (예약과 별도)
    repoUsers: null,
    uf: defaultUserFilters(),
    iq: null,          // 1:1 문의 데이터 (누적, 별도 관리)
    repoIq: null,
    iqA: null,         // 문의 분석 결과 {recs, issues}
    iqRef: null,       // 가장 최근 문의일
    qf: defaultInqFilters(),
    settings: Object.assign({ theme: null, mask: true, snb: true }, U.store.get('stayDash.settings', {})),
    ui: {
      trendTab: 'booked', trendGran: 'day', trendMode: 'all', trendType: 'line',
      revBasis: 'booked', revGran: 'day', revType: 'line',
      stackHidden: new Set(), cancelStackHidden: new Set(),
      cancelDim: 'payMethod', reasonMode: 'group',
      wdMode: 'checkin', facRank: 'revenue', heatMode: 'wd', heatStatus: 'all',
      calMonth: null, calMetric: 'confirmed', calSel: null,
      listQuery: '', uploadMode: 'replace', lastReports: null, uploadHint: null, chanMode: 'group',
      iqQuery: '', iqPrioAll: false, iqGroupAll: false, iqOpen: new Set(), iqGran: 'day',
    },
    cards: [],
  };

  const saveSettings = () => U.store.set('stayDash.settings', S.settings);
  const nameOf = (r) => (r.guest ? (S.settings.mask ? U.mask(r.guest) : r.guest) : '–');
  const shortFac = (s) => String(s || '').replace(/\s*\(.*?\)\s*/g, ' ').trim() || s;
  const statusKeys = (R) => (R.some((r) => r.status === 'other') ? STATUS_KEYS.concat([OTHER_KEY]) : STATUS_KEYS);
  const josa = (word, a, b) => {
    const w = String(word).replace(/[\s)\]]+$/, '');
    const c = w.charCodeAt(w.length - 1);
    if (c < 0xac00 || c > 0xd7a3) return `${a}(${b})`;
    return (c - 0xac00) % 28 ? a : b;
  };

  /* ================= 필터 ================= */
  function range(f) {
    const ref = S.ref;
    if (f.preset === 'all' || !ref) return [null, null];
    if (f.preset === 'custom') return [f.from || null, f.to || null];
    if (f.preset === 'lastweek' || f.preset === 'thisweek') {  // 오늘 기준 월~일 주간 (월요일 정기 리포트용)
      const ws = U.weekStart(U.todayKey());
      return f.preset === 'lastweek' ? [U.addDays(ws, -7), U.addDays(ws, -1)] : [ws, U.todayKey()];
    }
    if (f.basis === 'booked') { const n = +f.preset; return [U.addDays(ref, -(n - 1)), ref]; }
    switch (f.preset) {
      case 'future': return [ref, null];
      case 'past': return [null, U.addDays(ref, -1)];
      case 'n7': return [ref, U.addDays(ref, 6)];
      case 'n30': return [ref, U.addDays(ref, 29)];
      default: return [null, null];
    }
  }
  function filterRecs(recs, f, rng, skip) {
    const [a, b] = rng || range(f);
    const dk = f.basis === 'booked' ? 'bookedAt' : 'checkIn';
    return recs.filter((r) =>
      (!a || r[dk] >= a) && (!b || r[dk] <= b) &&
      (skip === 'status' || f.status === 'all' || r.status === f.status) &&
      (f.roomType === 'all' || r.roomType === f.roomType) &&
      (f.region === 'all' || r.region === f.region) &&
      (f.facility === 'all' || r.facility === f.facility) &&
      (!f.noAnomaly || !r.anomaly));
  }
  /** 직전 동일 기간 (예약신청일 기준 + 기간 지정 시에만) */
  function prevRange() {
    const f = S.f;
    if (f.basis !== 'booked' || f.preset === 'all') return null;
    const [a, b] = range(f);
    if (!a || !b) return null;
    const len = U.diffDays(a, b) + 1;
    return [U.addDays(a, -len), U.addDays(a, -1)];
  }

  /* ================= 집계 ================= */
  function stats(R) {
    const conf = R.filter((r) => r.status === 'confirmed');
    const canc = R.filter((r) => r.status === 'cancelled');
    const pend = R.filter((r) => r.status === 'pending');
    const revenue = U.sum(conf, (r) => r.paid);
    const confNights = U.sum(conf, (r) => r.roomNights);
    const n = R.length;
    return {
      n, conf: conf.length, canc: canc.length, pend: pend.length, revenue, confNights,
      cancelRate: n ? canc.length / n : null, confRate: n ? conf.length / n : null,
      avgPaid: conf.length ? revenue / conf.length : null, adr: confNights ? revenue / confNights : null,
      cancelAmt: U.sum(canc, (r) => r.paid), pendAmt: U.sum(pend, (r) => r.paid),
      gross: U.sum(conf, (r) => r.total), discount: U.sum(conf, (r) => r.discount),
      confList: conf, cancList: canc, pendList: pend,
    };
  }
  function agg(R, keyFn) {
    const m = new Map();
    for (const r of R) {
      const keys = [].concat(keyFn(r));
      for (const k of keys) {
        if (k == null || k === '') continue;
        let a = m.get(k);
        if (!a) { a = { key: k, n: 0, confirmed: 0, pending: 0, cancelled: 0, other: 0, revenue: 0, paidAll: 0, nights: 0, rows: [] }; m.set(k, a); }
        a.n++; a[r.status]++; a.paidAll += r.paid; a.rows.push(r);
        if (r.status === 'confirmed') { a.revenue += r.paid; a.nights += r.roomNights; }
      }
    }
    return Array.from(m.values()).sort((x, y) => y.n - x.n || String(x.key).localeCompare(String(y.key), 'ko'));
  }
  const parts = (a) => ({ confirmed: a.confirmed, pending: a.pending, cancelled: a.cancelled, other: a.other });
  function foldTail(list, max, label = '기타') {
    if (list.length <= max) return list;
    const head = list.slice(0, max - 1), tail = list.slice(max - 1);
    const o = { key: label, n: 0, confirmed: 0, pending: 0, cancelled: 0, other: 0, revenue: 0, paidAll: 0, nights: 0, rows: [], folded: tail.length };
    tail.forEach((a) => { ['n', 'confirmed', 'pending', 'cancelled', 'other', 'revenue', 'paidAll', 'nights'].forEach((k) => { o[k] += a[k]; }); o.rows.push(...a.rows); });
    return head.concat([o]);
  }

  /** 시계열 버킷 */
  function timeSeries(R, dateKey, gran, valueFn, groupFn) {
    const dates = R.map((r) => r[dateKey]).filter(Boolean).sort();
    if (!dates.length) return { labels: [], data: {} };
    let a = dates[0], b = dates[dates.length - 1];
    const basisKey = S.f.basis === 'booked' ? 'bookedAt' : 'checkIn';
    if (basisKey === dateKey) { const [ra, rb] = range(S.f); if (ra) a = ra; if (rb) b = rb; }
    const bucket = gran === 'week' ? U.weekStart : gran === 'month' ? U.monthKey : (k) => k;
    const labels = [];
    if (gran === 'month') { let m = U.monthKey(a); const end = U.monthKey(b); let g = 0; while (m <= end && g++ < 600) { labels.push(m); m = U.addMonths(m, 1); } }
    else if (gran === 'week') { let w = U.weekStart(a); let g = 0; while (w <= b && g++ < 600) { labels.push(w); w = U.addDays(w, 7); } }
    else labels.push(...U.rangeDays(a, b));
    const idx = new Map(labels.map((l, i) => [l, i]));
    const data = {};
    for (const r of R) {
      const k = r[dateKey];
      if (!k) continue;
      const i = idx.get(bucket(k));
      if (i == null) continue;
      const g = groupFn(r);
      if (g == null) continue;
      if (!data[g]) data[g] = new Array(labels.length).fill(0);
      data[g][i] += valueFn(r);
    }
    return { labels, data };
  }
  const granFmt = {
    day: { x: (k) => U.fmtDate(k, 'md'), tip: (k) => U.fmtDate(k, 'kmdw') },
    week: { x: (k) => U.fmtDate(k, 'md') + '~', tip: (k) => `${U.fmtDate(k, 'md')} ~ ${U.fmtDate(U.addDays(k, 6), 'md')} 주간` },
    month: { x: (k) => `${+k.slice(5, 7)}월`, tip: (k) => `${k.slice(0, 4)}년 ${+k.slice(5, 7)}월` },
  };
  const GRAN_OPTS = [{ id: 'day', label: '일별' }, { id: 'week', label: '주별' }, { id: 'month', label: '월별' }];

  /* ================= UI 헬퍼 ================= */
  function selectCtl(options, value, onChange, o = {}) {
    const sel = h('select', { 'aria-label': o.aria || o.label || '' });
    options.forEach((op) => {
      const opt = h('option', { value: op.id, text: op.label });
      if (op.id === value) opt.selected = true;
      sel.appendChild(opt);
    });
    sel.addEventListener('change', () => onChange(sel.value));
    return h('label', { class: 'ctl' + (o.on ? ' on' : '') }, o.label ? h('span', { class: 'ctl-lab', text: o.label }) : null, sel, h('span', { class: 'chev', html: I.chevron }));
  }
  function segCtl(options, value, onChange, aria) {
    const w = h('div', { class: 'seg', role: 'group', 'aria-label': aria || '' });
    options.forEach((op) => {
      const b = h('button', { type: 'button', class: op.id === value ? 'on' : '', 'aria-pressed': String(op.id === value), text: op.label });
      b.addEventListener('click', () => onChange(op.id));
      w.appendChild(b);
    });
    return w;
  }
  function kpi(o) {
    return h('div', { class: 'kpi tone-' + (o.tone || 'brand'), title: o.title || null },
      h('div', { class: 'kpi-top' }, h('span', { class: 'kpi-label', text: o.label }), h('span', { class: 'kpi-ico', html: I[o.icon || 'trendUp'] })),
      h('div', { class: 'kpi-bot' },
        h('span', { class: 'kpi-value' }, o.value, o.unit ? h('small', { text: o.unit }) : null),
        h('span', { class: 'kpi-sub', text: o.sub || '' })));
  }
  /** 직전 기간 대비 변화(있으면) 또는 보조 지표 */
  function kpiFrom(o, cur, prev, kind) {
    if (prev != null && cur != null && (kind === 'pp' || prev !== 0)) {
      const d = kind === 'pp' ? cur - prev : (cur - prev) / Math.abs(prev);
      o.sub = kind === 'pp' ? U.signedPP(d) : U.signedPct(d);
      o.icon = d < 0 ? 'trendDown' : 'trendUp';
      o.title = (o.title ? o.title + ' · ' : '') + `직전 동일 기간 대비 ${o.sub} (${o.alt || ''})`;
    }
    return kpi(o);
  }
  const kpiRow = (items) => h('div', { class: 'grid g-4 kpis' }, items);
  function card(o) { return C.card(o); }
  /** 카드 마운트 + 카드 단위 재렌더 */
  function mount(parent, build) {
    const slot = { el: null };
    const refresh = () => {
      const n = build(refresh);
      slot.el.replaceWith(n);
      const i = S.cards.indexOf(slot.el);
      if (i >= 0) S.cards[i] = n;
      slot.el = n;
      n.draw();
    };
    slot.el = build(refresh);
    parent.appendChild(slot.el);
    S.cards.push(slot.el);
    return slot.el;
  }
  const row = (cls, ...kids) => h('div', { class: 'grid ' + cls }, kids);
  const statusPill = (r) => h('span', { class: 'status ' + (D.STATUS[r.status] || D.STATUS.other).cls, text: r.statusRaw || D.STATUS[r.status].label });
  const toast = (() => {
    let t;
    return (msg, ms = 2800) => {
      const el = $('#toast');
      el.textContent = msg;
      el.classList.add('show');
      clearTimeout(t);
      t = setTimeout(() => el.classList.remove('show'), ms);
    };
  })();
  const pctOf = (a, b) => (b ? a / b : null);
  const tableOf = (headers, rows) => () => ({ headers, rows: rows() });

  /* ================= 공통 카드 빌더 ================= */
  function trendCard(R, refresh) {
    const tab = S.ui.trendTab, gran = S.ui.trendGran, mode = S.ui.trendMode, type = S.ui.trendType;
    const isRev = tab === 'revenue';
    const dateKey = tab === 'checkin' ? 'checkIn' : 'bookedAt';
    const keys = statusKeys(R);
    const ts = timeSeries(R, dateKey, gran, isRev ? (r) => r.paid : () => 1,
      mode === 'status' ? (r) => r.status : (r) => (isRev ? (r.status === 'confirmed' ? 'all' : null) : 'all'));
    const zeros = () => new Array(ts.labels.length).fill(0);
    const revNames = { confirmed: '확정 매출', pending: '대기 금액', cancelled: '취소 금액', other: '기타 금액' };
    const series = mode === 'status'
      ? keys.map((k) => ({ name: isRev ? revNames[k.key] : k.name, color: k.color, values: ts.data[k.key] || zeros() }))
      : [{ name: isRev ? '확정 매출' : tab === 'checkin' ? '입실 예약' : '예약 신청', color: '--accent', values: ts.data.all || zeros(), area: true }];
    const fmtY = isRev ? U.won : (v) => U.n(v) + '건';
    return card({
      tabs: [{ id: 'booked', label: '예약 신청' }, { id: 'checkin', label: '입실 예정' }, { id: 'revenue', label: '매출' }],
      tab, onTab: (id) => { S.ui.trendTab = id; refresh(); },
      controls: [
        selectCtl(GRAN_OPTS, gran, (v) => { S.ui.trendGran = v; refresh(); }, { aria: '집계 단위' }),
        selectCtl([{ id: 'all', label: isRev ? '확정 매출' : '전체 합계' }, { id: 'status', label: '상태별' }], mode, (v) => { S.ui.trendMode = v; refresh(); }, { aria: '계열 구분' }),
        selectCtl([{ id: 'line', label: '라인' }, { id: 'bar', label: '막대' }], type, (v) => { S.ui.trendType = v; refresh(); }, { aria: '차트 형태' }),
      ],
      headExtra: mode === 'status' ? h('div', { style: { marginTop: '10px' } }, C.legend(series.map((s) => ({ name: s.name, color: s.color, shape: type === 'bar' ? 'rect' : 'line' })))) : null,
      render: (body) => C.line(body, {
        labels: ts.labels, series, type, height: 290, won: isRev, fmtY,
        fmtX: granFmt[gran].x, fmtTipX: granFmt[gran].tip, xLabelW: gran === 'week' ? 64 : 56,
      }),
      table: () => ({ headers: ['기간'].concat(series.map((s) => s.name)), rows: ts.labels.map((l, i) => [granFmt[gran].tip(l)].concat(series.map((s) => s.values[i]))) }),
      csv: `추이_${tab}_${gran}`,
    });
  }

  function checkinStackCard(R, refresh, o = {}) {
    const dateKey = o.dateKey || 'checkIn';
    const hidden = o.hidden || S.ui.stackHidden;
    const keys = statusKeys(R);
    const dates = R.map((r) => r[dateKey]).filter(Boolean).sort();
    let labels = [], gran = 'day';
    if (dates.length) {
      const span = U.diffDays(dates[0], dates[dates.length - 1]);
      gran = span > 180 ? 'month' : span > 92 ? 'week' : 'day';
    }
    const ts = timeSeries(R, dateKey, gran, () => 1, (r) => r.status);
    labels = ts.labels;
    const rows = labels.map((_, i) => Object.fromEntries(keys.map((k) => [k.key, (ts.data[k.key] || [])[i] || 0])));
    const refIdx = gran === 'day' ? labels.indexOf(S.ref) : gran === 'week' ? labels.indexOf(U.weekStart(S.ref || '')) : labels.indexOf(U.monthKey(S.ref || ''));
    return card({
      title: o.title || '입실일별 예약 현황', color: o.color || 'red', sub: gran === 'day' ? null : gran === 'week' ? '주 단위' : '월 단위',
      controls: [C.legend(keys.map((k) => ({ key: k.key, name: k.name, color: k.color, off: hidden.has(k.key) })), {
        toggle: (it) => { if (hidden.has(it.key)) hidden.delete(it.key); else hidden.add(it.key); refresh(); },
      })],
      render: (body) => C.stack(body, {
        labels, keys, rows, hidden, height: 250,
        fmtX: granFmt[gran].x, fmtTipX: granFmt[gran].tip, fmt: (v) => U.n(v) + '건',
        marker: o.marker === false ? null : { index: refIdx, label: '기준일' },
      }),
      table: () => ({ headers: ['날짜'].concat(keys.map((k) => k.name), ['합계']), rows: labels.map((l, i) => [granFmt[gran].tip(l)].concat(keys.map((k) => rows[i][k.key]), [U.sum(keys, (k) => rows[i][k.key])])) }),
      csv: o.csv || '입실일별_예약현황',
    });
  }

  function pillCard(title, color, list, o = {}) {
    const total = U.sum(list, (a) => a.n);
    const items = list.map((a) => ({
      label: String(a.key), value: o.value ? o.value(a) : a.n,
      sub: o.sub ? o.sub(a, total) : U.pct(a.n / total, 0),
      tipRows: o.tipRows ? o.tipRows(a) : [{ label: '확정', value: U.n(a.confirmed) + '건' }, { label: '취소율', value: U.pct(a.cancelled / a.n) }],
    }));
    return card({
      title, color, sub: o.cardSub,
      controls: o.controls,
      render: (body) => C.pills(body, { items, accent: o.accent || color, fmt: o.fmt || U.n, valueLabel: o.valueLabel || '예약', height: o.height }),
      table: () => ({ headers: o.headers || ['구분', '예약', '확정', '대기', '취소', '취소율(%)', '확정 매출'], rows: o.tableRows ? o.tableRows(list) : list.map((a) => [String(a.key), a.n, a.confirmed, a.pending, a.cancelled, Math.round((a.cancelled / a.n) * 1000) / 10, a.revenue]) }),
      csv: title,
    });
  }

  const HOUR_BANDS = [
    { label: '새벽', range: '0–6시', test: (h2) => h2 < 6 },
    { label: '오전', range: '6–12시', test: (h2) => h2 >= 6 && h2 < 12 },
    { label: '오후', range: '12–18시', test: (h2) => h2 >= 12 && h2 < 18 },
    { label: '저녁·밤', range: '18–24시', test: (h2) => h2 >= 18 },
  ];
  function timeHeatCard(R, refresh) {
    const mode = S.ui.heatMode, sub = S.ui.heatStatus;
    const withT = R.filter((r) => r.hour != null);
    const base = withT.filter((r) => sub === 'all' || r.status === sub);
    const cols = Array.from({ length: 24 }, (_, i) => ({ label: `${i}시`, short: String(i), tip: `${i}:00 – ${i}:59` }));
    let rows = [], rowOf;
    if (mode === 'wd') {
      rows = [1, 2, 3, 4, 5, 6, 0].map((wd) => ({ key: wd, label: U.WD[wd] + '요일', cls: wd === 0 || wd === 6 ? 'wkend' : '' }));
      rowOf = (r) => rows.findIndex((x) => x.key === U.weekday(r.bookedAt));
    } else {
      const ds = base.map((r) => r.bookedAt).sort();
      let days = ds.length ? U.rangeDays(ds[0], ds[ds.length - 1]) : [];
      if (days.length > 31) days = days.slice(-31);
      rows = days.slice().reverse().map((d) => ({ key: d, label: U.fmtDate(d, 'mdw'), cls: [0, 6].includes(U.weekday(d)) ? 'wkend' : '' }));
      const idx = new Map(rows.map((x, i) => [x.key, i]));
      rowOf = (r) => (idx.has(r.bookedAt) ? idx.get(r.bookedAt) : -1);
    }
    const values = rows.map(() => new Array(24).fill(0));
    const cellRecs = rows.map(() => Array.from({ length: 24 }, () => []));
    withT.forEach((r) => {
      const ri = rowOf(r);
      if (ri < 0) return;
      cellRecs[ri][r.hour].push(r);
      if (sub === 'all' || r.status === sub) values[ri][r.hour]++;
    });
    const shown = U.sum(values.flat());
    let peak = null;
    values.forEach((row, ri) => row.forEach((v, ci) => { if (v && (!peak || v > peak.v)) peak = { v, ri, ci }; }));
    const hourTot = cols.map((_, ci) => U.sum(values, (row) => row[ci]));
    let ph = 0;
    hourTot.forEach((v, i) => { if (v > hourTot[ph]) ph = i; });
    const breakdown = (rs) => {
      const a = { confirmed: 0, pending: 0, cancelled: 0 };
      rs.forEach((r) => { if (a[r.status] != null) a[r.status]++; });
      return statusKeys(rs).filter((k) => k.key !== 'other').map((k) => ({ color: C.color(k.color), key: 'rect', label: k.name, value: U.n(a[k.key]) + '건' }));
    };
    const subLabel = { all: '전체 예약', confirmed: '확정', cancelled: '취소' }[sub];
    const noTime = !withT.length;
    return card({
      title: '예약 신청 시간대', color: 'brand',
      sub: noTime || !peak ? '' : (() => {
        const ties = values.flat().filter((v) => v === peak.v).length;
        return `가장 많은 칸 ${rows[peak.ri].label} ${peak.ci}시${ties > 1 ? ` 외 ${ties - 1}칸 (각 ${peak.v}건)` : ` (${peak.v}건)`} · 시간대 1위 ${ph}시 (${hourTot[ph]}건)`;
      })(),
      controls: noTime ? [] : [
        segCtl([{ id: 'wd', label: '요일 × 시간' }, { id: 'date', label: '날짜 × 시간' }], mode, (v) => { S.ui.heatMode = v; refresh(); }, '행 기준'),
        selectCtl([{ id: 'all', label: '전체 예약' }, { id: 'confirmed', label: '확정만' }, { id: 'cancelled', label: '취소만' }], sub, (v) => { S.ui.heatStatus = v; refresh(); }, { aria: '상태' }),
      ],
      render: (body) => {
        U.clear(body);
        if (noTime) return C.empty(body, "'예약신청시간' 열이 있는 파일을 올리면 시간대 히트맵이 표시됩니다");
        const hm = h('div');
        body.appendChild(hm);
        C.heatmap(hm, {
          rows, cols, values, dense: mode === 'date', colTotLabel: '시간대 합계',
          aria: `예약 신청 ${mode === 'wd' ? '요일' : '날짜'}별 시간대 히트맵`,
          empty: '조건에 맞는 예약이 없습니다',
          tipTitle: (ri, ci) => `${rows[ri].label} ${ci}:00–${ci}:59`,
          tipRows: (ri, ci) => [{ label: subLabel, value: U.n(values[ri][ci]) + '건' }].concat(sub === 'all' ? breakdown(cellRecs[ri][ci]) : []),
          colTip: (ci) => {
            const rs = cellRecs.map((row) => row[ci]).flat();
            return [{ label: subLabel, value: U.n(hourTot[ci]) + '건' }, { label: '비중', value: U.pct(pctOf(hourTot[ci], shown)) }].concat(sub === 'all' ? breakdown(rs) : []);
          },
        });
        const bands = HOUR_BANDS.map((b) => {
          const rs = base.filter((r) => b.test(r.hour));
          const all = withT.filter((r) => b.test(r.hour));
          return { b, n: rs.length, cancel: all.length ? all.filter((r) => r.status === 'cancelled').length / all.length : null };
        });
        body.appendChild(h('div', { class: 'mini-stats four' }, bands.map((x) => h('div', { class: 'mini' },
          h('div', { class: 'mini-l', text: `${x.b.label} (${x.b.range})` }),
          h('div', { class: 'mini-v', text: U.pct(pctOf(x.n, base.length), 0) }),
          h('div', { class: 'mini-s', text: `${U.n(x.n)}건 · 취소율 ${U.pct(x.cancel, 0)}` })))));
        if (withT.length < R.length) body.appendChild(h('p', { class: 'note', text: `예약신청시간이 없는 ${U.n(R.length - withT.length)}건은 제외했습니다.` }));
      },
      table: () => ({ headers: [mode === 'wd' ? '요일' : '날짜'].concat(cols.map((c) => c.label), ['합계']), rows: rows.map((r, ri) => [mode === 'wd' ? r.label : r.key].concat(values[ri], [U.sum(values[ri])])) }),
      csv: `신청시간대_${mode}_${sub}`,
    });
  }

  function recentTable(R, limit) {
    const rows = R.slice().sort((a, b) => (b.bookedAt || '').localeCompare(a.bookedAt || '') || (b.bookedTime || '').localeCompare(a.bookedTime || '') || String(b.id || '').localeCompare(String(a.id || ''), 'ko', { numeric: true })).slice(0, limit);
    return card({
      title: '최근 예약', color: 'ink', sub: `신청일 최신순 ${rows.length}건`,
      controls: [h('button', { type: 'button', class: 'btn', text: '전체 보기', onclick: () => go('list') })],
      render: (body) => C.table(body, {
        rows, columns: listColumns(true), onRow: openDrawer,
      }),
      table: () => ({ headers: ['예약번호', '신청일', '신청시간', '예약자', '업체', '입실일', '실 결제금액', '상태'], rows: rows.map((r) => [r.id, r.bookedAt, r.bookedTime, nameOf(r), r.facility, r.checkIn, r.paid, r.statusRaw]) }),
      csv: '최근예약',
    });
  }

  function listColumns(compact) {
    const cols = [
      { key: 'guest', label: compact ? '예약자' : '예약자', fmt: (r) => h('span', { class: 'cell-id' }, h('span', { class: 'diamond' }), h('span', { text: nameOf(r) })) , sort: (r) => r.guest },
      { key: 'id', label: '예약번호', cls: 'muted', compactHide: true },
      { key: 'bookedAt', label: '신청일시', fmt: (r) => U.fmtDate(r.bookedAt, 'dot') + (r.bookedTime ? ' ' + r.bookedTime.slice(0, 5) : ''), sort: (r) => r.bookedAt + ' ' + (r.bookedTime || '') },
      { key: 'facility', label: '업체', cls: 'ellip', fmt: (r) => h('span', { text: r.facility, title: r.facility }) , sort: (r) => r.facility },
      { key: 'roomName', label: '객실', cls: 'ellip', compactHide: true, fmt: (r) => h('span', { text: r.roomName || '–', title: `${r.roomName || ''} · ${r.roomType}` }), sort: (r) => r.roomName },
      { key: 'checkIn', label: '입실일', fmt: (r) => U.fmtDate(r.checkIn, 'mdw') + (r.n > 1 ? ` · ${r.n}박` : '') },
      { key: 'guests', label: '인원', align: 'right', compactHide: true, fmt: (r) => `${r.guests}명` },
      { key: 'paid', label: '실 결제금액', align: 'right', fmt: (r) => U.won(r.paid) },
      { key: 'payMethod', label: '결제수단', compactHide: true },
      { key: 'status', label: '상태', fmt: statusPill, sort: (r) => r.statusRaw },
    ];
    return compact ? cols.filter((c) => !c.compactHide) : cols;
  }

  /* ================= 인사이트 ================= */
  function insights(R, st) {
    const out = [];
    const b = (t) => h('b', { text: t });
    const li = (icon, kids, warn) => h('li', { class: warn ? 'ins-warn' : '' }, h('span', { class: 'ins-ico', html: I[icon] }), h('span', null, kids));
    if (!R.length) return out;
    out.push(li('pie', ['전체 ', b(U.n(st.n) + '건'), ' 중 확정 ', b(`${U.n(st.conf)}건(${U.pct(st.confRate)})`), ', 취소 ', b(`${U.n(st.canc)}건(${U.pct(st.cancelRate)})`), st.pend ? `, 대기 ${U.n(st.pend)}건` : '', '입니다.']));
    const anom = R.filter((r) => r.anomaly);
    if (anom.length) {
      const mx = Math.max(...anom.map((r) => r.paid));
      out.push(li('alert', ['이상치로 보이는 예약 ', b(U.n(anom.length) + '건'), `(테스트 업체·비정상 금액, 최대 ${U.won(mx)})이 집계에 포함돼 있습니다. 필터의 '이상치 제외'로 뺄 수 있습니다.`], true));
    }
    if (st.canc) {
      const g = agg(st.cancList, (r) => r.cancelGroup)[0];
      if (g) out.push(li('xcircle', ['취소 사유 1위는 ', b(`'${g.key}'`), ` — 취소의 ${U.pct(g.n / st.canc)}(${U.n(g.n)}건)`, g.key === '미입금 자동취소' ? '. 결제 단계 이탈 점검이 필요합니다.' : '입니다.'], g.key === '미입금 자동취소'));
    }
    const fac = agg(R, (r) => r.facility)[0];
    if (fac && R.length > 3) {
      const nm = shortFac(fac.key);
      out.push(li('folder', [b(nm), josa(nm, '이', '가'), ` 전체 예약의 `, b(U.pct(fac.n / R.length)), `(${U.n(fac.n)}건)를 차지합니다. 확정 매출 ${U.wonShort(fac.revenue)}.`]));
    }
    const peak = agg(R.filter((r) => r.status !== 'cancelled'), (r) => r.checkIn)[0];
    if (peak) out.push(li('calendar', ['취소 제외 입실 예약이 가장 많은 날은 ', b(U.fmtDate(peak.key, 'kmdw')), `, ${U.n(peak.n)}건입니다.`]));
    const leads = R.map((r) => r.lead).filter((v) => v != null && v >= 0);
    if (leads.length) out.push(li('history', ['예약은 입실 평균 ', b(U.n1(U.avg(leads)) + '일'), ' 전, 중앙값 ', b(U.n1(U.median(leads)) + '일'), ' 전에 이루어집니다.']));
    const pm = agg(R, (r) => r.payMethod).filter((a) => a.n >= 5).map((a) => ({ ...a, rate: a.cancelled / a.n })).sort((x, y) => y.rate - x.rate);
    if (pm.length >= 2 && pm[0].rate - pm[pm.length - 1].rate >= 0.15) {
      out.push(li('bag', [b(`'${pm[0].key}'`), ` 결제의 취소율이 `, b(U.pct(pm[0].rate)), `로, '${pm[pm.length - 1].key}'(${U.pct(pm[pm.length - 1].rate)})보다 높습니다.`]));
    }
    const guests = agg(R.filter((r) => r.guestKey), (r) => r.guestKey)[0];
    if (guests && guests.n >= 5 && guests.cancelled / guests.n >= 0.8) {
      out.push(li('alert', ['한 예약자(', b(nameOf(guests.rows[0])), `)가 ${U.n(guests.n)}건을 예약하고 ${U.n(guests.cancelled)}건을 취소했습니다. 테스트·중복 예약인지 확인해 보세요.`], true));
    }
    if (st.conf) {
      const disc = st.confList.filter((r) => r.discount > 0).length;
      out.push(li('spark', ['확정 예약의 ', b(U.pct(disc / st.conf)), '가 쿠폰·감면·포인트 할인을 받았고, 할인 총액은 ', b(U.won(st.discount)), '입니다.']));
    }
    const tr = R.filter((r) => r.hour != null);
    if (tr.length >= 10) {
      const ht = new Array(24).fill(0);
      tr.forEach((r) => ht[r.hour]++);
      let hp = 0;
      ht.forEach((v, i) => { if (v > ht[hp]) hp = i; });
      const bands = HOUR_BANDS.map((b) => ({ b, n: tr.filter((r) => b.test(r.hour)).length })).sort((x, y) => y.n - x.n);
      out.push(li('history', ['예약 신청이 가장 많은 시간은 ', b(`${hp}시대(${U.n(ht[hp])}건)`), '이고, 시간대로는 ', b(`${bands[0].b.label} ${bands[0].b.range}`), `이 전체의 ${U.pct(bands[0].n / tr.length)}를 차지합니다.`]));
    }
    const wk = R.filter((r) => r.wd === 5 || r.wd === 6).length;
    if (R.length >= 10) out.push(li('chart', ['금·토요일 입실이 전체의 ', b(U.pct(wk / R.length)), `(${U.n(wk)}건)입니다.`]));
    return out;
  }

  /* ================= 화면: 개요 ================= */
  const V = {};
  V.overview = function (view, R) {
    const st = stats(R);
    const pr = prevRange();
    const ps = pr ? stats(filterRecs(S.ds.records, S.f, pr)) : null;
    const prv = (k) => (ps && ps.n ? ps[k] : null);
    view.appendChild(kpiRow([
      kpiFrom({ label: '총 예약', value: U.n(st.n), unit: '건', sub: `확정 ${U.n(st.conf)}건`, alt: `확정 ${U.n(st.conf)}건`, tone: 'brand' }, st.n, prv('n')),
      kpiFrom({ label: '확정 매출', value: U.wonShort(st.revenue), sub: `할인 ${U.wonShort(st.discount)}`, alt: U.won(st.revenue), title: U.won(st.revenue), tone: 'dark' }, st.revenue, prv('revenue')),
      kpiFrom({ label: '취소율', value: U.pct(st.cancelRate), sub: `취소 ${U.n(st.canc)}건`, alt: `취소 ${U.n(st.canc)}건`, tone: 'brand', icon: 'trendDown' }, st.cancelRate, prv('cancelRate'), 'pp'),
      kpiFrom({ label: '확정 객단가', value: U.wonShort(st.avgPaid), sub: `1박 ${U.wonShort(st.adr)}`, alt: U.won(st.avgPaid), title: `확정 건당 평균 ${U.won(st.avgPaid)} · 1박 평균 ${U.won(st.adr)}`, tone: 'dark' }, st.avgPaid, prv('avgPaid')),
    ]));
    mount(view, (rf) => trendCard(R, rf));
    const r2 = row('g-2');
    view.appendChild(r2);
    mount(r2, () => pillCard('객실유형별 예약', 'brand', foldTail(agg(R, (r) => r.roomType), 7)));
    mount(r2, () => pillCard('지역별 예약', 'ink', foldTail(agg(R, (r) => r.region), 9)));
    mount(view, (rf) => checkinStackCard(R, rf));
    mount(view, (rf) => timeHeatCard(R, rf));
    const r3 = row('g-2');
    view.appendChild(r3);
    mount(r3, () => card({
      title: '주요 인사이트', color: 'gold', sub: '현재 필터 기준 자동 요약',
      render: (body) => { const items = insights(R, st); if (!items.length) return C.empty(body); U.clear(body).appendChild(h('ul', { class: 'insights' }, items)); },
    }));
    mount(r3, () => {
      const list = agg(R, (r) => r.facility).slice(0, 10);
      return card({
        title: '업체별 예약 Top 10', color: 'brand', sub: '막대=예약 건수, 오른쪽=확정 매출',
        render: (body) => C.hbars(body, {
          items: list.map((a) => ({ label: shortFac(a.key), title: a.key, value: a.n, sub: U.wonShort(a.revenue), tipRows: [{ label: '확정', value: U.n(a.confirmed) + '건' }, { label: '취소율', value: U.pct(a.cancelled / a.n) }, { label: '확정 매출', value: U.won(a.revenue) }] })),
          valueLabel: '예약', fmt: (v) => U.n(v) + '건', onClick: (it) => setFilter({ facility: it.title }),
        }),
        table: () => ({ headers: ['업체', '예약', '확정', '취소', '확정 매출'], rows: list.map((a) => [a.key, a.n, a.confirmed, a.cancelled, a.revenue]) }),
        csv: '업체별_예약_Top',
      });
    });
    mount(view, () => recentTable(R, 6));
  };

  /* ================= 화면: 매출·할인 ================= */
  V.revenue = function (view, R) {
    const st = stats(R);
    const pr = prevRange();
    const ps = pr ? stats(filterRecs(S.ds.records, S.f, pr)) : null;
    const prv = (k) => (ps && ps.n ? ps[k] : null);
    view.appendChild(kpiRow([
      kpiFrom({ label: '확정 매출', value: U.wonShort(st.revenue), sub: `확정 ${U.n(st.conf)}건`, alt: U.won(st.revenue), title: U.won(st.revenue), tone: 'brand' }, st.revenue, prv('revenue')),
      kpi({ label: '할인 총액', value: U.wonShort(st.discount), sub: `할인율 ${U.pct(pctOf(st.discount, st.gross))}`, title: `확정 예약 정가 ${U.won(st.gross)} 중 할인 ${U.won(st.discount)}`, tone: 'dark', icon: 'spark' }),
      kpiFrom({ label: '평균 1박 요금', value: U.wonShort(st.adr), sub: `${U.n(st.confNights)}박 기준`, alt: U.won(st.adr), title: `확정 매출 ÷ 확정 객실·박 = ${U.won(st.adr)}`, tone: 'brand' }, st.adr, prv('adr')),
      kpi({ label: '취소 금액', value: U.wonShort(st.cancelAmt), sub: `대기 ${U.wonShort(st.pendAmt)}`, title: `취소된 예약의 실 결제금액 합계 ${U.won(st.cancelAmt)}`, tone: 'dark', icon: 'trendDown' }),
    ]));
    mount(view, (rf) => {
      const basis = S.ui.revBasis, gran = S.ui.revGran;
      const dk = basis === 'checkin' ? 'checkIn' : 'bookedAt';
      const ts = timeSeries(R, dk, gran, (r) => r.paid, (r) => (r.status === 'confirmed' ? 'rev' : null));
      const ts2 = timeSeries(R, dk, gran, (r) => r.discount, (r) => (r.status === 'confirmed' ? 'disc' : null));
      const z = () => new Array(ts.labels.length).fill(0);
      const series = [{ name: '확정 매출', color: '--accent', values: ts.data.rev || z(), area: true }];
      return card({
        tabs: [{ id: 'booked', label: '예약일 기준 매출' }, { id: 'checkin', label: '입실일 기준 매출' }],
        tab: basis, onTab: (id) => { S.ui.revBasis = id; rf(); },
        controls: [
          selectCtl(GRAN_OPTS, gran, (v) => { S.ui.revGran = v; rf(); }, { aria: '집계 단위' }),
          selectCtl([{ id: 'line', label: '라인' }, { id: 'bar', label: '막대' }], S.ui.revType, (v) => { S.ui.revType = v; rf(); }, { aria: '차트 형태' }),
        ],
        render: (body) => C.line(body, { labels: ts.labels, series, type: S.ui.revType, height: 270, won: true, fmtY: U.won, fmtX: granFmt[gran].x, fmtTipX: granFmt[gran].tip, xLabelW: gran === 'week' ? 64 : 56 }),
        table: () => ({ headers: ['기간', '확정 매출', '할인액'], rows: ts.labels.map((l, i) => [granFmt[gran].tip(l), (ts.data.rev || z())[i], (ts2.data.disc || z())[i]]) }),
        csv: `매출추이_${basis}_${gran}`,
      });
    });
    const r2 = row('g-2');
    view.appendChild(r2);
    mount(r2, () => {
      const conf = st.confList;
      const coupon = U.sum(conf, (r) => r.couponAmt), relief = U.sum(conf, (r) => r.reliefAmt), points = U.sum(conf, (r) => r.points);
      const other = st.gross - coupon - relief - points - st.revenue;
      const steps = [{ label: '정가 합계', value: st.gross, kind: 'total' }, { label: '쿠폰 할인', value: coupon, kind: 'minus' }, { label: '감면 할인', value: relief, kind: 'minus' }, { label: 'Q포인트', value: points, kind: 'minus' }];
      if (other > 0) steps.push({ label: '기타 차감', value: other, kind: 'minus' });
      steps.push({ label: '실 결제', value: st.revenue, kind: 'total' });
      return card({
        title: '금액 구성 (확정 예약)', color: 'ink',
        render: (body) => {
          C.waterfall(body, { steps, fmt: U.won });
          if (other < 0) body.appendChild(h('p', { class: 'note', text: `옵션·추가 요금 등으로 실 결제가 정가 − 할인보다 ${U.won(-other)} 많습니다.` }));
        },
        table: () => ({ headers: ['항목', '금액'], rows: steps.map((s) => [s.label, s.kind === 'minus' ? -s.value : s.value]) }),
        csv: '금액구성',
      });
    });
    mount(r2, () => {
      const list = agg(st.confList, (r) => r.payMethod).sort((a, b) => b.revenue - a.revenue);
      return card({
        title: '결제수단별 확정 매출', color: 'gold',
        render: (body) => C.hbars(body, {
          items: list.map((a) => ({ label: a.key, value: a.revenue, sub: `${U.n(a.n)}건`, tipRows: [{ label: '건당', value: U.won(a.revenue / a.n) }] })),
          fmt: U.wonShort, accent: 'gold', valueLabel: '확정 매출',
        }),
        table: () => ({ headers: ['결제수단', '확정 건수', '확정 매출'], rows: list.map((a) => [a.key, a.n, a.revenue]) }),
        csv: '결제수단별_매출',
      });
    });
    const r3 = row('g-2');
    view.appendChild(r3);
    mount(r3, () => {
      const list = agg(st.confList, (r) => r.roomType).filter((a) => a.nights > 0);
      return pillCard('객실유형별 평균 1박 요금', 'gold', list, {
        value: (a) => a.revenue / a.nights, fmt: U.wonShort, valueLabel: '1박 평균', cardSub: '확정 예약 기준',
        sub: (a) => `${U.n(a.nights)}박`, tipRows: (a) => [{ label: '확정 매출', value: U.won(a.revenue) }, { label: '객단가', value: U.won(a.revenue / a.n) }],
        headers: ['객실유형', '확정 건수', '확정 박수', '확정 매출', '1박 평균'], tableRows: (l) => l.map((a) => [a.key, a.n, a.nights, a.revenue, Math.round(a.revenue / a.nights)]),
      });
    });
    mount(r3, () => {
      const withOpt = R.filter((r) => r.options.length);
      const list = agg(R, (r) => Array.from(new Set(r.options.map((o) => o.name))));
      list.forEach((a) => { a.optRev = U.sum(a.rows, (r) => U.sum(r.options.filter((o) => o.name === a.key), (o) => o.qty * o.price)); });
      return card({
        title: '옵션 상품', color: 'ink', sub: `옵션 포함 ${U.n(withOpt.length)}건 · 부착률 ${U.pct(pctOf(withOpt.length, R.length))}`,
        render: (body) => C.hbars(body, {
          items: list.map((a) => ({ label: a.key, value: a.n, sub: U.wonShort(a.optRev), tipRows: [{ label: '부착률', value: U.pct(a.n / R.length) }, { label: '옵션 금액', value: U.won(a.optRev) }, { label: '확정', value: U.n(a.confirmed) + '건' }] })),
          fmt: (v) => U.n(v) + '건', accent: 'ink', valueLabel: '포함 예약',
        }),
        table: () => ({ headers: ['옵션', '포함 예약', '확정', '옵션 금액'], rows: list.map((a) => [a.key, a.n, a.confirmed, a.optRev]) }),
        csv: '옵션상품',
      });
    });
    const r4 = row('g-2');
    view.appendChild(r4);
    [['coupon', '쿠폰 할인', 'brand', 'couponName', 'couponAmt'], ['relief', '감면 할인', 'ink', 'reliefName', 'reliefAmt']].forEach(([id, title, color, nk, ak]) => {
      mount(r4, () => {
        const used = R.filter((r) => r[ak] > 0 || r[nk]);
        const list = agg(used, (r) => r[nk] || '(이름 없음)');
        list.forEach((a) => { a.amt = U.sum(a.rows, (r) => r[ak]); });
        return card({
          title, color, sub: `사용 ${U.n(used.length)}건 · ${U.pct(pctOf(used.length, R.length))} · ${U.wonShort(U.sum(used, (r) => r[ak]))}`,
          render: (body) => C.hbars(body, {
            items: list.map((a) => ({ label: a.key, value: a.n, sub: U.wonShort(a.amt), tipRows: [{ label: '할인액', value: U.won(a.amt) }, { label: '확정', value: U.n(a.confirmed) + '건' }] })),
            fmt: (v) => U.n(v) + '건', accent: color, valueLabel: '사용',
          }),
          table: () => ({ headers: [title, '사용 건수', '확정', '할인액'], rows: list.map((a) => [a.key, a.n, a.confirmed, a.amt]) }),
          csv: title,
        });
      });
    });
  };

  /* ================= 화면: 취소 분석 ================= */
  V.cancel = function (view, R) {
    const st = stats(R);
    const groups = agg(st.cancList, (r) => r.cancelGroup);
    const unpaid = (groups.find((g) => g.key === '미입금 자동취소') || { n: 0 }).n;
    const sysKeys = new Set(['미입금 자동취소', '테스트·시스템 오류', '사유 미기재']);
    const voluntary = st.cancList.filter((r) => !sysKeys.has(r.cancelGroup)).length;
    const pr = prevRange();
    const ps = pr ? stats(filterRecs(S.ds.records, S.f, pr)) : null;
    view.appendChild(kpiRow([
      kpiFrom({ label: '취소 건수', value: U.n(st.canc), unit: '건', sub: `취소율 ${U.pct(st.cancelRate)}`, alt: `취소율 ${U.pct(st.cancelRate)}`, tone: 'brand', icon: 'xcircle' }, st.canc, ps && ps.n ? ps.canc : null),
      kpi({ label: '미입금 자동취소', value: U.n(unpaid), unit: '건', sub: `취소의 ${U.pct(pctOf(unpaid, st.canc))}`, tone: 'dark', icon: 'alert', title: '결제를 완료하지 않아 자동 취소된 예약' }),
      kpi({ label: '고객 사유 취소', value: U.n(voluntary), unit: '건', sub: `취소의 ${U.pct(pctOf(voluntary, st.canc))}`, tone: 'brand', icon: 'user', title: '미입금·테스트·사유 미기재를 제외한 취소' }),
      kpi({ label: '취소 금액', value: U.wonShort(st.cancelAmt), sub: `건당 ${U.wonShort(pctOf(st.cancelAmt, st.canc))}`, title: U.won(st.cancelAmt), tone: 'dark', icon: 'trendDown' }),
    ]));
    const r1 = row('g-2');
    view.appendChild(r1);
    mount(r1, (rf) => {
      const mode = S.ui.reasonMode;
      const list = mode === 'group' ? groups : agg(st.cancList, (r) => r.cancelReason || '(미기재)');
      return card({
        title: '취소 사유', color: 'red', sub: `취소 ${U.n(st.canc)}건`,
        controls: [segCtl([{ id: 'group', label: '유형별' }, { id: 'raw', label: '원문' }], mode, (v) => { S.ui.reasonMode = v; rf(); }, '취소 사유 보기')],
        render: (body) => C.hbars(body, {
          items: list.slice(0, 12).map((a) => ({ label: a.key, value: a.n, sub: U.pct(a.n / st.canc), tipRows: [{ label: '취소 금액', value: U.won(a.paidAll) }] })),
          fmt: (v) => U.n(v) + '건', accent: 'red', valueLabel: '취소',
        }),
        table: () => ({ headers: ['사유', '건수', '비중(%)', '취소 금액'], rows: list.map((a) => [a.key, a.n, Math.round((a.n / st.canc) * 1000) / 10, a.paidAll]) }),
        csv: '취소사유_' + mode,
      });
    });
    mount(r1, (rf) => {
      const dim = S.ui.cancelDim;
      const keys = statusKeys(R);
      const dims = {
        payMethod: { label: '결제수단', fn: (r) => r.payMethod },
        roomType: { label: '객실유형', fn: (r) => r.roomType },
        lead: { label: '리드타임', fn: (r) => (r.lead == null ? null : (LEAD_BUCKETS.find((b) => b.test(r.lead)) || {}).label), order: LEAD_BUCKETS.map((b) => b.label) },
        nights: { label: '숙박일수', fn: (r) => (r.n >= 3 ? '3박 이상' : r.n + '박'), order: ['1박', '2박', '3박 이상'] },
        region: { label: '지역', fn: (r) => r.region },
      };
      let list = agg(R, dims[dim].fn);
      if (dims[dim].order) list.sort((a, b) => dims[dim].order.indexOf(a.key) - dims[dim].order.indexOf(b.key));
      list = foldTail(list, 10);
      return card({
        title: '구분별 예약 결과', color: 'brand',
        controls: [selectCtl(Object.entries(dims).map(([id, d]) => ({ id, label: d.label })), dim, (v) => { S.ui.cancelDim = v; rf(); }, { label: '기준' })],
        render: (body) => C.shareRows(body, {
          rows: list.map((a) => ({ label: a.key, parts: parts(a), total: a.n })), keys, labelHead: dims[dim].label,
          metricLabel: '취소율', metric: (r2, total) => U.pct(r2.parts.cancelled / total),
        }),
        table: () => ({ headers: [dims[dim].label, '예약', '확정', '대기', '취소', '취소율(%)'], rows: list.map((a) => [a.key, a.n, a.confirmed, a.pending, a.cancelled, Math.round((a.cancelled / a.n) * 1000) / 10]) }),
        csv: '구분별_예약결과_' + dim,
      });
    });
    mount(view, (rf) => checkinStackCard(R, rf, { dateKey: 'bookedAt', title: '신청일별 예약 결과', color: 'gold', hidden: S.ui.cancelStackHidden, marker: false, csv: '신청일별_예약결과' }));
    const r3 = row('g-12');
    view.appendChild(r3);
    mount(r3, () => {
      const list = agg(st.cancList, (r) => r.facility).slice(0, 8);
      const allBy = new Map(agg(R, (r) => r.facility).map((a) => [a.key, a]));
      return card({
        title: '취소 많은 업체', color: 'red', sub: '오른쪽 % = 업체별 취소율',
        render: (body) => C.hbars(body, {
          items: list.map((a) => { const t = allBy.get(a.key); return { label: shortFac(a.key), title: a.key, value: a.n, sub: U.pct(a.n / t.n, 0), tipRows: [{ label: '전체 예약', value: U.n(t.n) + '건' }, { label: '취소율', value: U.pct(a.n / t.n) }] }; }),
          fmt: (v) => U.n(v) + '건', accent: 'red', valueLabel: '취소', onClick: (it) => setFilter({ facility: it.title }),
        }),
        table: () => ({ headers: ['업체', '취소', '전체 예약', '취소율(%)'], rows: list.map((a) => { const t = allBy.get(a.key); return [a.key, a.n, t.n, Math.round((a.n / t.n) * 1000) / 10]; }) }),
        csv: '취소많은업체',
      });
    });
    mount(r3, () => {
      const rows = st.cancList.slice().sort((a, b) => (b.bookedAt || '').localeCompare(a.bookedAt || ''));
      return card({
        title: '취소 예약 목록', color: 'ink', sub: `${U.n(rows.length)}건`,
        render: (body) => C.table(body, {
          rows, pageSize: 8, onRow: openDrawer,
          columns: [
            { key: 'bookedAt', label: '신청일', fmt: (r) => U.fmtDate(r.bookedAt, 'md') },
            { key: 'facility', label: '업체', cls: 'ellip', fmt: (r) => h('span', { text: shortFac(r.facility), title: r.facility }) },
            { key: 'checkIn', label: '입실일', fmt: (r) => U.fmtDate(r.checkIn, 'md') },
            { key: 'lead', label: '리드타임', align: 'right', fmt: (r) => (r.lead == null ? '–' : r.lead + '일') },
            { key: 'paid', label: '금액', align: 'right', fmt: (r) => U.won(r.paid) },
            { key: 'cancelGroup', label: '사유', fmt: (r) => h('span', { text: r.cancelGroup || '–', title: r.cancelReason || '' }) },
          ],
        }),
        table: () => ({ headers: ['예약번호', '신청일', '업체', '입실일', '실 결제금액', '결제수단', '취소 사유', '사유 유형'], rows: rows.map((r) => [r.id, r.bookedAt, r.facility, r.checkIn, r.paid, r.payMethod, r.cancelReason, r.cancelGroup]) }),
        csv: '취소예약목록',
      });
    });
  };

  /* ================= 화면: 업체·지역 ================= */
  V.facility = function (view, R) {
    const st = stats(R);
    const facs = agg(R, (r) => r.facility);
    const regions = agg(R, (r) => r.region);
    const rooms = agg(R, (r) => r.facility + ' · ' + (r.roomName || r.roomId || '객실'));
    const types = new Set(R.map((r) => r.roomType));
    const top = facs[0];
    view.appendChild(kpiRow([
      kpi({ label: '예약 업체', value: U.n(facs.length), unit: '곳', sub: `지역 ${U.n(regions.length)}곳`, tone: 'brand', icon: 'folder' }),
      kpi({ label: '예약된 객실(사이트)', value: U.n(rooms.length), unit: '개', sub: `유형 ${U.n(types.size)}개`, tone: 'dark', icon: 'calendar' }),
      kpi({ label: '1위 업체 비중', value: top ? U.pct(top.n / R.length) : '–', sub: top ? shortFac(top.key).slice(0, 12) : '', title: top ? `${top.key} ${top.n}건` : '', tone: 'brand', icon: 'pie' }),
      kpi({ label: '확정 숙박', value: U.n(st.confNights), unit: '박', sub: `업체당 ${U.n1(pctOf(st.confNights, facs.length))}박`, tone: 'dark', icon: 'trendUp' }),
    ]));
    const r1 = row('g-2');
    view.appendChild(r1);
    mount(r1, () => pillCard('지역별 예약', 'ink', foldTail(regions, 10)));
    mount(r1, () => {
      const list = agg(R.filter((r) => r.district), (r) => r.district).slice(0, 8);
      return card({
        title: '시·군·구 Top 8', color: 'ink',
        render: (body) => C.hbars(body, {
          items: list.map((a) => ({ label: a.key, value: a.n, sub: U.wonShort(a.revenue), tipRows: [{ label: '확정', value: U.n(a.confirmed) + '건' }, { label: '확정 매출', value: U.won(a.revenue) }] })),
          fmt: (v) => U.n(v) + '건', accent: 'ink', valueLabel: '예약',
        }),
        table: () => ({ headers: ['시·군·구', '예약', '확정', '확정 매출'], rows: list.map((a) => [a.key, a.n, a.confirmed, a.revenue]) }),
        csv: '시군구별_예약',
      });
    });
    mount(view, () => {
      const regionOf = new Map(R.map((r) => [r.facility, r.region]));
      return card({
        title: '업체별 성과', color: 'brand', sub: '행을 누르면 해당 업체로 필터링',
        render: (body) => C.table(body, {
          rows: facs, pageSize: 10, sortKey: 'n', sortDir: 'desc', onRow: (a) => setFilter({ facility: a.key }),
          columns: [
            { key: 'key', label: '업체', cls: 'ellip', fmt: (a) => h('span', { class: 'cell-id' }, h('span', { class: 'diamond' }), h('span', { text: a.key, title: a.key })) },
            { key: 'region', label: '지역', fmt: (a) => regionOf.get(a.key) || '–', sort: (a) => regionOf.get(a.key) },
            { key: 'n', label: '예약', align: 'right' },
            { key: 'confirmed', label: '확정', align: 'right' },
            { key: 'mix', label: '상태 구성', sortable: false, fmt: (a) => { const bar = h('div', { class: 'seg-thin', style: { width: '120px' } }); statusKeys(R).forEach((k) => { if (a[k.key]) bar.appendChild(h('span', { class: 'seg', style: { flexGrow: a[k.key], background: C.color(k.color) }, title: `${k.name} ${a[k.key]}건` })); }); return bar; } },
            { key: 'rate', label: '취소율', align: 'right', fmt: (a) => U.pct(a.cancelled / a.n), sort: (a) => a.cancelled / a.n },
            { key: 'revenue', label: '확정 매출', align: 'right', fmt: (a) => U.won(a.revenue) },
            { key: 'avg', label: '객단가', align: 'right', fmt: (a) => (a.confirmed ? U.won(a.revenue / a.confirmed) : '–'), sort: (a) => (a.confirmed ? a.revenue / a.confirmed : null) },
            { key: 'nights', label: '확정 박수', align: 'right' },
          ],
        }),
        table: () => ({ headers: ['업체', '지역', '예약', '확정', '대기', '취소', '취소율(%)', '확정 매출', '객단가', '확정 박수'], rows: facs.map((a) => [a.key, regionOf.get(a.key), a.n, a.confirmed, a.pending, a.cancelled, Math.round((a.cancelled / a.n) * 1000) / 10, a.revenue, a.confirmed ? Math.round(a.revenue / a.confirmed) : null, a.nights]) }),
        csv: '업체별_성과',
      });
    });
    const r3 = row('g-2');
    view.appendChild(r3);
    mount(r3, (rf) => {
      const by = S.ui.facRank;
      const list = facs.slice().sort((a, b) => (by === 'revenue' ? b.revenue - a.revenue : b.nights - a.nights)).filter((a) => (by === 'revenue' ? a.revenue : a.nights) > 0).slice(0, 8);
      return card({
        title: '업체 순위', color: 'gold',
        controls: [segCtl([{ id: 'revenue', label: '확정 매출' }, { id: 'nights', label: '확정 박수' }], by, (v) => { S.ui.facRank = v; rf(); }, '순위 기준')],
        render: (body) => C.hbars(body, {
          items: list.map((a) => ({ label: shortFac(a.key), title: a.key, value: by === 'revenue' ? a.revenue : a.nights, sub: by === 'revenue' ? `${U.n(a.confirmed)}건` : U.wonShort(a.revenue) })),
          fmt: by === 'revenue' ? U.wonShort : (v) => U.n(v) + '박', accent: 'gold', valueLabel: by === 'revenue' ? '확정 매출' : '확정 박수', onClick: (it) => setFilter({ facility: it.title }),
        }),
        table: () => ({ headers: ['업체', '확정 매출', '확정 박수', '확정 건수'], rows: list.map((a) => [a.key, a.revenue, a.nights, a.confirmed]) }),
        csv: '업체순위_' + by,
      });
    });
    mount(r3, () => {
      const list = rooms.slice(0, 8);
      return card({
        title: '객실(사이트)별 예약 Top 8', color: 'ink',
        render: (body) => C.hbars(body, {
          items: list.map((a) => { const r0 = a.rows[0]; return { label: `${r0.roomName || '객실'} · ${shortFac(r0.facility)}`, title: a.key, value: a.n, sub: U.pct(a.cancelled / a.n, 0) + ' 취소', tipRows: [{ label: '유형', value: r0.roomType }, { label: '확정', value: U.n(a.confirmed) + '건' }, { label: '확정 매출', value: U.won(a.revenue) }] }; }),
          fmt: (v) => U.n(v) + '건', accent: 'ink', valueLabel: '예약',
        }),
        table: () => ({ headers: ['업체 · 객실', '예약', '확정', '취소', '확정 매출'], rows: list.map((a) => [a.key, a.n, a.confirmed, a.cancelled, a.revenue]) }),
        csv: '객실별_예약',
      });
    });
  };

  /* ================= 화면: 고객·이용패턴 ================= */
  V.guests = function (view, R) {
    const gs = agg(R.filter((r) => r.guestKey), (r) => r.guestKey);
    const repeat = gs.filter((g) => g.n >= 2);
    const leads = R.map((r) => r.lead).filter((v) => v != null && v >= 0);
    const withKids = R.filter((r) => (r.children || 0) > 0).length;
    view.appendChild(kpiRow([
      kpi({ label: '고유 예약자', value: U.n(gs.length), unit: '명', sub: `2건 이상 ${U.n(repeat.length)}명`, tone: 'brand', icon: 'user', title: R.some((r) => r.guest && String(r.guest).includes('*')) ? '마스킹된 이름 기준 추정치 — 원본 파일을 업로드하면 정확해집니다' : '예약자명 기준 (동명이인 구분 불가)' }),
      kpi({ label: '평균 인원', value: U.n1(U.avg(R, (r) => r.guests)), unit: '명', sub: `성인 ${U.n1(U.avg(R, (r) => r.adults || 0))} · 소인 ${U.n1(U.avg(R, (r) => r.children || 0))}`, tone: 'dark', icon: 'pie' }),
      kpi({ label: '아동 동반', value: U.pct(pctOf(withKids, R.length)), sub: `${U.n(withKids)}건`, tone: 'brand', icon: 'spark' }),
      kpi({ label: '리드타임 중앙값', value: U.n1(U.median(leads)), unit: '일', sub: `평균 ${U.n1(U.avg(leads))}일`, tone: 'dark', icon: 'history', title: '예약신청일부터 입실일까지 걸린 날' }),
    ]));
    const r1 = row('g-2');
    view.appendChild(r1);
    mount(r1, () => {
      const list = LEAD_BUCKETS.map((b) => { const rows = R.filter((r) => r.lead != null && b.test(r.lead)); const a = agg(rows, () => b.label)[0] || { key: b.label, n: 0, confirmed: 0, pending: 0, cancelled: 0, revenue: 0 }; return a; });
      return pillCard('리드타임 분포', 'brand', list, { cardSub: '신청일 → 입실일', sub: (a, t) => (t ? U.pct(a.n / t, 0) : ''), tipRows: (a) => [{ label: '확정', value: U.n(a.confirmed) + '건' }, { label: '취소율', value: a.n ? U.pct(a.cancelled / a.n) : '–' }] });
    });
    mount(r1, (rf) => {
      const mode = S.ui.wdMode;
      const key = mode === 'checkin' ? 'checkIn' : 'bookedAt';
      const list = [1, 2, 3, 4, 5, 6, 0].map((wd) => { const rows = R.filter((r) => r[key] && U.weekday(r[key]) === wd); return agg(rows, () => U.WD[wd])[0] || { key: U.WD[wd], n: 0, confirmed: 0, pending: 0, cancelled: 0, revenue: 0 }; });
      return pillCard('요일별 분포', 'ink', list, {
        controls: [segCtl([{ id: 'checkin', label: '입실 요일' }, { id: 'booked', label: '신청 요일' }], mode, (v) => { S.ui.wdMode = v; rf(); }, '요일 기준')],
        tipRows: (a) => [{ label: '확정', value: U.n(a.confirmed) + '건' }, { label: '취소율', value: a.n ? U.pct(a.cancelled / a.n) : '–' }],
      });
    });
    mount(view, (rf) => timeHeatCard(R, rf));
    const r2 = row('g-2');
    view.appendChild(r2);
    mount(r2, () => {
      const nb = [{ label: '1박', f: (r) => r.n === 1, color: '--seq-3', dark: true }, { label: '2박', f: (r) => r.n === 2, color: '--seq-4' }, { label: '3박 이상', f: (r) => r.n >= 3, color: '--seq-6' }];
      const partsN = nb.map((b) => ({ label: b.label, value: R.filter(b.f).length, color: b.color, darkInk: b.dark }));
      const mini = [
        ['평균 숙박', `${U.n1(U.avg(R, (r) => r.n))}박`, `총 ${U.n(U.sum(R, (r) => r.roomNights))} 객실·박`],
        ['반려동물 동반', U.pct(pctOf(R.filter((r) => r.pets > 0).length, R.length)), `${U.n(R.filter((r) => r.pets > 0).length)}건`],
        ['차량 2대 이상', U.pct(pctOf(R.filter((r) => r.cars >= 2).length, R.length)), `${U.n(R.filter((r) => r.cars >= 2).length)}건`],
        ['성인만 예약', U.pct(pctOf(R.length - withKids, R.length)), `${U.n(R.length - withKids)}건`],
      ];
      return card({
        title: '숙박일수 · 동반 현황', color: 'ink',
        render: (body) => {
          U.clear(body);
          const seg = h('div');
          body.appendChild(seg);
          C.segbar(seg, { parts: partsN, fmt: (v) => U.n(v) + '건' });
          body.appendChild(h('div', { class: 'mini-stats', style: { marginTop: '18px' } }, mini.map(([l, v, s]) => h('div', { class: 'mini' }, h('div', { class: 'mini-l', text: l }), h('div', { class: 'mini-v', text: v }), h('div', { class: 'mini-s', text: s })))));
        },
        table: () => ({ headers: ['항목', '값', '비고'], rows: partsN.map((p) => [p.label, p.value, '건']).concat(mini) }),
        csv: '숙박일수_동반현황',
      });
    });
    mount(r2, () => {
      const list = [1, 2, 3, 4, 5].map((n) => { const rows = R.filter((r) => (n === 5 ? r.guests >= 5 : r.guests === n)); return agg(rows, () => (n === 5 ? '5명+' : n + '명'))[0] || { key: n === 5 ? '5명+' : n + '명', n: 0, confirmed: 0, pending: 0, cancelled: 0, revenue: 0 }; });
      return pillCard('인원 구성 (성인+소인)', 'gold', list, { tipRows: (a) => [{ label: '확정', value: U.n(a.confirmed) + '건' }, { label: '확정 매출', value: U.won(a.revenue) }] });
    });
    mount(view, () => {
      const top = gs.filter((g) => g.n >= 2).slice(0, 30);
      return card({
        title: '2건 이상 예약한 고객', color: 'brand', sub: S.settings.mask ? '이름은 마스킹 표시 · 동명이인 구분 불가' : '동명이인 구분 불가',
        render: (body) => C.table(body, {
          rows: top, pageSize: 8, sortKey: 'n', sortDir: 'desc', empty: '2건 이상 예약한 고객이 없습니다',
          columns: [
            { key: 'key', label: '예약자', fmt: (a) => h('span', { class: 'cell-id' }, h('span', { class: 'diamond' }), h('span', { text: nameOf(a.rows[0]) })), sort: (a) => a.key },
            { key: 'n', label: '예약', align: 'right' },
            { key: 'confirmed', label: '확정', align: 'right' },
            { key: 'cancelled', label: '취소', align: 'right' },
            { key: 'rate', label: '취소율', align: 'right', fmt: (a) => U.pct(a.cancelled / a.n), sort: (a) => a.cancelled / a.n },
            { key: 'facs', label: '이용 업체', cls: 'ellip', fmt: (a) => { const f = agg(a.rows, (r) => r.facility); return h('span', { text: shortFac(f[0].key) + (f.length > 1 ? ` 외 ${f.length - 1}곳` : ''), title: f.map((x) => x.key).join(', ') }); }, sortable: false },
            { key: 'last', label: '최근 신청일', fmt: (a) => U.fmtDate(a.rows.map((r) => r.bookedAt).sort().pop(), 'dot'), sort: (a) => a.rows.map((r) => r.bookedAt).sort().pop() },
          ],
        }),
        table: () => ({ headers: ['예약자', '예약', '확정', '취소', '확정 매출'], rows: top.map((a) => [nameOf(a.rows[0]), a.n, a.confirmed, a.cancelled, a.revenue]) }),
        csv: '다건예약고객',
      });
    });
  };

  /* ================= 화면: 입실 캘린더 ================= */
  V.calendar = function (view, R) {
    const months = R.map((r) => U.monthKey(r.checkIn)).sort();
    if (!months.length) { const c = card({ title: '입실 캘린더', color: 'brand', render: (b) => C.empty(b) }); view.appendChild(c); S.cards.push(c); return; }
    const minM = months[0], maxM = months[months.length - 1];
    if (!S.ui.calMonth || S.ui.calMonth < minM || S.ui.calMonth > maxM) S.ui.calMonth = S.ref && U.monthKey(S.ref) >= minM && U.monthKey(S.ref) <= maxM ? U.monthKey(S.ref) : minM;
    const metric = S.ui.calMetric;
    const pick = (r) => (metric === 'confirmed' ? r.status === 'confirmed' : metric === 'active' ? r.status !== 'cancelled' : true);
    const stayDates = (r) => U.rangeDays(r.checkIn, U.addDays(r.checkIn, r.n - 1));
    const values = {};
    R.filter(pick).forEach((r) => {
      if (metric === 'stay') { if (r.status === 'cancelled') return; stayDates(r).forEach((d) => { values[d] = (values[d] || 0) + (r.rooms || 1); }); }
      else values[r.checkIn] = (values[r.checkIn] || 0) + 1;
    });
    const byDay = U.groupBy(R, (r) => r.checkIn);
    if (!S.ui.calSel || U.monthKey(S.ui.calSel) !== S.ui.calMonth) {
      const inMonth = Object.keys(values).filter((k) => U.monthKey(k) === S.ui.calMonth).sort();
      S.ui.calSel = S.ref && U.monthKey(S.ref) === S.ui.calMonth && values[S.ref] ? S.ref : (inMonth.find((k) => !S.ref || k >= S.ref) || inMonth[0] || null);
    }
    const sel = S.ui.calSel;
    const r1 = row('g-21');
    view.appendChild(r1);
    let listRefresh = null;
    mount(r1, (rf) => {
      const mk = S.ui.calMonth;
      const nav = h('div', { class: 'cal-nav' });
      const prev = h('button', { type: 'button', class: 'icon-btn sq', html: I.chevL, 'aria-label': '이전 달', disabled: mk <= minM });
      const next = h('button', { type: 'button', class: 'icon-btn sq', html: I.chevR, 'aria-label': '다음 달', disabled: mk >= maxM });
      prev.addEventListener('click', () => { S.ui.calMonth = U.addMonths(mk, -1); render(); });
      next.addEventListener('click', () => { S.ui.calMonth = U.addMonths(mk, 1); render(); });
      nav.append(prev, h('span', { class: 'cal-title', text: U.fmtDate(mk + '-01', 'kym') }), next);
      const unit = metric === 'stay' ? '실' : '건';
      return card({
        title: '입실 캘린더', color: 'brand',
        controls: [selectCtl([{ id: 'confirmed', label: '확정 입실' }, { id: 'active', label: '확정+대기 입실' }, { id: 'all', label: '전체 입실(취소 포함)' }, { id: 'stay', label: '숙박 중 객실' }], metric, (v) => { S.ui.calMetric = v; render(); }, { aria: '표시 기준' }), nav],
        render: (body) => C.calendar(body, {
          month: mk, values, selected: S.ui.calSel, refKey: S.ref, unit,
          tipRows: (k) => { const rs = byDay.get(k) || []; const a = agg(rs, () => 'x')[0]; return a ? [{ color: C.color('--s-confirmed'), key: 'rect', label: '확정', value: U.n(a.confirmed) }, { color: C.color('--s-pending'), key: 'rect', label: '대기', value: U.n(a.pending) }, { color: C.color('--s-cancelled'), key: 'rect', label: '취소', value: U.n(a.cancelled) }].concat(metric === 'stay' ? [{ label: '숙박 중 객실', value: U.n(values[k] || 0) + '실' }] : []) : [{ label: '입실 예약 없음', value: '' }]; },
          onPick: (k) => { S.ui.calSel = k; rf(); if (listRefresh) listRefresh(); },
        }),
        table: () => ({ headers: ['날짜', metric === 'stay' ? '숙박 중 객실' : '입실 건수'], rows: U.rangeDays(mk + '-01', `${mk}-${U.pad(U.daysInMonth(mk))}`).map((d) => [d, values[d] || 0]) }),
        csv: '입실캘린더_' + mk,
      });
    });
    mount(r1, (rf) => {
      listRefresh = rf;
      const day = S.ui.calSel || sel;
      const rows = day ? (metric === 'stay' ? R.filter((r) => r.status !== 'cancelled' && r.checkIn <= day && r.checkOut > day) : (byDay.get(day) || []).filter(pick)) : [];
      rows.sort((a, b) => ['confirmed', 'pending', 'other', 'cancelled'].indexOf(a.status) - ['confirmed', 'pending', 'other', 'cancelled'].indexOf(b.status));
      return card({
        title: day ? `${U.fmtDate(day, 'kmdw')} ${metric === 'stay' ? '숙박' : '입실'}` : '날짜를 선택하세요', color: 'ink', sub: day ? `${U.n(rows.length)}건` : '캘린더에서 날짜를 누르면 예약이 표시됩니다',
        render: (body) => {
          U.clear(body);
          if (!rows.length) return C.empty(body, day ? '예약이 없습니다' : '선택한 날짜가 없습니다');
          const list = h('div', { class: 'blist' });
          rows.forEach((r) => {
            const b = h('button', { type: 'button', class: 'bitem' },
              h('span', { class: 'bi-t', text: shortFac(r.facility) }), statusPill(r),
              h('span', { class: 'bi-s', text: `${r.roomName || r.roomType} · ${r.n}박 · ${r.guests}명 · ${U.won(r.paid)} · ${nameOf(r)}` }));
            b.addEventListener('click', () => openDrawer(r));
            list.appendChild(b);
          });
          body.appendChild(list);
        },
        table: () => ({ headers: ['업체', '객실', '박', '인원', '실 결제금액', '상태'], rows: rows.map((r) => [r.facility, r.roomName, r.n, r.guests, r.paid, r.statusRaw]) }),
        csv: '선택일_예약',
      });
    });
    mount(view, () => {
      const from = S.ref, to = S.ref ? U.addDays(S.ref, 13) : null;
      const rows = R.filter((r) => r.status !== 'cancelled' && from && r.checkIn >= from && r.checkIn <= to).sort((a, b) => a.checkIn.localeCompare(b.checkIn));
      return card({
        title: '향후 14일 입실 예정', color: 'ink', sub: from ? `${U.fmtDate(from, 'md')} ~ ${U.fmtDate(to, 'md')} · 취소 제외 ${U.n(rows.length)}건` : '',
        render: (body) => C.table(body, {
          rows, pageSize: 10, onRow: openDrawer, empty: '향후 14일 내 입실 예정이 없습니다',
          columns: [
            { key: 'checkIn', label: '입실일', fmt: (r) => U.fmtDate(r.checkIn, 'mdw') },
            { key: 'n', label: '박', align: 'right' },
            { key: 'facility', label: '업체', cls: 'ellip', fmt: (r) => h('span', { text: r.facility, title: r.facility }) },
            { key: 'roomName', label: '객실', cls: 'ellip' },
            { key: 'guest', label: '예약자', fmt: nameOf },
            { key: 'guests', label: '인원', align: 'right', fmt: (r) => `${r.guests}명` },
            { key: 'paid', label: '실 결제금액', align: 'right', fmt: (r) => U.won(r.paid) },
            { key: 'status', label: '상태', fmt: statusPill, sort: (r) => r.statusRaw },
          ],
        }),
        table: () => ({ headers: ['입실일', '박', '업체', '객실', '예약자', '인원', '실 결제금액', '상태'], rows: rows.map((r) => [r.checkIn, r.n, r.facility, r.roomName, nameOf(r), r.guests, r.paid, r.statusRaw]) }),
        csv: '향후14일_입실예정',
      });
    });
  };

  /* ================= 화면: 예약 목록 ================= */
  V.list = function (view, R) {
    mount(view, (rf) => {
      const q = S.ui.listQuery.trim().toLowerCase();
      const rows = R.filter((r) => (!q || [r.id, r.guest, r.facility, r.roomName, r.roomType, r.address, r.payMethod, r.statusRaw, r.cancelReason, r.couponName, r.reliefName].some((v) => v != null && String(v).toLowerCase().includes(q))));
      const input = h('input', { type: 'search', placeholder: '예약번호·예약자·업체·객실 검색', value: S.ui.listQuery, 'aria-label': '예약 검색' });
      input.addEventListener('input', U.debounce(() => { S.ui.listQuery = input.value; rf(); const n = $('.card input[type="search"]'); if (n) { n.focus(); n.setSelectionRange(n.value.length, n.value.length); } }, 250));
      const exp = h('button', { type: 'button', class: 'btn', html: I.download + '<span>CSV</span>', title: '현재 목록을 원본 컬럼 형식으로 저장' });
      exp.addEventListener('click', () => U.download(`예약목록_${U.todayKey()}.csv`, D.exportCSV(rows, S.settings.mask)));
      return card({
        title: '예약 목록', color: 'ink', sub: `${U.n(rows.length)}건`,
        controls: [h('label', { class: 'search', style: { width: '260px', margin: 0, background: 'var(--surface-2)' } }, h('span', { html: I.search }), input), exp],
        render: (body) => C.table(body, { rows, columns: listColumns(false), pageSize: 15, sortKey: 'bookedAt', sortDir: 'desc', onRow: openDrawer, empty: '검색 결과가 없습니다' }),
      });
    });
  };

  /* ================= 화면: 유저 모집단 현황 (예약 데이터와 별도) ================= */
  const RESV_KEYS = UD.RESV.map((lab, i) => ({ key: 'r' + i, name: lab, color: ['--gray-s', '--seq-2', '--seq-3', '--seq-4', '--seq-6'][i] }));
  function usersEmpty(view) {
    const c = card({
      title: '유저 모집단 데이터를 올려 주세요', color: 'brand', sub: '예약 데이터와 따로 관리됩니다',
      render: (body) => {
        U.clear(body);
        body.appendChild(dropzone('users'));
        body.appendChild(h('ul', { class: 'steps', style: { marginTop: '14px' } },
          h('li', { text: '베타 테스터 모집 결과 같은 유저 명단 엑셀(.xlsx)이나 CSV를 그대로 올리면 됩니다.' }),
          h('li', { text: '기기, 캠핑 빈도, 처음 알게 된 경로, 최근 6개월 예약 횟수, 회원 가입 여부, 동의 항목을 컬럼명으로 자동 인식합니다.' }),
          h('li', { text: '이름·휴대폰·이메일은 중복과 형식 점검에만 쓰고 바로 버립니다. 화면·브라우저 저장·내보내기 어디에도 남지 않습니다.' })));
      },
    });
    view.appendChild(c);
    S.cards.push(c);
  }
  V.users = function (view, P) {
    if (!P) return usersEmpty(view);
    const all = S.users.records;
    const n = P.length;
    if (!n) { const c = card({ title: '모집단 현황', color: 'brand', render: (b) => C.empty(b, '선택한 조건에 맞는 유저가 없습니다') }); view.appendChild(c); S.cards.push(c); return; }
    const cnt = (f) => P.filter(f).length;
    const known = cnt((r) => r.ri != null);
    const booked = cnt((r) => r.ri > 0), repeat = cnt((r) => r.ri >= 2), loyal = cnt((r) => r.ri >= 3);
    const heavy = cnt((r) => r.fi === 0);
    const memY = cnt((r) => r.member === true), memN = cnt((r) => r.member === false);
    const dup = cnt((r) => r.dup);
    const byKey = (key, order) => {
      const m = new Map();
      P.forEach((r) => { const k = r[key]; if (!m.has(k)) m.set(k, []); m.get(k).push(r); });
      let keys = Array.from(m.keys());
      keys = order ? order.filter((k) => m.has(k)).concat(keys.filter((k) => !order.includes(k))) : keys.sort((a, b) => m.get(b).length - m.get(a).length);
      return keys.map((k) => ({ key: k, rows: m.get(k), n: m.get(k).length }));
    };
    const exp = (rows) => { const k = rows.filter((r) => r.ri != null); return k.length ? k.filter((r) => r.ri > 0).length / k.length : null; };
    const pp = (x) => U.pct(x / n);

    view.appendChild(kpiRow([
      kpi({ label: '모집단', value: U.n(n), unit: '명', sub: n === all.length ? (dup ? `중복 의심 ${dup}건` : '중복 없음') : `전체의 ${U.pct(n / all.length)}`, tone: 'brand', icon: 'users', title: `전체 ${U.n(all.length)}명` }),
      kpi({ label: '회원 가입률', value: U.pct(pctOf(memY, memY + memN)), sub: `미가입 ${U.n(memN)}명`, tone: 'dark', icon: 'user' }),
      kpi({ label: '최근 6개월 예약 경험', value: U.pct(pctOf(booked, known)), sub: `2회 이상 ${U.pct(pctOf(repeat, known))}`, tone: 'brand', icon: 'calendar', title: '땡큐캠핑을 통해 최근 6개월에 1회 이상 예약한 비율' }),
      kpi({ label: '월 1회 이상 캠핑', value: pp(heavy), sub: `${U.n(heavy)}명`, tone: 'dark', icon: 'spark' }),
    ]));

    // ---- 인사이트 + OS
    const r1 = row('g-21');
    view.appendChild(r1);
    const side = h('div', { class: 'col-stack' });
    mount(r1, () => card({
      title: '주요 인사이트', color: 'gold', sub: '현재 선택 기준 자동 요약',
      render: (body) => {
        const b = (t) => h('b', { text: t });
        const li = (icon, kids, warn) => h('li', { class: warn ? 'ins-warn' : '' }, h('span', { class: 'ins-ico', html: I[icon] }), h('span', null, kids));
        const out = [];
        const os = byKey('os', ['Android', 'iPhone', '기타']);
        const and = os.find((x) => x.key === 'Android'), ios = os.find((x) => x.key === 'iPhone');
        out.push(li('users', ['Android ', b(and ? pp(and.n) : '0%'), ' · iPhone ', b(ios ? pp(ios.n) : '0%'), '입니다. 베타 테스트 기기 구성을 이 비율에 맞추세요.']));
        const target = cnt((r) => r.fi === 0 && r.ri === 0);
        if (target) out.push(li('spark', ['월 1회 이상 캠핑하지만 최근 6개월 땡큐캠핑 예약이 없는 유저가 ', b(`${U.n(target)}명(${pp(target)})`), '입니다. 예약 전환 1순위 대상입니다.']));
        if (loyal) out.push(li('trendUp', ['최근 6개월 4회 이상 예약한 충성 유저는 ', b(`${U.n(loyal)}명(${U.pct(pctOf(loyal, known))})`), '입니다.']));
        const ch = byKey('channelGroup').filter((x) => x.key !== '미응답');
        if (ch.length) out.push(li('search', ['처음 알게 된 경로 1위는 ', b(`${ch[0].key} ${pp(ch[0].n)}`), ch[1] ? `, 2위는 ${ch[1].key} ${pp(ch[1].n)}입니다.` : '입니다.']));
        const camp = cnt((r) => r.channelGroup === '캠핑장 예약 연계');
        if (camp) out.push(li('folder', ['이용하던 캠핑장이 땡큐캠핑으로 예약을 옮기면서 알게 된 응답이 ', b(`${U.n(camp)}건`), ' 있습니다(직접 입력 응답).']));
        if (memN) out.push(li('user', ['회원 미가입 ', b(`${U.n(memN)}명`), '은 베타 참여 전에 가입 안내가 필요합니다.']));
        const badPh = cnt((r) => r.phoneOk === false), typo = cnt((r) => r.typo);
        if (dup || badPh || typo) out.push(li('alert', [`데이터 점검: 중복 의심 ${dup}건 · 휴대폰 형식 이상 ${badPh}건 · 이메일 도메인 오타 의심 ${typo}건. 안내 발송 전 확인하세요.`], true));
        U.clear(body).appendChild(h('ul', { class: 'insights' }, out));
      },
    }));
    r1.appendChild(side);
    mount(side, () => {
      const os = byKey('os', ['Android', 'iPhone', '기타']);
      const col = { Android: '--accent', iPhone: '--hbar-ink', 기타: '--gray-s' };
      return card({
        title: '기기 OS', color: 'brand',
        render: (body) => {
          U.clear(body);
          const seg = h('div');
          body.appendChild(seg);
          C.segbar(seg, { parts: os.map((x) => ({ label: x.key, value: x.n, color: col[x.key] || '--gray-s', darkInk: x.key === '기타' || (x.key === 'iPhone' && document.documentElement.dataset.theme === 'dark') })), fmt: (v) => U.n(v) + '명' });
          body.appendChild(h('div', { class: 'mini-stats', style: { marginTop: '16px' } }, os.filter((x) => x.key !== '기타').map((x) => h('div', { class: 'mini' },
            h('div', { class: 'mini-l', text: x.key }), h('div', { class: 'mini-v', text: pp(x.n) }),
            h('div', { class: 'mini-s', text: `${U.n(x.n)}명 · 예약 경험 ${U.pct(exp(x.rows), 0)}` })))));
        },
        table: () => ({ headers: ['OS', '인원', '비중(%)', '예약 경험률(%)'], rows: os.map((x) => [x.key, x.n, Math.round((x.n / n) * 1000) / 10, Math.round((exp(x.rows) || 0) * 1000) / 10]) }),
        csv: '모집단_OS',
      });
    });

    // ---- 캠핑 빈도 / 예약 횟수
    const r2 = row('g-2');
    view.appendChild(r2);
    const pillUsers = (title, color, list, tip) => card({
      title, color,
      render: (body) => C.pills(body, { items: list.map((x) => ({ label: x.key, value: x.n, sub: pp(x.n), tipRows: tip(x) })), accent: color, fmt: U.n, valueLabel: '명' }),
      table: () => ({ headers: ['응답', '인원', '비중(%)'], rows: list.map((x) => [x.key, x.n, Math.round((x.n / n) * 1000) / 10]) }),
      csv: '모집단_' + title,
    });
    mount(r2, () => pillUsers('캠핑 빈도', 'brand', byKey('freqLabel', UD.FREQ), (x) => [{ label: '6개월 예약 경험', value: U.pct(exp(x.rows)) }]));
    mount(r2, () => pillUsers('최근 6개월 땡큐캠핑 예약 횟수', 'ink', byKey('resvLabel', UD.RESV), (x) => [{ label: '월 1회 이상 캠핑', value: U.pct(x.rows.filter((r) => r.fi === 0).length / x.n) }]));

    // ---- 빈도 × 예약 히트맵
    mount(view, () => {
      const rowsH = UD.FREQ.map((lab) => ({ label: lab }));
      const cols = UD.RESV.map((lab) => ({ label: lab, short: lab }));
      const values = UD.FREQ.map((_, fi) => UD.RESV.map((__, ri) => P.filter((r) => r.fi === fi && r.ri === ri).length));
      const target = values[0][0];
      return card({
        title: '캠핑 빈도 × 최근 6개월 예약', color: 'brand', sub: '진할수록 인원이 많습니다 · 왼쪽 위 칸(자주 캠핑하지만 예약 없음)이 전환 대상',
        render: (body) => {
          U.clear(body);
          const hm = h('div');
          body.appendChild(hm);
          C.heatmap(hm, {
            rows: rowsH, cols, values, unit: '명', labW: 92, minW: 520, labelEvery: 1, colTotLabel: '예약 횟수별',
            aria: '캠핑 빈도와 최근 6개월 예약 횟수 교차표',
            tipTitle: (ri, ci) => `${UD.FREQ[ri]} · 예약 ${UD.RESV[ci]}`,
            tipRows: (ri, ci) => { const rt = U.sum(values[ri]); return [{ label: '', value: U.n(values[ri][ci]) + '명' }, { label: `'${UD.FREQ[ri]}' 중`, value: U.pct(pctOf(values[ri][ci], rt)) }, { label: '전체 중', value: pp(values[ri][ci]) }]; },
            colTip: (ci) => [{ label: '', value: U.n(U.sum(values, (r) => r[ci])) + '명' }],
          });
          body.appendChild(h('p', { class: 'note' }, '월 1회 이상 캠핑 · 예약 없음: ', h('b', { text: `${U.n(target)}명 (${pp(target)})` }), ' — 첫 예약 쿠폰 등 전환 캠페인 대상'));
        },
        table: () => ({ headers: ['캠핑 빈도'].concat(UD.RESV, ['합계']), rows: UD.FREQ.map((lab, i) => [lab].concat(values[i], [U.sum(values[i])])) }),
        csv: '모집단_빈도x예약',
      });
    });

    // ---- 유입 경로
    const r3 = row('g-2');
    view.appendChild(r3);
    mount(r3, (rf) => {
      const mode = S.ui.chanMode;
      const list = mode === 'group' ? byKey('channelGroup', UD.CHANNELS) : byKey('channel').map((x) => ({ ...x, key: x.key || '미응답' }));
      const shown = mode === 'group' ? list : list.slice(0, 14);
      return card({
        title: '처음 알게 된 경로', color: 'brand', sub: mode === 'raw' && list.length > 14 ? `상위 14개 / ${list.length}개 응답` : '',
        controls: [segCtl([{ id: 'group', label: '유형별' }, { id: 'raw', label: '원문' }], mode, (v) => { S.ui.chanMode = v; rf(); }, '경로 보기')],
        render: (body) => C.hbars(body, {
          items: shown.map((x) => ({ label: x.key, value: x.n, sub: pp(x.n), tipRows: [{ label: '6개월 예약 경험', value: U.pct(exp(x.rows)) }] })),
          fmt: (v) => U.n(v) + '명', accent: 'brand', valueLabel: '인원',
          onClick: mode === 'group' ? (it) => setUserFilter({ channel: it.label }) : null,
        }),
        table: () => ({ headers: ['경로', '인원', '비중(%)', '예약 경험률(%)'], rows: list.map((x) => [x.key, x.n, Math.round((x.n / n) * 1000) / 10, Math.round((exp(x.rows) || 0) * 1000) / 10]) }),
        csv: '모집단_유입경로_' + mode,
      });
    });
    mount(r3, () => {
      const list = byKey('channelGroup', UD.CHANNELS).filter((x) => x.n >= 1);
      return card({
        title: '경로별 예약 경험', color: 'ink', sub: '최근 6개월 땡큐캠핑 예약 횟수 구성',
        render: (body) => C.shareRows(body, {
          rows: list.map((x) => ({ label: x.key, total: x.n, parts: Object.fromEntries(UD.RESV.map((_, i) => ['r' + i, x.rows.filter((r) => r.ri === i).length])) })),
          keys: RESV_KEYS, labelHead: '경로', countHead: '인원', unit: '명', metricLabel: '예약 경험',
          metric: (r) => { const k = U.sum(RESV_KEYS, (kk) => r.parts[kk.key]); return U.pct(pctOf(k - r.parts.r0, k), 0); },
        }),
        table: () => ({ headers: ['경로', '인원'].concat(UD.RESV), rows: list.map((x) => [x.key, x.n].concat(UD.RESV.map((_, i) => x.rows.filter((r) => r.ri === i).length))) }),
        csv: '모집단_경로별_예약경험',
      });
    });

    // ---- 세부 모델 / 이메일 도메인 / 회원·동의
    const r4 = row('g-2');
    view.appendChild(r4);
    mount(r4, () => {
      const list = byKey('modelLabel');
      const shown = list.slice(0, 10);
      return card({
        title: '세부 모델', color: 'ink', sub: list.length > 10 ? `상위 10 / ${list.length}개` : '',
        render: (body) => C.hbars(body, { items: shown.map((x) => ({ label: x.key, value: x.n, sub: pp(x.n), tipRows: [{ label: 'OS', value: x.rows[0].os }] })), fmt: U.n, accent: 'ink', valueLabel: '명' }),
        table: () => ({ headers: ['세부 모델', 'OS', '인원'], rows: list.map((x) => [x.key, x.rows[0].os, x.n]) }),
        csv: '모집단_세부모델',
      });
    });
    mount(r4, () => {
      const list = byKey('emailDomain').map((x) => ({ ...x, key: x.key || '(없음)' }));
      const shown = list.slice(0, 8);
      return card({
        title: '이메일 도메인', color: 'ink', sub: '안내 메일 발송 채널 참고',
        render: (body) => C.hbars(body, { items: shown.map((x) => ({ label: x.key, value: x.n, sub: pp(x.n), tipRows: x.rows[0].typo ? [{ label: '오타 의심', value: x.rows[0].typo }] : [] })), fmt: U.n, accent: 'ink', valueLabel: '명' }),
        table: () => ({ headers: ['도메인', '인원', '오타 의심'], rows: list.map((x) => [x.key, x.n, x.rows[0].typo || '']) }),
        csv: '모집단_이메일도메인',
      });
    });
    mount(side, () => {
      const rate = (f, g) => { const k = P.filter(g); return k.length ? k.filter(f).length / k.length : null; };
      const items = [
        ['회원 가입', U.pct(rate((r) => r.member === true, (r) => r.member != null)), `미가입 ${U.n(memN)}명`],
        ['개인정보 수집·이용 동의', U.pct(rate((r) => r.agreePI === true, (r) => r.agreePI != null)), `미동의 ${U.n(cnt((r) => r.agreePI === false))}명`],
        ['베타 이용약관 동의', U.pct(rate((r) => r.agreeTOS === true, (r) => r.agreeTOS != null)), `미동의 ${U.n(cnt((r) => r.agreeTOS === false))}명`],
        ['휴대폰 형식 정상', U.pct(rate((r) => r.phoneOk === true, (r) => r.phoneOk != null)), `이상 ${U.n(cnt((r) => r.phoneOk === false))}건`],
      ];
      return card({
        title: '회원·동의 현황', color: 'ink',
        render: (body) => { U.clear(body).appendChild(h('div', { class: 'mini-stats' }, items.map(([l, v, sub]) => h('div', { class: 'mini' }, h('div', { class: 'mini-l', text: l }), h('div', { class: 'mini-v', text: v }), h('div', { class: 'mini-s', text: sub }))))); },
        table: () => ({ headers: ['항목', '비율', '비고'], rows: items }),
        csv: '모집단_회원동의',
      });
    });
  };

  /* ================= 화면: 1:1 문의 분석 (예약·모집단과 별도, 누적 관리) ================= */
  const SEV_KEYS = IQ.CATS.map((c) => ({ key: c.key, name: c.key, color: c.color }));
  const topicLabel = (id) => (id === 'test' ? '테스트 글' : IQ.topicById(id).label);
  const sevPill = (cat) => h('span', { class: 'sv ' + IQ.catInfo(cat).cls, text: cat });
  const tierBadge = (t) => h('span', { class: 'tier tier-' + t.toLowerCase(), text: t, title: { P1: '즉시 조치', P2: '이번 스프린트', P3: '백로그' }[t] });
  const uidOf = (r) => IQ.maskUid(r.uid);
  const sevCounts = (items) => { const o = {}; IQ.CATS.forEach((c) => { o[c.key] = 0; }); items.forEach((r) => { if (!r.dupOf) o[r.cat]++; }); return o; };
  function sevMini(cnt) {
    const tot = U.sum(IQ.CATS, (c) => cnt[c.key]);
    const bar = h('span', { class: 'sv-mini', 'aria-hidden': 'true' });
    IQ.CATS.forEach((c) => { if (cnt[c.key]) bar.appendChild(h('span', { style: { flexGrow: cnt[c.key], background: C.color(c.color) } })); });
    if (!tot) bar.appendChild(h('span', { style: { flexGrow: 1, background: 'var(--line)' } }));
    return bar;
  }
  /** 필터된 문의(중복 포함)로 이슈별 묶음·점수 계산 */
  function issueRows(base) {
    const m = new Map();
    base.forEach((r) => { if (!r.issue) return; if (!m.has(r.issue)) m.set(r.issue, []); m.get(r.issue).push(r); });
    const out = [];
    m.forEach((items, g) => {
      if (!items.some((r) => !r.dupOf)) return;
      out.push({ g, items, s: IQ.score(items, S.iqRef) });
    });
    const TO = { P1: 0, P2: 1, P3: 2 };
    return out.sort((a, b) => TO[a.s.tier] - TO[b.s.tier] || b.s.score - a.s.score || b.s.n - a.s.n || (b.items[b.items.length - 1].date || '').localeCompare(a.items[a.items.length - 1].date || ''));
  }
  function inqEmpty(view) {
    const c = card({
      title: '1:1 문의 데이터를 올려 주세요', color: 'brand', sub: '예약·모집단 데이터와 따로, 누적해서 관리됩니다',
      render: (body) => {
        U.clear(body);
        body.appendChild(dropzone('inquiries'));
        body.appendChild(h('ul', { class: 'steps', style: { marginTop: '14px' } },
          h('li', { text: '1:1 문의(버그·의견) 엑셀(.xlsx)이나 CSV를 그대로 올리면 됩니다. 문의날짜·문의내용 컬럼이 있으면 자동으로 인식합니다.' }),
          h('li', { text: '파일을 새로 받을 때마다 올리면 기존 문의에 누적 병합됩니다. 이미 있는 글(회원·일시·내용이 같음)은 한 번만 저장합니다.' }),
          h('li', { text: '본문 속 휴대폰 번호·이메일은 읽을 때 가리고, 회원번호는 화면에서 가려서 표시합니다.' })));
      },
    });
    view.appendChild(c);
    S.cards.push(c);
  }
  V.inquiries = function (view, P) {
    if (!P) return inqEmpty(view);
    const qf = S.qf;
    const all = S.iqA.recs;
    const base = filterInq(all, Object.assign({}, qf, { incDup: true, incTest: false }));   // 이슈 점수용(중복 포함)
    const valid = base.filter((r) => !r.dupOf);
    const n = valid.length;
    if (!n) { const c = card({ title: '1:1 문의 분석', color: 'brand', render: (b) => C.empty(b, '선택한 조건에 맞는 문의가 없습니다') }); view.appendChild(c); S.cards.push(c); return; }
    const users = new Set(valid.map((r) => r.uid || r._key));
    const bugs = valid.filter((r) => r.isBug).length;
    const sev = sevCounts(valid);
    const dups = base.length - n;
    const tests = filterInq(all, Object.assign({}, qf, { incDup: true, incTest: true })).filter((r) => r.isTest).length;
    const rows = issueRows(base);
    const pp = (x) => U.pct(x / n);
    // 최근 7일 vs 직전 7일 (기간 필터와 무관, 나머지 필터 적용)
    const noP = filterInq(all, Object.assign({}, qf, { preset: 'all', incDup: false, incTest: false }));
    const ref = S.iqRef;
    const w1 = noP.filter((r) => U.diffDays(r.date, ref) <= 6 && U.diffDays(r.date, ref) >= 0).length;
    const w0 = noP.filter((r) => U.diffDays(r.date, ref) >= 7 && U.diffDays(r.date, ref) <= 13).length;
    const byUser = U.groupBy(valid, (r) => r.uid || r._key);
    const multi = Array.from(byUser.values()).filter((l) => l.length >= 2).length;

    view.appendChild(kpiRow([
      kpi({ label: '유효 문의', value: U.n(n), unit: '건', sub: [dups ? `중복 ${dups}` : '', tests ? `테스트 ${tests}` : ''].filter(Boolean).join(' · ') + (dups || tests ? ' 제외' : ''), tone: 'brand', icon: 'chat', title: '같은 글을 다시 보낸 중복 제출과 테스트 글은 한 건으로 묶거나 뺐습니다' }),
      kpi({ label: '버그 제보', value: pp(bugs), sub: `치명 ${sev['치명버그']} · 중요 ${sev['중요버그']}`, tone: 'dark', icon: 'alert', title: '치명·중요·일반버그 합계 비율' }),
      kpi({ label: '문의한 회원', value: U.n(users.size), unit: '명', sub: `2건 이상 ${U.n(multi)}명`, tone: 'brand', icon: 'users' }),
      kpiFrom({ label: '최근 7일', value: U.n(w1), unit: '건', sub: `${U.fmtDate(U.addDays(ref, -6), 'md')}–${U.fmtDate(ref, 'md')}`, tone: 'dark', icon: 'calendar', alt: `직전 7일 ${U.n(w0)}건` }, w1, w0 || null),
    ]));

    // ---- 자동 요약 + 문의구분
    const r1 = row('g-21');
    view.appendChild(r1);
    const side = h('div', { class: 'col-stack' });
    mount(r1, () => card({
      title: '자동 요약', color: 'gold', sub: '현재 선택 기준',
      render: (body) => {
        const b = (t) => h('b', { text: t });
        const li = (icon, kids, warn) => h('li', { class: warn ? 'ins-warn' : '' }, h('span', { class: 'ins-ico', html: I[icon] }), h('span', null, kids));
        const out = [];
        const topics = Array.from(U.groupBy(valid, (r) => r.topic).entries()).sort((a, b2) => b2[1].length - a[1].length);
        out.push(li('chat', ['문의 ', b(`${U.n(n)}건`), `(회원 ${U.n(users.size)}명) 중 버그 제보가 `, b(pp(bugs)), `입니다. 치명 ${sev['치명버그']}건 · 중요 ${sev['중요버그']}건 · 개선의견 ${sev['개선의견']}건.`]));
        if (topics.length) out.push(li('layers', ['가장 많은 유형은 ', b(`${topicLabel(topics[0][0])} ${topics[0][1].length}건`), topics[1] ? `, 이어서 ${topicLabel(topics[1][0])} ${topics[1][1].length}건` : '', topics[2] ? ` · ${topicLabel(topics[2][0])} ${topics[2][1].length}건입니다.` : '입니다.']));
        const p1 = rows.filter((x) => x.s.tier === 'P1');
        if (rows.length) out.push(li('flag', ['개선 우선순위 1위는 ', b(`'${rows[0].g.title}'`), ` — ${rows[0].s.n}건 · ${rows[0].s.users}명 (${rows[0].s.tier}).`]));
        if (p1.length) out.push(li('alert', ['즉시 조치(P1) 이슈가 ', b(`${p1.length}개`), ' 있습니다: ', p1.slice(0, 3).map((x) => x.g.title).join(' · ') + (p1.length > 3 ? ` 외 ${p1.length - 3}개` : '')], true));
        // 가장 늘어난 유형 (최근 7일 vs 직전 7일)
        if (w1 || w0) {
          const cntT = (lo, hi) => { const m = new Map(); noP.forEach((r) => { const d = U.diffDays(r.date, ref); if (d >= lo && d <= hi) m.set(r.topic, (m.get(r.topic) || 0) + 1); }); return m; };
          const a = cntT(0, 6), z = cntT(7, 13);
          let best = null;
          a.forEach((v, k) => { const d = v - (z.get(k) || 0); if (d > 0 && (!best || d > best.d)) best = { k, d, v }; });
          out.push(li(w1 >= w0 ? 'trendUp' : 'trendDown', ['최근 7일 ', b(`${U.n(w1)}건`), w0 ? `으로 직전 7일(${U.n(w0)}건) 대비 ${U.signedPct((w1 - w0) / w0, 0)}입니다.` : '입니다.', best ? [' 가장 늘어난 유형은 ', b(`${topicLabel(best.k)} +${best.d}건`), '.'] : '']));
        }
        if (dups) {
          const dl = base.filter((r) => r.dupOf);
          const du = new Set(dl.map((r) => r.uid || r._key)).size;
          const top = Array.from(U.groupBy(dl.filter((r) => r.issue), (r) => r.issue).entries()).sort((a, b2) => b2[1].length - a[1].length)[0];
          out.push(li('reset', ['같은 글을 다시 보낸 중복 제출 ', b(`${dups}건`), `(${du}명)은 한 건으로 묶어 집계했습니다.`, top ? [' 가장 많은 곳은 ', b(`'${top[0].title}' ${top[1].length}건`), '입니다.'] : '']));
        }
        const hrs = valid.filter((r) => r.hour != null);
        if (hrs.length >= 10) {
          const hc = new Array(24).fill(0); hrs.forEach((r) => { hc[r.hour]++; });
          const hi = hc.indexOf(Math.max(...hc));
          const wc = new Array(7).fill(0); valid.forEach((r) => { wc[U.weekday(r.date)]++; });
          const wi = wc.indexOf(Math.max(...wc));
          out.push(li('calendar', ['문의가 가장 많은 시간대는 ', b(`${hi}시대(${hc[hi]}건)`), ', 요일은 ', b(`${U.WD[wi]}요일(${wc[wi]}건)`), '입니다. 배포·공지 직후 응대 인력을 이 시간에 맞추세요.']));
        }
        if (multi) {
          const share = U.sum(Array.from(byUser.values()).filter((l) => l.length >= 2), (l) => l.length) / n;
          out.push(li('users', ['2건 이상 보낸 회원 ', b(`${U.n(multi)}명`), '이 전체 문의의 ', b(U.pct(share, 0)), '를 보냈습니다. 핵심 베타 테스터로 관리하세요.']));
        }
        U.clear(body).appendChild(h('ul', { class: 'insights' }, out));
      },
    }));
    r1.appendChild(side);
    mount(side, () => card({
      title: '문의구분', color: 'brand', sub: '작성자가 고른 구분',
      render: (body) => {
        U.clear(body);
        const seg = h('div');
        body.appendChild(seg);
        C.segbar(seg, { parts: IQ.CATS.map((c) => ({ label: c.key, value: sev[c.key], color: c.color, darkInk: c.key === '일반버그' && document.documentElement.dataset.theme !== 'dark' || c.key === '일반문의' })), fmt: (v) => U.n(v) + '건' });
      },
      table: () => ({ headers: ['문의구분', '건수', '비중(%)'], rows: IQ.CATS.map((c) => [c.key, sev[c.key], Math.round((sev[c.key] / n) * 1000) / 10]) }),
      csv: '문의_구분',
    }));
    mount(side, () => {
      const lens = Array.from(byUser.values()).map((l) => l.length);
      const items = [['1건', lens.filter((x) => x === 1).length], ['2건', lens.filter((x) => x === 2).length], ['3건 이상', lens.filter((x) => x >= 3).length], ['최다', Math.max(...lens)]];
      return card({
        title: '회원별 문의 수', color: 'ink',
        render: (body) => { U.clear(body).appendChild(h('div', { class: 'mini-stats' }, items.map(([l, v], i) => h('div', { class: 'mini' }, h('div', { class: 'mini-l', text: i === 3 ? '한 회원 최다' : `${l} 보낸 회원` }), h('div', { class: 'mini-v', text: U.n(v) + (i === 3 ? '건' : '명') }))))); },
        table: () => ({ headers: ['구분', '값'], rows: items }),
        csv: '문의_회원별건수',
      });
    });

    // ---- 개선 우선순위
    mount(view, (rf) => {
      const showAll = S.ui.iqPrioAll;
      const list = showAll ? rows : rows.slice(0, 8);
      const tiers = { P1: 0, P2: 0, P3: 0 }; rows.forEach((x) => { tiers[x.s.tier]++; });
      const maxS = Math.max(...rows.map((x) => x.s.score), 1);
      return card({
        title: '개선 우선순위', color: 'brand', sub: `이슈 ${rows.length}개 · P1 ${tiers.P1} · P2 ${tiers.P2} · P3 ${tiers.P3}`,
        controls: [h('span', { class: 'help', tabindex: 0, text: '점수 기준', title: '등급 순 → 같은 등급 안에서는 점수 순\n점수 = 최고 심각도×3 + 제보 회원×2 + 문의 건수 + 최근 7일 건수×2 + 중복 제출×0.5\nP1 즉시: 치명버그를 2명 이상이 제보 · 치명/중요버그 2건 이상을 3명 이상이 제보 · 버그 포함 점수 30 이상\nP2 이번 스프린트: 치명/중요버그가 있음 · 3명 이상 제보 · 점수 14 이상\nP3 백로그: 그 밖의 이슈' })],
        render: (body) => {
          U.clear(body);
          const ol = h('ol', { class: 'prio' });
          list.forEach((x, i) => {
            const tp = IQ.topicById(x.g.topic);
            const li = h('li', { class: 'prio-row', tabindex: 0, role: 'button', 'aria-label': `${i + 1}위 ${x.s.tier} ${x.g.title}` },
              h('span', { class: 'prio-rank', text: String(i + 1) }),
              tierBadge(x.s.tier),
              h('div', { class: 'prio-main' },
                h('div', { class: 'prio-title', text: x.g.title }),
                h('div', { class: 'prio-meta' },
                  h('span', { class: 'topic-chip', text: tp.label }),
                  h('span', { text: `${x.s.n}건 · ${x.s.users}명` + (x.s.dups ? ` · 중복 ${x.s.dups}` : '') + (x.s.recent ? ` · 최근 7일 ${x.s.recent}` : '') }),
                  sevMini(x.s.sevCnt))),
              h('div', { class: 'prio-score' }, h('b', { text: U.n1(x.s.score) }), h('span', { class: 'prio-bar' }, h('span', { style: { width: (x.s.score / maxS) * 100 + '%' } }))));
            const open = () => openIssueDrawer(x);
            li.addEventListener('click', open);
            li.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); open(); } });
            C.bindTip(li.querySelector('.sv-mini'), () => ({ title: '문의구분', rows: IQ.CATS.filter((c) => x.s.sevCnt[c.key]).map((c) => ({ color: C.color(c.color), key: 'rect', label: c.key, value: x.s.sevCnt[c.key] + '건' })) }));
            ol.appendChild(li);
          });
          body.appendChild(ol);
          if (rows.length > 8) {
            const more = h('button', { type: 'button', class: 'btn ghost more-btn', text: showAll ? '접기' : `전체 ${rows.length}개 보기` });
            more.addEventListener('click', () => { S.ui.iqPrioAll = !showAll; rf(); });
            body.appendChild(more);
          }
          body.appendChild(h('p', { class: 'note', text: '항목을 누르면 묶인 문의 원문과 권장 조치를 볼 수 있습니다. 문의구분은 작성자가 직접 고른 값이라 실제 심각도와 다를 수 있습니다.' }));
        },
        table: () => ({ headers: ['순위', '등급', '이슈', '유형', '문의', '회원', '치명', '중요', '일반버그', '개선의견', '일반문의', '중복', '최근7일', '점수', '권장 조치'], rows: rows.map((x, i) => [i + 1, x.s.tier, x.g.title, IQ.topicById(x.g.topic).label, x.s.n, x.s.users, x.s.sevCnt['치명버그'], x.s.sevCnt['중요버그'], x.s.sevCnt['일반버그'], x.s.sevCnt['개선의견'], x.s.sevCnt['일반문의'], x.s.dups, x.s.recent, x.s.score, IQ.topicById(x.g.topic).action]) }),
        csv: '문의_개선우선순위',
      });
    });

    // ---- 유형별 현황 / 비슷한 문의 묶음
    const r2 = row('g-2');
    view.appendChild(r2);
    mount(r2, () => {
      const list = Array.from(U.groupBy(valid, (r) => r.topic).entries()).map(([k, l]) => ({ k, l, u: new Set(l.map((r) => r.uid || r._key)).size })).sort((a, b) => b.l.length - a.l.length);
      return card({
        title: '유형별 현황', color: 'brand', sub: '누르면 그 유형만 봅니다',
        render: (body) => C.shareRows(body, {
          rows: list.map((x) => ({ label: topicLabel(x.k), id: x.k, total: x.l.length, parts: sevCounts(x.l), u: x.u })),
          keys: SEV_KEYS, labelHead: '유형', countHead: '문의', metricLabel: '회원', unit: '건',
          metric: (r) => U.n(r.u) + '명',
          onClick: (r) => setInqFilter({ topic: qf.topic === r.id ? 'all' : r.id }),
        }),
        table: () => ({ headers: ['유형', '문의', '회원'].concat(IQ.CATS.map((c) => c.key)), rows: list.map((x) => { const c = sevCounts(x.l); return [topicLabel(x.k), x.l.length, x.u].concat(IQ.CATS.map((cc) => c[cc.key])); }) }),
        csv: '문의_유형별',
      });
    });
    mount(r2, (rf) => {
      const groups = rows.filter((x) => x.s.n >= 2).sort((a, b) => b.s.n - a.s.n || b.s.score - a.s.score);
      const shown = S.ui.iqGroupAll ? groups : groups.slice(0, 6);
      return card({
        title: '비슷한 문의 묶음', color: 'ink', sub: groups.length ? `2건 이상 묶인 이슈 ${groups.length}개 · 묶인 문의 ${U.sum(groups, (x) => x.s.n)}건` : '',
        render: (body) => {
          U.clear(body);
          if (!groups.length) return C.empty(body, '2건 이상 묶인 비슷한 문의가 없습니다');
          const wrap = h('div', { class: 'grp-list' });
          shown.forEach((x) => {
            const open = S.ui.iqOpen.has(x.g.id);
            const head = h('button', { type: 'button', class: 'grp-head', 'aria-expanded': String(open) },
              h('span', { class: 'grp-n', text: String(x.s.n) }),
              h('span', { class: 'grp-t' }, h('b', { text: x.g.title }), h('span', { class: 'grp-kw', text: `${IQ.topicById(x.g.topic).label} · ${x.s.users}명` + (x.g.keywords.length ? ' · ' + x.g.keywords.slice(0, 3).map((k) => '#' + k).join(' ') : '') })),
              h('span', { class: 'grp-chev', html: I.chevron }));
            const item = h('div', { class: 'grp' + (open ? ' open' : '') }, head);
            if (open) {
              const ul = h('ul', { class: 'grp-items' });
              x.items.filter((r) => !r.dupOf).forEach((r) => {
                const d = x.items.filter((z) => z.dupOf === r).length;
                const li = h('li', { tabindex: 0, role: 'button' },
                  h('div', { class: 'gi-meta' }, sevPill(r.cat), h('span', { text: `${U.fmtDate(r.date, 'md')} ${r.time ? r.time.slice(0, 5) : ''} · 회원 ${uidOf(r)}` + (d ? ` · 같은 글 ${d}번 더` : '') })),
                  h('div', { class: 'gi-text', text: r.text }));
                li.addEventListener('click', () => openInqDrawer(r));
                li.addEventListener('keydown', (e) => { if (e.key === 'Enter') openInqDrawer(r); });
                ul.appendChild(li);
              });
              item.appendChild(ul);
            }
            head.addEventListener('click', () => { if (open) S.ui.iqOpen.delete(x.g.id); else S.ui.iqOpen.add(x.g.id); rf(); });
            wrap.appendChild(item);
          });
          body.appendChild(wrap);
          if (groups.length > 6) {
            const more = h('button', { type: 'button', class: 'btn ghost more-btn', text: S.ui.iqGroupAll ? '접기' : `전체 ${groups.length}개 보기` });
            more.addEventListener('click', () => { S.ui.iqGroupAll = !S.ui.iqGroupAll; rf(); });
            body.appendChild(more);
          }
        },
        table: () => ({ headers: ['이슈', '유형', '문의', '회원', '키워드', '문의 원문'], rows: groups.map((x) => [x.g.title, IQ.topicById(x.g.topic).label, x.s.n, x.s.users, x.g.keywords.join(' '), x.items.filter((r) => !r.dupOf).map((r) => r.text.replace(/\s+/g, ' ')).join(' ∥ ')]) }),
        csv: '문의_비슷한묶음',
      });
    });

    // ---- 추이 / 시간대
    const r3 = row('g-2');
    view.appendChild(r3);
    mount(r3, (rf) => {
      const gran = S.ui.iqGran;
      const ds = valid.map((r) => r.date).sort();
      const [fa, ta] = inqRange(qf);
      const a0 = fa || ds[0], b0 = ta || ds[ds.length - 1];
      const keyOf = gran === 'week' ? (k) => U.weekStart(k) : (k) => k;
      let labels = U.rangeDays(a0, b0).map(keyOf).filter((k, i, arr) => arr.indexOf(k) === i);
      const idx = new Map(labels.map((l, i) => [l, i]));
      const data = labels.map(() => { const o = {}; IQ.CATS.forEach((c) => { o[c.key] = 0; }); return o; });
      valid.forEach((r) => { const i = idx.get(keyOf(r.date)); if (i != null) data[i][r.cat]++; });
      const fx = gran === 'week' ? (l) => U.fmtDate(l, 'md') + '~' : (l) => U.fmtDate(l, 'md');
      const ftip = gran === 'week' ? (l) => `${U.fmtDate(l, 'md')} – ${U.fmtDate(U.addDays(l, 6), 'md')} 주` : (l) => U.fmtDate(l, 'kmdw');
      return card({
        title: gran === 'week' ? '주별 문의 추이' : '일별 문의 추이', color: 'brand',
        controls: [selectCtl([{ id: 'day', label: '일별' }, { id: 'week', label: '주별' }], gran, (v) => { S.ui.iqGran = v; rf(); }, { aria: '집계 단위' })],
        headExtra: h('div', { style: { marginTop: '10px' } }, C.legend(SEV_KEYS.map((k) => ({ name: k.name, color: k.color, shape: 'rect' })))),
        render: (body) => C.stack(body, { labels, keys: SEV_KEYS, rows: data, height: 250, fmtX: fx, fmtTipX: ftip, fmt: (v) => U.n(v) + '건', aria: '기간별 문의 수(문의구분별 누적)' }),
        table: () => ({ headers: ['기간'].concat(IQ.CATS.map((c) => c.key), ['합계']), rows: labels.map((l, i) => [ftip(l)].concat(IQ.CATS.map((c) => data[i][c.key]), [U.sum(IQ.CATS, (c) => data[i][c.key])])) }),
        csv: '문의_추이_' + gran,
      });
    });
    mount(r3, () => {
      const withT = valid.filter((r) => r.hour != null);
      const rowsH = [1, 2, 3, 4, 5, 6, 0].map((wd) => ({ key: wd, label: U.WD[wd] + '요일', cls: wd === 0 || wd === 6 ? 'wkend' : '' }));
      const cols = Array.from({ length: 24 }, (_, i) => ({ label: `${i}시`, short: String(i), tip: `${i}:00 – ${i}:59` }));
      const values = rowsH.map((rw) => cols.map((_, hr) => withT.filter((r) => r.hour === hr && U.weekday(r.date) === rw.key).length));
      return card({
        title: '문의 시간대', color: 'ink', sub: withT.length < n ? `시간 정보 있는 ${U.n(withT.length)}건` : '요일 × 시간',
        render: (body) => {
          U.clear(body);
          const hm = h('div');
          body.appendChild(hm);
          C.heatmap(hm, {
            rows: rowsH, cols, values, unit: '건', labW: 52, minW: 560, colTotLabel: '시간별', empty: '문의시간 정보가 없습니다', aria: '요일과 시간대별 문의 수',
            tipTitle: (ri, ci) => `${rowsH[ri].label} ${cols[ci].tip}`,
            colTip: (ci) => [{ label: '', value: U.n(U.sum(values, (r) => r[ci])) + '건' }],
          });
        },
        table: () => ({ headers: ['요일'].concat(cols.map((c) => c.label)), rows: rowsH.map((rw, i) => [rw.label].concat(values[i])) }),
        csv: '문의_시간대',
      });
    });

    // ---- 키워드 / 여러 번 문의한 회원
    const r4 = row('g-2');
    view.appendChild(r4);
    mount(r4, () => {
      const df = new Map();
      valid.forEach((r) => new Set(r.toks).forEach((t) => { if (t.length >= 2) df.set(t, (df.get(t) || 0) + 1); }));
      const kws = Array.from(df.entries()).filter(([, c]) => c >= 2).sort((a, b) => b[1] - a[1]).slice(0, 12);
      return card({
        title: '자주 나온 낱말', color: 'ink', sub: '문의 건수 기준 · 누르면 목록에서 검색',
        render: (body) => C.hbars(body, {
          items: kws.map(([k, c]) => ({ label: k, value: c, sub: pp(c) })), fmt: (v) => U.n(v) + '건', accent: 'ink', valueLabel: '문의',
          onClick: (it) => { S.ui.iqQuery = it.label; render(); setTimeout(() => { const el = $('#iqList'); if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' }); }, 30); },
        }),
        table: () => ({ headers: ['낱말', '문의 건수'], rows: kws }),
        csv: '문의_낱말',
      });
    });
    mount(r4, () => {
      const list = Array.from(byUser.entries()).filter(([, l]) => l.length >= 2).map(([u, l]) => {
        const tops = Array.from(U.groupBy(l, (r) => r.topic).entries()).sort((a, b) => b[1].length - a[1].length);
        return { u: IQ.maskUid(l[0].uid), n: l.length, bugs: l.filter((r) => r.isBug).length, first: l[0].date, last: l[l.length - 1].date, top: topicLabel(tops[0][0]) };
      });
      return card({
        title: '여러 번 문의한 회원', color: 'ink', sub: list.length ? `${list.length}명 · 회원번호 가림` : '',
        render: (body) => C.table(body, {
          rows: list, compact: true, pageSize: 7, sortKey: 'n', sortDir: 'desc', empty: '2건 이상 문의한 회원이 없습니다',
          columns: [
            { key: 'u', label: '회원', fmt: (r) => h('span', { class: 'mono', text: r.u }) },
            { key: 'n', label: '문의', align: 'right', fmt: (r) => U.n(r.n) + '건' },
            { key: 'bugs', label: '버그', align: 'right', fmt: (r) => U.n(r.bugs) },
            { key: 'top', label: '주요 유형', cls: 'muted ellip' },
            { key: 'last', label: '최근', align: 'right', fmt: (r) => U.fmtDate(r.last, 'md') },
          ],
        }),
        table: () => ({ headers: ['회원(가림)', '문의', '버그', '주요 유형', '첫 문의', '최근 문의'], rows: list.map((x) => [x.u, x.n, x.bugs, x.top, x.first, x.last]) }),
        csv: '문의_다건회원',
      });
    });

    // ---- 문의 목록
    const listCard = mount(view, (rf) => {
      const q = S.ui.iqQuery.trim().toLowerCase();
      const rowsL = P.filter((r) => !q || [r.text, r.uid, r.cat, topicLabel(r.topic), r.issue ? r.issue.title : ''].some((v) => v != null && String(v).toLowerCase().includes(q)));
      const input = h('input', { type: 'search', placeholder: '내용·유형·회원번호 검색', value: S.ui.iqQuery, 'aria-label': '문의 검색' });
      input.addEventListener('input', U.debounce(() => { S.ui.iqQuery = input.value; rf(); const el = $('#iqList input[type="search"]'); if (el) { el.focus(); el.setSelectionRange(el.value.length, el.value.length); } }, 250));
      const exp = h('button', { type: 'button', class: 'btn', html: I.download + '<span>CSV</span>', title: '현재 목록 · 회원번호 가림' });
      exp.addEventListener('click', () => U.download(`1대1문의_${U.todayKey()}.csv`, U.toCSV(['문의날짜', '문의시간', '문의구분', '유형', '이슈', '회원(가림)', '중복', '문의내용'], rowsL.map((r) => [r.date, r.time, r.cat, topicLabel(r.topic), r.issue ? r.issue.title : '', uidOf(r), r.dupOf ? 'Y' : '', r.text]))));
      const c = card({
        title: '문의 목록', color: 'ink', sub: `${U.n(rowsL.length)}건` + (q ? ` · '${S.ui.iqQuery.trim()}' 검색` : ''),
        controls: [h('label', { class: 'search', style: { width: '240px', margin: 0, background: 'var(--surface-2)' } }, h('span', { html: I.search }), input), exp],
        render: (body) => C.table(body, {
          rows: rowsL, pageSize: 12, sortKey: 'dt', sortDir: 'desc', onRow: openInqDrawer, empty: '검색 결과가 없습니다',
          rowClass: (r) => (r.dupOf || r.isTest ? 'dim' : ''),
          columns: [
            { key: 'dt', label: '문의일시', fmt: (r) => `${U.fmtDate(r.date, 'md')} ${r.time ? r.time.slice(0, 5) : ''}`, sort: (r) => r.date + (r.time || '') },
            { key: 'cat', label: '구분', fmt: (r) => sevPill(r.cat), sort: (r) => -r.sev },
            { key: 'topic', label: '유형', cls: 'muted nowrap', fmt: (r) => topicLabel(r.topic), sort: (r) => topicLabel(r.topic) },
            { key: 'text', label: '내용', cls: 'ellip wide', fmt: (r) => h('span', null, r.dupOf ? h('span', { class: 'tag', text: '중복' }) : null, r.isTest ? h('span', { class: 'tag', text: '테스트' }) : null, h('span', { text: r.text.replace(/\s+/g, ' '), title: r.text.length > 60 ? r.text.slice(0, 400) : null })), sortable: false },
            { key: 'sim', label: '비슷한 글', align: 'right', fmt: (r) => { const k = r.issue ? r.issue.items.length - 1 : 0; return k > 0 ? `${k}건` : '–'; }, sort: (r) => (r.issue ? r.issue.items.length : 0) },
            { key: 'uid', label: '회원', cls: 'mono muted', fmt: uidOf },
          ],
        }),
      });
      c.id = 'iqList';
      return c;
    });
    void listCard;
  };

  /* ---------- 문의 드로어 ---------- */
  function drawerShell(title) {
    const dr = $('#drawer'), bg = $('#drawerBg');
    U.clear(dr);
    const close = h('button', { type: 'button', class: 'icon-btn', html: I.close, 'aria-label': '닫기' });
    close.addEventListener('click', closeDrawer);
    dr.appendChild(h('div', { class: 'drawer-head' }, h('h3', { text: title }), close));
    const body = h('div', { class: 'drawer-body' });
    dr.appendChild(body);
    dr.classList.add('show');
    dr.setAttribute('aria-hidden', 'false');
    bg.classList.add('show');
    dr.scrollTop = 0;
    setTimeout(() => close.focus(), 0);
    return body;
  }
  const dsec = (t) => h('h4', { class: 'd-sec', text: t });
  const dkv = (pairs) => h('dl', { class: 'kv' }, pairs.filter(Boolean).map(([k, v]) => [h('dt', { text: k }), h('dd', null, v instanceof Node ? v : (v == null || v === '' ? '–' : String(v)))]));
  function inqMiniItem(r, extra) {
    const li = h('li', { tabindex: 0, role: 'button' },
      h('div', { class: 'gi-meta' }, sevPill(r.cat), h('span', { text: `${U.fmtDate(r.date, 'md')} ${r.time ? r.time.slice(0, 5) : ''} · 회원 ${uidOf(r)}` }), extra ? h('span', { class: 'gi-sim', text: extra }) : null),
      h('div', { class: 'gi-text', text: r.text }));
    li.addEventListener('click', () => openInqDrawer(r));
    li.addEventListener('keydown', (e) => { if (e.key === 'Enter') openInqDrawer(r); });
    return li;
  }
  function openIssueDrawer(x) {
    const tp = IQ.topicById(x.g.topic);
    const body = drawerShell(`이슈 · ${x.s.tier}`);
    body.append(
      h('div', { class: 'd-title' }, tierBadge(x.s.tier), h('b', { text: x.g.title })),
      x.g.label && x.g.headline !== x.g.title ? h('p', { class: 'd-quote', text: '“' + x.g.headline + '”' }) : null,
      dkv([['유형', tp.label], ['문의 / 회원', `${x.s.n}건 / ${x.s.users}명`], ['중복 제출', x.s.dups ? `${x.s.dups}건` : '없음'], ['최근 7일', `${x.s.recent}건`], ['기간', `${U.fmtDate(x.items[0].date, 'dot')} ~ ${U.fmtDate(x.items[x.items.length - 1].date, 'dot')}`], ['점수', U.n1(x.s.score)]]),
      h('div', { class: 'd-sev' }, sevMini(x.s.sevCnt), h('span', { text: IQ.CATS.filter((c) => x.s.sevCnt[c.key]).map((c) => `${c.key} ${x.s.sevCnt[c.key]}`).join(' · ') })),
      dsec('권장 조치'), h('p', { class: 'd-action', text: tp.action }),
      x.g.keywords.length ? h('div', { class: 'd-kw' }, x.g.keywords.map((k) => h('span', { class: 'tag', text: '#' + k }))) : null,
      dsec(`묶인 문의 ${x.s.n}건`),
      h('ul', { class: 'grp-items in-drawer' }, x.items.filter((r) => !r.dupOf).map((r) => { const d = x.items.filter((z) => z.dupOf === r).length; return inqMiniItem(r, d ? `같은 글 ${d}번 더` : ''); })));
  }
  function openInqDrawer(r) {
    const body = drawerShell('1:1 문의');
    const orig = r.dupOf;
    const sims = (r.similar || []).filter((x) => !x.r.isTest && x.r !== orig && x.r.dupOf !== r && !(orig && x.r.dupOf === orig)).slice(0, 5);
    const rowIssue = r.issue ? issueRows(filterInq(S.iqA.recs, Object.assign({}, defaultInqFilters(), { incDup: true }))).find((x) => x.g === r.issue) : null;
    body.append(
      dkv([['문의일시', `${U.fmtDate(r.date, 'kmdw')} ${r.time || ''}`], ['문의구분', sevPill(r.cat)], ['유형', topicLabel(r.topic) + (r.tags && r.tags.length > 1 ? ` (관련: ${r.tags.slice(1).map(topicLabel).join(', ')})` : '')], ['회원', h('span', { class: 'mono', text: uidOf(r) })], r.status ? ['처리상태', r.status] : null, orig ? ['중복 제출', `${U.fmtDate(orig.date, 'md')} ${orig.time ? orig.time.slice(0, 5) : ''}에 보낸 글과 같습니다`] : null]),
      dsec('문의 내용'), h('div', { class: 'd-text', text: r.text }),
      rowIssue ? (() => { const b = h('button', { type: 'button', class: 'btn d-issue' }, tierBadge(rowIssue.s.tier), h('span', { text: `같은 이슈: ${rowIssue.g.title} · ${rowIssue.s.n}건` }), h('span', { class: 'chev-r', html: I.chevR })); b.addEventListener('click', () => openIssueDrawer(rowIssue)); return b; })() : null,
      dsec('비슷한 문의'),
      sims.length ? h('ul', { class: 'grp-items in-drawer' }, sims.map((x) => inqMiniItem(x.r, `유사도 ${Math.round(x.s * 100)}%`))) : h('p', { class: 'note', text: '비슷한 문의가 없습니다.' }));
  }

  /* ================= 화면: 데이터 관리 ================= */
  V.data = function (view) {
    const ds = S.ds;
    const r1 = row('g-2');
    view.appendChild(r1);
    mount(r1, (rf) => card({
      title: '데이터 업로드', color: 'brand',
      render: (body) => {
        U.clear(body);
        body.appendChild(dropzone());
        const radios = h('div', { class: 'radio-row' });
        [['replace', '교체', '올린 파일로 데이터를 바꿉니다'], ['merge', '병합', '현재 데이터에 추가하고 같은 예약번호는 새 값으로 갱신']].forEach(([id, t, d]) => {
          const inp = h('input', { type: 'radio', name: 'umode', value: id });
          inp.checked = S.ui.uploadMode === id;
          inp.addEventListener('change', () => { S.ui.uploadMode = id; rf(); });
          radios.appendChild(h('label', { class: 'radio' + (S.ui.uploadMode === id ? ' on' : '') }, inp, h('div', null, h('b', { text: t }), h('span', { text: d }))));
        });
        body.appendChild(radios);
        body.appendChild(h('ul', { class: 'steps', style: { marginTop: '14px' } },
          h('li', { text: '예약 시스템에서 내려받은 원본 엑셀(.xlsx)이나 CSV를 그대로 올리면 됩니다. 컬럼명으로 자동 인식합니다.' }),
          h('li', { text: 'CSV 인코딩(UTF-8 / CP949)은 자동으로 판별합니다. 여러 파일을 한 번에 올릴 수 있습니다.' }),
          h('li', { text: '예약·유저 모집단·1:1 문의 파일은 컬럼명으로 자동 구분해 따로 저장합니다. 모집단은 항상 교체, 1:1 문의는 항상 누적 병합됩니다.' }),
          h('li', { text: '파일은 이 브라우저 안에서만 처리·저장되며 어떤 서버로도 전송되지 않습니다.' })));
      },
    }));
    mount(r1, () => card({
      title: '현재 데이터', color: 'ink',
      render: (body) => {
        U.clear(body);
        if (!ds || !ds.records.length) return C.empty(body, '불러온 데이터가 없습니다');
        const recs = ds.records;
        const bk = recs.map((r) => r.bookedAt).sort(), ci = recs.map((r) => r.checkIn).sort();
        const files = (ds.meta.files || []).map((f) => f.name).join(', ') || '–';
        body.appendChild(h('dl', { class: 'kv' },
          h('dt', { text: '데이터 출처' }), h('dd', { text: ds.meta.source === 'upload' ? '브라우저에 업로드한 파일 (이 브라우저에만 저장)' : `저장소 기본 데이터 (${CONFIG.dataUrl})` }),
          h('dt', { text: '파일' }), h('dd', { text: files }),
          h('dt', { text: '예약 건수' }), h('dd', { text: `${U.n(recs.length)}건` }),
          h('dt', { text: '예약신청일' }), h('dd', { text: `${U.fmtDate(bk[0], 'dot')} ~ ${U.fmtDate(bk[bk.length - 1], 'dot')}` }),
          h('dt', { text: '입실일' }), h('dd', { text: `${U.fmtDate(ci[0], 'dot')} ~ ${U.fmtDate(ci[ci.length - 1], 'dot')}` }),
          h('dt', { text: '기준일' }), h('dd', { text: `${U.fmtDate(S.ref, 'dot')} (가장 최근 예약신청일)` }),
          h('dt', { text: '갱신 시각' }), h('dd', { text: ds.meta.updatedAt ? new Date(ds.meta.updatedAt).toLocaleString('ko-KR') : '–' }),
          h('dt', { text: '정기 갱신' }), h('dd', null, (() => { const fr = freshness(); return h('span', { class: 'sf-fresh inline ' + (fr.ok ? 'ok' : 'due') }, h('span', { class: 'dot' }), h('span', { text: `매주 ${U.WD[CONFIG.updateWeekday]}요일 오전 · ${fr.label} · 다음 ${U.fmtDate(fr.nextKey, 'mdw')}` })); })())));
        const btns = h('div', { style: { display: 'flex', gap: '8px', flexWrap: 'wrap', marginTop: '16px' } });
        const exp = h('button', { type: 'button', class: 'btn', html: I.download + '<span>정리된 CSV 내보내기</span>', title: '원본 컬럼 형식 · UTF-8 · 설정에 따라 예약자명 마스킹' });
        exp.addEventListener('click', () => U.download(`reservations_${U.todayKey()}.csv`, D.exportCSV(recs, S.settings.mask)));
        btns.appendChild(exp);
        if (ds.meta.source === 'upload' && S.repo) {
          const b = h('button', { type: 'button', class: 'btn', html: I.reset + '<span>기본 데이터로 전환</span>' });
          b.addEventListener('click', useRepo);
          btns.appendChild(b);
        }
        if (ds.meta.source === 'upload') {
          const b = h('button', { type: 'button', class: 'btn ghost danger', text: '브라우저 저장 데이터 삭제' });
          b.addEventListener('click', () => { D.clearLocal(); toast('브라우저에 저장된 업로드 데이터를 삭제했습니다'); if (S.repo) useRepo(); else { setDataset(null); render(); } });
          btns.appendChild(b);
        }
        body.appendChild(btns);
      },
    }));
    if (S.ui.lastReports) {
      mount(view, () => card({
        title: '최근 업로드 결과', color: 'gold',
        render: (body) => {
          U.clear(body);
          S.ui.lastReports.forEach((rep) => {
            const box = h('div', { style: { padding: '12px 0', borderTop: '1px solid var(--line)' } });
            const isU = rep.type === 'users', isQ = rep.type === 'inquiries';
            box.appendChild(h('div', { style: { fontWeight: 650, marginBottom: '6px' } }, h('span', { class: 'tag', text: isU ? '유저 모집단' : isQ ? '1:1 문의' : '예약' }), ' ', rep.fileName));
            if (rep.error) box.appendChild(h('div', { class: 'report-err', text: rep.error }));
            else {
              box.appendChild(h('div', { class: 'report-ok', text: isU ? `${U.n(rep.rows)}명 인식 · 컬럼 ${rep.mapped.length}개 매칭`
                : isQ ? `${U.n(rep.rows)}건 인식 · 컬럼 ${rep.mapped.length}개 매칭` + (rep.merge ? ` · 신규 ${U.n(rep.merge.added)} · 이미 있음 ${U.n(rep.merge.same)} → 누적 ${U.n(rep.merge.total)}건` : '')
                : `${U.n(rep.rows)}건 인식 · 컬럼 ${rep.mapped.length}/${D.FIELDS.length}개 매칭` + (rep.skipped ? ` · ${rep.skipped}행 제외` : '') }));
              if (rep.missing && rep.missing.length) box.appendChild(h('div', { style: { marginTop: '6px', fontSize: '12.5px', color: 'var(--ink-2)' } }, '없는 컬럼: ', rep.missing.map((m) => h('span', { class: 'tag ' + ((rep.missingRequired || []).includes(m) ? 'req' : 'miss'), text: m }))));
              if (rep.unknown && rep.unknown.length) box.appendChild(h('div', { style: { marginTop: '6px', fontSize: '12.5px', color: 'var(--ink-2)' } }, '사용하지 않은 컬럼: ', rep.unknown.map((m) => h('span', { class: 'tag', text: m }))));
              (rep.warnings || []).forEach((w) => box.appendChild(h('div', { class: (isU && /개인정보/.test(w)) || (isQ && /가렸/.test(w)) ? 'report-ok' : 'report-err', style: { marginTop: '6px', fontSize: '12.5px' }, text: w })));
            }
            body.appendChild(box);
          });
        },
      }));
    }
    const r2 = row('g-12');
    view.appendChild(r2);
    mount(r2, (rf) => card({
      title: '설정', color: 'ink',
      render: (body) => {
        U.clear(body);
        const t1 = h('input', { type: 'checkbox' });
        t1.checked = !!S.settings.mask;
        t1.addEventListener('change', () => { S.settings.mask = t1.checked; saveSettings(); toast(t1.checked ? '예약자명을 마스킹해 표시합니다' : '예약자명을 그대로 표시합니다'); });
        body.appendChild(h('label', { class: 'toggle' }, t1, h('span', { text: '예약자명 마스킹 (홍*동)' })));
        body.appendChild(h('p', { class: 'note', text: '화면 표시와 CSV 내보내기에 적용됩니다. 화면 공유나 공개 저장소용 파일을 만들 때 켜 두세요.' }));
        body.appendChild(h('div', { style: { marginTop: '16px' } }, segCtl([{ id: 'system', label: '시스템' }, { id: 'light', label: '라이트' }, { id: 'dark', label: '다크' }], S.settings.theme || 'system', (v) => { S.settings.theme = v === 'system' ? null : v; saveSettings(); applyTheme(); rf(); redraw(); }, '테마')));
        body.appendChild(h('h3', { style: { fontSize: '14px', margin: '22px 0 8px' }, text: `매주 ${U.WD[CONFIG.updateWeekday]}요일 갱신 절차` }));
        body.appendChild(h('ol', { class: 'steps' },
          h('li', null, '예약 시스템에서 지난주까지의 예약 엑셀을 내려받아 위 업로드 영역에 올리고 결과를 확인합니다.'),
          h('li', null, '「정리된 CSV 내보내기」로 받은 파일 이름을 ', h('span', { class: 'code', text: 'reservations.csv' }), '로 바꿉니다.'),
          h('li', null, '저장소의 ', h('span', { class: 'code', text: CONFIG.dataUrl }), ' 를 교체해 커밋하면, 모든 방문자에게 새 데이터가 보입니다.')));
        body.appendChild(h('p', { class: 'note', text: 'GitHub Pages는 공개 페이지입니다. 공개 저장소에 올리는 CSV는 예약자명 마스킹을 켠 상태로 내보내세요.' }));
      },
    }));
    mount(r2, () => card({
      title: '컬럼 규격', color: 'ink', sub: '이 이름(또는 별칭)의 컬럼을 자동 인식합니다',
      controls: [(() => { const b = h('button', { type: 'button', class: 'btn', html: I.download + '<span>CSV 템플릿</span>' }); b.addEventListener('click', () => U.download('reservations_template.csv', U.toCSV(D.FIELDS.map((f) => f.label), [D.FIELDS.map((f) => f.ex)]))); return b; })()],
      render: (body) => C.table(body, {
        rows: D.FIELDS, compact: true,
        columns: [
          { key: 'label', label: '컬럼명', fmt: (f) => h('span', { style: { fontWeight: 600 }, text: f.label }) },
          { key: 'required', label: '필수', align: 'center', fmt: (f) => (f.required ? '●' : ''), sort: (f) => (f.required ? 0 : 1) },
          { key: 'aliases', label: '별칭', cls: 'muted ellip', fmt: (f) => h('span', { text: f.aliases.filter((a) => a.replace(/\s/g, '') !== f.label.replace(/\s/g, '')).slice(0, 3).join(', ') || '–', title: f.aliases.join(', ') }), sortable: false },
          { key: 'desc', label: '설명', cls: 'muted', sortable: false },
        ],
      }),
    }));
    // ---------- 유저 모집단 데이터 (별도 관리) ----------
    view.appendChild(h('h2', { class: 'section-title', text: '유저 모집단 데이터' }));
    const r3 = row('g-12');
    view.appendChild(r3);
    mount(r3, () => card({
      title: '현재 모집단 데이터', color: 'brand',
      render: (body) => {
        U.clear(body);
        const us = S.users;
        if (!us) { body.appendChild(dropzone('users')); return; }
        const files = (us.meta.files || []).map((f) => f.name).join(', ') || '–';
        body.appendChild(h('dl', { class: 'kv' },
          h('dt', { text: '데이터 출처' }), h('dd', { text: us.meta.source === 'upload' ? '브라우저에 업로드한 파일 (이 브라우저에만 저장)' : `저장소 기본 데이터 (${CONFIG.usersUrl})` }),
          h('dt', { text: '파일' }), h('dd', { text: files }),
          h('dt', { text: '인원' }), h('dd', { text: `${U.n(us.records.length)}명` }),
          h('dt', { text: '갱신 시각' }), h('dd', { text: us.meta.updatedAt ? new Date(us.meta.updatedAt).toLocaleString('ko-KR') : '–' }),
          h('dt', { text: '개인정보' }), h('dd', { text: '이름·휴대폰·이메일은 보관하지 않음 (이메일 도메인, 연락처 형식, 중복 여부만 보관)' })));
        const btns = h('div', { style: { display: 'flex', gap: '8px', flexWrap: 'wrap', marginTop: '16px' } });
        const exp = h('button', { type: 'button', class: 'btn', html: I.download + '<span>비식별 CSV 내보내기</span>', title: '이름·연락처·이메일 없는 CSV' });
        exp.addEventListener('click', () => U.download(`users_${U.todayKey()}.csv`, UD.exportCSV(us.records)));
        btns.appendChild(exp);
        if (us.meta.source === 'upload' && S.repoUsers) { const b = h('button', { type: 'button', class: 'btn', html: I.reset + '<span>기본 데이터로 전환</span>' }); b.addEventListener('click', useRepoUsers); btns.appendChild(b); }
        if (us.meta.source === 'upload') {
          const b = h('button', { type: 'button', class: 'btn ghost danger', text: '브라우저 저장 모집단 삭제' });
          b.addEventListener('click', () => { UD.clearLocal(); setUsers(S.repoUsers); toast('브라우저에 저장된 모집단 데이터를 삭제했습니다'); render(); });
          btns.appendChild(b);
        }
        body.appendChild(btns);
      },
    }));
    mount(r3, () => card({
      title: '모집단 컬럼 규격', color: 'ink', sub: '헤더에 이 단어가 들어 있으면 자동 인식합니다',
      render: (body) => C.table(body, {
        rows: UD.FIELDS.filter((f) => !['emailDomain', 'phoneOk', 'dup'].includes(f.key)), compact: true,
        columns: [
          { key: 'label', label: '컬럼', fmt: (f) => h('span', { style: { fontWeight: 600 }, text: f.label }) },
          { key: 'pii', label: '개인정보', align: 'center', fmt: (f) => (f.pii ? '폐기' : ''), sortable: false },
          { key: 'desc', label: '설명', cls: 'muted', sortable: false },
        ],
      }),
    }));
    // ---------- 1:1 문의 데이터 (별도, 누적) ----------
    view.appendChild(h('h2', { class: 'section-title', text: '1:1 문의 데이터' }));
    const r4 = row('g-12');
    view.appendChild(r4);
    mount(r4, () => card({
      title: '현재 문의 데이터', color: 'brand',
      render: (body) => {
        U.clear(body);
        const q = S.iq;
        if (!q) { body.appendChild(dropzone('inquiries')); return; }
        const ds = q.records.map((r) => r.date).sort();
        const fl = q.meta.files || [];
        body.appendChild(h('dl', { class: 'kv' },
          h('dt', { text: '데이터 출처' }), h('dd', { text: q.meta.source === 'upload' ? '브라우저에 누적한 파일 (이 브라우저에만 저장)' : `저장소 기본 데이터 (${CONFIG.inquiriesUrl})` }),
          h('dt', { text: '올린 파일' }), h('dd', { text: fl.length ? `${fl.length}개 · 최근 ${fl[fl.length - 1].name}` : '–', title: fl.map((x) => x.name).join(', ') }),
          h('dt', { text: '누적 문의' }), h('dd', { text: `${U.n(q.records.length)}건 (중복 제출 ${U.n(S.iqA.recs.filter((r) => r.dupOf).length)} · 테스트 ${U.n(S.iqA.recs.filter((r) => r.isTest).length)} 포함)` }),
          h('dt', { text: '문의 기간' }), h('dd', { text: `${U.fmtDate(ds[0], 'dot')} ~ ${U.fmtDate(ds[ds.length - 1], 'dot')}` }),
          h('dt', { text: '갱신 시각' }), h('dd', { text: q.meta.updatedAt ? new Date(q.meta.updatedAt).toLocaleString('ko-KR') : '–' }),
          h('dt', { text: '개인정보' }), h('dd', { text: '본문 속 휴대폰·이메일은 읽을 때 가림 · 회원번호는 화면·내보내기에서 가려서 표시' })));
        const btns = h('div', { style: { display: 'flex', gap: '8px', flexWrap: 'wrap', marginTop: '16px' } });
        const exp = h('button', { type: 'button', class: 'btn', html: I.download + '<span>누적 CSV 내보내기</span>', title: '원본 컬럼 형식 · 회원번호 가림 · 다음 업로드에 그대로 쓸 수 있음' });
        exp.addEventListener('click', () => U.download(`inquiries_${U.todayKey()}.csv`, IQ.exportCSV(q.records, true)));
        btns.appendChild(exp);
        if (q.meta.source === 'upload' && S.repoIq) { const b = h('button', { type: 'button', class: 'btn', html: I.reset + '<span>기본 데이터로 전환</span>' }); b.addEventListener('click', useRepoIq); btns.appendChild(b); }
        if (q.meta.source === 'upload') {
          const b = h('button', { type: 'button', class: 'btn ghost danger', text: '브라우저 저장 문의 삭제' });
          b.addEventListener('click', () => { IQ.clearLocal(); setInquiries(S.repoIq); toast('브라우저에 저장된 문의 데이터를 삭제했습니다'); render(); });
          btns.appendChild(b);
        }
        body.appendChild(btns);
        body.appendChild(h('p', { class: 'note', text: '새 문의 파일은 받을 때마다 그대로 올리세요. 기간이 겹쳐도 같은 글(회원·일시·내용이 같음)은 한 번만 저장되고, 처리상태가 바뀐 글은 새 값으로 갱신됩니다.' }));
      },
    }));
    mount(r4, () => card({
      title: '문의 컬럼 규격', color: 'ink', sub: '헤더에 이 단어가 들어 있으면 자동 인식합니다',
      controls: [(() => { const b = h('button', { type: 'button', class: 'btn', html: I.download + '<span>CSV 템플릿</span>' }); b.addEventListener('click', () => U.download('inquiries_template.csv', U.toCSV(['문의한 회원 일련번호', '문의날짜', '문의시간', '문의구분', '문의내용', '처리상태'], [['1000001', '2026-12-01', '14:20:00', '일반버그', '후기 등록이 실패라고 떠요', '접수']]))); return b; })()],
      render: (body) => C.table(body, {
        rows: IQ.FIELDS, compact: true,
        columns: [
          { key: 'label', label: '컬럼', fmt: (f) => h('span', { style: { fontWeight: 600 }, text: f.label }) },
          { key: 'required', label: '필수', align: 'center', fmt: (f) => (f.required ? '●' : ''), sort: (f) => (f.required ? 0 : 1) },
          { key: 'desc', label: '설명', cls: 'muted', sortable: false },
        ],
      }),
    }));
  };

  /* ================= 온보딩 ================= */
  function onboarding(view) {
    const box = h('div', { class: 'onboard' },
      h('div', { class: 'ob-brand' }, h('img', { class: 'ob-mark', src: CONFIG.markSrc, alt: '', width: 44, height: 44 }), h('div', { class: 'ob-text' }, h('div', { class: 'ob-name', text: `${CONFIG.product} ${CONFIG.edition}` }), h('div', { class: 'ob-sub', text: `${CONFIG.company} 입점사 예약 분석 · ${CONFIG.audience}용` }))),
      h('h1', { text: '예약 데이터를 불러와 주세요' }),
      h('p', null, '예약 시스템에서 받은 엑셀(.xlsx)이나 CSV를 끌어다 놓으면 바로 분석합니다. 저장소에 ', h('span', { class: 'code', text: CONFIG.dataUrl }), ' 파일을 두면 접속할 때 자동으로 불러옵니다.'),
      dropzone(),
      h('div', { style: { display: 'flex', gap: '8px' } },
        (() => { const b = h('button', { type: 'button', class: 'btn', html: I.download + '<span>CSV 템플릿 받기</span>' }); b.addEventListener('click', () => U.download('reservations_template.csv', U.toCSV(D.FIELDS.map((f) => f.label), [D.FIELDS.map((f) => f.ex)]))); return b; })(),
        h('button', { type: 'button', class: 'btn ghost', text: '컬럼 규격 보기', onclick: () => go('data') })));
    view.appendChild(box);
  }
  function dropzone(hint) {
    const dz = h('div', { class: 'dropzone', tabindex: 0, role: 'button', 'aria-label': '파일 선택 또는 끌어다 놓기' },
      h('div', { class: 'dz-ico', html: I.upload }),
      h('div', { class: 'dz-title', text: '파일을 끌어다 놓거나 클릭해서 선택' }),
      h('div', { class: 'dz-sub', text: 'XLSX · XLS · CSV (UTF-8 / CP949) · 여러 파일 가능' }));
    const pick = () => { S.ui.uploadHint = hint || null; $('#fileInput').click(); };
    dz.addEventListener('click', pick);
    dz.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); pick(); } });
    dz.addEventListener('dragover', (e) => { e.preventDefault(); dz.classList.add('over'); });
    dz.addEventListener('dragleave', () => dz.classList.remove('over'));
    return dz;
  }

  /* ================= 상세 드로어 ================= */
  function openDrawer(r) {
    const dr = $('#drawer'), bg = $('#drawerBg');
    U.clear(dr);
    const close = h('button', { type: 'button', class: 'icon-btn', html: I.close, 'aria-label': '닫기' });
    close.addEventListener('click', closeDrawer);
    dr.appendChild(h('div', { class: 'drawer-head' }, h('h3', { text: `예약 ${r.id || ''}` }), close));
    const kv = (pairs) => h('dl', { class: 'kv' }, pairs.filter(Boolean).map(([k, v]) => [h('dt', { text: k }), h('dd', null, v instanceof Node ? v : (v == null || v === '' ? '–' : String(v)))]));
    const sec = (t) => h('h4', { style: { margin: '18px 0 4px', fontSize: '13px', color: 'var(--ink-3)', fontWeight: 600 }, text: t });
    const body = h('div', { class: 'drawer-body' },
      sec('예약'), kv([['상태', statusPill(r)], ['예약신청일시', U.fmtDate(r.bookedAt, 'dot') + (r.bookedTime ? ' ' + r.bookedTime : '')], ['예약자', nameOf(r)], ['결제수단', r.payMethod], r.cancelReason || r.status === 'cancelled' ? ['취소 사유', `${r.cancelReason || '–'} (${r.cancelGroup || '–'})`] : null]),
      sec('숙박'), kv([['업체', r.facility], ['주소', r.address], ['객실', `${r.roomName || '–'} (${r.roomType})`], ['입실 → 퇴실', `${U.fmtDate(r.checkIn, 'kmdw')} → ${U.fmtDate(r.checkOut, 'kmdw')}`], ['숙박', `${r.n}박 · 객실 ${r.rooms || 1}개`], ['리드타임', r.lead == null ? '–' : `${r.lead}일`]]),
      sec('인원'), kv([['성인 / 소인', `${r.adults || 0}명 / ${r.children || 0}명`], ['차량', r.cars == null ? '–' : `${r.cars}대`], ['반려동물', r.pets == null ? '–' : `${r.pets}마리`]]),
      sec('금액'), kv([['총금액', U.won(r.total)], ['쿠폰 할인', r.couponAmt ? `−${U.won(r.couponAmt)} ${r.couponName ? '· ' + r.couponName : ''}` : '–'], ['감면 할인', r.reliefAmt ? `−${U.won(r.reliefAmt)} ${r.reliefName ? '· ' + r.reliefName : ''}` : '–'], ['Q포인트', r.points ? `−${U.won(r.points)}` : '–'], ['실 결제금액', h('b', { text: U.won(r.paid) })], ['옵션', r.options.length ? r.options.map((o) => `${o.name} ×${o.qty}${o.price ? ` (${U.won(o.price)})` : ''}`).join(', ') : '–']]));
    dr.appendChild(body);
    dr.classList.add('show');
    dr.setAttribute('aria-hidden', 'false');
    bg.classList.add('show');
    close.focus();
  }
  function closeDrawer() {
    $('#drawer').classList.remove('show');
    $('#drawer').setAttribute('aria-hidden', 'true');
    $('#drawerBg').classList.remove('show');
  }

  /* ================= 로고 높이 맞춤 =================
     로고 마크의 위·아래를 옆 두 줄 명칭의 실제 글자 윗선(첫 줄 대문자 높이)과
     아랫선(둘째 줄 기준선)에 맞춥니다. 글꼴이 바뀌어도(Pretendard / 대체 글꼴) 측정해서 맞춥니다. */
  let measureCanvas = null;
  function inkBox(el) {
    const cs = getComputedStyle(el);
    if (!measureCanvas) measureCanvas = document.createElement('canvas');
    const ctx = measureCanvas.getContext('2d');
    ctx.font = `${cs.fontStyle} ${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`;
    let txt = el.textContent || '';
    if (cs.textTransform === 'uppercase') txt = txt.toUpperCase();
    const m = ctx.measureText(txt);
    const probe = document.createElement('span');
    probe.style.cssText = 'display:inline-block;width:0;height:0;vertical-align:baseline';
    el.appendChild(probe);
    const base = probe.getBoundingClientRect().bottom;
    probe.remove();
    return { top: base - m.actualBoundingBoxAscent, bottom: base }; // 위: 글자 윗선, 아래: 기준선(p·g 꼬리 제외)
  }
  function fitMark(container, mark, line1, line2) {
    if (!container || !mark || !line1 || !line2 || !container.getClientRects().length) return;
    if (!line1.getClientRects().length || !line2.getClientRects().length) { mark.style.width = mark.style.height = mark.style.marginTop = ''; return; } // 사이드바 접힘 등
    mark.style.marginTop = '0px';
    const a = inkBox(line1), b = inkBox(line2);
    const hgt = Math.round((b.bottom - a.top) * 2) / 2;
    if (!(hgt > 8)) return;
    mark.style.width = mark.style.height = hgt + 'px';
    const top = mark.getBoundingClientRect().top;
    mark.style.marginTop = Math.round((a.top - top) * 2) / 2 + 'px';
  }
  function fitBrand() {
    const b = $('#brand');
    if (b) fitMark(b, b.querySelector('.brand-mark'), b.querySelector('.brand-name'), b.querySelector('.brand-ed'));
    const o = document.querySelector('.ob-brand');
    if (o) fitMark(o, o.querySelector('.ob-mark'), o.querySelector('.ob-name'), o.querySelector('.ob-sub'));
  }

  /* ================= 데이터 갱신 상태 (정기: 매주 월요일) ================= */
  function freshness() {
    if (!S.ds || !S.ds.records.length) return null;
    const now = new Date();
    const back = (now.getDay() - CONFIG.updateWeekday + 7) % 7;
    const due = new Date(now.getFullYear(), now.getMonth(), now.getDate() - back);          // 이번 주기 시작(월 00:00)
    const next = new Date(due.getTime() + 7 * 864e5);
    const upd = S.ds.meta && S.ds.meta.updatedAt ? new Date(S.ds.meta.updatedAt) : null;
    const dueKey = `${due.getFullYear()}-${U.pad(due.getMonth() + 1)}-${U.pad(due.getDate())}`;
    const dataOk = S.ref && S.ref >= U.addDays(dueKey, -1);   // 직전 일요일까지의 예약이 들어 있으면 최신
    const ok = (upd && !isNaN(upd) && upd >= due) || dataOk;
    const nextKey = `${next.getFullYear()}-${U.pad(next.getMonth() + 1)}-${U.pad(next.getDate())}`;
    return { ok, upd: upd && !isNaN(upd) ? upd : null, nextKey, label: ok ? '이번 주 갱신됨' : '이번 주 갱신 필요' };
  }

  /* ================= 셸 렌더 ================= */
  function renderNav() {
    const nav = U.clear($('#nav'));
    let lastGroup = null;
    VIEWS.forEach((v) => {
      if (v.group !== lastGroup) { lastGroup = v.group; nav.appendChild(h('div', { class: 'nav-group', text: v.group })); }
      const a = h('a', { class: 'nav-item' + (S.view === v.id ? ' on' : ''), href: '#' + v.id, 'aria-current': S.view === v.id ? 'page' : null, title: v.label },
        h('span', { class: 'nav-ico', html: I[v.icon] }), h('span', { class: 'nav-label', text: v.label }));
      a.addEventListener('click', () => setNavOpen(false));
      nav.appendChild(a);
    });
    const foot = U.clear($('#sideFoot'));
    if (S.view === 'users') {
      const has = S.users && S.users.records.length;
      const f = has ? (S.users.meta.files || [])[0] : null;
      const nm = has ? (S.users.meta.source === 'upload' ? (f ? f.name : '업로드 데이터') : CONFIG.usersUrl.split('/').pop()) : '모집단 데이터 없음';
      foot.append(h('span', { class: 'avatar', html: I.users }), h('div', { class: 'sf-text' },
        h('div', { class: 'sf-name', text: nm, title: nm }),
        h('div', { class: 'sf-meta', text: has ? `${U.n(S.users.records.length)}명 · 별도 관리` : '파일을 업로드하세요' })));
    } else if (S.view === 'inquiries') {
      const has = S.iq && S.iq.records.length;
      const fl = has ? (S.iq.meta.files || []) : [];
      const nm = has ? (S.iq.meta.source === 'upload' ? (fl.length ? fl[fl.length - 1].name : '업로드 데이터') : CONFIG.inquiriesUrl.split('/').pop()) : '문의 데이터 없음';
      foot.append(h('span', { class: 'avatar', html: I.chat }), h('div', { class: 'sf-text' },
        h('div', { class: 'sf-name', text: nm, title: fl.map((x) => x.name).join(', ') || nm }),
        h('div', { class: 'sf-meta', text: has ? `누적 ${U.n(S.iq.records.length)}건 · 최근 ${U.fmtDate(S.iqRef, 'md')}` : '파일을 업로드하세요' })));
    } else if (S.ds && S.ds.records.length) {
      const f = (S.ds.meta.files || [])[0];
      const nm = S.ds.meta.source === 'upload' ? (f ? f.name : '업로드 데이터') : CONFIG.dataUrl.split('/').pop();
      const fr = freshness();
      foot.append(h('span', { class: 'avatar', html: I.file }), h('div', { class: 'sf-text' },
        h('div', { class: 'sf-name', text: nm, title: nm }),
        h('div', { class: 'sf-meta', text: `${U.n(S.ds.records.length)}건 · 기준 ${U.fmtDate(S.ref, 'md')}` }),
        h('div', { class: 'sf-fresh ' + (fr.ok ? 'ok' : 'due'), title: `정기 갱신: 매주 ${U.WD[CONFIG.updateWeekday]}요일 오전 · 다음 ${U.fmtDate(fr.nextKey, 'mdw')}` }, h('span', { class: 'dot' }), h('span', { text: fr.label }))));
    } else {
      foot.append(h('span', { class: 'avatar', html: I.file }), h('div', { class: 'sf-text' }, h('div', { class: 'sf-name', text: '데이터 없음' }), h('div', { class: 'sf-meta', text: '파일을 업로드하세요' })));
    }
    const cv = VIEWS.find((v) => v.id === S.view) || VIEWS.find((v) => v.id === 'overview');
    $('#crumbGroup').textContent = cv.group;
    $('#crumbCurrent').textContent = cv.label;
  }

  function filterUsers(recs, uf, skip) {
    return recs.filter((r) =>
      (uf.os === 'all' || r.os === uf.os) && (uf.freq === 'all' || r.freqLabel === uf.freq) &&
      (uf.resv === 'all' || r.resvLabel === uf.resv) && (uf.channel === 'all' || r.channelGroup === uf.channel) &&
      (uf.member === 'all' || (uf.member === 'Y' ? r.member === true : r.member === false)) &&
      (!uf.noDup || !r.dup));
  }
  function setUserFilter(patch) { Object.assign(S.uf, patch); render(); }
  function renderUserFilterBar(fb) {
    if (!S.users || !S.users.records.length) { fb.style.display = 'none'; return; }
    fb.style.display = '';
    const all = S.users.records, uf = S.uf;
    const cnt = (key, order) => {
      const m = new Map();
      all.forEach((r) => m.set(r[key], (m.get(r[key]) || 0) + 1));
      const keys = order ? order.filter((k) => m.has(k)).concat(Array.from(m.keys()).filter((k) => !order.includes(k))) : Array.from(m.keys()).sort((a, b) => m.get(b) - m.get(a));
      return keys.map((k) => ({ id: k, label: `${k} (${m.get(k)})` }));
    };
    const sel = (key, label, opts) => selectCtl([{ id: 'all', label: `${label} 전체` }].concat(opts), uf[key], (v) => setUserFilter({ [key]: v }), { aria: label, on: uf[key] !== 'all' });
    fb.appendChild(sel('os', 'OS', cnt('os', ['Android', 'iPhone', '기타'])));
    fb.appendChild(sel('freq', '캠핑 빈도', cnt('freqLabel', UD.FREQ)));
    fb.appendChild(sel('resv', '6개월 예약', cnt('resvLabel', UD.RESV)));
    fb.appendChild(sel('channel', '유입 경로', cnt('channelGroup', UD.CHANNELS)));
    const mY = all.filter((r) => r.member === true).length, mN = all.filter((r) => r.member === false).length;
    fb.appendChild(sel('member', '회원', [{ id: 'Y', label: `가입 (${mY})` }, { id: 'N', label: `미가입 (${mN})` }]));
    const nDup = all.filter((r) => r.dup).length;
    if (nDup) {
      const b = h('button', { type: 'button', class: 'chip' + (uf.noDup ? ' on' : ''), 'aria-pressed': String(!!uf.noDup), title: '휴대폰·이메일이 겹치는 응답 제외' }, h('span', { text: '중복 제외' }), h('span', { class: 'cnt', text: U.n(nDup) }));
      b.addEventListener('click', () => setUserFilter({ noDup: !uf.noDup }));
      fb.appendChild(b);
    }
    if (JSON.stringify(uf) !== JSON.stringify(defaultUserFilters())) {
      const rb = h('button', { type: 'button', class: 'btn ghost', html: I.reset + '<span>초기화</span>' });
      rb.addEventListener('click', () => { S.uf = defaultUserFilters(); render(); });
      fb.appendChild(rb);
    }
    const shown = filterUsers(all, uf).length;
    fb.appendChild(h('div', { class: 'fb-info' }, '선택 ', h('b', { text: `${U.n(shown)}명` }), ` / 전체 ${U.n(all.length)}명`));
  }

  /* ---------- 1:1 문의 필터 ---------- */
  const IQ_PRESETS = [{ id: 'all', label: '전체 기간', days: null }, { id: '7d', label: '최근 7일', days: 7 }, { id: '14d', label: '최근 14일', days: 14 }, { id: '30d', label: '최근 30일', days: 30 }, { id: 'custom', label: '직접 선택' }];
  function inqRange(qf) {
    if (qf.preset === 'custom') return [qf.from || null, qf.to || null];
    const p = IQ_PRESETS.find((x) => x.id === qf.preset);
    if (!p || !p.days || !S.iqRef) return [null, null];
    return [U.addDays(S.iqRef, -(p.days - 1)), S.iqRef];
  }
  function filterInq(recs, qf, skip) {
    const [a, b] = inqRange(qf);
    return recs.filter((r) => (qf.incTest || !r.isTest) && (qf.incDup || !r.dupOf) &&
      (!a || r.date >= a) && (!b || r.date <= b) &&
      (skip === 'cat' || qf.cat === 'all' || r.cat === qf.cat) &&
      (skip === 'topic' || qf.topic === 'all' || r.topic === qf.topic) &&
      (qf.status === 'all' || (r.status || '(없음)') === qf.status));
  }
  function setInqFilter(patch) { Object.assign(S.qf, patch); if (patch.topic && patch.topic !== 'all') toast(`유형 필터: ${topicLabel(patch.topic)}`); render(); }
  function renderInqFilterBar(fb) {
    if (!S.iqA || !S.iqA.recs.length) { fb.style.display = 'none'; return; }
    fb.style.display = '';
    const qf = S.qf, all = S.iqA.recs;
    const opts = IQ_PRESETS.map((p) => {
      if (!p.days) return p;
      const [a, b] = inqRange({ preset: p.id });
      return { id: p.id, label: `${p.label} (${U.fmtDate(a, 'md')}–${U.fmtDate(b, 'md')})` };
    });
    fb.appendChild(selectCtl(opts, qf.preset, (v) => {
      if (v === 'custom') { const ds = all.map((r) => r.date).sort(); const [a, b] = inqRange(qf); setInqFilter({ preset: 'custom', from: a || ds[0], to: b || ds[ds.length - 1] }); } else setInqFilter({ preset: v });
    }, { aria: '기간', on: qf.preset !== 'all' }));
    if (qf.preset === 'custom') {
      const fi = h('input', { type: 'date', value: qf.from || '', 'aria-label': '시작일' });
      const ti = h('input', { type: 'date', value: qf.to || '', 'aria-label': '종료일' });
      fi.addEventListener('change', () => setInqFilter({ from: fi.value || null }));
      ti.addEventListener('change', () => setInqFilter({ to: ti.value || null }));
      fb.appendChild(h('div', { class: 'ctl date on' }, fi, h('span', { class: 'tilde', text: '~' }), ti));
    }
    const base = filterInq(all, qf, 'cat');
    const cnt = { all: base.length };
    base.forEach((r) => { cnt[r.cat] = (cnt[r.cat] || 0) + 1; });
    const chips = h('div', { class: 'chip-row', role: 'group', 'aria-label': '문의구분' });
    [{ key: 'all', name: '전체' }].concat(SEV_KEYS).forEach((k) => {
      const b = h('button', { type: 'button', class: 'chip' + (qf.cat === k.key ? ' on' : ''), 'aria-pressed': String(qf.cat === k.key) },
        k.color ? h('span', { class: 'dot', style: { background: C.color(k.color) } }) : null, h('span', { text: k.name }), h('span', { class: 'cnt', text: U.n(cnt[k.key] || 0) }));
      b.addEventListener('click', () => setInqFilter({ cat: k.key }));
      chips.appendChild(b);
    });
    fb.appendChild(chips);
    const tb = filterInq(all, qf, 'topic');
    const tc = new Map(); tb.forEach((r) => tc.set(r.topic, (tc.get(r.topic) || 0) + 1));
    const tOpts = Array.from(tc.entries()).sort((a, b) => b[1] - a[1]).map(([k, v]) => ({ id: k, label: `${topicLabel(k)} (${v})` }));
    if (qf.topic !== 'all' && !tc.has(qf.topic)) tOpts.unshift({ id: qf.topic, label: `${topicLabel(qf.topic)} (0)` });
    fb.appendChild(selectCtl([{ id: 'all', label: '유형 전체' }].concat(tOpts), qf.topic, (v) => setInqFilter({ topic: v }), { aria: '유형', on: qf.topic !== 'all' }));
    if (all.some((r) => r.status)) {
      const sc = new Map(); all.forEach((r) => { const k = r.status || '(없음)'; sc.set(k, (sc.get(k) || 0) + 1); });
      fb.appendChild(selectCtl([{ id: 'all', label: '처리상태 전체' }].concat(Array.from(sc.entries()).map(([k, v]) => ({ id: k, label: `${k} (${v})` }))), qf.status, (v) => setInqFilter({ status: v }), { aria: '처리상태', on: qf.status !== 'all' }));
    }
    const nDup = all.filter((r) => r.dupOf).length, nTest = all.filter((r) => r.isTest).length;
    if (nDup) { const b = h('button', { type: 'button', class: 'chip' + (qf.incDup ? ' on' : ''), 'aria-pressed': String(!!qf.incDup), title: '같은 회원이 같은 내용을 다시 보낸 글도 목록·집계에 포함' }, h('span', { text: '중복 포함' }), h('span', { class: 'cnt', text: U.n(nDup) })); b.addEventListener('click', () => setInqFilter({ incDup: !qf.incDup })); fb.appendChild(b); }
    if (nTest) { const b = h('button', { type: 'button', class: 'chip' + (qf.incTest ? ' on' : ''), 'aria-pressed': String(!!qf.incTest), title: '"테스트" 같은 관리자 시험 글도 목록에 포함' }, h('span', { text: '테스트 글 포함' }), h('span', { class: 'cnt', text: U.n(nTest) })); b.addEventListener('click', () => setInqFilter({ incTest: !qf.incTest })); fb.appendChild(b); }
    if (JSON.stringify(qf) !== JSON.stringify(defaultInqFilters())) {
      const rb = h('button', { type: 'button', class: 'btn ghost', html: I.reset + '<span>초기화</span>' });
      rb.addEventListener('click', () => { S.qf = defaultInqFilters(); render(); });
      fb.appendChild(rb);
    }
    fb.appendChild(h('div', { class: 'fb-info' }, '최근 문의 ', h('b', { text: U.fmtDate(S.iqRef, 'dot') }), ` · ${U.n(filterInq(all, qf).length)} / ${U.n(all.length)}건`));
  }

  function renderFilterBar() {
    const fb = U.clear($('#filterbar'));
    if (S.view === 'users') return renderUserFilterBar(fb);
    if (S.view === 'inquiries') return renderInqFilterBar(fb);
    if (!S.ds || !S.ds.records.length || S.view === 'data') { fb.style.display = 'none'; return; }
    fb.style.display = '';
    const f = S.f;
    fb.appendChild(segCtl([{ id: 'booked', label: '예약신청일' }, { id: 'checkin', label: '입실일' }], f.basis, (v) => {
      const keep = PRESETS[v].some((p) => p.id === f.preset) && f.preset !== 'custom' ? f.preset : f.preset === 'custom' ? 'custom' : 'all';
      setFilter({ basis: v, preset: keep });
    }, '날짜 기준'));
    const presetOpts = PRESETS[f.basis].map((p) => {
      if (p.id !== 'lastweek' && p.id !== 'thisweek') return p;
      const [a, b] = range({ basis: f.basis, preset: p.id });
      return { id: p.id, label: `${p.label} (${U.fmtDate(a, 'md')}–${U.fmtDate(b, 'md')})` };
    });
    fb.appendChild(selectCtl(presetOpts, f.preset, (v) => {
      if (v === 'custom') {
        const [a, b] = range(f);
        const all = S.ds.records.map((r) => r[f.basis === 'booked' ? 'bookedAt' : 'checkIn']).sort();
        setFilter({ preset: 'custom', from: a || all[0], to: b || all[all.length - 1] });
      } else setFilter({ preset: v });
    }, { aria: '기간', on: f.preset !== 'all' }));
    if (f.preset === 'custom') {
      const fi = h('input', { type: 'date', value: f.from || '', 'aria-label': '시작일' });
      const ti = h('input', { type: 'date', value: f.to || '', 'aria-label': '종료일' });
      fi.addEventListener('change', () => setFilter({ from: fi.value || null }));
      ti.addEventListener('change', () => setFilter({ to: ti.value || null }));
      fb.appendChild(h('div', { class: 'ctl date on' }, fi, h('span', { class: 'tilde', text: '~' }), ti));
    }
    const base = filterRecs(S.ds.records, f, null, 'status');
    const cnt = { all: base.length };
    base.forEach((r) => { cnt[r.status] = (cnt[r.status] || 0) + 1; });
    const chips = h('div', { class: 'chip-row', role: 'group', 'aria-label': '예약 상태' });
    [{ key: 'all', name: '전체' }].concat(STATUS_KEYS).forEach((k) => {
      const b = h('button', { type: 'button', class: 'chip' + (f.status === k.key ? ' on' : ''), 'aria-pressed': String(f.status === k.key) },
        k.color ? h('span', { class: 'dot', style: { background: C.color(k.color) } }) : null, h('span', { text: k.name }), h('span', { class: 'cnt', text: U.n(cnt[k.key] || 0) }));
      b.addEventListener('click', () => setFilter({ status: k.key }));
      chips.appendChild(b);
    });
    fb.appendChild(chips);
    const opt = (key, label) => [{ id: 'all', label: `${label} 전체` }].concat(agg(S.ds.records, (r) => r[key]).map((a) => ({ id: a.key, label: `${a.key} (${a.n})` })));
    fb.appendChild(selectCtl(opt('roomType', '유형'), f.roomType, (v) => setFilter({ roomType: v }), { aria: '객실유형', on: f.roomType !== 'all' }));
    fb.appendChild(selectCtl(opt('region', '지역'), f.region, (v) => setFilter({ region: v }), { aria: '지역', on: f.region !== 'all' }));
    fb.appendChild(selectCtl(opt('facility', '업체'), f.facility, (v) => setFilter({ facility: v }), { aria: '업체', on: f.facility !== 'all' }));
    const nAnom = S.ds.records.filter((r) => r.anomaly).length;
    if (nAnom) {
      const ab = h('button', { type: 'button', class: 'chip' + (f.noAnomaly ? ' on' : ''), 'aria-pressed': String(!!f.noAnomaly), title: '테스트 업체·비정상 금액 예약을 집계에서 제외' }, h('span', { text: '이상치 제외' }), h('span', { class: 'cnt', text: U.n(nAnom) }));
      ab.addEventListener('click', () => setFilter({ noAnomaly: !f.noAnomaly }));
      fb.appendChild(ab);
    }
    const dirty = JSON.stringify(f) !== JSON.stringify(defaultFilters());
    if (dirty) {
      const rb = h('button', { type: 'button', class: 'btn ghost', html: I.reset + '<span>초기화</span>' });
      rb.addEventListener('click', () => { S.f = defaultFilters(); render(); });
      fb.appendChild(rb);
    }
    const shown = filterRecs(S.ds.records, f).length;
    fb.appendChild(h('div', { class: 'fb-info' }, '기준일 ', h('b', { text: U.fmtDate(S.ref, 'dot') }), ` · ${U.n(shown)} / ${U.n(S.ds.records.length)}건`));
  }

  function renderBanner() {
    const el = U.clear($('#banner'));
    if (S.view === 'users') {
      if (S.users && S.users.meta.source === 'upload') {
        const f = (S.users.meta.files || []).map((x) => x.name).join(', ');
        const b = h('div', { class: 'banner' }, h('span', { class: 'b-ico', html: I.info }), h('span', { text: `브라우저에 업로드한 모집단 데이터를 보고 있습니다 — ${f} · ${S.users.meta.updatedAt ? new Date(S.users.meta.updatedAt).toLocaleString('ko-KR') : ''} · 이름·연락처·이메일은 저장하지 않았습니다` }));
        if (S.repoUsers) { const btn = h('button', { type: 'button', class: 'btn', text: '기본 데이터로 전환' }); btn.addEventListener('click', useRepoUsers); b.appendChild(btn); }
        el.appendChild(b);
      }
      return;
    }
    if (S.view === 'inquiries') {
      if (S.iq && S.iq.meta.source === 'upload') {
        const fl = S.iq.meta.files || [];
        const b = h('div', { class: 'banner' }, h('span', { class: 'b-ico', html: I.info }), h('span', { text: `브라우저에 누적한 1:1 문의 데이터를 보고 있습니다 — 파일 ${fl.length}개 · 최근 ${fl.length ? fl[fl.length - 1].name : ''} · ${S.iq.meta.updatedAt ? new Date(S.iq.meta.updatedAt).toLocaleString('ko-KR') : ''} · 연락처·이메일은 가려서 저장했습니다` }));
        if (S.repoIq) { const btn = h('button', { type: 'button', class: 'btn', text: '기본 데이터로 전환' }); btn.addEventListener('click', useRepoIq); b.appendChild(btn); }
        el.appendChild(b);
      }
      return;
    }
    if (S.ds && S.ds.meta.source === 'upload' && S.view !== 'data') {
      const f = (S.ds.meta.files || []).map((x) => x.name).join(', ');
      const b = h('div', { class: 'banner' }, h('span', { class: 'b-ico', html: I.info }), h('span', { text: `브라우저에 업로드한 데이터를 보고 있습니다 — ${f} · ${S.ds.meta.updatedAt ? new Date(S.ds.meta.updatedAt).toLocaleString('ko-KR') : ''}` }));
      if (S.repo) {
        const btn = h('button', { type: 'button', class: 'btn', text: '기본 데이터로 전환' });
        btn.addEventListener('click', useRepo);
        b.appendChild(btn);
      }
      el.appendChild(b);
    }
  }

  function renderFoot() {
    const fb = U.clear($('#footBrand'));
    fb.append(h('img', { class: 'foot-logo lt', src: CONFIG.logoSrc, alt: CONFIG.company, height: 18 }), h('img', { class: 'foot-logo dk', src: CONFIG.logoDarkSrc, alt: CONFIG.company, height: 18 }),
      h('span', { text: `${CONFIG.product} ${CONFIG.edition} v${CONFIG.version} · © ${new Date().getFullYear()} ${CONFIG.company}` }));
    const info = S.view === 'users'
      ? (S.users && S.users.records.length ? `유저 모집단 ${U.n(S.users.records.length)}명 · 예약 데이터와 별도 관리 · 개인정보 미보관` : '')
      : S.view === 'inquiries' ? (S.iq && S.iq.records.length ? `1:1 문의 누적 ${U.n(S.iq.records.length)}건 · 예약·모집단과 별도 관리 · 연락처 가림` : '')
      : (S.ds && S.ds.records.length ? `데이터 기준일 ${U.fmtDate(S.ref, 'dot')} · ${U.n(S.ds.records.length)}건 · 모든 처리는 브라우저에서 이루어집니다` : '');
    $('#footInfo').textContent = (window.STAY_PREVIEW ? '배포 전 미리보기 · ' : '') + info;
    const notes = allNotes();
    $('#btnAlerts .badge').style.display = notes.some((n) => n.level === 'warn') ? '' : 'none';
  }

  function allNotes() {
    const notes = S.ds ? D.quality(S.ds.records) : [];
    const fr = freshness();
    if (fr && !fr.ok) notes.unshift({ level: 'warn', text: `이번 주(${U.WD[CONFIG.updateWeekday]}요일) 데이터가 아직 갱신되지 않았습니다. 데이터 관리에서 최신 엑셀을 올려 주세요.` });
    if (S.users && S.users.records.length) notes.push(...UD.quality(S.users.records));
    if (S.iqA && S.iqA.recs.length) notes.push(...IQ.quality(S.iqA.recs));
    return notes;
  }
  function render() {
    C.hideTip();
    C.closeMenu();
    renderNav();
    renderFilterBar();
    renderBanner();
    renderFoot();
    const view = U.clear($('#view'));
    S.cards = [];
    if (S.view === 'users') {
      V.users(view, S.users && S.users.records.length ? filterUsers(S.users.records, S.uf) : null);
      S.cards.forEach((c) => c.draw());
      fitBrand();
      return;
    }
    if (S.view === 'inquiries') {
      V.inquiries(view, S.iqA && S.iqA.recs.length ? filterInq(S.iqA.recs, S.qf) : null);
      S.cards.forEach((c) => c.draw());
      fitBrand();
      return;
    }
    const has = S.ds && S.ds.records.length;
    if (!has && S.view !== 'data') { onboarding(view); fitBrand(); return; }
    const R = has ? filterRecs(S.ds.records, S.f) : [];
    (V[S.view] || V.overview)(view, R);
    S.cards.forEach((c) => c.draw());
    fitBrand();
  }
  function redraw() { C.hideTip(); S.cards.forEach((c) => c.draw()); }

  function setFilter(patch) {
    Object.assign(S.f, patch);
    if (patch.facility && patch.facility !== 'all') toast(`업체 필터: ${patch.facility}`);
    render();
  }
  function go(view) { location.hash = '#' + view; }
  function route() {
    const id = (location.hash.match(/^#\/?([\w-]+)/) || [])[1];
    S.view = VIEWS.some((v) => v.id === id) ? id : 'overview';
    render();
    window.scrollTo({ top: 0 });
  }

  /* ================= 데이터 로드 ================= */
  function setDataset(ds) {
    S.ds = ds;
    if (ds && ds.records.length) {
      D.flagAnomalies(ds.records);
      S.ref = ds.records.reduce((m, r) => (r.bookedAt && r.bookedAt > m ? r.bookedAt : m), '');
      const valid = (k, key) => S.f[k] === 'all' || ds.records.some((r) => r[key] === S.f[k]);
      if (!valid('roomType', 'roomType')) S.f.roomType = 'all';
      if (!valid('region', 'region')) S.f.region = 'all';
      if (!valid('facility', 'facility')) S.f.facility = 'all';
      S.ui.calMonth = null;
      S.ui.calSel = null;
    } else S.ref = null;
  }
  async function loadRepo() {
    const res = await fetch(CONFIG.dataUrl, { cache: 'no-cache' });
    if (!res.ok) throw new Error('HTTP ' + res.status);
    const buf = await res.arrayBuffer();
    const { records, report } = D.parseCSVText(D.decode(buf), CONFIG.dataUrl.split('/').pop());
    if (!records.length) throw new Error(report.error || 'empty');
    return { records: records.map(D.derive), meta: { source: 'repo', files: [{ name: CONFIG.dataUrl, rows: records.length }], updatedAt: res.headers.get('last-modified') || null } };
  }
  async function loadRepoUsers() {
    const res = await fetch(CONFIG.usersUrl, { cache: 'no-cache' });
    if (!res.ok) throw new Error('HTTP ' + res.status);
    const buf = await res.arrayBuffer();
    const { records, report } = UD.fromMatrix(D.parseCSV(D.decode(buf)), CONFIG.usersUrl.split('/').pop());
    if (!records.length) throw new Error(report.error || 'empty');
    return { records: records.map(UD.derive), meta: { source: 'repo', files: [{ name: CONFIG.usersUrl, rows: records.length }], updatedAt: res.headers.get('last-modified') || null } };
  }
  async function loadRepoIq() {
    if (!CONFIG.inquiriesUrl) return null;   // 기본값: 업로드한 문의만 브라우저에 누적
    const res = await fetch(CONFIG.inquiriesUrl, { cache: 'no-cache' });
    if (!res.ok) throw new Error('HTTP ' + res.status);
    const buf = await res.arrayBuffer();
    const { records, report } = IQ.fromMatrix(D.parseCSV(D.decode(buf)), CONFIG.inquiriesUrl.split('/').pop());
    if (!records.length) throw new Error(report.error || 'empty');
    return { records, meta: { source: 'repo', files: [{ name: CONFIG.inquiriesUrl, rows: records.length }], updatedAt: res.headers.get('last-modified') || null } };
  }
  function setInquiries(ds) {
    S.iq = ds && ds.records.length ? ds : null;
    S.iqA = S.iq ? IQ.analyze(S.iq.records) : null;
    S.iqRef = S.iqA ? S.iqA.recs.reduce((m, r) => (r.date > m ? r.date : m), '') : null;
    if (S.iqA && S.qf.topic !== 'all' && !S.iqA.recs.some((r) => r.topic === S.qf.topic)) S.qf.topic = 'all';
    S.ui.iqOpen = new Set();
  }
  function useRepoIq() { IQ.clearLocal(); setInquiries(S.repoIq); toast('저장소 기본 문의 데이터로 전환했습니다'); render(); }
  function setUsers(ds) { S.users = ds && ds.records.length ? ds : null; S.uf = defaultUserFilters(); }
  function useRepoUsers() { UD.clearLocal(); setUsers(S.repoUsers); toast('저장소 기본 모집단 데이터로 전환했습니다'); render(); }
  function useRepo() {
    D.clearLocal();
    setDataset(S.repo);
    toast('저장소 기본 데이터로 전환했습니다');
    render();
  }
  async function handleFiles(fileList, hint) {
    const files = Array.from(fileList || []);
    if (!files.length) return;
    const mode = S.ui.uploadMode;
    toast(`${files.length}개 파일을 읽는 중…`, 10000);
    $('#view').classList.add('loading');
    const results = [];
    for (const f of files) {
      try { results.push(await D.parseAny(f, hint)); } catch (e) { results.push({ kind: 'error', records: [], report: { fileName: f.name, error: '파일을 읽지 못했습니다: ' + (e && e.message ? e.message : e) } }); }
    }
    $('#view').classList.remove('loading');
    S.ui.lastReports = results.map((r) => r.report);
    const msgs = [];
    // ---- 유저 모집단 (항상 교체) ----
    const ures = results.filter((r) => r.kind === 'users' && r.records.length);
    if (ures.length) {
      const recs = ures.flatMap((r) => r.records).map((r) => UD.derive(r));
      const uds = { records: recs, meta: { source: 'upload', files: ures.map((r) => ({ name: r.report.fileName, rows: r.records.length })), updatedAt: new Date().toISOString() } };
      const ok = UD.saveLocal(uds);
      setUsers(uds);
      msgs.push(`모집단 ${U.n(recs.length)}명을 불러왔습니다` + (ok ? '' : ' (저장 공간 부족)'));
    }
    // ---- 1:1 문의 (항상 누적 병합, 같은 글은 한 번만) ----
    const qres = results.filter((r) => r.kind === 'inquiries' && r.records.length);
    const qin = qres.flatMap((r) => r.records);
    if (qin.length) {
      const base = S.iq ? S.iq.records.map(IQ.strip) : [];
      const merged = IQ.merge(base, qin.map(IQ.strip));
      const prevFiles = S.iq ? (S.iq.meta.source === 'upload' ? S.iq.meta.files || [] : [{ name: CONFIG.inquiriesUrl.split('/').pop(), rows: S.iq.records.length }]) : [];
      const qds = { records: merged.records, meta: { source: 'upload', files: prevFiles.concat(qres.map((r) => ({ name: r.report.fileName, rows: r.records.length }))), updatedAt: new Date().toISOString() } };
      qres.forEach((r) => { r.report.merge = { added: merged.added, same: merged.same, total: merged.records.length }; });
      const ok = IQ.saveLocal(qds);
      setInquiries(qds);
      msgs.push(`1:1 문의 ${U.n(qin.length)}건 반영 (신규 ${U.n(merged.added)} · 이미 있음 ${U.n(merged.same)}) · 누적 ${U.n(merged.records.length)}건` + (ok ? '' : ' · 저장 공간 부족'));
    }
    // ---- 예약 ----
    const rres = results.filter((r) => r.kind === 'reservations' && r.records.length);
    const incoming = rres.flatMap((r) => r.records);
    if (incoming.length) {
      const base = mode === 'merge' && S.ds ? S.ds.records.map(D.strip) : [];
      const merged = D.merge(base, incoming);
      const meta = {
        source: 'upload',
        files: (mode === 'merge' && S.ds && S.ds.meta.source === 'upload' ? S.ds.meta.files || [] : mode === 'merge' && S.ds ? [{ name: CONFIG.dataUrl.split('/').pop() }] : []).concat(rres.map((r) => ({ name: r.report.fileName, rows: r.records.length }))),
        updatedAt: new Date().toISOString(),
      };
      const ds = { records: merged.records.map((r) => D.derive(Object.assign({}, r))), meta };
      const saved = D.saveLocal(ds);
      setDataset(ds);
      msgs.push((mode === 'merge' ? `${U.n(incoming.length)}건 반영 (신규 ${U.n(merged.added)} · 갱신 ${U.n(merged.updated)}) · 총 ${U.n(ds.records.length)}건` : `예약 ${U.n(ds.records.length)}건을 불러왔습니다`) + (saved ? '' : ' · 저장 공간 부족으로 새로고침하면 사라집니다'));
    }
    if (!msgs.length) { toast('인식된 데이터가 없습니다. 업로드 결과를 확인해 주세요.', 4000); go('data'); render(); return; }
    toast(msgs.join(' · '), 4000);
    if (ures.length && !incoming.length && !qin.length && S.view !== 'data') go('users');
    if (qin.length && !incoming.length && !ures.length && S.view !== 'data') go('inquiries');
    render();
  }

  /* ================= 테마 ================= */
  function applyTheme() {
    const sys = window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
    const t = S.settings.theme || sys;
    document.documentElement.dataset.theme = t;
    const btn = $('#btnTheme');
    if (btn) { btn.innerHTML = t === 'dark' ? I.moon : I.sun; btn.title = t === 'dark' ? '라이트 모드로' : '다크 모드로'; }
  }

  /* ================= 이벤트 ================= */
  function bindGlobal() {
    document.title = CONFIG.title;
    const brand = U.clear($('#brand'));
    brand.append(
      h('img', { class: 'brand-mark', src: CONFIG.markSrc, alt: '', width: 34, height: 34 }),
      h('span', { class: 'brand-text' },
        h('span', { class: 'brand-name', text: CONFIG.product }),
        h('span', { class: 'brand-ed', text: CONFIG.edition })));
    brand.setAttribute('aria-label', `${CONFIG.product} ${CONFIG.edition} — ${CONFIG.company}`);
    $('#crumbRoot').textContent = `${CONFIG.product} ${CONFIG.edition}`;
    $('#edBadge').textContent = CONFIG.audience;
    $('#btnMenu').innerHTML = I.menu;
    $('#btnUpload').innerHTML = I.history;
    $('#btnAlerts').insertAdjacentHTML('afterbegin', I.bell);
    $('#searchIco').innerHTML = I.search;
    // ---- 사이드 메뉴(SNB) 켜기/끄기: 상단 버튼 · 메뉴 오른쪽 가장자리 손잡이 · [ 키 (모바일은 햄버거·닫기·바깥 탭)
    delete S.settings.collapsed;   // 이전 버전의 '아이콘만 보기' 설정은 더 이상 쓰지 않음
    setSnb(S.settings.snb !== false, false);
    $('#btnSidebar').addEventListener('click', () => setSnb($('#app').classList.contains('snb-off')));
    $('#snbHandle').addEventListener('click', () => setSnb($('#app').classList.contains('snb-off')));
    $('#app').addEventListener('transitionend', (e) => { if (e.target === $('#app') && e.propertyName === 'grid-template-columns') { redraw(); fitBrand(); } });
    $('#btnMenu').addEventListener('click', () => setNavOpen(!$('#app').classList.contains('nav-open')));
    $('#btnNavClose').innerHTML = I.close;
    $('#btnNavClose').addEventListener('click', () => setNavOpen(false));
    $('#navScrim').addEventListener('click', () => setNavOpen(false));
    const tb = $('#topbar');
    const onScroll = () => tb.classList.toggle('stuck', window.scrollY > 2);
    window.addEventListener('scroll', onScroll, { passive: true });
    onScroll();
    $('#btnTheme').addEventListener('click', () => {
      const cur = document.documentElement.dataset.theme;
      S.settings.theme = cur === 'dark' ? 'light' : 'dark';
      saveSettings(); applyTheme(); redraw();
    });
    $('#btnUpload').addEventListener('click', () => go('data'));
    $('#btnAlerts').addEventListener('click', (e) => openAlerts(e.currentTarget));
    const gs = $('#globalSearch');
    gs.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        if (S.view === 'inquiries') { S.ui.iqQuery = gs.value; render(); setTimeout(() => { const el = $('#iqList'); if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' }); }, 30); gs.blur(); return; }
        S.ui.listQuery = gs.value; if (S.view === 'list') render(); else go('list'); gs.blur();
      }
    });
    document.addEventListener('keydown', (e) => {
      const typing = /input|textarea|select/i.test(document.activeElement && document.activeElement.tagName);
      if ((e.key === '/' && (e.metaKey || e.ctrlKey)) || (e.key === '/' && !typing)) { e.preventDefault(); gs.focus(); }
      if (e.key === 'Escape') { closeDrawer(); setNavOpen(false); }
      if (e.key === '[' && !typing && !e.metaKey && !e.ctrlKey && !e.altKey) {
        e.preventDefault();
        if (window.matchMedia('(max-width: 960px)').matches) setNavOpen(!$('#app').classList.contains('nav-open'));
        else setSnb($('#app').classList.contains('snb-off'));
      }
    });
    $('#drawerBg').addEventListener('click', closeDrawer);
    $('#fileInput').addEventListener('change', (e) => { handleFiles(e.target.files, S.ui.uploadHint); S.ui.uploadHint = null; e.target.value = ''; });
    // 페이지 어디든 파일 드롭
    let depth = 0;
    const ov = $('#dropOverlay');
    ov.querySelector('.dz-ico').innerHTML = I.upload;
    window.addEventListener('dragenter', (e) => { if (e.dataTransfer && Array.from(e.dataTransfer.types || []).includes('Files')) { depth++; ov.classList.add('show'); } });
    window.addEventListener('dragleave', () => { depth = Math.max(0, depth - 1); if (!depth) ov.classList.remove('show'); });
    window.addEventListener('dragover', (e) => e.preventDefault());
    window.addEventListener('drop', (e) => { e.preventDefault(); depth = 0; ov.classList.remove('show'); if (e.dataTransfer && e.dataTransfer.files.length) handleFiles(e.dataTransfer.files, S.view === 'users' || S.view === 'inquiries' ? S.view : null); });
    window.addEventListener('hashchange', route);
    let lastW = window.innerWidth;
    window.addEventListener('resize', U.debounce(() => {
      if (window.innerWidth !== lastW) { lastW = window.innerWidth; redraw(); }
      if (!window.matchMedia('(max-width: 960px)').matches && $('#app').classList.contains('nav-open')) setNavOpen(false);
      setSnb(!$('#app').classList.contains('snb-off'), false);   // 화면 폭이 바뀌면 메뉴 접근성 상태 다시 맞춤
      fitBrand();
    }, 160));
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(fitBrand);
    if (document.fonts) document.fonts.addEventListener('loadingdone', fitBrand);
    $('#btnMenu').addEventListener('click', () => setTimeout(fitBrand, 260));
    if (window.matchMedia) window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => { if (!S.settings.theme) { applyTheme(); redraw(); } });
  }
  /** 사이드 메뉴 켜기/끄기 (데스크톱). 상태는 브라우저에 저장 */
  function setSnb(on, save = true) {
    const app = $('#app');
    const was = !app.classList.contains('snb-off');
    app.classList.toggle('snb-off', !on);
    const label = on ? '메뉴 숨기기 ( [ )' : '메뉴 펼치기 ( [ )';
    [$('#btnSidebar'), $('#snbHandle')].forEach((b) => { b.setAttribute('aria-expanded', String(on)); b.setAttribute('aria-label', label); b.title = label; });
    $('#btnSidebar').innerHTML = on ? I.panelClose : I.panelOpen;
    $('#snbHandle').innerHTML = on ? I.chevL : I.chevR;
    const desk = !window.matchMedia('(max-width: 960px)').matches;
    if (desk) { if (on) $('#sidebar').removeAttribute('inert'); else $('#sidebar').setAttribute('inert', ''); }
    if (save) { S.settings.snb = on; saveSettings(); }
    if (was !== on) {
      C.hideTip();
      // 전환 애니메이션이 없을 때(동작 줄이기 설정 등)를 대비한 예비 재그리기
      clearTimeout(setSnb.t);
      setSnb.t = setTimeout(() => { redraw(); fitBrand(); }, 320);
    }
  }
  /** 모바일 메뉴 열기/닫기 */
  function setNavOpen(open) {
    const app = $('#app');
    if (!window.matchMedia('(max-width: 960px)').matches && open) return;
    app.classList.toggle('nav-open', open);
    $('#btnMenu').setAttribute('aria-expanded', String(open));
    if (open) { $('#sidebar').removeAttribute('inert'); setTimeout(() => { const a = $('#nav .nav-item.on') || $('#nav .nav-item'); if (a) a.focus({ preventScroll: true }); }, 30); }
  }
  function openAlerts(anchor) {
    const old = $('.popover');
    if (old) { old.remove(); return; }
    const notes = allNotes();
    const pop = h('div', { class: 'popover', role: 'dialog', 'aria-label': '데이터 알림' }, h('h4', { text: '데이터 점검' }),
      h('ul', null, notes.length ? notes.map((n) => h('li', { class: n.level }, h('span', { html: n.level === 'warn' ? I.alert : I.info }), h('span', { text: n.text }))) : h('li', { class: 'info' }, h('span', { html: I.check }), h('span', { text: S.ds || S.users || S.iq ? '특이사항이 없습니다.' : '불러온 데이터가 없습니다.' }))));
    document.body.appendChild(pop);
    const r = anchor.getBoundingClientRect();
    pop.style.top = r.bottom + 8 + window.scrollY + 'px';
    pop.style.left = Math.max(8, r.right - pop.offsetWidth) + window.scrollX + 'px';
    setTimeout(() => document.addEventListener('pointerdown', function off(e) { if (!pop.contains(e.target)) { pop.remove(); } else document.addEventListener('pointerdown', off, { once: true }); }, { once: true }), 0);
  }

  /* ================= 시작 ================= */
  async function init() {
    applyTheme();
    bindGlobal();
    applyTheme();
    let repo = null;
    try { repo = await loadRepo(); } catch (e) { repo = null; }
    S.repo = repo;
    const local = D.loadLocal();
    setDataset(local && local.records.length ? local : repo);
    let repoUsers = null;
    try { repoUsers = await loadRepoUsers(); } catch (e) { repoUsers = null; }
    S.repoUsers = repoUsers;
    const lu = UD.loadLocal();
    setUsers(lu && lu.records.length ? lu : repoUsers);
    let repoIq = null;
    try { repoIq = await loadRepoIq(); } catch (e) { repoIq = null; }
    S.repoIq = repoIq;
    const lq = IQ.loadLocal();
    setInquiries(lq && lq.records.length ? lq : repoIq);
    route();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})();
