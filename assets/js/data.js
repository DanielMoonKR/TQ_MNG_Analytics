/* =========================================================
   data.js — 파일 읽기(CSV/XLSX), 컬럼 매핑, 정규화, 저장
   모든 처리는 브라우저 안에서만 이루어지며 외부로 전송되지 않습니다.
   ========================================================= */
(function (global) {
  'use strict';
  const U = global.U;
  const D = {};

  /* ---------- 컬럼 정의 (원본 엑셀 헤더 + 허용 별칭) ---------- */
  D.FIELDS = [
    { key: 'id', label: '예약일련번호', type: 'str', aliases: ['예약일련번호', '예약번호', '예약id', 'reservationid', 'bookingid'], desc: '예약 고유번호 (병합 시 중복 제거 기준)', ex: '9844118' },
    { key: 'bookedAt', label: '예약신청일', type: 'date', required: true, aliases: ['예약신청일', '예약일', '신청일', '예약일자', '예약신청일자', '예약일시'], desc: '예약을 신청한 날짜', ex: '2026-11-24' },
    { key: 'bookedTime', label: '예약신청시간', type: 'time', aliases: ['예약신청시간', '신청시간', '예약시간', '예약신청시각', '신청시각'], desc: "시간대 히트맵에 사용 (15:05:33 · 오후 3:05:33 · 엑셀 시간값)", ex: '15:05:33' },
    { key: 'guest', label: '예약자명', type: 'str', aliases: ['예약자명', '예약자', '고객명'], desc: '화면에서는 기본적으로 마스킹 표시', ex: '홍길동' },
    { key: 'facility', label: '업체명', type: 'str', required: true, aliases: ['업체명', '숙소명', '캠핑장명', '시설명', '업체'], desc: '숙박 업체(캠핑장) 이름', ex: '노을진캠핑장' },
    { key: 'address', label: '업체주소', type: 'str', aliases: ['업체주소', '주소', '소재지'], desc: '첫 단어로 시·도, 둘째 단어로 시·군·구를 추출', ex: '인천 서구 정서진로 500' },
    { key: 'checkIn', label: '입실일', type: 'date', required: true, aliases: ['입실일', '체크인', '체크인일', '입실일자', '이용일'], desc: '입실(체크인) 날짜', ex: '2026-12-03' },
    { key: 'nights', label: '숙박일수', type: 'int', aliases: ['숙박일수', '박수', '숙박일'], desc: '박 수 (비어 있으면 1박)', ex: '1' },
    { key: 'roomId', label: '객실일련번호', type: 'str', aliases: ['객실일련번호', '객실번호', '객실id'], desc: '객실(사이트) 고유번호', ex: '116159' },
    { key: 'roomName', label: '객실명', type: 'str', aliases: ['객실명', '사이트명', '객실'], desc: '객실(사이트) 이름', ex: '데크사이트' },
    { key: 'roomType', label: '객실유형', type: 'str', aliases: ['객실유형', '객실타입', '상품유형', '유형'], desc: '오토캠핑 / 카라반 / 펜션 / 글램핑 등', ex: '오토캠핑' },
    { key: 'rooms', label: '객실수', type: 'int', aliases: ['객실수'], desc: '예약 객실 수 (비어 있으면 1)', ex: '1' },
    { key: 'adults', label: '성인수', type: 'int', aliases: ['성인수', '성인'], desc: '', ex: '2' },
    { key: 'children', label: '소인수', type: 'int', aliases: ['소인수', '소인', '아동수', '어린이수'], desc: '', ex: '0' },
    { key: 'cars', label: '차량댓수', type: 'int', aliases: ['차량댓수', '차량대수', '차량수'], desc: '', ex: '1' },
    { key: 'pets', label: '반려동물수', type: 'int', aliases: ['반려동물수', '반려동물'], desc: "'1@0^0' 같은 값은 앞 숫자만 사용", ex: '0' },
    { key: 'optionsRaw', label: '옵션상품', type: 'str', aliases: ['옵션상품', '옵션'], desc: "'상품명^수량^단가^ID' 형식", ex: '전기사용료^1^3000^3523' },
    { key: 'total', label: '총금액', type: 'int', aliases: ['총금액', '정가', '판매금액', '상품금액'], desc: '할인 전 금액', ex: '28000' },
    { key: 'couponName', label: '쿠폰할인 명', type: 'str', aliases: ['쿠폰할인명', '쿠폰명'], desc: '', ex: '가입 축하 쿠폰' },
    { key: 'couponAmt', label: '쿠폰할인 금액', type: 'int', aliases: ['쿠폰할인금액', '쿠폰금액', '쿠폰할인'], desc: '', ex: '2000' },
    { key: 'reliefName', label: '감면할인 명', type: 'str', aliases: ['감면할인명', '감면명'], desc: '', ex: '인천시민 우대할인' },
    { key: 'reliefAmt', label: '감면할인 금액', type: 'int', aliases: ['감면할인금액', '감면금액', '감면할인'], desc: '', ex: '5000' },
    { key: 'points', label: 'Q포인트', type: 'int', aliases: ['q포인트', '포인트', '포인트사용'], desc: '포인트 사용액', ex: '0' },
    { key: 'paid', label: '실 결제금액', type: 'int', required: true, aliases: ['실결제금액', '결제금액', '실결제'], desc: '할인 후 실제 결제 금액', ex: '23000' },
    { key: 'payMethod', label: '결제수단', type: 'str', aliases: ['결제수단', '결제방법'], desc: '', ex: '카드결제' },
    { key: 'statusRaw', label: '예약상태', type: 'str', required: true, aliases: ['예약상태', '상태'], desc: "'완료·확정'→확정, '취소'→취소, '대기'→대기로 분류", ex: '예약완료' },
    { key: 'cancelReason', label: '취소 사유', type: 'str', aliases: ['취소사유', '취소이유'], desc: '유사 사유는 자동으로 묶어서 집계', ex: '단순 변심' },
  ];
  const normHeader = (h) => String(h == null ? '' : h).replace(/[\s_\-·.()\[\]/]/g, '').toLowerCase();
  const ALIAS = new Map();
  D.FIELDS.forEach((f) => f.aliases.forEach((a) => ALIAS.set(normHeader(a), f.key)));
  D.fieldByKey = Object.fromEntries(D.FIELDS.map((f) => [f.key, f]));

  D.STATUS = {
    confirmed: { label: '확정', cls: 'st-confirmed' },
    pending: { label: '대기', cls: 'st-pending' },
    cancelled: { label: '취소', cls: 'st-cancelled' },
    other: { label: '기타', cls: 'st-other' },
  };

  /* ---------- 값 파서 ---------- */
  const NULLS = new Set(['', 'null', 'none', 'nan', 'undefined', 'n/a', '#n/a', '-']);
  const clean = (v) => {
    if (v == null) return null;
    if (typeof v === 'string') {
      const t = v.trim();
      return NULLS.has(t.toLowerCase()) ? null : t;
    }
    if (typeof v === 'number' && !isFinite(v)) return null;
    return v;
  };
  const toStr = (v) => { v = clean(v); return v == null ? null : String(v).trim(); };
  const toInt = (v) => {
    v = clean(v);
    if (v == null) return null;
    if (typeof v === 'number') return Math.round(v);
    const m = String(v).replace(/[,\s원₩]/g, '').match(/^-?\d+(\.\d+)?/);
    return m ? Math.round(parseFloat(m[0])) : null;
  };
  const serialToKey = (n) => U.dkey(new Date(Math.round((n - 25569) * 864e5)));
  const toDate = (v) => {
    v = clean(v);
    if (v == null) return null;
    if (v instanceof Date && !isNaN(v)) return `${v.getFullYear()}-${U.pad(v.getMonth() + 1)}-${U.pad(v.getDate())}`;
    if (typeof v === 'number') {
      if (v > 19000101 && v < 21001231) { const s = String(Math.round(v)); return U.mkKey(+s.slice(0, 4), +s.slice(4, 6), +s.slice(6, 8)); }
      if (v > 1000 && v < 100000) return serialToKey(v);
      return null;
    }
    const s = String(v).trim();
    let m = s.match(/^(\d{4})\s*[-./년]\s*(\d{1,2})\s*[-./월]\s*(\d{1,2})/);
    if (m) return U.mkKey(+m[1], +m[2], +m[3]);
    m = s.match(/^(\d{4})(\d{2})(\d{2})(?!\d)/);
    if (m) return U.mkKey(+m[1], +m[2], +m[3]);
    m = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})/); // 엑셀 미국식 M/D/YYYY
    if (m) return U.mkKey(+m[3], +m[1], +m[2]);
    m = s.match(/^(\d{2})[-.](\d{1,2})[-.](\d{1,2})$/); // 26-11-24
    if (m) return U.mkKey(2000 + +m[1], +m[2], +m[3]);
    if (/^\d{5}(\.\d+)?$/.test(s)) return serialToKey(parseFloat(s));
    return null;
  };

  /** 시각 → 'HH:MM:SS' (엑셀 시간값, 날짜+시간 일련번호, '오후 3:05:33', '3:05 PM', '15:05') */
  const toTime = (v) => {
    v = clean(v);
    if (v == null) return null;
    let sec = null;
    if (v instanceof Date && !isNaN(v)) sec = v.getHours() * 3600 + v.getMinutes() * 60 + v.getSeconds();
    else if (typeof v === 'number') { const f = v - Math.floor(v); sec = Math.round(f * 86400); }
    else {
      const s = String(v).trim();
      const m = s.match(/(\d{1,2})\s*[:시]\s*(\d{1,2})(?:\s*[:분]\s*(\d{1,2}))?/);
      if (m) {
        let hh = +m[1];
        const pm = /오후|pm|p\.m\./i.test(s), am = /오전|am|a\.m\./i.test(s);
        if (pm && hh < 12) hh += 12;
        if (am && hh === 12) hh = 0;
        if (hh > 23 || +m[2] > 59 || (m[3] && +m[3] > 59)) return null;
        sec = hh * 3600 + +m[2] * 60 + (m[3] ? +m[3] : 0);
      } else if (/^\d*\.\d+$/.test(s)) sec = Math.round(parseFloat(s) % 1 * 86400);
    }
    if (sec == null || !isFinite(sec)) return null;
    sec = Math.min(86399, Math.max(0, sec));
    return `${U.pad(Math.floor(sec / 3600))}:${U.pad(Math.floor((sec % 3600) / 60))}:${U.pad(sec % 60)}`;
  };
  /** 신청일 칸에 시각이 함께 들어 있을 때만 시각을 꺼냄 (자정 0시는 '시각 없음'으로 봄) */
  const timeInDateTime = (v) => {
    v = clean(v);
    if (v == null) return null;
    if (typeof v === 'number') return v % 1 > 1e-7 ? toTime(v) : null;
    if (v instanceof Date) return v.getHours() || v.getMinutes() || v.getSeconds() ? toTime(v) : null;
    return /\d{1,2}:\d{2}/.test(String(v)) ? toTime(v) : null;
  };
  D.toTime = toTime;
  D.toDate = toDate;
  D.clean = clean;

  /* ---------- 파생 규칙 ---------- */
  const SIDO = {
    서울: '서울', 서울특별시: '서울', 서울시: '서울', 부산: '부산', 부산광역시: '부산', 대구: '대구', 대구광역시: '대구',
    인천: '인천', 인천광역시: '인천', 광주: '광주', 광주광역시: '광주', 대전: '대전', 대전광역시: '대전',
    울산: '울산', 울산광역시: '울산', 세종: '세종', 세종특별자치시: '세종', 경기: '경기', 경기도: '경기',
    강원: '강원', 강원도: '강원', 강원특별자치도: '강원', 충북: '충북', 충청북도: '충북', 충남: '충남', 충청남도: '충남',
    전북: '전북', 전라북도: '전북', 전북특별자치도: '전북', 전남: '전남', 전라남도: '전남',
    경북: '경북', 경상북도: '경북', 경남: '경남', 경상남도: '경남', 제주: '제주', 제주도: '제주', 제주특별자치도: '제주',
  };
  function regionOf(addr) {
    if (!addr) return { region: '미상', district: null };
    const parts = String(addr).trim().split(/\s+/);
    const region = SIDO[parts[0]] || parts[0] || '미상';
    let district = null;
    if (parts[1] && /(시|군|구)$/.test(parts[1])) district = region + ' ' + parts[1];
    return { region, district };
  }

  function statusOf(s) {
    if (!s) return 'other';
    if (/취소|환불|cancel/i.test(s)) return 'cancelled';
    if (/대기|미결제|미입금|pending/i.test(s)) return 'pending';
    if (/완료|확정|결제|이용|confirm/i.test(s)) return 'confirmed';
    return 'other';
  }

  const CANCEL_RULES = [
    [/미입금|자동\s*취소|입금\s*기한/, '미입금 자동취소'],
    [/일정|날짜|스케[줄쥴]/, '일정 변경'],
    [/사이트|싸이트|객실\s*변경|캠핑장\s*변경|자리/, '사이트·캠핑장 변경'],
    [/날씨|기상|우천|태풍|한파|폭설/, '날씨'],
    [/개인\s*사정|사정|건강|병원|가족/, '개인 사정'],
    [/변심|그냥/, '단순 변심'],
    [/결제\s*수단|카드\s*변경/, '결제수단 변경'],
    [/할인|쿠폰|가격|요금/, '할인·요금 문제'],
    [/타\s*플랫폼|다른\s*곳|타사/, '타 플랫폼 이용'],
    [/테스트|테스터|베타|버그|오류|에러/, '테스트·시스템 오류'],
    [/잘못|실수|중복/, '예약 실수·중복'],
  ];
  D.cancelGroup = (reason, status) => {
    if (!reason) return status === 'cancelled' ? '사유 미기재' : null;
    for (const [re, g] of CANCEL_RULES) if (re.test(reason)) return g;
    return '기타';
  };

  function parseOptions(raw) {
    if (!raw) return [];
    const s = String(raw);
    const out = [];
    const re = /([^^]+?)\^(\d+)\^(-?\d+)(?:\^(\w+))?/g;
    let m;
    while ((m = re.exec(s))) {
      const name = normOptName(m[1]);
      if (name) out.push({ name, qty: +m[2], price: +m[3] });
    }
    if (!out.length) {
      s.split(/\s*[|\n;]\s*/).filter(Boolean).forEach((p) => out.push({ name: normOptName(p), qty: 1, price: 0 }));
    }
    return out;
  }
  function normOptName(n) {
    return String(n)
      .replace(/^[\s,|;]+/, '')
      .replace(/\s*-\s*\d+\s*박\s*\(.*$/, '')
      .replace(/\s+\d{1,3}(,\d{3})*\s*원\s*$/, '')
      .trim();
  }

  /** 정규화된 레코드에 파생 필드를 붙임 (저장 시엔 파생 필드 제외) */
  D.derive = function (r) {
    r.status = statusOf(r.statusRaw);
    const rg = regionOf(r.address);
    r.region = rg.region;
    r.district = rg.district;
    r.facility = r.facility || '(업체 미상)';
    r.roomType = r.roomType || '미분류';
    r.payMethod = r.payMethod || '미상';
    const nights = r.nights && r.nights > 0 ? r.nights : 1;
    r.n = nights;
    r.roomNights = (r.rooms && r.rooms > 0 ? r.rooms : 1) * nights;
    r.guests = (r.adults || 0) + (r.children || 0);
    r.checkOut = r.checkIn ? U.addDays(r.checkIn, nights) : null;
    r.lead = r.bookedAt && r.checkIn ? U.diffDays(r.bookedAt, r.checkIn) : null;
    r.wd = r.checkIn ? U.weekday(r.checkIn) : null;
    r.hour = r.bookedTime ? +r.bookedTime.slice(0, 2) : null;
    r.options = parseOptions(r.optionsRaw);
    r.discount = (r.couponAmt || 0) + (r.reliefAmt || 0) + (r.points || 0);
    if (r.paid == null && r.total != null) r.paid = r.total - r.discount;
    if (r.total == null && r.paid != null) r.total = r.paid + r.discount;
    r.paid = r.paid || 0;
    r.total = r.total || 0;
    r.cancelGroup = r.status === 'cancelled' || r.cancelReason ? D.cancelGroup(r.cancelReason, r.status) : null;
    r.guestKey = r.guest ? String(r.guest).replace(/\s+/g, '') : null;
    return r;
  };
  D.STORED_KEYS = D.FIELDS.map((f) => f.key).concat(['_key']);
  D.strip = (r) => { const o = {}; D.STORED_KEYS.forEach((k) => { if (r[k] != null) o[k] = r[k]; }); return o; };

  /* ---------- 2차원 배열 → 레코드 ---------- */
  D.fromMatrix = function (matrix, fileName) {
    const report = { fileName, rows: 0, skipped: 0, mapped: [], missing: [], missingRequired: [], unknown: [], warnings: [] };
    let hIdx = -1, map = null, best = 0;
    for (let i = 0; i < Math.min(matrix.length, 30); i++) {
      const row = matrix[i] || [];
      const m = {};
      let hits = 0;
      row.forEach((cell, ci) => {
        const key = ALIAS.get(normHeader(cell));
        if (key && m[key] == null) { m[key] = ci; hits++; }
      });
      if (hits > best) { best = hits; hIdx = i; map = m; }
      if (hits >= 6) break;
    }
    if (!map || best < 3) {
      report.error = '헤더 행을 찾지 못했습니다. 첫 줄(또는 상단 30줄 이내)에 "예약신청일, 업체명, 입실일, 예약상태, 실 결제금액" 같은 컬럼명이 있어야 합니다.';
      return { records: [], report };
    }
    const header = matrix[hIdx];
    D.FIELDS.forEach((f) => {
      if (map[f.key] != null) report.mapped.push({ field: f.label, column: String(header[map[f.key]]) });
      else { report.missing.push(f.label); if (f.required) report.missingRequired.push(f.label); }
    });
    const known = new Set(Object.values(map));
    header.forEach((c, ci) => { if (!known.has(ci) && clean(c) != null) report.unknown.push(String(c)); });

    const records = [];
    let badDates = 0;
    for (let i = hIdx + 1; i < matrix.length; i++) {
      const row = matrix[i];
      if (!row || row.every((c) => clean(c) == null)) continue;
      const r = {};
      for (const f of D.FIELDS) {
        const ci = map[f.key];
        if (ci == null) continue;
        const raw = row[ci];
        r[f.key] = f.type === 'int' ? toInt(raw) : f.type === 'date' ? toDate(raw) : f.type === 'time' ? toTime(raw) : toStr(raw);
      }
      if (map.bookedTime == null && map.bookedAt != null) r.bookedTime = timeInDateTime(row[map.bookedAt]);
      if (!r.bookedAt && !r.checkIn) { report.skipped++; if (row.some((c) => clean(c) != null)) badDates++; continue; }
      if (!r.bookedAt) r.bookedAt = r.checkIn;
      if (!r.checkIn) r.checkIn = r.bookedAt;
      r._key = r.id ? 'id:' + r.id : 'row:' + [r.bookedAt, r.guest, r.facility, r.checkIn, r.roomName, r.paid, r.statusRaw].join('|');
      records.push(r);
    }
    if (badDates) report.warnings.push(`날짜를 읽을 수 없는 ${badDates}개 행을 제외했습니다.`);
    if (map.bookedTime == null && records.some((r) => r.bookedTime)) {
      report.missing = report.missing.filter((m) => m !== '예약신청시간');
      report.warnings.push('예약신청일 칸에 들어 있는 시각을 예약신청시간으로 사용했습니다.');
    } else if (map.bookedTime != null) {
      const bad = records.filter((r) => !r.bookedTime).length;
      if (bad) report.warnings.push(`예약신청시간을 읽지 못한 ${bad}건은 시간대 분석에서 빠집니다.`);
    }
    report.rows = records.length;
    return { records, report };
  };

  /* ---------- CSV ---------- */
  D.decode = function (buf) {
    const bytes = new Uint8Array(buf);
    try {
      return new TextDecoder('utf-8', { fatal: true }).decode(bytes).replace(/^﻿/, '');
    } catch (e) {
      // 엑셀 "CSV(쉼표로 분리)" 저장본은 보통 CP949(EUC-KR)
      return new TextDecoder('euc-kr').decode(bytes);
    }
  };
  D.parseCSV = function (text) {
    const first = text.slice(0, 2000).split(/\r?\n/)[0] || '';
    const counts = { ',': (first.match(/,/g) || []).length, '\t': (first.match(/\t/g) || []).length, ';': (first.match(/;/g) || []).length };
    const delim = Object.keys(counts).sort((a, b) => counts[b] - counts[a])[0] || ',';
    const rows = [];
    let row = [], cell = '', q = false;
    for (let i = 0; i < text.length; i++) {
      const c = text[i];
      if (q) {
        if (c === '"') { if (text[i + 1] === '"') { cell += '"'; i++; } else q = false; }
        else cell += c;
      } else if (c === '"' && cell === '') q = true;
      else if (c === delim) { row.push(cell); cell = ''; }
      else if (c === '\n' || c === '\r') {
        if (c === '\r' && text[i + 1] === '\n') i++;
        row.push(cell); rows.push(row); row = []; cell = '';
      } else cell += c;
    }
    if (cell !== '' || row.length) { row.push(cell); rows.push(row); }
    return rows;
  };

  /* ---------- XLSX (SheetJS는 필요할 때만 불러옴) ---------- */
  const SHEETJS_CDN = 'https://cdn.sheetjs.com/xlsx-0.20.3/package/dist/xlsx.full.min.js';
  const SHEETJS_LOCAL = 'assets/vendor/xlsx.full.min.js';
  function loadScript(src, timeout) {
    return new Promise((resolve, reject) => {
      const s = document.createElement('script');
      const t = setTimeout(() => { s.remove(); reject(new Error('timeout')); }, timeout);
      s.src = src;
      s.onload = () => { clearTimeout(t); resolve(); };
      s.onerror = () => { clearTimeout(t); s.remove(); reject(new Error('load error')); };
      document.head.appendChild(s);
    });
  }
  let sheetjsPromise = null;
  D.loadSheetJS = function () {
    if (global.XLSX) return Promise.resolve(global.XLSX);
    if (!sheetjsPromise) {
      const first = global.STAY_SHEETJS || SHEETJS_CDN; // 미리보기는 허용된 CDN 주소를 지정
      sheetjsPromise = loadScript(first, 8000)
        .catch(() => loadScript(SHEETJS_LOCAL, 15000))
        .then(() => { if (!global.XLSX) throw new Error('SheetJS 로드 실패'); return global.XLSX; })
        .catch((e) => { sheetjsPromise = null; throw e; });
    }
    return sheetjsPromise;
  };

  /** 예약 헤더 점수(상단 30행 중 가장 많이 맞은 컬럼 수) */
  D.headerHits = function (matrix) {
    let best = 0;
    for (let i = 0; i < Math.min(matrix.length, 30); i++) {
      const seen = new Set();
      (matrix[i] || []).forEach((cell) => { const k = ALIAS.get(normHeader(cell)); if (k) seen.add(k); });
      if (seen.size > best) best = seen.size;
    }
    return best;
  };
  /** File → [{name, matrix}] (시트별) */
  D.readMatrices = async function (file) {
    const name = file.name || 'upload';
    const ext = (name.split('.').pop() || '').toLowerCase();
    const buf = await file.arrayBuffer();
    if (['xlsx', 'xls', 'xlsm', 'xlsb', 'ods'].includes(ext)) {
      const XLSX = await D.loadSheetJS();
      const wb = XLSX.read(buf, { type: 'array', cellDates: false });
      return wb.SheetNames.map((sn) => ({ name: name + (wb.SheetNames.length > 1 ? ` [${sn}]` : ''), matrix: XLSX.utils.sheet_to_json(wb.Sheets[sn], { header: 1, raw: true, defval: null, blankrows: false }) }));
    }
    if (['csv', 'tsv', 'txt'].includes(ext) || !ext) return [{ name, matrix: D.parseCSV(D.decode(buf)) }];
    throw new Error(`지원하지 않는 형식입니다(.${ext}). CSV 또는 XLSX 파일을 올려 주세요.`);
  };
  /** 예약 파일인지 모집단 파일인지 헤더로 판별해서 읽기. hint: 'users' | 'reservations' */
  D.parseAny = async function (file, hint) {
    const mats = await D.readMatrices(file);
    let best = null;
    for (const m of mats) {
      const r = D.headerHits(m.matrix);
      const u = global.UD ? global.UD.map(m.matrix).hits : 0;
      const q = global.IQ ? global.IQ.map(m.matrix).hits : 0;   // 1:1 문의 (문의날짜·문의내용이 있어야 3 이상)
      let kind = u >= 3 && (u > r || (hint === 'users' && r < 5)) ? 'users' : 'reservations';
      if (q >= 3 && q >= u && (q > r || (hint === 'inquiries' && r < 5))) kind = 'inquiries';
      const res = kind === 'users' ? global.UD.fromMatrix(m.matrix, m.name) : kind === 'inquiries' ? global.IQ.fromMatrix(m.matrix, m.name) : D.fromMatrix(m.matrix, m.name);
      if (kind === 'reservations') res.report.type = 'reservations';
      res.kind = kind;
      if (!best || res.records.length > best.records.length) best = res;
    }
    return best || { kind: 'reservations', records: [], report: { fileName: file.name, error: '시트가 비어 있습니다.' } };
  };

  /** File → {records, report} (예약 전용) */
  D.parseFile = async function (file) {
    const name = file.name || 'upload';
    const ext = (name.split('.').pop() || '').toLowerCase();
    const buf = await file.arrayBuffer();
    if (['xlsx', 'xls', 'xlsm', 'xlsb', 'ods'].includes(ext)) {
      const XLSX = await D.loadSheetJS();
      const wb = XLSX.read(buf, { type: 'array', cellDates: false });
      let best = null;
      for (const sn of wb.SheetNames) {
        const matrix = XLSX.utils.sheet_to_json(wb.Sheets[sn], { header: 1, raw: true, defval: null, blankrows: false });
        const res = D.fromMatrix(matrix, name + (wb.SheetNames.length > 1 ? ` [${sn}]` : ''));
        if (!best || res.records.length > best.records.length) best = res;
      }
      return best || { records: [], report: { fileName: name, error: '시트가 비어 있습니다.' } };
    }
    if (['csv', 'tsv', 'txt'].includes(ext) || !ext) {
      return D.fromMatrix(D.parseCSV(D.decode(buf)), name);
    }
    return { records: [], report: { fileName: name, error: `지원하지 않는 형식입니다(.${ext}). CSV 또는 XLSX 파일을 올려 주세요.` } };
  };

  D.parseCSVText = (text, name) => D.fromMatrix(D.parseCSV(text), name);

  /* ---------- 데이터셋 저장 / 병합 ---------- */
  const DS_KEY = 'stayDash.dataset.v1';
  D.saveLocal = function (ds) {
    return U.store.set(DS_KEY, { meta: ds.meta, records: ds.records.map(D.strip) });
  };
  D.loadLocal = function () {
    const raw = U.store.get(DS_KEY, null);
    if (!raw || !Array.isArray(raw.records)) return null;
    return { meta: raw.meta || {}, records: raw.records.map((r) => D.derive(Object.assign({}, r))) };
  };
  D.clearLocal = () => U.store.del(DS_KEY);

  /** 예약일련번호(_key) 기준 병합: 나중에 올린 파일 값이 우선 */
  D.merge = function (base, incoming) {
    const m = new Map();
    base.forEach((r) => m.set(r._key, r));
    let added = 0, updated = 0;
    incoming.forEach((r) => { if (m.has(r._key)) updated++; else added++; m.set(r._key, r); });
    return { records: Array.from(m.values()), added, updated };
  };

  /** 원본 컬럼 형식으로 CSV 내보내기 */
  D.exportCSV = function (records, maskNames) {
    const headers = D.FIELDS.map((f) => f.label);
    const rows = records.map((r) => D.FIELDS.map((f) => {
      const v = r[f.key];
      if (f.key === 'guest' && maskNames) return U.mask(v);
      return v == null ? '' : v;
    }));
    return U.toCSV(headers, rows);
  };

  /** 이상치 표시: 테스트 업체·객실, 사분위 범위를 크게 벗어난 실 결제금액 */
  D.flagAnomalies = function (records) {
    const paids = records.map((r) => r.paid).filter((v) => v > 0).sort((a, b) => a - b);
    let thr = Infinity;
    if (paids.length >= 20) {
      const q = (p) => paids[Math.min(paids.length - 1, Math.floor(p * (paids.length - 1)))];
      const q1 = q(0.25), q3 = q(0.75), med = q(0.5);
      thr = Math.max(q3 + 3 * (q3 - q1), med * 5);
    }
    records.forEach((r) => {
      r.anomaly = /test|테스트/i.test(`${r.facility} ${r.roomName || ''}`) ? 'test' : r.paid > thr ? 'amount' : null;
    });
    return thr;
  };

  /** 데이터 품질 점검 */
  D.quality = function (records) {
    const notes = [];
    if (!records.length) return notes;
    const cnt = (f) => records.filter(f).length;
    const other = cnt((r) => r.status === 'other');
    if (other) notes.push({ level: 'warn', text: `예약상태를 분류하지 못한 ${other}건이 '기타'로 집계됩니다.` });
    const mismatch = cnt((r) => r.total && r.paid != null && r.total - r.discount !== r.paid);
    if (mismatch) notes.push({ level: 'info', text: `총금액 − 할인 합계 ≠ 실 결제금액인 예약 ${mismatch}건 (옵션·추가요금 등으로 추정).` });
    const noReason = cnt((r) => r.status === 'cancelled' && !r.cancelReason);
    if (noReason) notes.push({ level: 'info', text: `취소 사유가 비어 있는 취소 예약 ${noReason}건.` });
    const neg = cnt((r) => r.lead != null && r.lead < 0);
    if (neg) notes.push({ level: 'warn', text: `입실일이 예약신청일보다 앞선 예약 ${neg}건 (날짜 확인 필요).` });
    const noAddr = cnt((r) => r.region === '미상');
    if (noAddr) notes.push({ level: 'info', text: `주소가 없어 지역을 알 수 없는 예약 ${noAddr}건.` });
    const test = records.filter((r) => r.anomaly === 'test');
    if (test.length) notes.push({ level: 'warn', text: `업체·객실명에 'test'가 들어간 예약 ${test.length}건 (${Array.from(new Set(test.map((r) => r.facility))).slice(0, 2).join(', ')}). 테스트 데이터로 보입니다.` });
    const big = records.filter((r) => r.anomaly === 'amount');
    if (big.length) notes.push({ level: 'warn', text: `실 결제금액이 비정상적으로 큰 예약 ${big.length}건 (최대 ${U.won(Math.max(...big.map((r) => r.paid)))}). 필터의 '이상치 제외'로 뺄 수 있습니다.` });
    const noTime = cnt((r) => r.hour == null);
    if (noTime === records.length) notes.push({ level: 'info', text: "'예약신청시간' 열이 없어 시간대 히트맵이 비어 있습니다." });
    else if (noTime) notes.push({ level: 'info', text: `예약신청시간이 없는 예약 ${noTime}건은 시간대 분석에서 빠집니다.` });
    const masked = cnt((r) => r.guest && String(r.guest).includes('*'));
    if (masked) notes.push({ level: 'info', text: `예약자명이 마스킹된 데이터입니다. 재예약 고객 분석은 마스킹된 이름 기준 추정치입니다.` });
    return notes;
  };

  global.D = D;
})(window);
