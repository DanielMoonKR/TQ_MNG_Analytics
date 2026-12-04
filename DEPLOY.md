# GitHub Pages 배포 가이드 — Partners Analytics v1.1

빌드 과정이 없는 정적 페이지라서, 이 폴더의 파일을 GitHub 저장소에 올리고 Pages를 켜면 바로 배포됩니다.
배포 주소는 `https://<GitHub 계정>.github.io/<저장소 이름>/` 입니다.

---

## 0. 먼저 정할 것: 공개 범위

GitHub Pages 사이트는 **주소를 아는 누구나 열 수 있는 공개 페이지**입니다.

- GitHub Free 계정은 **공개 저장소**에서만 Pages를 쓸 수 있습니다. 유료(Pro·Team)는 비공개 저장소에서도 쓸 수 있지만, 그때도 **사이트 자체는 공개**입니다.
- 로그인한 사람만 보게 하려면 **조직 계정 + GitHub Enterprise Cloud**의 비공개 Pages가 필요합니다.
- 검색엔진에는 노출되지 않도록 `noindex, nofollow`를 넣어 두었습니다. 다만 이것은 **접근 제한이 아닙니다**.

이 패키지에 들어 있는 데이터:

| 파일 | 내용 | 공개 시 노출되는 것 |
|---|---|---|
| `data/reservations.csv` | 예약 149건 (예약자명 `홍*동` 마스킹) | 업체명, 객실, 금액, 일정 |
| `data/users.csv` | 베타 모집단 657명 (이름·연락처·이메일 없음) | 기기, 캠핑 빈도, 유입 경로 등 |
| (1:1 문의) | **포함하지 않음** | – |

두 가지 방식 중 하나를 고르세요.

- **A. 데이터 포함 배포**: 위 두 CSV를 같이 올립니다. 접속하면 바로 대시보드가 보이고, 관리자 모두가 같은 데이터를 봅니다.
- **B. 업로드 전용 배포**: `data/` 폴더의 두 CSV를 **빼고** 올립니다. 접속하면 업로드 안내가 나오고, 각자 브라우저에서 엑셀을 올려서 봅니다. 데이터는 그 브라우저에만 저장되고 서버로 전송되지 않습니다.

> 업체명·매출이 외부에 보이는 것이 부담되면 **B**를 권합니다.

---

## 1. 저장소 만들기

1. GitHub에 로그인 → 오른쪽 위 **+** → **New repository**
2. Repository name: 예) `partners-analytics` (이 이름이 주소 끝에 붙습니다)
3. **Public** 선택 (무료 계정 기준) → **Create repository**

> 회사 계정으로 운영하려면 조직(Organization)을 만들어 그 아래에 저장소를 두세요. 주소가 `https://<조직명>.github.io/partners-analytics/`가 됩니다.

## 2. 파일 올리기 (웹 브라우저만으로)

1. 받은 `partners-analytics.zip`의 압축을 풉니다.
2. 새 저장소 화면에서 **uploading an existing file** (또는 **Add file → Upload files**)을 누릅니다.
3. 압축을 푼 `partners-analytics` **폴더 안의 내용 전체**를 선택해 업로드 화면으로 끌어다 놓습니다.
   - ⚠️ 폴더 자체를 올리면 안 됩니다. 저장소 최상단에 `index.html`이 바로 보여야 합니다.
   - 숨김 파일 `.nojekyll`은 탐색기/Finder에서 안 보여 빠질 수 있는데, 없어도 동작합니다.
   - B 방식이면 `data/reservations.csv`, `data/users.csv`를 빼고 올립니다.
4. 아래 **Commit changes**를 누릅니다.

올린 뒤 저장소 최상단 구조:

```
index.html          ← 반드시 최상단
DEPLOY.md  README.md  .nojekyll
assets/             ← 화면 코드·스타일·로고·엑셀 읽기 라이브러리 (필수)
data/               ← 기본 데이터 (A 방식에서만)
tools/              ← 원본 엑셀 → 배포용 CSV 변환 스크립트 (선택, 화면과 무관)
```

## 3. Pages 켜기

1. 저장소 **Settings** → 왼쪽 **Pages**
2. **Build and deployment → Source**: `Deploy from a branch`
3. **Branch**: `main` / `/(root)` → **Save**
4. 1~2분 기다리면 Pages 화면 위쪽에 `Your site is live at https://…` 주소가 나타납니다.
   진행 상황은 저장소 **Actions** 탭의 `pages build and deployment`에서 볼 수 있습니다.

## 4. 접속 확인 체크리스트

- [ ] 왼쪽 위에 **Partners Analytics** 로고와 메뉴(유저 · 고객 문의 · 예약 분석 · 설정)가 보인다
- [ ] (A 방식) 개요 화면에 예약 149건 기준 KPI가 보인다 / (B 방식) 업로드 안내가 보인다
- [ ] 유저 › 모집단 현황에 657명이 보인다 (A 방식)
- [ ] 고객 문의 › 1:1 문의 분석에서 문의 엑셀을 올리면 분석 화면이 나온다
- [ ] 휴대폰에서도 열어 본다

---

## 5. 매주 월요일 데이터 갱신 (A 방식)

1. 대시보드 **데이터 관리**에 지난주까지의 예약 엑셀을 올리고 결과를 확인합니다.
2. **정리된 CSV 내보내기**(예약자명 마스킹 켜짐 상태)로 파일을 받아 이름을 `reservations.csv`로 바꿉니다.
3. GitHub 저장소 → `data` 폴더 → **Add file → Upload files** → 같은 이름으로 올리면 **덮어쓰기** → **Commit changes**
4. 1~2분 뒤 자동으로 다시 배포됩니다. 이전 화면이 보이면 새로고침(Windows `Ctrl+Shift+R`, Mac `Cmd+Shift+R`)하세요.

모집단은 `users.csv`(데이터 관리의 **비식별 CSV 내보내기**)를 같은 방법으로 교체합니다.
1:1 문의는 기본값이 **브라우저 업로드 누적**입니다. 저장소에 두려면 README의 「1:1 문의 데이터」를 참고하세요.

## 6. 새 버전 코드로 업데이트할 때

새 zip을 받으면 2번과 같은 방법으로 **전체 파일을 다시 올려 덮어쓰기**하면 됩니다(`data/`는 운영 중인 파일을 유지하려면 빼고 올리세요).
`index.html`이 CSS·JS를 `?v=1.1.0` 같은 버전 표시와 함께 불러오므로, 버전이 바뀌면 브라우저가 옛 코드를 붙잡고 있지 않습니다.

## 7. (선택) Git 명령으로 올리기

```bash
cd partners-analytics
git init
git add .
git commit -m "Partners Analytics v1.1"
git branch -M main
git remote add origin https://github.com/<계정>/partners-analytics.git
git push -u origin main
```

이후 갱신: `git add data/reservations.csv && git commit -m "주간 데이터 갱신" && git push`

## 8. (선택) 회사 도메인 연결

예) `partners.thankqcamping.com`

1. DNS에 `CNAME` 레코드 추가: `partners` → `<계정 또는 조직>.github.io`
2. 저장소 **Settings → Pages → Custom domain**에 도메인 입력 → **Save**
3. 확인이 끝나면 **Enforce HTTPS** 체크

---

## 9. 문제 해결

| 증상 | 확인할 것 |
|---|---|
| 404 페이지가 뜬다 | `index.html`이 저장소 **최상단**에 있는지, Pages Source가 `main` / `/(root)`인지 확인하고 몇 분 더 기다립니다. |
| 화면은 뜨는데 데이터가 없다 | `data/reservations.csv` 경로와 파일명(소문자)을 확인합니다. B 방식이면 정상입니다. |
| 갱신했는데 예전 숫자가 보인다 | Actions 탭에서 배포가 끝났는지 확인하고 강력 새로고침합니다. |
| 내가 올린 엑셀이 다른 PC에서 안 보인다 | 화면에서 올린 데이터는 **그 브라우저에만** 저장됩니다. 모두에게 보이려면 5번처럼 저장소 파일을 교체합니다. |
| 로컬에서 `index.html`을 더블클릭하면 기본 데이터가 안 나온다 | 브라우저 보안 정책 때문입니다. 업로드는 정상 동작하며, GitHub Pages에서는 문제없습니다. |

## 10. 운영 시 알아둘 GitHub Pages 제한

- 사이트 용량 최대 1GB, 월 대역폭 100GB(권장 한도), 빌드 시간당 10회(권장 한도) — 현재 패키지는 약 1.5MB라 여유가 충분합니다.
- GitHub Pages는 **상업용 SaaS 호스팅 용도로는 허용되지 않습니다.** 로드맵 1단계(내부 관리자용)에는 적합하지만,
  3단계(입점사 사장님용 솔루션)는 로그인·권한 관리가 되는 별도 호스팅으로 옮겨야 합니다.
