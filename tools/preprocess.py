#!/usr/bin/env python3
"""
예약 원본 엑셀/CSV → 대시보드용 CSV(data/reservations.csv) 변환

- 날짜를 YYYY-MM-DD로 통일
- 'null' 같은 빈 값 정리
- 예약자명 마스킹(홍길동 → 홍*동)  ※ GitHub Pages는 공개 페이지이므로 기본값으로 켜져 있습니다
- 여러 파일을 넣으면 예약일련번호 기준으로 합칩니다(뒤에 오는 파일이 우선)

사용법
    pip install openpyxl
    python tools/preprocess.py 원본.xlsx                       # → data/reservations.csv
    python tools/preprocess.py 11월.xlsx 12월.xlsx -o data/reservations.csv
    python tools/preprocess.py 원본.xlsx --no-mask            # 이름 마스킹 끄기(비공개 저장소에서만)

대시보드는 원본 엑셀도 직접 읽을 수 있으므로, 이 스크립트는 '저장소에 커밋할 파일'을
만들 때만 쓰면 됩니다.
"""
import argparse
import csv
import datetime as dt
import io
import re
import sys
from pathlib import Path

COLUMNS = [
    "예약일련번호", "예약신청일", "예약신청시간", "예약자명", "업체명", "업체주소", "입실일", "숙박일수",
    "객실일련번호", "객실명", "객실유형", "객실수", "성인수", "소인수", "차량댓수", "반려동물수",
    "옵션상품", "총금액", "쿠폰할인 명", "쿠폰할인 금액", "감면할인 명", "감면할인 금액",
    "Q포인트", "실 결제금액", "결제수단", "예약상태", "취소 사유",
]
DATE_COLS = {"예약신청일", "입실일"}
NULLS = {"", "null", "none", "nan", "n/a", "#n/a", "undefined", "-"}


def norm(h):
    return re.sub(r"[\s_\-·.()\[\]/]", "", str(h or "")).lower()


NORM_TO_COL = {norm(c): c for c in COLUMNS}


def clean(v):
    if v is None:
        return ""
    if isinstance(v, float) and v.is_integer():
        v = int(v)
    s = str(v).strip()
    return "" if s.lower() in NULLS else s


def to_date(v):
    if isinstance(v, (dt.datetime, dt.date)):
        return v.strftime("%Y-%m-%d")
    s = clean(v)
    if not s:
        return ""
    m = re.match(r"^(\d{4})\s*[-./년]\s*(\d{1,2})\s*[-./월]\s*(\d{1,2})", s)
    if m:
        return f"{int(m[1]):04d}-{int(m[2]):02d}-{int(m[3]):02d}"
    m = re.match(r"^(\d{4})(\d{2})(\d{2})", s)
    if m:
        return f"{m[1]}-{m[2]}-{m[3]}"
    if re.match(r"^\d{5}(\.\d+)?$", s):  # 엑셀 일련번호
        return (dt.date(1899, 12, 30) + dt.timedelta(days=int(float(s)))).isoformat()
    return s


def to_time(v):
    """엑셀 시간·'15:05:33'·'오후 3:05:33'·날짜+시간 → 'HH:MM:SS' (읽을 수 없으면 빈 값)"""
    if isinstance(v, dt.datetime):
        return v.strftime("%H:%M:%S")
    if isinstance(v, dt.time):
        return v.strftime("%H:%M:%S")
    if isinstance(v, (int, float)) and not isinstance(v, bool):
        sec = min(86399, round((v % 1) * 86400))
        return f"{sec // 3600:02d}:{sec % 3600 // 60:02d}:{sec % 60:02d}"
    s = clean(v)
    m = re.search(r"(\d{1,2})\s*[:시]\s*(\d{1,2})(?:\s*[:분]\s*(\d{1,2}))?", s)
    if not m:
        return ""
    h, mi, se = int(m[1]), int(m[2]), int(m[3] or 0)
    if re.search(r"오후|pm|p\.m\.", s, re.I) and h < 12:
        h += 12
    if re.search(r"오전|am|a\.m\.", s, re.I) and h == 12:
        h = 0
    return f"{h:02d}:{mi:02d}:{se:02d}" if h < 24 and mi < 60 and se < 60 else ""


def mask(name):
    s = clean(name)
    if not s or "*" in s:
        return s
    if len(s) <= 2:
        return s[0] + "*"
    return s[0] + "*" * (len(s) - 2) + s[-1]


def read_rows(path: Path):
    ext = path.suffix.lower()
    if ext in (".xlsx", ".xlsm"):
        try:
            import openpyxl
        except ImportError:
            sys.exit("openpyxl이 필요합니다:  pip install openpyxl")
        wb = openpyxl.load_workbook(path, read_only=True, data_only=True)
        ws = wb.worksheets[0]
        return [list(r) for r in ws.iter_rows(values_only=True)]
    raw = path.read_bytes()
    for enc in ("utf-8-sig", "cp949"):
        try:
            text = raw.decode(enc)
            break
        except UnicodeDecodeError:
            continue
    else:
        sys.exit(f"{path}: 인코딩을 알 수 없습니다")
    return list(csv.reader(io.StringIO(text)))


def convert(path: Path, do_mask: bool):
    rows = read_rows(path)
    hidx, mapping = -1, {}
    for i, row in enumerate(rows[:30]):
        m = {}
        for ci, cell in enumerate(row):
            col = NORM_TO_COL.get(norm(cell))
            if col and col not in m:
                m[col] = ci
        if len(m) > len(mapping):
            hidx, mapping = i, m
    if len(mapping) < 3:
        sys.exit(f"{path}: 헤더 행을 찾지 못했습니다")
    missing = [c for c in COLUMNS if c not in mapping]
    time_from_date = "예약신청시간" not in mapping and "예약신청일" in mapping
    if missing:
        print(f"  ! {path.name}: 없는 컬럼 → {', '.join(missing)}", file=sys.stderr)
    out = []
    for row in rows[hidx + 1:]:
        if not any(clean(c) for c in row):
            continue
        rec = {}
        for col in COLUMNS:
            ci = mapping.get(col)
            v = row[ci] if ci is not None and ci < len(row) else None
            if col in DATE_COLS:
                rec[col] = to_date(v)
            elif col == "예약신청시간":
                rec[col] = to_time(v)
            elif col == "예약자명":
                rec[col] = mask(v) if do_mask else clean(v)
            else:
                rec[col] = clean(v)
        if time_from_date:  # 신청일 칸에 시각이 함께 있는 경우
            raw = row[mapping["예약신청일"]]
            if isinstance(raw, dt.datetime) and (raw.hour or raw.minute or raw.second):
                rec["예약신청시간"] = raw.strftime("%H:%M:%S")
            elif isinstance(raw, str) and re.search(r"\d{1,2}:\d{2}", raw):
                rec["예약신청시간"] = to_time(raw)
        out.append(rec)
    return out


def main():
    ap = argparse.ArgumentParser(description="예약 원본 → 대시보드 CSV")
    ap.add_argument("inputs", nargs="+", type=Path)
    ap.add_argument("-o", "--output", type=Path, default=Path("data/reservations.csv"))
    ap.add_argument("--no-mask", action="store_true", help="예약자명 마스킹 끄기")
    args = ap.parse_args()

    merged = {}
    for p in args.inputs:
        recs = convert(p, not args.no_mask)
        print(f"  {p.name}: {len(recs)}건")
        for i, r in enumerate(recs):
            key = r["예약일련번호"] or f"{p.name}#{i}"
            merged[key] = r
    records = sorted(merged.values(), key=lambda r: (r["예약신청일"], r["예약신청시간"], r["예약일련번호"]), reverse=True)

    args.output.parent.mkdir(parents=True, exist_ok=True)
    with args.output.open("w", encoding="utf-8-sig", newline="") as f:
        w = csv.DictWriter(f, fieldnames=COLUMNS)
        w.writeheader()
        w.writerows(records)
    print(f"→ {args.output} ({len(records)}건, 이름 마스킹 {'끔' if args.no_mask else '켬'})")


if __name__ == "__main__":
    main()
