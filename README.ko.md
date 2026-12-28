<p align="center">
  <a href="README.md">English</a> ·
  <a href="README.ru.md">Русский</a> ·
  <a href="README.zh-CN.md">简体中文</a> ·
  <a href="README.ja.md">日本語</a> ·
  <b>한국어</b> ·
  <a href="README.es.md">Español</a>
</p>

<p align="center">
  <a href="https://whxvreu.github.io/osu-aura/"><b>🌐 Website</b></a>
</p>


<p align="center">
  <img src="assets/readme/ko/hero.png" alt="osu! Aura — osu!standard용 Dynamic Island 오버레이" width="100%" />
</p>

<p align="center">
  <a href="../../releases/latest"><img alt="Release" src="https://img.shields.io/github/v/release/whxvreu/osu-aura?style=for-the-badge&label=release&color=ff4fa3" /></a>
  <a href="../../releases/latest"><img alt="Downloads" src="https://img.shields.io/github/downloads/whxvreu/osu-aura/total?style=for-the-badge&label=downloads&color=5e8bff" /></a>
  <img alt="Platform" src="https://img.shields.io/badge/platform-Windows%2010%20%2F%2011-7c5cff?style=for-the-badge" />
  <img alt="Mode" src="https://img.shields.io/badge/mode-osu!standard-ff6bb5?style=for-the-badge" />
  <img alt="Languages" src="https://img.shields.io/badge/README-6%20languages-4fd1c5?style=for-the-badge" />
</p>

<p align="center">
  <b>osu!standard(osu! stable)용 Dynamic Island 스타일 오버레이:</b> 실시간 PP, 정확도, 콤보, 히트 에러, 오디오 시각화,<br/>
  원클릭 비트맵 검색·다운로드, 프로필, 리더보드, 아일랜드 내 채팅, Discord Rich Presence —<br/>
  전부 게임 위에 표시하며 osu! 파일은 건드리지 않습니다.
</p>

<p align="center">
  <a href="../../releases/latest"><b>⬇ 최신 릴리스 다운로드</b></a>
  &nbsp;·&nbsp; <a href="#설치">설치</a>
  &nbsp;·&nbsp; <a href="#analyzer-20">Analyzer</a>
  &nbsp;·&nbsp; <a href="#조작">조작</a>
  &nbsp;·&nbsp; <a href="#소스에서-빌드">빌드</a>
</p>

<p align="center">
  <img src="assets/readme/ko/gameplay.png" width="100%" alt="플레이 중인 osu! Aura" />
  <br/><sub>플레이 중: 아일랜드가 확장되어 정확도, 콤보, 실시간 PP, 점수, 히트 통계를 표시합니다.</sub>
</p>

---

## 기능

<p align="center">
  <img src="assets/readme/ko/features.png" width="100%" alt="osu! Aura 기능" />
</p>

### Dynamic Island
- **대기 상태:** osu! 상태, 플레이어 이름과 상태, 컴팩트 검색 버튼, 그리고 **선택적 실시간 오디오 시각화**(WebAudio로 osu! 오디오 스트림을 캡처해 게임 내 곡과 동기화).
- **플레이 중:** 아일랜드가 확장되어 정확도 + 등급 링, 콤보, 실시간 PP(이 맵의 증감 포함)와 FC PP, 점수, 300/100/50/miss 카운트, 곡 진행도/시간을 표시합니다. 마우스 호버(0.3–2초, 조절 가능) 시 부드럽게 상세 모드로 전환됩니다.
- **결과/리플레이 화면:** 해당 플레이의 PP, 결과 카드를 클릭하면 이 맵의 Analyzer를 열고, 전체 결과 요약(정확도, 콤보, 점수, PP, Map PP, Mod, 히트, 시간)을 보여줍니다.
- **오버레이 전용:** Aura는 osu! 메모리를 읽어 게임 위에 그리기만 하며 osu! 파일에 쓰지 않습니다.

### 위젯
| 위젯 | 크기 | 내용 |
| --- | --- | --- |
| Accuracy | 148×148 | 정확도 링과 300/100/50/miss 카운터 |
| Grade | 148×148 | 실시간 등급: SS / S / A… |
| Combo | 148×148 | 현재 콤보와 최대 콤보 진행도 |
| Live PP | 176×54 | 플레이 중 실시간 PP, 대기 시 컴팩트 |
| Map PP | 308×112 | 선택한 맵의 획득 PP (SS FC, 현재 Mod 기준) |
| Score | 308×148 | 점수, 정확도, 콤보, 등급 |
| Hit Error · UR | 308×148 | 메모리에서 읽은 히트 에러 그래프, UR, early/late, 평균 |
| Player HP | 308×148 | 아바타, 플레이어 이름, HP 바 |
| Map Progress | 440×112 | 맵, Mod, BPM, 오브젝트 수, 시간, 히트, 등급 |

모든 위젯은 이동·크기 조절·그리드 스냅·표시/숨김이 가능하며 **레이아웃 프로필**(플레이, 방송, 리플레이 등)에 저장할 수 있습니다.

### Analyzer 2.0
**라이브 세션**, **저장된 기록**, **업로드한 임의의 `.osr` 리플레이**를 지원하는 Analyzer 창(런처의 `Analyzer`):
- **리플레이 불러오기:** 세션 카드의 **“Load replay”**를 눌러 `.osr` 선택. 리플레이 MD5로 `osu!\Songs` / `osu!.db`에서 맵을 찾고, 오류는 읽기 쉬운 메시지로 표시합니다.
- **타임라인:** 모든 노트를 판정 색(300/100/50/miss)으로 표시. 드래그/클릭 이동, 재생/일시정지(1× map time), `‹/›` 또는 `←/→`로 노트 이동, `Home/End`, `Space`. 시각화 모드에서는 플레이필드 아래, 테이블/특성 탭에서는 위에 표시됩니다.
- **게임 플레이필드:** 노트가 AR에 따라 미리 나타나고 어프로치 서클이 줄어들며, 히트 또는 50 윈도우 후 사라집니다. 커서와 궤적(전체는 흐리게, 최근은 밝게), 클릭 물결, K1–K4 키 상태 HUD를 표시합니다(리플레이는 실제 키 전환, 라이브는 히트 기반 근사 펄스). “Aim” 모드는 기존 에임 에러 맵을 유지합니다.
- **노트별 테이블과 타이밍 그래프:** OD 윈도우가 표시된 타이밍 그래프, 에임 에러 맵, 필터 가능한 테이블. 행을 클릭하면 타임라인이 이동합니다.
- **통계:** 모집단 σ, UR = 10σ, 평균과 UR의 95% 신뢰구간, p50/p90/p99 |오차|, 부호 기준 early/late, `ok / insufficient_data / no_data` 상태와 데이터 품질 플래그. 추정 카운트를 공식 카운트(리플레이 헤더 / 라이브 메모리)와 비교하고 불일치를 표시합니다.
- **“특성” 탭:** 세션 설명 지표 — 속도(NPS, 5초 피크, 점프 속도), 지구력(고밀도 연속 구간, σ 드리프트), 에임(aimR, 엣지 비율, 미스), 타이밍 정밀도(σ, UR, 편향), 안정성(히트율, 구간별 σ 변동), 맵/입력 조건(AR/preempt, 판정 윈도우, 클릭 빈도/홀드 시간) 및 구간별 표. 0–100 지수는 **휴리스틱 설명 척도**임을 명시하며, 공식 osu! 레이팅이나 검증된 스킬 모델이 아닙니다.
- **기록:** 스키마/지표 버전, 원본 캡처 메타데이터, 노트 잘림 플래그, 구버전 아카이브 마이그레이션/재계산을 포함해 세션을 보관합니다.
- **정직한 한계:** 리플레이 프레임 기반 노트 판정은 추정치(약 60 Hz 프레임 간격)입니다. 라이브 `hit_errors`/시계 의미는 실기 검증이 필요합니다. 슬라이더 틱/끝과 notelock은 아직 완전히 모델링되지 않았습니다. 태블릿 조언은 모델 검증 전까지 권장을 보류합니다.

### osu! 검색·프로필·맵·채팅(아일랜드 내)
검색 패널은 아일랜드나 곡 선택 화면에서 열 수 있습니다:
- **검색:** osu! API v2(자신의 OAuth 앱 키로 인증)로 비트맵, 플레이어, 리더보드, 프로필 검색: 별점, Mod, 상태, BPM, 길이, 점수 미리보기. 맵 카드의 **다운로드**를 누르면 `.osz`를 받아 osu!에 자동으로 가져옵니다.
- **맵:** 맵 페이지에 난이도별 점수, 전체 리더보드, 커버/미리듣기, `.osz` 직접 다운로드, 매퍼 링크.
- **프로필:** 최근 플레이, 최고 기록, 랭크, PP, 정확도, 레벨, 국가, supporter, SS/S/A 등급(silver 포함), 상위 5개 점수.
- **리더보드:** 글로벌 / Performance / Score.
- **채팅:** 브라우저 세션으로 메시지 전송(osu.ppy.sh에서 직접 복사한 `osu_session` 쿠키를 `%APPDATA%\dev.vibecoddd.aura\chat.dat`에 로컬 저장하며 osu.ppy.sh 요청에만 사용). `Enter` 전송, `Shift+Enter` 줄바꿈, `/me ...` 액션; 프로필 링크는 프로필 보기, 맵 링크는 아일랜드 맵 페이지를 열고 “메시지” 버튼으로 PM을 시작합니다.
- `Esc`로 검색 패널을 닫습니다.

<p align="center">
  <img src="assets/readme/ko/search.png" width="100%" alt="비트맵 검색 패널" />
  <br/><sub>검색 패널: 비트맵/플레이어 필터와 원클릭 <code>.osz</code> 다운로드</sub>
</p>

<table>
<tr>
<td width="50%"><img src="assets/readme/ko/mappage.png" alt="비트맵 페이지와 리더보드" /></td>
<td width="50%"><img src="assets/readme/ko/profile.png" alt="플레이어 프로필" /></td>
</tr>
<tr>
<td align="center"><sub>비트맵 페이지: 난이도, 평가, 리더보드</sub></td>
<td align="center"><sub>플레이어 프로필: 랭크, 통계, 최고 기록</sub></td>
</tr>
<tr>
<td width="50%"><img src="assets/readme/ko/ranking.png" alt="글로벌 리더보드" /></td>
<td width="50%"><img src="assets/readme/ko/light.png" alt="라이트 팔레트" /></td>
</tr>
<tr>
<td align="center"><sub>리더보드: Performance / Score 필터</sub></td>
<td align="center"><sub>라이트 테마: 맵 배경에 맞춰 팔레트 적응</sub></td>
</tr>
</table>

### Discord Rich Presence
- 현재 활동 표시: 맵(`Artist - Title [Difficulty]`, `97.42% · 523x · 214pp`), 경과 시간, 곡 선택/결과 상태와 맵 커버.
- **큰/작은 활동 이미지는 Aura 로고 / 현재 상태를 사용합니다.**
- **osu! Rich Presence 억제:** Aura는 osu! 설정에 `DiscordRichPresence = 0`을 기록하고(백업 후 종료 시 복원) Aura의 Presence만 표시합니다. 옵션을 끄면 원래대로 돌아갑니다.
- 기본 Application ID는 `1584567020026859583`이며 설정에서 변경할 수 있습니다.

### 레이아웃 편집기와 프로필
- **Ctrl+Alt+O**(또는 트레이 → Edit layout): 위젯 드래그, 핸들로 크기 조절, 그리드 스냅. 이동 중 **Alt**로 가이드라인, **Shift**로 수평선만 스냅, **Alt+Shift**로 수직선만 스냅.
- **프로필**은 용도별로 위젯 위치/크기/표시를 저장합니다(플레이, 방송, 리플레이).
- 레이아웃과 프로필은 `%APPDATA%\dev.vibecoddd.aura\layout.json`에 저장되고(WebView localStorage에도 미러), 업데이트해도 위젯 위치가 초기화되지 않습니다.

### 자동 업데이트
시작 시 GitHub Releases 확인(런처 → 설정 → 업데이트 확인에서 수동 확인도 가능). 새 버전이 있으면 포터블 `.exe`를 내려받아 SHA-256 검증 후 교체하고 재시작합니다. `osu-aura-overlay.exe`를 직접 받아 포터블로 실행할 수도 있습니다.

---

## 설치

1. [Releases](../../releases/latest)에서 **`osu-aura-setup.exe`**를 받아 실행합니다(사용자 설치, 관리자 권한 불필요).
2. osu!를 먼저 실행하고 Aura를 실행합니다. 오버레이는 osu!를 자동으로 찾습니다(`osu!.exe`, 레지스트리, `OSU_DIR`, 표준 경로, 대체 `H:\osu!`).
3. osu! API 기능(검색/프로필/리더보드/채팅/맵 다운로드)을 쓰려면 검색 패널이 요청할 때 OAuth 앱 키를 입력합니다:
   - [osu.ppy.sh → Account → OAuth Applications](https://osu.ppy.sh/home/account/edit)에서 OAuth 앱을 만들고 Redirect URI를 `http://127.0.0.1:17372/callback`으로 설정;
   - **Client ID**와 **Client Secret**을 Aura에 붙여넣으면 로컬 서버로 인증하고 토큰을 `%APPDATA%\dev.vibecoddd.aura\oauth.json`에 로컬 저장합니다.
4. **런처 → 설정**(`Ctrl+Alt+O`)에서 레이아웃, 언어(러시아어 / 영어), Discord RP, osu! 플레이어 프로필을 설정합니다.

**요구 사항:** Windows 10/11 x64, osu! stable 설치.

---

## 조작

| 동작 | 방법 |
| --- | --- |
| 레이아웃 편집기 | `Ctrl+Alt+O` 또는 트레이 → Edit layout |
| 편집기 / 검색 닫기 | `Esc` |
| 이동 중 스냅 | `Alt` 누른 채 |
| 수평선만 스냅 | `Shift` 누른 채 |
| 수직선만 스냅 | `Alt+Shift` 누른 채 |
| 검색 열기 | 아일랜드 또는 검색 버튼 클릭 |
| Analyzer 타임라인 | 트랙 드래그/클릭, `←/→` 노트 이동, `Space` 재생/정지, `Home/End` |
| 임의 리플레이 불러오기 | Analyzer → “Load replay” → `.osr` 선택 |

---

## 소스에서 빌드

Node.js 20+, Rust(stable, MSVC 툴체인), Windows Build Tools 필요.

```bat
npm install
npm run tauri build
```

포터블 exe: `src-tauri\target\release\osu-aura-overlay.exe`; 설치 프로그램: `src-tauri\target\release\bundle\nsis\`.

프로젝트 구조:
- `src-tauri/src/osu/` — osu!.exe 메모리 리더(AOB 시그니처, `Ruleset`, `Beatmap`, gameplay, results);
- `src-tauri/src/pp_engine.rs` — `rosu-pp`: 별점, 라이브/FC PP, Map PP;
- `src-tauri/src/theme.rs` — 팔레트, 배경/오디오 추출;
- `src-tauri/src/osu_api.rs` — OAuth 2.0, osu! API v2(검색, 프로필, 리더보드, `.osz` 다운로드), `osu_session` 기반 아일랜드 채팅;
- `src-tauri/src/analyzer/` — Analyzer 코어: 비트맵 파서/stable 판정 윈도우, legacy 리플레이 디코더, 라이브 세션, 통계, 기록, 태블릿 감지, 특성 데이터;
- `src-tauri/src/discord.rs` — Discord Rich Presence(IPC);
- `src-tauri/src/updater.rs` — GitHub Releases 자동 업데이트;
- `src-tauri/src/input.rs`, `hub.rs`, `lib.rs` — 오버레이 상태 루프, 메모리 읽기, 창, 트레이;
- `src/` — React + TypeScript + Vite 프론트엔드(Dynamic Island, 위젯, 편집기, 프로필, 검색, 채팅, RU/EN i18n, Analyzer / 타임라인 / 특성).

---

<p align="center">
  <a href="README.md">English</a> ·
  <a href="README.ru.md">Русский</a> ·
  <a href="README.zh-CN.md">简体中文</a> ·
  <a href="README.ja.md">日本語</a> ·
  <a href="README.es.md">Español</a>
</p>

<p align="center"><sub>osu! / ppy와 무관합니다. osu!standard용 · <a href="../../releases/latest">Releases</a> · <a href="../../issues">Issues</a></sub></p>
