/* =========================================================
   inquiries.js — 1:1 문의 데이터 (예약·모집단과 별도 관리, 누적 병합)
   - 유형 분류: 키워드 규칙(가중치)으로 주제 배정
   - 비슷한 문의: 낱말 안의 글자 2-gram + 낱말 TF-IDF 코사인 유사도
   - 이슈 묶음: 같은 유형 안에서 유사도가 기준 이상이면 한 이슈로 묶음
   - 우선순위: 심각도·제보자 수·건수·최근성으로 점수, P1~P3 등급
   - 연락처·이메일은 읽을 때 가립니다
   ========================================================= */
(function (global) {
  'use strict';
  const U = global.U, D = global.D;
  const IQ = {};
  const nh = (h) => String(h == null ? '' : h).replace(/[^0-9a-zA-Z가-힣]/g, '').toLowerCase();

  /* ---------- 컬럼 ---------- */
  IQ.FIELDS = [
    { key: 'id', label: '문의번호', re: /^(문의번호|글번호|문의id|번호|id|seq)$/, desc: '있으면 병합 시 중복 제거 기준' },
    { key: 'uid', label: '문의한 회원 일련번호', re: /회원.*(일련번호|번호|id)|작성자|회원번호|memberid|userid/, desc: '제보자 수 집계 (화면엔 가려서 표시)' },
    { key: 'date', label: '문의날짜', re: /문의(날짜|일자|일)$|작성일|등록일|접수일|^날짜$|^일자$/, required: true, desc: '2026-11-25 · 엑셀 날짜' },
    { key: 'time', label: '문의시간', re: /문의시간|작성시간|등록시간|접수시간|^시간$|^시각$/, desc: '14:19:08 · 오후 2:19:08' },
    { key: 'cat', label: '문의구분', re: /문의구분|문의유형|구분|분류|카테고리|유형/, desc: '치명버그 · 중요버그 · 일반버그 · 개선의견 · 일반문의' },
    { key: 'title', label: '제목', re: /^제목$|^title$/, desc: '있으면 내용 앞에 붙여 분석' },
    { key: 'text', label: '문의내용', re: /문의내용|^내용$|본문|문의글|content/, required: true, desc: '분석 대상 본문' },
    { key: 'status', label: '처리상태', re: /처리상태|답변상태|진행상태|^상태$/, desc: '선택: 접수 · 처리중 · 완료' },
  ];

  /* ---------- 문의구분(심각도) ---------- */
  IQ.CATS = [
    { key: '치명버그', w: 5, bug: true, color: '--sv-crit', cls: 'sv-critical' },
    { key: '중요버그', w: 3, bug: true, color: '--sv-major', cls: 'sv-major' },
    { key: '일반버그', w: 2, bug: true, color: '--sv-minor', cls: 'sv-minor' },
    { key: '개선의견', w: 1, bug: false, color: '--sv-idea', cls: 'sv-idea' },
    { key: '일반문의', w: 1, bug: false, color: '--sv-qna', cls: 'sv-qna' },
  ];
  const catOf = (s) => {
    if (!s) return '일반문의';
    if (/치명|긴급|critical|blocker/i.test(s)) return '치명버그';
    if (/중요|major|high/i.test(s)) return '중요버그';
    if (/버그|오류|에러|bug|minor/i.test(s)) return '일반버그';
    if (/개선|의견|제안|요청|건의/i.test(s)) return '개선의견';
    return '일반문의';
  };
  IQ.catInfo = (k) => IQ.CATS.find((c) => c.key === k) || IQ.CATS[4];

  /* ---------- 유형 분류 규칙 (2026-11 베타 문의 207건을 읽고 만든 키워드) ---------- */
  IQ.TOPICS = [
    { id: 'pay', label: '결제·결제 완료', kw: [[/결제|결재/, 2], [/카드사|카드\s*결제|간편\s*결제|현금\s*결제|이중\s*결제/, 2], [/페이(?!지)|모니모|디지로카|케이뱅크/, 2]], action: '결제 완료 처리와 완료 화면 전환, 카드사·간편결제 앱 연동을 먼저 점검하세요. 결제 직후 다시 결제하라는 화면이 뜨면 이중결제·이탈로 이어집니다.' },
    { id: 'discount', label: '할인·감면·옵션', kw: [[/감면/, 3], [/지역\s*할인|할인\s*(결제|옵션|선택|적용|금액)|시민|구민|우선\s*예약/, 3], [/강제로\s*옵션|옵션\s*추가|필수\s*옵션/, 3]], action: '감면·지역할인 선택 UI와 필수 옵션 노출 규칙을 점검하고, 대상 조건(지역 우선예약 등)을 결제 전에 안내하세요.' },
    { id: 'search', label: '검색·정렬 정확도', kw: [[/검색|서치|리서치/, 1.5], [/정렬\s*(시|이|을|순|해서|했|할\s*때|하면)|정렬할|가까운|거리\s*순|가격\s*순|추천\s*순|(낮은|높은)\s*(가격|순)/, 2.5], [/인제|인천|홍천|고성|숙소명|지역이\s*(없|안)/, 1]], action: '거리순·가격순 정렬과 지역·숙소명 검색 매칭 로직을 점검하고, 기존 앱과 같은 조건으로 결과를 비교 테스트하세요.' },
    { id: 'avail', label: '가격·예약 가능 표시', kw: [[/0원|2,?000원|금액(이|은)?\s*(안|0|표시)|가격이\s*이상|금액이\s*뜨/, 3], [/예약\s*가능|예약이?\s*불가|휴장|자리가\s*남|예약\s*가능한\s*사이트가\s*없/, 2.5]], action: '목록에 보이는 가격·예약 가능 표시가 상세의 실제 재고·요금과 일치하는지 점검하세요(0원·휴장 노출 등).' },
    { id: 'login', label: '로그인·계정', kw: [[/로그인(?!\s*(화면으로|시\s*인원))/, 3], [/소셜|본인\s*인증|애플\s*아이디|계정|아이디\s*(등록|입력)|연락처를\s*변경/, 2]], action: '카카오·네이버·애플 로그인, 계정 연결, 본인인증 흐름을 기기·계정 조합별로 점검하세요.' },
    { id: 'reward', label: '출석·룰렛·리워드', kw: [[/출석|출첵/, 3], [/룰렛/, 3], [/리워드|1,?000\s*포인트|천\s*포인트|적립/, 2]], action: '출석체크·룰렛 지급 로직과 중복 참여 방지, 보상 적립 시점을 점검하세요.' },
    { id: 'coupon', label: '쿠폰·포인트', kw: [[/쿠폰/, 2.5], [/포인트|등급/, 1.5]], action: '쿠폰·포인트의 지급·반환·개수 표시가 즉시 동기화되는지 점검하세요.' },
    { id: 'review', label: '후기(리뷰)', kw: [[/후기|리뷰/, 3]], action: '후기 작성·사진 업로드 실패 원인(파일 서버 권한 등)을 해결하고 정렬·이동 오류를 수정하세요.' },
    { id: 'inquiry', label: '1:1 문의·알림', kw: [[/1:1\s*문의|문의\s*(작성|등록|실패|삭제|답변)|문의를\s*남기|제보에?\s*실패|답변\s*알림|답글\s*알림|개선의견\s*버그\s*제출|문의\s*실패|문의\s*에러/, 3], [/알림\s*(설정|목록|이\s*오지|이\s*안)|푸시|뱃지/, 2]], action: '1:1 문의 등록(특히 이미지 첨부) 실패와 답변 알림 이동을 점검하세요. 등록 실패는 같은 글이 여러 번 들어오는 중복 제출의 원인입니다.' },
    { id: 'link', label: '링크·페이지 오류', kw: [[/링크|url|404|잘못된\s*링크|바로가기\s*버튼/i, 2.5], [/페이지\s*(오류|접속\s*오류)|오류\s*페이지|오류페이지|페이지오류|대체\s*페이지/, 2.5], [/알림톡|배너|땡큐레터/, 1.5], [/보러\s*가기|으로\s*이동/, 1.5]], action: '알림톡·배너·외부 링크의 이동 경로와 오류 페이지 대체 화면을 점검하세요.' },
    { id: 'fav', label: '찜(즐겨찾기)', kw: [[/찜|하트|즐겨\s*찾기/, 3]], action: '찜 상태가 목록·홈·상세·최근 본 숙소에 똑같이 반영되도록 상태를 동기화하세요.' },
    { id: 'waitlist', label: '빈자리 알림', kw: [[/빈\s*자리/, 4]], action: '빈자리 알림의 신청 내역 확인·해제 기능과 신청 수 제한 로직을 점검하세요.' },
    { id: 'car', label: '차량 정보', kw: [[/차량|차\s*번호/, 3]], action: '차량번호 입력 선택지 문구를 바꾸고, 기본 차량 등록값을 예약 단계에 자동으로 넣어 주세요.' },
    { id: 'mypage', label: '마이페이지·내 정보', kw: [[/프로필|마이\s*페이지|내\s*정보|내정보|환불\s*계좌|계좌|배송지|주소\s*찾기|약관/, 2]], action: '프로필 이미지·계좌·주소 등 내 정보 저장 직후 화면 반영과 인증 절차를 점검하세요.' },
    { id: 'perf', label: '로딩·화면 동작', kw: [[/로딩|느립|느려|느린/, 2.5], [/스크롤|드래그|리프레(시|쉬)|새로\s*고침|멈춰|백색|무한|뒤로\s*가기/, 2], [/이미지가?\s*안\s*나|사진\s*이미지가?\s*안|깨짐|깨져|넘어가지\s*않|안\s*넘어가/, 1.5]], action: '이미지·페이지 로딩 속도를 줄이고, 스크롤·뒤로가기 후 목록 위치가 유지되도록 개선하세요.' },
    { id: 'ui', label: 'UI·문구·디자인', kw: [[/문구|디자인|중앙\s*정렬|좌측\s*정렬|줄\s*바꿈|버튼명|메뉴명|아이콘|여백|글머리|스타일|ui|ux/i, 2], [/모호|직관|헷갈|오해|안내가\s*(필요|있으면)|표기|x\s*버튼|상태\s*표시줄|맨\s*위|상단을?\s*(터치|탭|누르)/i, 1.5]], action: '문구·정렬·아이콘 등 UI 디테일은 디자인 QA 목록으로 묶어 한 번에 정리하세요.' },
    { id: 'content', label: '캠핑장 정보·콘텐츠', kw: [[/소개\s*사진|최신화|배치도|공지\s*사항\s*팝업|공지사항\s*팝업|관광|놀거리|전화\s*문의|숙소\s*유형|캠핑장\s*지도|선정\s*근거|이미지\s*로딩/, 2.5]], action: '캠핑장 사진·배치도·공지·연락처 등 콘텐츠의 최신성과 정확성을 점검하세요.' },
    { id: 'flow', label: '예약 흐름·일정 설정', kw: [[/(기본|인원)\s*설정|[2-6]\s*인\s*(으로|가족)/, 2], [/날짜|일정|인원|장박|숙박\s*기간|시작일|입퇴실|예약\s*단계|변경하기|예약\s*내역|예약\s*확인/, 1.2]], action: '검색 조건(날짜·인원) 유지, 날짜 다시 선택, 장박 선택 등 예약 흐름을 매끄럽게 하세요.' },
    { id: 'theme', label: '필터·테마 추가 요청', kw: [[/필터|테마|카테고리/, 2], [/솔캠|노키즈|키즈|애견|카라반|트레일러|타프|텐트존|펜션존|조기\s*입실|이른\s*입실|늦은\s*퇴실|개별\s*화장실|반려동물/, 1.5]], action: '자주 요청되는 필터·테마(카라반 진입, 솔캠·노키즈, 개별 화장실 등)를 추가 검토하세요.' },
    { id: 'share', label: '공유·신규 기능 제안', kw: [[/공유|다이어리|메모|mbti|혈액형|방문\s*횟수|결제\s*방식|결제수단\s*다양|휴대폰\s*결제/i, 2]], action: '공유하기 등 신규 기능 요청은 백로그로 모아 수요를 확인하세요.' },
  ];
  /* 유형 안의 '자주 나오는 세부 이슈' 서명. 맞는 글끼리 먼저 묶고, 안 맞는 글은 유사도로 묶습니다.
     새 패턴이 보이면 여기에 한 줄 추가하면 됩니다. (위에서부터 먼저 맞는 항목) */
  IQ.SUBS = {
    pay: [
      { id: 'pay-done', label: '결제 후 완료 화면·재결제 요구', re: /결제(하고|\s*후|\s*완료|했).{0,40}(화면|다시|완료\s*창|결제하라)|완료\s*화면|결제하라는/ },
      { id: 'pay-easy', label: '간편결제·카드사 앱 연동 오류', re: /모니모|디지로카|카드사|페이(?!지)|앱으로\s*이동/ },
      { id: 'pay-fail', label: '결제 진행 불가', re: /결제가?\s*(안|되지)|안\s*넘어/ },
    ],
    discount: [
      { id: 'disc-local', label: '지역할인·감면 적용 불가', re: /감면|지역\s*할인|시민|구민|우선\s*예약|인천시/ },
      { id: 'disc-opt', label: '필수 옵션 강제 선택', re: /옵션|난로|선풍기/ },
    ],
    search: [
      { id: 'srch-sort', label: '거리순·가격순 정렬 결과 오류', re: /가까운|거리\s*순|가격\s*순|(낮은|높은)\s*(가격|순)|추천\s*순|정렬/ },
      { id: 'srch-region', label: '지역 검색 매칭 오류', re: /인천|인제|고성|춘천|지역\s*(검색|설정|이)|지역이|타\s*지역/ },
      { id: 'srch-name', label: '숙소명 검색 누락', re: /숙소명|이름|해달별|마실|인기\s*(검색어|캠핑장)/ },
      { id: 'srch-map', label: '지도 검색·이동', re: /지도/ },
    ],
    avail: [
      { id: 'avail-price', label: '목록 가격 0원·미표시', re: /0원|2,?000원|금액|가격이\s*이상/ },
      { id: 'avail-stock', label: '예약 가능 표시와 실제 재고 불일치', re: /예약\s*가능|자리가\s*남|불가|휴장/ },
    ],
    login: [
      { id: 'login-naver', label: '네이버 로그인 연동 오류', re: /네이버/ },
      { id: 'login-kakao', label: '카카오 로그인 후 기능 제한·로딩', re: /카카오/ },
      { id: 'login-link', label: '계정 연결·본인인증 오류', re: /소셜|계정|본인\s*인증|애플|전화번호|아이디/ },
    ],
    reward: [
      { id: 'rw-1000', label: '출석 완료 보상(1,000P) 미지급', re: /1,?000\s*포인트|천\s*포인트|1천|1000포인트/ },
      { id: 'rw-roulette', label: '룰렛 지급·사용 오류', re: /룰렛/ },
      { id: 'rw-check', label: '출석체크 반영·중복 오류', re: /출석|출첵/ },
      { id: 'rw-basic', label: '기본 리워드 적립 지연', re: /리워드|적립/ },
    ],
    coupon: [
      { id: 'cp-count', label: '쿠폰 개수·표시 불일치', re: /개수|\d\s*장|0개|표시|활성화/ },
      { id: 'cp-give', label: '쿠폰·포인트 지급·반환 오류', re: /지급|반환|들어오|들어오긴|안\s*없어|다운/ },
    ],
    review: [
      { id: 'rv-fail', label: '후기 작성·등록 실패', re: /후기\s*(등록|작성)|작성에?\s*(거듭\s*)?실패|실패/ },
      { id: 'rv-photo', label: '후기 사진 첨부 불가', re: /(사진|이미지)[이가도]?\s*(안|첨부가?\s*안|업로드)|파일\s*서버/ },
      { id: 'rv-view', label: '후기 정렬·개수·이동 오류', re: /최신순|갯수|개수|이동|정렬|네비게이션/ },
    ],
    inquiry: [
      { id: 'inq-fail', label: '문의 등록 실패(이미지 첨부 포함)', re: /실패|제출이?\s*안|에러|첨부|이미지/ },
      { id: 'inq-noti', label: '문의 답변 알림 수신·이동', re: /알림/ },
    ],
    link: [
      { id: 'link-msg', label: '알림톡·배너 링크 이동 오류', re: /알림톡|배너|땡큐레터|카톡|인스타|바로\s*가기|보러\s*가기/ },
      { id: 'link-err', label: '페이지 접속 오류·오류 화면', re: /오류|접속/ },
    ],
    fav: [
      { id: 'fav-sync', label: '찜 상태가 화면마다 다르게 표시', re: /메인|홈|썸네일|스네일|표시|하트|즐겨찾기/ },
      { id: 'fav-list', label: '찜 목록 관리(순서·삭제·중복)', re: /순서|삭제|중복|목록/ },
    ],
    waitlist: [
      { id: 'wl-manage', label: '빈자리 알림 내역 확인·해제', re: /해제|내역|확인할\s*수|문구|신청되어/ },
      { id: 'wl-limit', label: '빈자리 알림 신청 수 오류', re: /초과|한\s*건/ },
    ],
    car: [
      { id: 'car-input', label: '차량번호 입력 방식·선택지 혼란', re: /선택지|선택해야|모호|렌터카|입력이\s*불편|입력란|입력할때|안내|차량번호$/ },
      { id: 'car-save', label: '차량 등록·저장 오류', re: /저장|공백|특수문자|별명|닉네임/ },
      { id: 'car-link', label: '등록 차량이 예약에 연동 안 됨', re: /기본|예약\s*(페이지|내역)|변경|수정/ },
    ],
    mypage: [
      { id: 'my-photo', label: '프로필 이미지 변경 반영 안 됨', re: /프로필|사진/ },
      { id: 'my-account', label: '환불계좌 등록·인증', re: /계좌/ },
      { id: 'my-addr', label: '배송지·주소 등록 오류', re: /주소|배송지/ },
    ],
    perf: [
      { id: 'perf-scroll', label: '스크롤·드래그 동작 오류', re: /스크롤|드래그/ },
      { id: 'perf-load', label: '페이지·이미지 로딩 지연', re: /로딩|느|이미지|사진/ },
    ],
    ui: [
      { id: 'ui-top', label: '상단 탭으로 맨 위 이동 기능', re: /맨\s*위|상태\s*표시줄/ },
    ],
    flow: [
      { id: 'flow-long', label: '장박 선택 기능', re: /장박/ },
      { id: 'flow-keep', label: '날짜·인원 검색 조건 유지', re: /초기화|기본\s*설정|인원|최근\s*검색/ },
      { id: 'flow-date', label: '날짜 선택·재선택', re: /날짜|시작일/ },
    ],
    theme: [
      { id: 'th-tarp', label: '타프 사이트 조회 안 됨', re: /타프.{0,30}(조회|안\s*나|없|안되)/ },
      { id: 'th-filter', label: '필터·카테고리 추가 요청', re: /필터|카테고리|카라반|솔캠|노키즈|화장실|시군구/ },
    ],
    content: [
      { id: 'ct-zoom', label: '배치도·지도 확대', re: /확대/ },
    ],
    share: [
      { id: 'sh-share', label: '공유하기 방식 개선', re: /공유/ },
    ],
  };
  IQ.ETC = { id: 'etc', label: '기타', action: '개별로 확인이 필요한 문의입니다.' };
  IQ.topicById = (id) => IQ.TOPICS.find((t) => t.id === id) || IQ.ETC;
  const isTestText = (t) => /^\s*(test|테스트|관리자\s*테스트|알림\s*테스트(\s*문의)?|ㅌㅅㅌ|테스트입니다)\s*[.!]?\s*$/i.test(t);

  function classify(text) {
    const scores = IQ.TOPICS.map((t) => {
      let s = 0;
      t.kw.forEach(([re, w]) => { const m = text.match(new RegExp(re.source, re.flags.includes('g') ? re.flags : re.flags + 'g')); if (m) s += w * Math.min(m.length, 3); });
      return { id: t.id, s };
    }).filter((x) => x.s > 0).sort((a, b) => b.s - a.s);
    return { topic: scores.length ? scores[0].id : 'etc', tags: scores.slice(0, 3).map((x) => x.id), score: scores.length ? scores[0].s : 0 };
  }

  /* ---------- 개인정보 가림 ---------- */
  IQ.maskText = (t) => String(t)
    .replace(/(01[016789])[-.\s]?\d{3,4}[-.\s]?\d{4}/g, '$1-****-****')
    .replace(/([0-9a-zA-Z._%+-]{1,64})@([0-9a-zA-Z.-]+\.[a-zA-Z]{2,})/g, '***@$2');
  IQ.maskUid = (u) => { if (u == null || u === '') return '–'; const s = String(u); return s.length <= 3 ? s[0] + '**' : s.slice(0, 3) + '*'.repeat(Math.max(2, s.length - 3)); };

  /* ---------- 헤더 매핑 ---------- */
  IQ.map = function (matrix) {
    let best = { hits: 0, idx: -1, map: null };
    for (let i = 0; i < Math.min(matrix.length, 15); i++) {
      const row = matrix[i] || [];
      const m = {};
      let hits = 0;
      row.forEach((cell, ci) => {
        const n = nh(cell);
        if (!n) return;
        const f = IQ.FIELDS.find((x) => m[x.key] == null && x.re.test(n));
        if (f) { m[f.key] = ci; hits++; }
      });
      if (m.text == null || m.date == null) hits = Math.min(hits, 2);
      if (row.some((c) => /입실일|업체명|실결제금액|캠핑빈도/.test(nh(c)))) hits = 0;
      if (hits > best.hits) best = { hits, idx: i, map: m };
    }
    return best;
  };

  const hash = (s) => { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return (h >>> 0).toString(36); };
  // 병합 키: 문의번호 → (일시+본문) → (회원+날짜+본문). 회원번호를 가명 처리한 파일과 원본을 섞어 올려도 같은 글로 인식되도록 시간이 있으면 회원번호를 쓰지 않습니다.
  IQ.keyOf = (r) => {
    const t = (r.text || '').replace(/[^0-9a-zA-Z가-힣]/g, '');
    if (r.id) return 'id:' + r.id;
    return r.time ? 'h:' + hash([r.date, r.time, t].join('|')) : 'u:' + hash([r.uid, r.date, t].join('|'));
  };

  IQ.fromMatrix = function (matrix, fileName) {
    const report = { type: 'inquiries', fileName, rows: 0, mapped: [], missing: [], warnings: [] };
    const { idx, map, hits } = IQ.map(matrix);
    if (!map || hits < 3) { report.error = '1:1 문의 헤더(문의날짜, 문의내용 등)를 찾지 못했습니다.'; return { records: [], report }; }
    const header = matrix[idx];
    IQ.FIELDS.forEach((f) => { if (map[f.key] != null) report.mapped.push({ field: f.label, column: String(header[map[f.key]]) }); else if (f.key !== 'id' && f.key !== 'title' && f.key !== 'status') report.missing.push(f.label); });
    const records = [];
    let masked = 0, skipped = 0;
    for (let i = idx + 1; i < matrix.length; i++) {
      const row = matrix[i];
      if (!row || row.every((c) => D.clean(c) == null)) continue;
      const g = (k) => (map[k] == null ? null : row[map[k]]);
      const date = D.toDate(g('date'));
      let text = D.clean(g('text'));
      const title = D.clean(g('title'));
      if (title) text = text ? `${title} — ${text}` : title;
      if (!date || !text) { skipped++; continue; }
      const mt = IQ.maskText(String(text));
      if (mt !== String(text)) masked++;
      const r = {
        id: D.clean(g('id')) != null ? String(D.clean(g('id'))) : null,
        uid: D.clean(g('uid')) != null ? String(D.clean(g('uid'))).replace(/\.0$/, '') : null,
        date, time: D.toTime(g('time')) || (typeof g('date') === 'number' && g('date') % 1 ? D.toTime(g('date')) : null),
        catRaw: D.clean(g('cat')), text: mt, status: D.clean(g('status')),
      };
      r._key = IQ.keyOf(r);
      records.push(r);
    }
    report.rows = records.length;
    if (skipped) report.warnings.push(`날짜나 내용이 없는 ${skipped}행을 제외했습니다.`);
    if (masked) report.warnings.push(`내용에 있던 연락처·이메일 ${masked}건을 가렸습니다.`);
    return { records, report };
  };

  /* ---------- 텍스트 특징 ---------- */
  const PARTICLE = /(입니다|습니다|합니다|해요|에요|예요|이요|네요|어요|아요|군요|던데|는데|지만|으로|에서|에게|까지|부터|처럼|이라|라고|하고|이나|이랑|은|는|이|가|을|를|에|의|도|만|로|와|과|요)$/;
  const STOP = new Set(['안녕하세요', '베타', '베타테스터', '테스트', '어플', '앱', '땡큐', '땡큐캠핑', '캠핑장', '캠핑', '있습니다', '없습니다', '같습니다', '좋겠습니다', '좋을', '좋겠', '같아요', '같습', '있으면', '없는', '있는', '하는', '되는', '안되', '안되요', '안돼요', '합니다', '해주세요', '부탁드립니다', '부탁', '확인', '현상', '문제', '경우', '그리고', '그런데', '그래서', '다시', '계속', '너무', '정말', '조금', '좀', '그냥', '이후', '이번', '현재', '해당', '부분', '때문', '것', '수', '등', '더', '또', '및', '후', '전', '중', '시', '때', '저', '제', '내', '이거', '이건', '저는', '제가', '어떤', '뭐', '왜', '것같아요', '같네요', '됩니다', '되어', '되지', '않습니다', '않아요', '안됩니다', '이슈', '개선', '의견', '추가', '필요', '버튼', '화면', '페이지', '클릭', '누르면', '눌러도', '예약', '숙소', '됩니다', '바로', '나오', '나와', '나옵니다', '보면', '하면', '해서', '하고', '있어', '없어', '같은', '들어가', '들어가면', '했는데', '하는데', '있는데', '이렇게', '그렇게', '않고', '않는', '안되는', '되는데', '보니', '해도', '되고', '없고', '있고', '같고', '뜹니다', '뜨고', '뜨는', '다른', '가능', '눌러', '누르', '눌렀', '눌렀는데', '이용', '사용', '때문에', '그런지', '인지', '건지']);
  function tokens(text) {
    return String(text).toLowerCase().replace(/https?:\/\/\S+/g, ' ').replace(/[^0-9a-z가-힣]+/g, ' ').split(' ')
      .map((w) => { let t = w; for (let k = 0; k < 2; k++) t = t.length > 2 ? t.replace(PARTICLE, '') : t; return t; })
      .filter((w) => w.length >= 2 && !STOP.has(w) && !/^\d+$/.test(w));
  }
  function features(text) {
    const f = new Map();
    const add = (k, w) => f.set(k, (f.get(k) || 0) + w);
    String(text).toLowerCase().replace(/[^0-9a-z가-힣]+/g, ' ').split(' ').forEach((w) => {
      if (w.length < 2) return;
      for (let i = 0; i < w.length - 1; i++) add('g:' + w.slice(i, i + 2), 1);
    });
    tokens(text).forEach((t) => add('w:' + t, 1.5));
    return f;
  }

  /* ---------- 분석: 테스트·중복·유형·유사도·이슈 묶음 ---------- */
  IQ.SIM_DUP = 0.9;      // 같은 회원의 거의 같은 글 → 중복 제출
  IQ.SIM_GROUP = 0.24;   // 같은 유형 안에서 이 이상이면 같은 이슈
  IQ.analyze = function (records) {
    const recs = records.slice().sort((a, b) => (a.date + (a.time || '')).localeCompare(b.date + (b.time || '')));
    // 기본 파생
    recs.forEach((r, i) => {
      r.idx = i;
      r.cat = catOf(r.catRaw);
      r.sev = IQ.catInfo(r.cat).w;
      r.isBug = IQ.catInfo(r.cat).bug;
      r.isTest = isTestText(r.text);
      const c = classify(r.text);
      r.topic = r.isTest ? 'test' : c.topic;
      r.tags = c.tags;
      r.toks = tokens(r.text);
      r.hour = r.time ? +r.time.slice(0, 2) : null;
      r.norm = r.text.replace(/[^0-9a-zA-Z가-힣]/g, '');
      r.dupOf = null;
      r.similar = [];
    });
    // TF-IDF
    const valid = recs.filter((r) => !r.isTest);
    const df = new Map();
    const feats = valid.map((r) => { const f = features(r.text); f.forEach((_, k) => df.set(k, (df.get(k) || 0) + 1)); return f; });
    const N = valid.length || 1;
    const maxDf = Math.max(3, N * 0.35);
    valid.forEach((r, i) => {
      const v = new Map();
      let norm = 0;
      feats[i].forEach((tf, k) => {
        const d = df.get(k);
        if (d > maxDf) return;
        const w = (1 + Math.log(tf)) * (Math.log((N + 1) / (d + 1)) + 1);
        v.set(k, w); norm += w * w;
      });
      norm = Math.sqrt(norm) || 1;
      v.forEach((w, k) => v.set(k, w / norm));
      r.vec = v;
    });
    // 역색인으로 유사도 계산
    const post = new Map();
    valid.forEach((r, i) => r.vec.forEach((w, k) => { if (!post.has(k)) post.set(k, []); post.get(k).push([i, w]); }));
    valid.forEach((r, i) => {
      const acc = new Map();
      r.vec.forEach((w, k) => post.get(k).forEach(([j, w2]) => { if (j !== i) acc.set(j, (acc.get(j) || 0) + w * w2); }));
      r.similar = Array.from(acc.entries()).filter(([, s]) => s >= 0.18).sort((a, b) => b[1] - a[1]).slice(0, 8).map(([j, s]) => ({ r: valid[j], s }));
    });
    // 중복 제출: 정규화 본문이 같거나, 같은 회원의 매우 비슷한 글(3일 이내)
    const seen = new Map();
    valid.forEach((r) => {
      if (r.norm.length >= 4 && seen.has(r.norm)) { r.dupOf = seen.get(r.norm); return; }
      const near = r.similar.find((x) => x.r.idx < r.idx && !x.r.dupOf && x.s >= IQ.SIM_DUP && x.r.uid && x.r.uid === r.uid && Math.abs(U.diffDays(x.r.date, r.date)) <= 3);
      if (near) { r.dupOf = near.r; return; }
      if (r.norm.length >= 4) seen.set(r.norm, r);
    });
    // 이슈 묶음: ① 세부 이슈 서명이 맞으면 그 묶음으로, ② 아니면 같은 유형 안에서 중심 벡터 유사도로 (먼저 들어온 순)
    const issues = [];
    const byTopic = U.groupBy(valid.filter((r) => !r.dupOf), (r) => r.topic);
    byTopic.forEach((list, topic) => {
      const subs = IQ.SUBS[topic] || [];
      const bySub = new Map();
      const groups = [];
      const addTo = (g, r) => { g.items.push(r); r.vec.forEach((w, k) => g.sum.set(k, (g.sum.get(k) || 0) + w)); };
      const refresh = (g) => { let n2 = 0; g.sum.forEach((w) => { n2 += w * w; }); g.cn = Math.sqrt(n2) || 1; g.cent = g.sum; };
      list.forEach((r) => {
        const sub = subs.find((x) => x.re.test(r.text));
        if (sub) {
          let g = bySub.get(sub.id);
          if (!g) { g = { topic, sub: sub.id, label: sub.label, items: [], sum: new Map() }; bySub.set(sub.id, g); groups.push(g); }
          addTo(g, r); refresh(g); return;
        }
        let best = null, bs = 0;
        groups.forEach((g) => { if (g.sub) return; let s = 0; r.vec.forEach((w, k) => { const c = g.cent.get(k); if (c) s += w * c; }); s /= g.cn || 1; if (s > bs) { bs = s; best = g; } });
        const g = best && bs >= IQ.SIM_GROUP ? best : { topic, items: [], sum: new Map() };
        if (g !== best) groups.push(g);
        addTo(g, r); refresh(g);
      });
      groups.forEach((g) => issues.push(g));
    });
    // 중복 제출은 원본의 이슈에 붙임
    issues.forEach((g, gi) => { g.id = 'I' + (gi + 1); g.items.forEach((r) => { r.issue = g; }); });
    valid.forEach((r) => { if (r.dupOf) { let o = r.dupOf; while (o.dupOf) o = o.dupOf; r.dupOf = o; r.issue = o.issue; } });
    // 이슈 대표 문장·키워드
    issues.forEach((g) => {
      let rep = g.items[0], bs = -1;
      g.items.forEach((r) => { let s = 0; r.vec.forEach((w, k) => { const c = g.cent.get(k); if (c) s += w * c; }); s = s / (g.cn || 1) + (r.sev * 0.02); if (s > bs) { bs = s; rep = r; } });
      g.rep = rep;
      g.headline = IQ.headline(rep.text);
      g.title = g.label || g.headline;
      const tf = new Map();
      g.items.forEach((r) => new Set(r.toks).forEach((t) => tf.set(t, (tf.get(t) || 0) + 1)));
      g.keywords = Array.from(tf.entries()).map(([t, c]) => [t, c * Math.log((N + 1) / ((df.get('w:' + t) || 1) + 1) + 1)]).sort((a, b) => b[1] - a[1]).slice(0, 4).map((x) => x[0]);
    });
    IQ.N = N; IQ.df = df;
    return { recs, issues };
  };

  /** 대표 문장: 첫 문장(또는 첫 항목)을 40자 안팎으로 */
  IQ.headline = function (text) {
    let t = String(text).replace(/\s+/g, ' ').trim();
    t = t.replace(/^(-\s*)?(이슈|내용|의견)\s*[:：]\s*/, '').replace(/^\[[^\]]{1,20}\]\s*/, '').replace(/^(안녕하세요[.!~ ]*|베타\s*테스터\s*입니다[.!]?\s*|버그\s*제보입니다[.!]?\s*|\(베타테스트\)\s*)+/g, '');
    t = t.replace(/^1[.)]\s*/, '');
    const m = t.match(/^(.{6,}?[.!?。])(\s|$)/);   // 첫 문장 (lookbehind 없이: 구형 iOS 호환)
    let cut = m ? m[1] : t;
    cut = cut.split(/\s2[.)]\s|\s-\s(?=수정|개선|추가)/)[0] || t;
    return cut.length > 46 ? cut.slice(0, 44).trim() + '…' : cut;
  };

  /** 이슈 점수(필터된 문의 기준) */
  IQ.score = function (items, refKey) {
    const users = new Set(items.map((r) => r.uid || r._key));
    const valid = items.filter((r) => !r.dupOf);
    const maxSev = Math.max(0, ...items.map((r) => r.sev));
    const sevCnt = {}; IQ.CATS.forEach((c) => { sevCnt[c.key] = 0; }); valid.forEach((r) => { sevCnt[r.cat]++; });
    const recent = refKey ? valid.filter((r) => U.diffDays(r.date, refKey) <= 6).length : 0;
    const dups = items.length - valid.length;
    const score = maxSev * 3 + users.size * 2 + valid.length + recent * 2 + Math.min(dups, 5) * 0.5;
    // 등급: 작성자가 고른 심각도와 '여러 명이 겪는가'를 함께 봅니다
    const hi = sevCnt['치명버그'] + sevCnt['중요버그'];
    const bug = hi + sevCnt['일반버그'] > 0;
    const tier = (sevCnt['치명버그'] > 0 && users.size >= 2) || (hi >= 2 && users.size >= 3) || (bug && score >= 30) ? 'P1'
      : hi > 0 || users.size >= 3 || score >= 14 ? 'P2' : 'P3';
    return { score: Math.round(score * 10) / 10, tier, users: users.size, n: valid.length, dups, recent, maxSev, sevCnt };
  };

  /* ---------- 저장 (별도 키, 누적 병합) ---------- */
  const KEY = 'stayDash.inquiries.v1';
  IQ.STORED = ['id', 'uid', 'date', 'time', 'catRaw', 'text', 'status', '_key'];
  IQ.strip = (r) => { const o = {}; IQ.STORED.forEach((k) => { if (r[k] != null) o[k] = r[k]; }); return o; };
  IQ.saveLocal = (ds) => U.store.set(KEY, { meta: ds.meta, records: ds.records.map(IQ.strip) });
  IQ.loadLocal = () => { const raw = U.store.get(KEY, null); return raw && Array.isArray(raw.records) ? { meta: raw.meta || {}, records: raw.records.map((r) => Object.assign({}, r)) } : null; };
  IQ.clearLocal = () => U.store.del(KEY);
  IQ.merge = function (base, incoming) {
    const m = new Map();
    base.forEach((r) => m.set(r._key, r));
    let added = 0;
    incoming.forEach((r) => { if (!m.has(r._key)) added++; m.set(r._key, r); });
    return { records: Array.from(m.values()), added, same: incoming.length - added };
  };
  IQ.exportCSV = (records, maskUid) => U.toCSV(['문의한 회원 일련번호', '문의날짜', '문의시간', '문의구분', '문의내용', '처리상태'],
    records.map((r) => [maskUid ? IQ.maskUid(r.uid) : r.uid, r.date, r.time, r.catRaw || r.cat, r.text, r.status]));

  IQ.quality = function (recs) {
    const notes = [];
    if (!recs.length) return notes;
    const dup = recs.filter((r) => r.dupOf).length;
    if (dup) notes.push({ level: 'info', text: `[1:1 문의] 같은 내용을 다시 보낸 중복 제출 ${dup}건을 한 건으로 묶었습니다.` });
    const test = recs.filter((r) => r.isTest).length;
    if (test) notes.push({ level: 'info', text: `[1:1 문의] 테스트 글 ${test}건은 집계에서 제외했습니다.` });
    const crit = recs.filter((r) => r.cat === '치명버그' && !r.dupOf && !r.isTest).length;
    if (crit) notes.push({ level: 'warn', text: `[1:1 문의] 치명버그 ${crit}건 — 개선 우선순위 P1을 확인하세요.` });
    return notes;
  };

  global.IQ = IQ;
})(window);
