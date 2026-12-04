#!/usr/bin/env python3
"""1:1 문의 엑셀 → 대시보드용 CSV (연락처 가림 · 회원번호 가명 처리)

사용법:
  python tools/preprocess_inquiries.py 버그의견.xlsx data/inquiries.csv [--keep-uid]

- 문의 본문 속 휴대폰 번호와 이메일 주소를 가립니다(010-****-****, ***@도메인).
- 회원번호는 기본적으로 가명(같은 회원 = 같은 값)으로 바꿉니다. --keep-uid 를 주면 그대로 둡니다.
- 출력 CSV는 UTF-8(BOM)이며, 대시보드 '데이터 관리'나 1:1 문의 화면에 그대로 올릴 수 있습니다.

주의: 문의 본문은 자유 서술이라 이름·주소 같은 개인정보가 섞여 있을 수 있습니다.
GitHub Pages(공개 저장소)에 이 CSV를 커밋하기 전에 내용을 한 번 검토하세요.
"""
import csv, hashlib, re, sys
from datetime import datetime, time, date

try:
    import openpyxl
except ImportError:
    sys.exit('openpyxl 이 필요합니다: pip install openpyxl')

PHONE = re.compile(r'(01[016789])[-.\s]?\d{3,4}[-.\s]?\d{4}')
EMAIL = re.compile(r'([0-9a-zA-Z._%+-]{1,64})@([0-9a-zA-Z.-]+\.[a-zA-Z]{2,})')
SALT = 'thankq-partners'

COLS = [
    ('uid', re.compile(r'회원.*(일련번호|번호|id)|작성자|회원번호')),
    ('date', re.compile(r'문의(날짜|일자|일)$|작성일|등록일|접수일|^날짜$')),
    ('time', re.compile(r'문의시간|작성시간|등록시간|접수시간|^시간$')),
    ('cat', re.compile(r'문의구분|문의유형|구분|분류|유형')),
    ('text', re.compile(r'문의내용|^내용$|본문|문의글')),
    ('status', re.compile(r'처리상태|답변상태|진행상태|^상태$')),
]
OUT = ['문의한 회원 일련번호', '문의날짜', '문의시간', '문의구분', '문의내용', '처리상태']


def norm(h):
    return re.sub(r'[^0-9a-zA-Z가-힣]', '', str(h or '')).lower()


def pseudo(uid):
    return 'm' + hashlib.sha256((SALT + str(uid)).encode()).hexdigest()[:9]


def fmt_date(v):
    if isinstance(v, datetime):
        return v.strftime('%Y-%m-%d')
    if isinstance(v, date):
        return v.strftime('%Y-%m-%d')
    s = str(v or '').strip()
    m = re.match(r'(\d{4})[-./](\d{1,2})[-./](\d{1,2})', s)
    return f'{m.group(1)}-{int(m.group(2)):02d}-{int(m.group(3)):02d}' if m else s


def fmt_time(v):
    if isinstance(v, (datetime, time)):
        return v.strftime('%H:%M:%S')
    if isinstance(v, float) and 0 <= v < 1:
        sec = round(v * 86400)
        return f'{sec // 3600:02d}:{sec % 3600 // 60:02d}:{sec % 60:02d}'
    return str(v or '').strip()


def main():
    if len(sys.argv) < 3:
        sys.exit(__doc__)
    src, dst = sys.argv[1], sys.argv[2]
    keep = '--keep-uid' in sys.argv
    ws = openpyxl.load_workbook(src, data_only=True).active
    rows = list(ws.iter_rows(values_only=True))
    hdr_i, cmap = None, {}
    for i, row in enumerate(rows[:15]):
        m = {}
        for ci, c in enumerate(row):
            n = norm(c)
            for key, rx in COLS:
                if key not in m and n and rx.search(n):
                    m[key] = ci
                    break
        if 'date' in m and 'text' in m:
            hdr_i, cmap = i, m
            break
    if hdr_i is None:
        sys.exit('문의날짜·문의내용 헤더를 찾지 못했습니다.')
    out, masked = [], 0
    for row in rows[hdr_i + 1:]:
        g = lambda k: row[cmap[k]] if k in cmap and cmap[k] < len(row) else None
        text = str(g('text') or '').strip()
        if not text or not g('date'):
            continue
        t2 = EMAIL.sub(r'***@\2', PHONE.sub(r'\1-****-****', text))
        masked += t2 != text
        uid = g('uid')
        uid = '' if uid is None else re.sub(r'\.0$', '', str(uid))
        out.append([uid if keep or not uid else pseudo(uid), fmt_date(g('date')), fmt_time(g('time')), g('cat') or '', t2, g('status') or ''])
    with open(dst, 'w', newline='', encoding='utf-8-sig') as f:
        w = csv.writer(f)
        w.writerow(OUT)
        w.writerows(out)
    print(f'{len(out)}건 → {dst} · 연락처 가림 {masked}건 · 회원번호 {"원본 유지" if keep else "가명 처리"}')


if __name__ == '__main__':
    main()
