/* =========================================================
   users.js — 유저 모집단 데이터 (예약 데이터와 별도 관리)
   - 이름·휴대폰·이메일은 중복·형식 점검에만 쓰고 즉시 버립니다.
     화면 표시, 브라우저 저장, CSV 내보내기 어디에도 남지 않습니다.
   - 저장 키도 예약 데이터와 따로 씁니다.
   ========================================================= */
(function (global) {
  'use strict';
  const U = global.U;
  const UD = {};
  const nh = (h) => String(h == null ? '' : h).replace(/[^0-9a-zA-Z가-힣]/g, '').toLowerCase();
  const clean = (v) => {
    if (v == null) return null;
    const t = String(v).trim();
    return t === '' || /^(null|none|nan|-|n\/a)$/i.test(t) ? null : t;
  };

  /* 헤더 인식 규칙: 위에서부터 먼저 맞는 항목에 배정 (구체적인 것 먼저) */
  UD.FIELDS = [
    { key: 'emailDomain', label: '이메일 도메인', re: /이메일도메인|메일도메인|^domain$/, desc: '비식별 파일용 (이메일 대신)' },
    { key: 'phoneOk', label: '연락처 형식', re: /연락처형식|phoneok/, desc: '비식별 파일용 (정상/이상)' },
    { key: 'dup', label: '중복 의심', re: /중복/, desc: '비식별 파일용 (Y)' },
    { key: 'name', label: '이름', pii: true, re: /^(이름|성명|성함|name)$/, desc: '읽은 뒤 바로 폐기' },
    { key: 'phone', label: '휴대폰 번호', pii: true, re: /휴대폰|핸드폰|연락처|전화|phone|mobile/, desc: '중복·형식 점검 후 폐기' },
    { key: 'email', label: '이메일 주소', pii: true, re: /이메일|email|메일/, desc: '도메인만 남기고 폐기' },
    { key: 'model', label: '세부모델', re: /세부모델|상세모델|^model$/, desc: 'Galaxy S25 시리즈 등' },
    { key: 'device', label: '기기 모델', re: /기기|단말|디바이스|device|^os$/, desc: 'Android / iPhone / 기타' },
    { key: 'freq', label: '캠핑 빈도', re: /빈도/, desc: '월 1회 이상 · 분기 1~2회 · 연 1~2회 · 입문 전' },
    { key: 'channel', label: '처음 알게 된 경로', re: /경로|유입|알게/, desc: '기타 직접 입력은 유형으로 묶음' },
    { key: 'resv', label: '최근 6개월 예약 횟수', re: /예약횟수|예약수|예약경험/, desc: '없음 · 1회 · 2~3회 · 4~5회 · 6회 이상' },
    { key: 'member', label: '회원 가입 여부', re: /회원/, desc: '가입했어요 / 아직 가입하지 않았어요' },
    { key: 'agreePI', label: '개인정보 수집·이용 동의', re: /개인정보/, desc: 'Y / N' },
    { key: 'agreeTOS', label: '베타 서비스 이용약관', re: /약관/, desc: '동의합니다 / 미동의' },
  ];

  /* 순서가 있는 응답 */
  UD.FREQ = ['월 1회 이상', '분기 1~2회', '연 1~2회', '입문 전'];
  UD.RESV = ['없음', '1회', '2~3회', '4~5회', '6회 이상'];
  const freqIdx = (s) => (!s ? null : /입문|아직|없/.test(s) ? 3 : /월/.test(s) ? 0 : /분기/.test(s) ? 1 : /연|년/.test(s) ? 2 : null);
  const resvIdx = (s) => (!s ? null : /없|0회|^0$/.test(s) ? 0 : /6|이상/.test(s) ? 4 : /4|5/.test(s) ? 3 : /2|3/.test(s) ? 2 : /1/.test(s) ? 1 : null);
  const osOf = (s) => (!s ? '기타' : /android|안드로이드|galaxy|갤럭시/i.test(s) ? 'Android' : /iphone|아이폰|ios/i.test(s) ? 'iPhone' : '기타');
  const yes = (s, neg) => (s == null ? null : neg.test(s) ? false : true);
  UD.CHANNELS = ['검색', '캠핑 커뮤니티·카페', '지인 추천·초대', '앱스토어', 'SNS', '광고', '캠핑장 예약 연계', '복지·제휴 연계', '기타'];
  UD.channelGroup = (s) => {
    if (!s) return '미응답';
    if (/검색|네이버|구글|google|naver/i.test(s)) return '검색';
    if (/커뮤니티|카페/.test(s)) return '캠핑 커뮤니티·카페';
    if (/지인|추천|초대/.test(s)) return '지인 추천·초대';
    if (/앱\s*스토어|플레이\s*스토어|스토어/.test(s)) return '앱스토어';
    if (/sns|인스타|유튜브|youtube|instagram|틱톡|블로그/i.test(s)) return 'SNS';
    if (/광고/.test(s)) return '광고';
    if (/복지|군|국방|공제|공무원/.test(s)) return '복지·제휴 연계';
    if (/캠핑장|캠장|노을진|산장|야영장|공공|지자체|사이트|예약.*(변경|바뀌|연결|가능|받|위해|과정)/.test(s)) return '캠핑장 예약 연계';
    return '기타';
  };

  /* 이메일 도메인 오타 의심 (자주 쓰는 도메인과 한 글자 차이) */
  const COMMON = ['naver.com', 'gmail.com', 'hanmail.net', 'daum.net', 'nate.com', 'kakao.com', 'hotmail.com', 'icloud.com'];
  function lev1(a, b) {
    if (a === b) return false;
    if (Math.abs(a.length - b.length) > 1) return false;
    let i = 0, j = 0, diff = 0;
    while (i < a.length && j < b.length) {
      if (a[i] === b[j]) { i++; j++; continue; }
      if (++diff > 1) return false;
      if (a.length > b.length) i++; else if (b.length > a.length) j++; else { i++; j++; }
    }
    return diff + (a.length - i) + (b.length - j) <= 1;
  }
  UD.domainTypo = (d) => (d && !COMMON.includes(d) ? COMMON.find((c) => lev1(d, c)) || null : null);
  /* 회사·기관 도메인은 개인을 특정할 수 있어 묶어서 보관 (공용 메일과 그 오타만 그대로) */
  const WEBMAIL = COMMON.concat(['google.com', 'me.com', 'msn.com', 'outlook.com', 'live.com', 'yahoo.com', 'yahoo.co.kr', 'korea.com', 'empas.com', 'paran.com', 'dreamwiz.com', 'hanmir.com', 'chol.com', 'lycos.co.kr', 'naver.net']);
  UD.OTHER_DOMAIN = '기타(회사·기관 등)';
  UD.generalizeDomain = (d) => (!d ? null : d === UD.OTHER_DOMAIN || WEBMAIL.includes(d) || UD.domainTypo(d) ? d : UD.OTHER_DOMAIN);

  /** 2차원 배열에서 모집단 헤더 점수(맞은 항목 수)와 매핑 */
  UD.map = function (matrix) {
    let best = { hits: 0, idx: -1, map: null };
    for (let i = 0; i < Math.min(matrix.length, 15); i++) {
      const row = matrix[i] || [];
      const m = {};
      let hits = 0;
      row.forEach((cell, ci) => {
        const n = nh(cell);
        if (!n) return;
        const f = UD.FIELDS.find((x) => m[x.key] == null && x.re.test(n));
        if (f) { m[f.key] = ci; hits++; }
      });
      // 예약 파일 특유의 컬럼이 있으면 모집단으로 보지 않음
      const resvLike = row.some((c) => /입실일|업체명|실결제금액|예약상태/.test(nh(c)));
      if (resvLike) hits = 0;
      const core = ['freq', 'channel', 'resv', 'device', 'member'].filter((k) => m[k] != null).length;
      if (core < 2) hits = Math.min(hits, 2);
      if (hits > best.hits) best = { hits, idx: i, map: m };
    }
    return best;
  };

  /** 행 → 비식별 레코드 */
  UD.fromMatrix = function (matrix, fileName) {
    const report = { type: 'users', fileName, rows: 0, mapped: [], missing: [], warnings: [], pii: [] };
    const { idx, map, hits } = UD.map(matrix);
    if (!map || hits < 3) { report.error = '모집단 헤더(캠핑 빈도, 유입 경로, 예약 횟수 등)를 찾지 못했습니다.'; return { records: [], report }; }
    const header = matrix[idx];
    UD.FIELDS.forEach((f) => {
      if (map[f.key] != null) { report.mapped.push({ field: f.label, column: String(header[map[f.key]]) }); if (f.pii) report.pii.push(f.label); }
      else if (!['emailDomain', 'phoneOk', 'dup', 'name', 'phone', 'email'].includes(f.key)) report.missing.push(f.label);
    });
    const seenPhone = new Set(), seenEmail = new Set();
    const records = [];
    for (let i = idx + 1; i < matrix.length; i++) {
      const row = matrix[i];
      if (!row || row.every((c) => clean(c) == null)) continue;
      const g = (k) => (map[k] == null ? null : clean(row[map[k]]));
      const r = {};
      r.device = g('device');
      r.model = g('model');
      r.freq = g('freq');
      r.channel = g('channel');
      r.resv = g('resv');
      const mem = g('member');
      r.member = mem == null ? null : yes(mem, /않|아니|미가입|비회원|^n$|^no$/i);
      const pi = g('agreePI'), tos = g('agreeTOS');
      r.agreePI = pi == null ? null : yes(pi, /비동의|미동의|거부|않|^n$|^no$/i);
      r.agreeTOS = tos == null ? null : yes(tos, /비동의|미동의|거부|않|^n$|^no$/i);
      // ---- 개인정보: 점검에만 쓰고 레코드에 넣지 않음 ----
      const phone = g('phone'), email = g('email');
      if (phone != null) {
        const d = phone.replace(/\D/g, '');
        r.phoneOk = /^010\d{8}$/.test(d) || /^01[16-9]\d{7,8}$/.test(d); // 010은 11자리, 011·016~019는 10~11자리
      } else if (g('phoneOk') != null) r.phoneOk = !/이상|오류|false|^n$/i.test(g('phoneOk'));
      if (email != null) {
        const at = email.lastIndexOf('@');
        r.emailDomain = UD.generalizeDomain(at > 0 ? email.slice(at + 1).trim().toLowerCase() : null);
      } else r.emailDomain = g('emailDomain') ? UD.generalizeDomain(g('emailDomain').toLowerCase()) : null;
      let dup = g('dup') != null ? /^(y|yes|true|중복|1)$/i.test(g('dup')) : false;
      if (phone != null) { const d = phone.replace(/\D/g, ''); if (d && seenPhone.has(d)) dup = true; if (d) seenPhone.add(d); }
      if (email != null) { const e = email.trim().toLowerCase(); if (e && seenEmail.has(e)) dup = true; if (e) seenEmail.add(e); }
      r.dup = dup;
      records.push(r);
    }
    report.rows = records.length;
    if (report.pii.length) report.warnings.push(`개인정보(${report.pii.join(', ')})는 점검에만 쓰고 저장하지 않았습니다.`);
    return { records, report };
  };

  /** 파생 필드 */
  UD.derive = function (r) {
    r.os = osOf(r.device || r.model);
    r.modelLabel = r.model || r.device || '미상';
    r.fi = freqIdx(r.freq);
    r.freqLabel = r.fi == null ? (r.freq || '미응답') : UD.FREQ[r.fi];
    r.ri = resvIdx(r.resv);
    r.resvLabel = r.ri == null ? (r.resv || '미응답') : UD.RESV[r.ri];
    r.channelGroup = UD.channelGroup(r.channel);
    r.typo = UD.domainTypo(r.emailDomain);
    return r;
  };
  UD.STORED = ['device', 'model', 'freq', 'channel', 'resv', 'member', 'agreePI', 'agreeTOS', 'emailDomain', 'phoneOk', 'dup'];
  UD.strip = (r) => { const o = {}; UD.STORED.forEach((k) => { if (r[k] != null) o[k] = r[k]; }); return o; };

  const KEY = 'stayDash.users.v1';
  UD.saveLocal = (ds) => U.store.set(KEY, { meta: ds.meta, records: ds.records.map(UD.strip) });
  UD.loadLocal = () => {
    const raw = U.store.get(KEY, null);
    if (!raw || !Array.isArray(raw.records)) return null;
    return { meta: raw.meta || {}, records: raw.records.map((r) => UD.derive(Object.assign({}, r))) };
  };
  UD.clearLocal = () => U.store.del(KEY);

  /** 비식별 CSV (이름·연락처·이메일 없음) */
  UD.EXPORT = [
    ['기기 모델', (r) => r.device], ['세부모델', (r) => r.model], ['캠핑 빈도', (r) => r.freq], ['처음 알게 된 경로', (r) => r.channel],
    ['최근 6개월 예약 횟수', (r) => r.resv], ['회원 가입 여부', (r) => (r.member == null ? '' : r.member ? '가입' : '미가입')],
    ['개인정보 수집·이용 동의', (r) => (r.agreePI == null ? '' : r.agreePI ? 'Y' : 'N')], ['베타 서비스 이용약관', (r) => (r.agreeTOS == null ? '' : r.agreeTOS ? 'Y' : 'N')],
    ['이메일 도메인', (r) => r.emailDomain], ['연락처 형식', (r) => (r.phoneOk == null ? '' : r.phoneOk ? '정상' : '이상')], ['중복 의심', (r) => (r.dup ? 'Y' : '')],
  ];
  UD.exportCSV = (records) => U.toCSV(UD.EXPORT.map((e) => e[0]), records.map((r) => UD.EXPORT.map((e) => e[1](r) ?? '')));

  UD.quality = function (records) {
    const notes = [];
    if (!records.length) return notes;
    const dup = records.filter((r) => r.dup).length;
    if (dup) notes.push({ level: 'warn', text: `[모집단] 휴대폰·이메일이 겹치는 중복 의심 ${dup}건 (필터에서 제외 가능).` });
    const bad = records.filter((r) => r.phoneOk === false).length;
    if (bad) notes.push({ level: 'info', text: `[모집단] 휴대폰 번호 형식이 맞지 않는 응답 ${bad}건 — 안내 문자 발송 전 확인 필요.` });
    const typo = records.filter((r) => r.typo);
    if (typo.length) notes.push({ level: 'info', text: `[모집단] 이메일 도메인 오타 의심 ${typo.length}건 (${Array.from(new Set(typo.map((r) => `${r.emailDomain}→${r.typo}`))).join(', ')}).` });
    const noAgree = records.filter((r) => r.agreePI === false || r.agreeTOS === false).length;
    if (noAgree) notes.push({ level: 'warn', text: `[모집단] 개인정보 또는 약관에 동의하지 않은 응답 ${noAgree}건 — 베타 안내 대상에서 제외하세요.` });
    return notes;
  };

  global.UD = UD;
})(window);
