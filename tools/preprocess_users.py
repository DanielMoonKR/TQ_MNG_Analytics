#!/usr/bin/env python3
"""
유저 모집단 원본(엑셀/CSV) → 비식별 CSV(data/users.csv)

- 이름·휴대폰·이메일은 중복·형식 점검에만 쓰고 결과 파일에 넣지 않습니다.
  (남기는 값: 이메일 도메인 — 공용 메일만, 회사·기관 도메인은 '기타'로 묶음 —, 연락처 형식 정상/이상, 중복 의심 Y)
- 나머지 응답(기기, 캠핑 빈도, 유입 경로, 최근 6개월 예약 횟수, 회원 여부, 동의)은 그대로 둡니다.

사용법
    pip install openpyxl
    python tools/preprocess_users.py 베타_테스터_모집.xlsx            # → data/users.csv
    python tools/preprocess_users.py 원본.xlsx -o data/users.csv

대시보드는 원본 엑셀을 직접 올려도 같은 방식으로 개인정보를 버리므로,
이 스크립트는 '저장소에 커밋할 파일'을 만들 때만 쓰면 됩니다.
"""
import argparse
import csv
import io
import re
import sys
from pathlib import Path

# 헤더 인식 규칙 (위에서부터 먼저 맞는 항목, assets/js/users.js와 같은 순서)
RULES = [
    ("emailDomain", r"이메일도메인|메일도메인|^domain$"),
    ("phoneOk", r"연락처형식|phoneok"),
    ("dup", r"중복"),
    ("name", r"^(이름|성명|성함|name)$"),
    ("phone", r"휴대폰|핸드폰|연락처|전화|phone|mobile"),
    ("email", r"이메일|email|메일"),
    ("model", r"세부모델|상세모델|^model$"),
    ("device", r"기기|단말|디바이스|device|^os$"),
    ("freq", r"빈도"),
    ("channel", r"경로|유입|알게"),
    ("resv", r"예약횟수|예약수|예약경험"),
    ("member", r"회원"),
    ("agreePI", r"개인정보"),
    ("agreeTOS", r"약관"),
]
OUT = ["기기 모델", "세부모델", "캠핑 빈도", "처음 알게 된 경로", "최근 6개월 예약 횟수", "회원 가입 여부",
       "개인정보 수집·이용 동의", "베타 서비스 이용약관", "이메일 도메인", "연락처 형식", "중복 의심"]


COMMON = ["naver.com", "gmail.com", "hanmail.net", "daum.net", "nate.com", "kakao.com", "hotmail.com", "icloud.com"]
WEBMAIL = COMMON + ["google.com", "me.com", "msn.com", "outlook.com", "live.com", "yahoo.com", "yahoo.co.kr", "korea.com",
                    "empas.com", "paran.com", "dreamwiz.com", "hanmir.com", "chol.com", "lycos.co.kr", "naver.net"]
OTHER_DOMAIN = "기타(회사·기관 등)"


def lev1(a, b):
    """한 글자 추가·삭제·변경 차이인지"""
    if a == b or abs(len(a) - len(b)) > 1:
        return False
    i = j = diff = 0
    while i < len(a) and j < len(b):
        if a[i] == b[j]:
            i += 1; j += 1; continue
        diff += 1
        if diff > 1:
            return False
        if len(a) > len(b): i += 1
        elif len(b) > len(a): j += 1
        else: i += 1; j += 1
    return diff + (len(a) - i) + (len(b) - j) <= 1


def generalize_domain(d):
    """회사·기관 도메인은 개인을 특정할 수 있어 묶음 (공용 메일과 그 오타만 그대로)"""
    if not d:
        return ""
    if d == OTHER_DOMAIN or d in WEBMAIL or any(lev1(d, c) for c in COMMON):
        return d
    return OTHER_DOMAIN


def nh(h):
    return re.sub(r"[^0-9a-zA-Z가-힣]", "", str(h or "")).lower()


def clean(v):
    if v is None:
        return ""
    s = str(v).strip()
    return "" if s.lower() in ("", "null", "none", "nan", "-", "n/a") else s


def read_rows(path: Path):
    if path.suffix.lower() in (".xlsx", ".xlsm"):
        try:
            import openpyxl
        except ImportError:
            sys.exit("openpyxl이 필요합니다:  pip install openpyxl")
        ws = openpyxl.load_workbook(path, read_only=True, data_only=True).worksheets[0]
        return [list(r) for r in ws.iter_rows(values_only=True)]
    raw = path.read_bytes()
    for enc in ("utf-8-sig", "cp949"):
        try:
            return list(csv.reader(io.StringIO(raw.decode(enc))))
        except UnicodeDecodeError:
            continue
    sys.exit(f"{path}: 인코딩을 알 수 없습니다")


def yes(v, neg):
    if not v:
        return ""
    return "N" if re.search(neg, v, re.I) else "Y"


def main():
    ap = argparse.ArgumentParser(description="유저 모집단 원본 → 비식별 CSV")
    ap.add_argument("input", type=Path)
    ap.add_argument("-o", "--output", type=Path, default=Path("data/users.csv"))
    args = ap.parse_args()

    rows = read_rows(args.input)
    hidx, mapping = -1, {}
    for i, row in enumerate(rows[:15]):
        m = {}
        for ci, cell in enumerate(row):
            n = nh(cell)
            if not n:
                continue
            for key, pat in RULES:
                if key not in m and re.search(pat, n):
                    m[key] = ci
                    break
        if len(m) > len(mapping):
            hidx, mapping = i, m
    if len(mapping) < 3:
        sys.exit("모집단 헤더를 찾지 못했습니다")

    seen_p, seen_e, out, stats = set(), set(), [], {"dup": 0, "bad_phone": 0}
    for row in rows[hidx + 1:]:
        if not any(clean(c) for c in row):
            continue
        g = lambda k: clean(row[mapping[k]]) if k in mapping and mapping[k] < len(row) else ""
        phone, email = g("phone"), g("email")
        digits = re.sub(r"\D", "", phone)
        phone_ok = ("정상" if re.fullmatch(r"010\d{8}|01[16-9]\d{7,8}", digits) else "이상") if phone else g("phoneOk")
        domain = generalize_domain(email.rsplit("@", 1)[-1].strip().lower() if "@" in email else g("emailDomain").lower())
        dup = g("dup").upper() in ("Y", "YES", "TRUE", "1")
        if digits:
            dup |= digits in seen_p
            seen_p.add(digits)
        if email:
            dup |= email.lower() in seen_e
            seen_e.add(email.lower())
        stats["dup"] += dup
        stats["bad_phone"] += phone_ok == "이상"
        member = g("member")
        out.append([
            g("device"), g("model"), g("freq"), g("channel"), g("resv"),
            ("미가입" if re.search(r"않|아니|미가입|비회원|^n$|^no$", member, re.I) else "가입") if member else "",
            yes(g("agreePI"), r"비동의|미동의|거부|않|^n$|^no$"),
            yes(g("agreeTOS"), r"비동의|미동의|거부|않|^n$|^no$"),
            domain, phone_ok, "Y" if dup else "",
        ])

    args.output.parent.mkdir(parents=True, exist_ok=True)
    with args.output.open("w", encoding="utf-8-sig", newline="") as f:
        w = csv.writer(f)
        w.writerow(OUT)
        w.writerows(out)
    dropped = [k for k in ("name", "phone", "email") if k in mapping]
    print(f"→ {args.output} ({len(out)}명) · 폐기한 개인정보 컬럼: {', '.join(dropped) or '없음'} · 중복 의심 {stats['dup']} · 휴대폰 형식 이상 {stats['bad_phone']}")


if __name__ == "__main__":
    main()
