# osu! Aura Analyzer — forensic-аудит и заключение

**Дата:** 2026-12-28  
**Область:** существующая реализация Analyzer (live, replay, история, tablet advisor) в osu! Aura.  
**Режим:** только чтение и анализ; исходный код проекта на этом этапе не изменялся.  
**Среда:** Windows, osu!stable (osu!standard), Rust/Tauri 2, React/TypeScript, rosu-pp.

> Главный вывод: **текущие метрики Analyzer нельзя считать достоверными**. Часть из них — корректные по форме арифметические агрегаты поверх **непроверенных и в ряде случаев ошибочных входных данных** (сопоставление hit error с объектами, парсинг replay-кадров, окна judgement, курсор). Отдельные метрики (edge/not reached/timing-причины, tablet advice) являются **эвристиками/интерпретациями**, а не измеренными фактами. Ниже это разделено на наблюдаемые данные, производные вычисления и гипотезы.

---

## 0. Методика и система доказательств

Использованы только:

1. Исходники репозитория (`git` HEAD `18c6c9f`, коммит «Analyzer + launcher windows…»): `src-tauri/src/analyzer/*`, `osu/reader.rs`, `hub.rs`, `model.rs`, `input.rs`, `lib.rs`, `src/components/Analyzer*`, `src/components/Widgets.tsx`, `src/analyzerText.ts`, `src/types.ts`, `src/api.ts`, `src/mock.ts`.
2. Документация правил osu!standard (osu! wiki, Overall difficulty): формулы hit window, округление stable, эффекты EZ/HR/DT/HT, slider leniency и ScoreV2.
3. Референсная реализация декодера legacy-реплеев `ppy/osu` (`LegacyScoreDecoder.cs`) — семантика кадров, `-12345`, dummy-кадров, отрицательных дельт и offset старых карт.
4. Пять реальных `.osr` из локальной папки `H:\osu!\Replays` (только чтение): декомпрессия LZMA и разбор кадров отдельным Python-скриптом (не кодом Analyzer). Результаты — в разделе 7.

Статусы достоверности в документах:

- **O — observed:** значение непосредственно прочитано из источника (память, `.osr`, `.osu`, ОС).
- **D — derived:** воспроизводимое вычисление из O по явной формуле.
- **I — interpretation:** объяснение/ярлык, не доказанное измерением.
- **H — hypothesis:** предположение, требующее проверки.
- **VERIFIED / UNVERIFIED / WRONG / NOT COMPUTABLE** — подтверждено / не подтверждено / противоречит источнику или правилам / невозможно получить из доступных данных.

---

## 1. Краткое заключение

1. **Live-пайплайн не имеет доказанного соответствия «hit error → объект карты».** Сопоставление делается жадным указателем по времени с допуском ±15 мс (`live.rs:426-460`) при допущении, что список `hit_errors` из памяти — это ровно по одному целочисленному значению на каждый следующий hit object в порядке карты. Семантика этого списка в osu!stable кодом/тестами не подтверждена; нет сверки с памятью-счётчиками `hit300/hit100/hit50/hit_miss`, нет обработки слайдеров (хвосты/тики), спиннеров, notelock, ScoreV2, пауз/ретраев. Любая ошибка здесь портит `timing_ms`, `aim_*`, `peak_speed`, `verdict`, `reason`, `UR`, `sigma`, `late/early`, `edge` и `advice` одновременно.
2. **Replay-пайплайн не является точным декодером stable.** Игнорируются/неверно обрабатываются специальные кадры stable (`-12345` seed, dummy-кадры `(256,-500)`, отрицательные дельты, обратный ход времени), не учитывается `beatmapOffset` старых карт (< v5), а `timing_ms` восстанавливается по кадрам, которые в реальных реплеях идут с шагом ~16–17 мс (60 Гц), из-за чего ошибка тайминга квантуется десятками миллисекунд. Плюс хедерные счётчики попаданий подменяют итоговые `notes/hits/misses`, но не таблицу нот и не производные метрики.
3. **Judgement-правила stable реализованы неверно/неполно.** Окна `80−6·OD`, `140−8·OD`, `200−10·OD` взяты в «map-time» без масштабирования скоростью DT/HT (реальные окна при DT на 33% короче, при HT на 33% длиннее), без правила stable `hit error < round(window)` (окно до 0.5 мс короче), без slider leniency (слайдер в пределах 50-окна даёт 300, кроме ScoreV2), без слайдеров/спиннеров/концов/тиков и notelock.
4. **Все пространственные метрики — приближённые, с неподтверждённой привязкой к времени нажатия и координатной системе.** Live берёт `GetCursorPos` из отдельного потока (номинально 4 мс, фактически зависит от таймера ОС), пересчитывает экран → playfield по жёстко зашитой формуле `cursor::to_osu` (без проверки DPI/разрешений/оконного режима), а момент нажатия восстанавливает из `audio_time/play_time` с точностью тика 33 мс и допуском ±15 мс. Replay берёт позицию из кадра нажатия без интерполяции, с шагом ~16 мс. Отсюда `aim_px/aim_r/aim_dx/aim_dy/peak_speed` не могут считаться точными измерениями.
5. **Tablet Advisor математически и эмпирически не обоснован.** Он смешивает несовместимые величины (средняя геометрическая скорость перехода между целями `jump_dist/jump_time` и 90-й перцентиль мгновенной скорости курсора `peak_speed`), применяет произвольные пороги (0.55/0.45, 0.30, 0.85R, ±8 мс, 40 нот) и делает причинные утверждения («рука не успевает», «точности не хватает») по корреляциям без модели, доверительных интервалов и abstain-условия. Рекомендация «уменьшить/увеличить область» не проверялась ни на одной сессии.
6. **История и агрегация смешивают несовместимые/усечённые данные.** Хранятся только summary+notes (до 4000 последних нот), без версии метрик, карты MD5, разрешения, tablet area на момент сессии, источника/качества; summary при усечении перестаёт соответствовать notes; при чтении советы перезаписываются текущим агрегатом по всем сессиям, а `analyze_latest` при отсутствии реплея нужной карты молча берёт **самый новый .osr другой карты**.
7. **Тестирование недостаточно:** 4 юнит-теста (один `#[ignore]` симуляция, один зависит от локальной папки `H:\osu!\Replays` и не проверяет числа), нет фикстур `.osr`, нет golden-тестов кадров/окон/границ/слайдеров/DT/HT/ScoreV2/пауз/пропусков, нет сверки с реальными результатами osu!stable.
8. **Есть эксплуатационные проблемы:** `analyze_latest_replay`, `detect_tablet_area`, `analyzer_report` — синхронные команды с тяжёлым I/O (скан до 40 000 `.osu` и MD5-хеширование, LZMA-декомпрессия, чтение памяти) — потенциальное зависание UI; `AnalyzerBody` опрашивает отчёт и историю каждые 900 мс.

---

## 2. Часть 1. Inventory — полный перечень и цепочка данных

### 2.1. Сводная цепочка

```
osu!.exe память ──(osu/process.rs + osu/reader.rs: AOB-сигнатуры, чтение i32-списка hit_errors, play_time/audio_time, mods, map meta)──┐
                                                                                                                                    ▼
CPU/ОС курсор ──(analyzer/cursor.rs: поток 4 мс, GetCursorPos, ClientRect, to_osu)──────────────────────────────────────────────► analyzer/live.rs
                                                                                                                                       │
.osu файл ──(analyzer/beatmap.rs: parse → HitObject {time/speed, x, y, kind, radius}, win300/100/50, speed, OD, CS)──────────────────►│
                                                                                                                                       ▼
.osr файл ──(analyzer/replay.rs: parse_osr → LZMA → parse_frames → presses/track → analyze_frames)──────────────────────────────► model::{AnalyzerNote, Analyzer}
                                                                                                                                       │
tablet area ──(analyzer/tablet.rs: detect / manual)──► live::summarize → summarize() → tablet::advise/advise_refs ──────────────────►│
                                                                                                                                       ▼
history.rs (analyzer_history.json) ◄─ archive_session / replay_view ◄─ live::analyzer_report / analyzer_history_get / analyze_latest_replay
                                                                                                                                       ▼
hub.rs Snapshot.analyzer ──(Tauri state emit, 33 мс в игре / 200 / 500 мс)──► React: Widgets.tsx (AnalyzerWidget, HitErrorWidget), DynamicIsland (AnalyzerBody), AnalyzerWindow → AnalyzerBody/AnalyzerViz/analyzerText
```

### 2.2. Backend (Rust, `src-tauri/src/`)

| Слой | Файл / строки | Функции, типы | Назначение и замечания |
|---|---|---|---|
| Регистрация | `lib.rs:1,125,186-196`; `tauri.conf.json` (окно `analyzer`); `capabilities/analyzer.json` | `mod analyzer`, `analyzer::cursor::spawn()`, команды `analyzer_report`, `analyzer_reset`, `analyzer_use_live`, `analyzer_history`, `analyzer_history_get`, `analyze_latest_replay`, `set_tablet_area`, `detect_tablet_area`, `open/minimize/hide_analyzer` | Analyzer включён в `Snapshot.analyzer`; окно Analyzer отдельное Tauri-окно `index.html?view=analyzer` |
| Память процесса | `osu/process.rs` (`read_i32_list`, `scan_many`, `read_dotnet_string`); `osu/reader.rs:7-70, 531-567, 620-652` | `SIGS`: `PlayTime`, `AudioTime`, `MenuMods`, …; `TAG_DEFS`: `hit_errors` = `[[[Ruleset + 0x64] + 0x38] + 0x38]`, `audio_time` = `[AudioTime + 0x1E]`, `play_time` = `[PlayTime + 0x5]`, `retries` = `[Base - 0x33] + 0x8`; `read_gameplay` читает `.NET List<int>` до 20 000 элементов; `read_result`; `read_state` перечитывает часы после снимка ошибок | `PlayTime`/`AudioTime` помечены `required=false` → могут отсутствовать; семантика `hit_errors` (что именно лежит в списке, знак, единицы, включаются ли слайдер-тики/промахи) в коде не задокументирована и не проверяется. `read_i32_list` предполагает layout List<int>: items `+4`, count `+12`, данные `items+8` |
| Модель | `model.rs:116-237` | `TabletAreaPrefs` (+`valid` 5..600 мм), `AnalyzerNote`, `TabletAdvice`, `Analyzer`, `AnalyzerReport`, `DetectResult`, `Snapshot.analyzer` | `AnalyzerNote`: `timeMs, kind, x, y, timingMs?, aimPx?, aimR?, aimDx?, aimDy?, jumpDist, jumpTime, peakSpeed?, verdict, reason`. `Analyzer`: summary + `last`, `recent` |
| Beatmap | `analyzer/beatmap.rs:3-164` | `ObjKind {Circle, Slider}`, `HitObject`, `ParsedMap`, `speed_for_mods`, `radius_for_cs`, `parse` | Парсит только `[General] Mode`, `[Difficulty] CircleSize/OverallDifficulty`, `[HitObjects]` (круги и слайдеры; спиннеры пропускаются: `116-118`). Время объектов делится на `speed` (1.5 DT/NC, 0.75 HT). Окна `(80−6·OD).max(10)`, `(140−8·OD).max(win300+10)`, `(200−10·OD).max(win100+10)`. Радиус `(54.4−4.48·CS).max(8)`. CS/OD: HR ×1.3/×1.4 (CS/OD cap 10), EZ ×0.5 |
| Курсор | `analyzer/cursor.rs:1-264` | `Sample {t: Instant, x, y}`, `ClientRect`, `spawn` (поток `aura-cursor`, `sleep(4ms)`, ring 2048), `nearest(target,max_ms)`, `between(from,to)` (cap 512, обрезает с начала), `client_rect(pid)` (самое большое видимое окно процесса), `to_osu`, `to_screen` (`oy = (h-sh)*0.75 − 16*scale`), `osu_at` | Нет высокоточного таймера/ожидания, нет DPI-awareness проверки, нет валидации, что окно — игровое поле; формула placement объявлена «verified against Aether aim mapping» без доказательств в репозитории |
| Live-сессия | `analyzer/live.rs:48-95, 115-483` | `AnalyzerSession`, `Feed`, `begin`, `reset_notes`, `record_miss`, `record_hit`, `will_restart`, `handle`, `summary`, `report`, `summarize` | `handle` получает новые `hit_errors[start..]` и сопоставляет с `map.objects[next_index]`. `clock_of(f) = audio_time ?? play_time`. `instant_before(now, clock, event_time)` переводит время события в `Instant` вычитанием разницы в мс из `now`. Misses: объекты, чьё время < `hi_base − win50 − 70`. |
| Синхронизация/цикл | `hub.rs:911-1149, 1195-1224`; `reader.rs:636-641` | `spawn_state_loop`, `Feed { play_time, audio_time, retries, mods, folder, osu_file, map_md5, map_title, hit_errors, now: read_at, pid }` | Цикл 33 мс в игре / 200 мс в меню / 500 мс офлайн. `read_at` берётся после чтения состояния. Analyzer вызывается только при `status == 2 && snap.map.is_some()`. |
| Replay | `analyzer/replay.rs:1-902` | `ReplayHeader`, `Br`, `parse_osr`, `decompress_replay`, `Frame`, `parse_frames`, `find_map` (`osu!.db` эвристика + скан MD5 до 40k файлов), `analyze_frames` (presses/track), `track_nearest`, `peak_between`, `public_accuracy`, `analyze_file`, `analyze_latest`, `load_frames` | `parse_frames` режет декомпрессированный текст по любым не-числовым символам; `delta<0` добавляет время, но кадр не попадает в track/press и меняет `prev_keys`. `analyze_frames`: rising edge `keys & 0x0F`, матчинг press ↔ следующий объект в [time−win50, time+win50]. `analyze_file` перезаписывает summary hits/misses/notes хедером OSR, если `header_total>0`. `analyze_latest` ищет md5 в 40 последних `.osr`, иначе берёт самый новый `.osr` |
| Агрегация | `live.rs:115-192` (`summarize`), `hub.rs:984-994` | `hits`, `timed`, `timing_mean/sigma`, `ur = sigma*10`, `aims`, `aim_p90`, `late/early_share`, `edge_share`, `recent` (12), `last`; отдельно в `hub.rs`: `calc_ur(last10)` | `summarize` вызывается и для live, и для replay; в replay часть полей перезаписывается в `replay.rs:761-783`. `Hub` дополнительно считает `gameplay.ur` по последним 10 ошибкам памяти |
| Tablet Advisor | `analyzer/tablet.rs:1-170, 172-579` | `advise`, `advise_refs`, `percentile`, `clamp01`, `detect_otd`, `json_area_like`, `find_area_in_json`, `detect_otd_settings`, `detect_osu_cfg_in`, `numbers_in`, `detect` | `speed_pressure`, `precision_pressure`, коды `no_area/collecting/keep/shrink/enlarge/balanced`; автоопределение OTD JSON/settings/log и osu! cfg |
| История | `analyzer/history.rs:1-112`; `live.rs:505-572, 830-856`; `hub.rs:107-108` | `AnalyzerHistory {next_id, sessions}`, `SessionRecord {id, saved_at, summary, notes}`, `push`, `entries`, `get`, `load/save`; `archive_session`, `build_advice`, `advice_fresh`, `advice_cached` | `analyzer_history.json` в app config; `MAX_SESSIONS=16`, `MAX_NOTES_PER_SESSION=4000`, `MIN_NOTES_TO_ARCHIVE=10`; advice считается по всем сессиям + live + replay |
| Прочее | `pp_engine.rs::parse_osu_meta`, `mods_to_string`; `demo.rs`; `input.rs` (GetCursorPos для overlay-интерактива — отдельный контур) | используются replay.rs для имени карты/строки модов; демо-ноты `demo_notes` помечены `source="demo"` | `parse_osu_meta` — второй независимый парсер `.osu` (только метаданные) |

### 2.3. Frontend (`src/`)

| Слой | Файл / строки | Компоненты/функции | Что делает |
|---|---|---|---|
| Контракты | `types.ts:83-223` | `AnalyzerNote`, `AnalyzerSummary`, `AnalyzerReport`, `TabletAdvice`, `AnalyzerHistoryEntry`, `DetectResult`, `EMPTY_ANALYZER`, `EMPTY_ADVICE` | TS-зеркало Rust-структур (camelCase) |
| API | `api.ts:461-554` | `getAnalyzerReport`, `getAnalyzerHistory`, `getAnalyzerHistorySession`, `resetAnalyzer`, `setTabletArea`, `detectTabletArea`, `analyzeLatestReplay`, `useLiveAnalyzer`, `open/minimize/hideAnalyzer` | Вызовы Tauri-команд; в браузерном превью — `mockAnalyzerReport()` |
| Мок | `mock.ts:238+` | `mockAnalyzer(errorLog, now)` | Синтетические `recent/last/summary` для dev-превью |
| Виджет | `components/Widgets.tsx` (`HitErrorWidgetImpl`, `AnalyzerWidgetImpl`) | `snapshot.gameplay.hitErrors.slice(-40)`, `gameplay.ur`, `snapshot.analyzer` | HitError: early/late/avg по 40 ошибкам, полоса ±60; Analyzer: последний тайминг/аим, strip 12 нот, σ/UR/aim, строка совета |
| Окно | `components/AnalyzerWindow.tsx` | `AnalyzerWindow` | Рамка окна `view=analyzer`, кнопки minimize/hide |
| Тело UI | `components/AnalyzerBody.tsx:171-775` | `AnalyzerBody` | Опрос `getAnalyzerReport`+`getAnalyzerHistory` каждые 900 мс; выбор истории; фильтры (`late >8`, `early <-8`, `edge` = reason или aimR>0.85); таблица; карточки; ввод/сброс/детект области; советы и pressure-бары |
| Визуализация | `components/AnalyzerViz.tsx:126-428` | `TimingChart`, `AimMap`, `AnalyzerViz` | График timing (зоны `win300/100/50`), карта ошибок прицела (круг-нота + вектор до курсора, радиус восстанавливается из `aimPx/aimR` или 26 px), панель фактов |
| Тексты/интерпретации | `analyzerText.ts` | `adviceHeadline`, `adviceWhy`, `sourceLabel`, `signed`, `fmtMm` | Формирует причинные формулировки советов («Рука не успевает…», «Точности не хватает…»), проценты pressure |
| Встраивание в остров | `components/DynamicIsland.tsx` | `AnalyzerBody` в панели острова, кнопка «Проанализировать реплей» → `api.analyzeLatestReplay()`, `analyzerOpen`, ошибки | Показывает Analyzer в острове/окне |
| Регистрация | `store.ts` (`analyzer` widget id/размер), `App.tsx` (`AnalyzerWidget`), `main.tsx` | маршрут `?view=analyzer` | — |

### 2.4. Внешние источники/зависимости

- **osu!stable память**: hit errors, audio/play clock, mods, status, beatmap metadata (folder/osu_file/md5/title), counts (`hit300/100/50/miss`), score/combo. `hit_errors` — единственный per-hit источник ошибок в live.
- **ОС**: `GetCursorPos`, `GetClientRect`/`ClientToScreen`, `EnumWindows`.
- **Файлы**: `.osu` (парсится Analyzer-парсером), `.osr` (LZMA + текстовые кадры), `osu!.db` (эвристический поиск имени `.osu` по MD5), `analyzer_history.json`, `settings.json` (`tablet_area`).
- **Правила osu!standard**: в коде не реализованы полностью (см. раздел 5).

---

## 3. Часть 2. Metric Audit — краткая сводка

Полная таблица по каждому полю/метрике — в **`ANALYZER_METRICS.md`**. Здесь — ключевые выводы; ни одна метрика не имеет подтверждённой корректности на реальных данных.

| Метрика | Источник/функция | Формула (факт) | Статус | Главная проблема |
|---|---|---|---|---|
| `timing_ms` (live) | `reader.rs::read_gameplay` (`hit_errors` i32) → `live.rs::handle/record_hit` | значение элемента списка памяти как ms; `Some(err)` | **UNVERIFIED** | не доказано, что элемент = ошибка именно этого объекта; знак/единицы/состав списка не проверены; квант 1 мс; при несовпадении порядка — сдвиг всех нот |
| `timing_ms` (replay) | `replay.rs::parse_frames/analyze_frames` | `t_press_frame − obj.time_ms`, `round(0.1)` | **UNVERIFIED / приблизительно** | шаг кадров ~16–17 мс; нет интерполяции; спецкадры/отрицательные дельты; `beatmapOffset` <v5 не учтён |
| `aim_px`, `aim_r`, `aim_dx`, `aim_dy` | live: `cursor::osu_at(press_instant, 45)` / miss 60 мс; replay: позиция кадра нажатия / `track_nearest` 120 мс; `record_hit/record_miss/analyze_frames` | `√(dx²+dy²)`; `aim_px/radius`; `dx=cx−obj.x`; `dy=cy−obj.y`; радиус `54.4−4.48·CS` (с HR/EZ) | **UNVERIFIED (Spatial approximate)** | привязка Instant↔игровое время с точностью тика 33 мс и ±15 мс; `GetCursorPos`/`to_osu` без DPI/режимов; replay без интерполяции; miss измеряется в номинальное время объекта, а не в момент промаха |
| `verdict` (300/100/50/miss) | `live.rs::record_hit/handle`; `replay.rs::analyze_frames` | live: `abs(err)≤win300/win100/win50`; replay: press в `obj±win50`, затем те же пороги; иначе miss | **WRONG/UNVERIFIED** | окна без speed-scaling DT/HT и stable-rounding; нет slider leniency/ScoreV2/notelock; press вне круга в replay всё равно «попадание»; live verdict не сверяется с `hit300/100/50/miss` памяти; spinners/slider tails отсутствуют |
| `win300/100/50` | `beatmap.rs::parse` | `HR: OD×1.4 cap10; EZ: OD×0.5`; `(80−6OD).max(10)`; `(140−8OD).max(win300+10)`; `(200−10OD).max(win100+10)`; время объектов `/speed` | **частично неверно** | нет деления окон на `speed` (DT 1.5 / HT 0.75); нет stable rounding (`hit error < round(window)`); дефолт 32/76/120 при отсутствии карты; f32-сравнения |
| `reason` (`edge/late/early/not_reached/timing`) | `record_hit/record_miss`; `analyze_frames` | hit: `aim_r>0.85` → edge, иначе `err>8` late / `err<−8` early; miss: `aim_px>radius×1.10` → not_reached, иначе timing; нет курсора → unknown | **INTERPRETATION (не доказано)** | пороги 0.85R/1.10R/±8 мс произвольны; edge перекрывает late/early; miss-«timing» при курсоре в центре не отличает отсутствие нажатия/notelock/слайдер; not_reached не доказывает причину |
| `jump_dist`, `jump_time` | live/replay (`record_hit/miss`, `analyze_frames`) | расстояние между центрами предыдущего и текущего объектов (osu px); `Δ time_ms` (ms) | **D (геометрия карты), не метрика игрока** | считается по центрам объектов, не по курсору; слайдер представлен только головой (не концом/длиной); спиннеры выброшены; первый объект 0; при mid-map attach/пропусках — предыдущий объект может быть некорректен |
| `peak_speed` | live: `peak_speed_between` (кольцо курсора); replay: `peak_between` (кадры) | `max(√(dx²+dy²)/dt)` между соседними сэмплами/кадрами в интервале от предыдущего нажатия/мисса до текущего; фильтр `dt≥1 мс`, `v<30000`, порог `>50`; round 0.1; ед. osu px/s | **UNVERIFIED, приблизительно** | live: окно Instant вычислено косвенно, кольцо/`between` cap 512, sleep 4 мс не гарантирован; replay: шаг 16–17 мс, хорды кадров; live miss обновляет `prev_press_instant`, replay — нет (несогласованность); паузы/телепорты не фильтруются |
| `timing_mean`, `timing_sigma`, `UR` | `live.rs::summarize`; `hub.rs::calc_ur` (виджет) | mean, population σ по `timing_ms` hits; `UR = σ×10` (round 0.01) | **D поверх UNVERIFIED** | вход = ошибочный timing; population vs sample не сверено с определением stable/сообщества; live=целые мс, replay=кадры; Analyzer UR ≠ UR виджета (разные выборки: все попадания vs последние 10 ошибок памяти); в HitError UI UR подписан «ms» |
| `early_share`, `late_share` | `summarize`/`advise_refs` | доля `timing > 8 мс` / `< −8 мс` среди hits с timing | **I/H** | порог 8 мс фиксирован и не связан с OD/окнами; мёртвая зона (−8..8) не входит ни в early, ни в late; суммы ≠ 1; зависит от ошибочного timing |
| `aim_mean_r`, `aim_p90_r`, `edge_share` | `summarize` | среднее `aim_r` по hits; nearest-rank p90 (`round((n−1)·0.9)`); доля hits с `aim_r > 0.85` | **I/H** | misses исключены из всех aim-метрик → смещение (промахи у края не учитываются); порог 0.85R — эвристика; шум курсора/привязки времени; в UI подписано «Попаданий у края» |
| `speed_pressure`, `precision_pressure` | `tablet.rs::advise_refs` | speed: для всех нот с `1<jump_time<2000, jump_dist>5`: `req=jump_dist/(jump_time/1000)`; `vmax=p90(peak_speed у 300-хитов, иначе у всех hits)`; `clamp01((req/vmax−0.55)/0.45)`; mean. precision: mean по hits `clamp01((aim_r−0.30)/0.55)` + 1.0 за каждый miss с `reason="not_reached"` | **I/H (не валидна)** | сравниваются разные физические величины (средняя скорость «цель→цель» и мгновенный пик курсора); пороги произвольны; misses влияют на precision только через эвристику; нет модели планшета/сенсы/DPI; агрегирует несовместимые сессии |
| `advice.code/rec_w/rec_h/delta_pct` | `tablet.rs::advise_refs` | `no_area` если нет области; `collecting` если `<40` нот; `high_speed/prec = pressure>0.30`; оба → balanced (factor 1); `high_speed && speed≥prec` → shrink `factor=1−clamp((sp−0.30)·0.45+0.03, 0.04, 0.15)`; иначе `high_prec` → enlarge `factor=1+clamp((pp−0.30)·0.45+0.03, 0.04, 0.15)`; иначе keep; `rec = round1(area×factor)` | **I/H** | нет проверки причинности и предсказательной силы; нет доверительных интервалов/abstain; пропорции/aspect не проверяются (код `aspect` никогда не выставляется); `early_share` в advice не используется; совет в UI причинный («рука не успевает», «точности не хватает») |
| `notes/hits/misses` | live `summarize`; replay `analyze_file` | live: `notes=notes.len`, `hits=!miss`, `misses=notes−hits`; replay: при `header_total>0` перезапись на `hits=hdr.300+hdr.100+hdr.50`, `misses=hdr.miss`, `notes=header_total` | **частично неверно/несогласовано** | live не сверяется с `hit300/100/50/miss` памяти; replay хедер и `notes[]` (без спиннеров/хвостов) могут расходиться; `notes`–`hits` не совпадает с `notes[]`; остановка по `end_t`; нет обработки «quit/failed» иначе чем обрыв |
| `last/recent` | `summarize` | последняя нота; последние 12 | D | зависят от ошибочных notes; `last` остаётся после завершения сессии |
| HitError widget (`gameplay.hitErrors`, `early/late/avg`, `UR`) | `hub.rs:984-994`; `Widgets.tsx HitErrorWidgetImpl` | последние 48 (срез) / 40 (виджет) i32 ошибок; `early=e<0`, `late=e>0`, `avg=Σe/n`; `ur=calc_ur(last10)=populationσ×10` | **UNVERIFIED** | напрямую сырой список памяти без привязки к объектам; «EARLY/LATE» — просто знак последних 40 ошибок; ±60 clamp; UR по 10 ошибкам; не совпадает с Analyzer UR |
| `accuracy` (replay) | `replay.rs::public_accuracy` | `((300·n300+100·n100+50·n50)/(300·(n300+n100+n50+nmiss)))·100`, round 2 | **D (формула верна), вход — хедер** | хедерные counts доверяются без проверки; live summary всегда `accuracy=0`, `score=0` |
| Auto-detect tablet area | `tablet.rs::detect_*` | эвристический обход JSON OTD / settings.json / логов; `numbers_in` по osu!*.cfg | **UNVERIFIED** | может найти не тот объект/профиль/файл; не проверяет активный режим; для osu! cfg берёт `nums[2], nums[3]` как width/height без вычитания начала координат; автосохранение в prefs без подтверждения |

> **Подтверждённых метрик нет** (ни одна не прошла валидацию против реальных результатов osu!stable и эталонного декодера). Формально верные формулы (среднее, СКО, accuracy, dist) не делают результат корректным из-за входных данных.

---

## 4. Часть 3. Live vs Replay

### 4.1. Что реально доступно

| Данные | Live (osu!stable память) | Replay (`.osr` + `.osu`) |
|---|---|---|
| Время объекта | пересчитанное из `.osu`: `time_ms = raw_ms / speed` | то же (без учёта `beatmapOffset` для version < 5) |
| События нажатий | **нет** прямого списка нажатий; только `hit_errors` (список i32) + память-счётчики | rising edge `keys & 0x0F` в кадрах; кнопки маскируются; нет отпусканий как событий (только изменение состояния по кадрам) |
| Ошибка тайминга | элемент `hit_errors[i]` (целое, предполагаемые мс) | `время_кадра_нажатия − время_объекта`; кадры ~16–17 мс (60 Гц) + *нерегулярные мелкие интервалы*, округление delta до int |
| Позиция курсора в момент нажатия | `GetCursorPos` в отдельном потоке каждые ~4 мс + пересчёт экран→playfield; Instant ↔ game clock не прямая | x,y из кадра нажатия (без интерполяции); координаты уже в osu px; кадры `(256,-500)` — dummy; `-12345` — seed |
| Позиция курсора при промахе | ближайший сэмпл к номинальному времени объекта (60 мс) | ближайший кадр к номинальному времени объекта (120 мс) |
| Judgement | **нет per-object judgement из stable**; вывод из `hit_errors` по окнам | **нет per-object judgement в `.osr`**; только суммарные счётчики хедера; per-object — реконструкция по press-событиям |
| Счёт/accuracy/моды/игрок | доступны в памяти (score, counts, mods, player_name), но `summarize` их не использует (кроме mods для parse) | из хедера `.osr`; `max_combo` игнорируется |
| Карта | `folder`, `osu_file`, `md5`, title/artist/version из памяти; `.osu` читается с диска | MD5 → поиск `.osu` в `osu!.db` (эвристика) или перебор до 40 000 файлов |
| Часы | `audio_time` (если найден AOB) иначе `play_time`; unknown clock domain/rate относительно map time и Instant | собственные суммарные дельты кадров; старт с 0 + отрицательные дельты (стабильный timeline stable) |

### 4.2. Что реконструируется и что приблизительно

- **Реконструируется:** live — какие объекты «пропущены» (по отсутствию hit error к cutoff), примерный объект для новой ошибки (±15 мс), позиция курсора в расчётный момент; replay — порядок нажатий/позиция нажатия, промахи как отсутствие press в окне, локальные ошибки/скорость.
- **Приблизительно:** все временные привязки live (тик 33 мс, чтение памяти, лаг), позиция курсора live (DPI/координаты/таймер ОС), все времена нажатий в replay (шаг кадров ~16 мс), позиции в replay (кадр, не точный момент), peak speed (хорда между сэмплами), jump_dist/jump_time (геометрия объектов, не движение руки), все производные агрегаты.
- **Явно неверно/отсутствует:** per-object judgement stable; учёт слайдеров (тело/тики/хвост), спиннеров, slider leniency, ScoreV2, notelock; масштабирование hit window для DT/HT и stable-rounding; `beatmapOffset` старых карт; seed/dummy/обратные кадры stable; lossless привязка live hit_errors к объектам.

### 4.3. Сопоставление объектов и событий

**Live (`live.rs::handle`, строки 421–454):**
- `new_errors = hit_errors[start..errors_len]` — новые элементы списка памяти за тик.
- Для каждого `e`: `lo = clock_prev − e − 15`, `hi = clock_now − e + 15`. Все объекты с `time < lo` → miss. Если следующий объект `time ≤ hi` → hit с `timing = e`, `next_index++`.
- Допущения: список упорядочен по объектам карты; в списке нет записей для слайдер-тиков/хвостов/спиннеров/промахов; `e` — ошибка именно следующего объекта; `audio_time/play_time` и `obj.time_ms` в одной шкале; ошибка не может прийти позже чем через тик; несколько ошибок в одном тике идут строго по порядку.
- Ни одно из допущений не проверяется: нет сравнения `notes.len()` с `hit300+100+50+miss`, нет проверки знака/диапазона `e`, нет учёта `g.hit_miss`.

**Replay (`replay.rs::analyze_frames`, строки 559–707):**
- Из кадров: `t += delta`; `keys=keys&0x0F`; rising `(keys & !prev_keys)!=0` → press `(t,x,y)`; валидная позиция `0≤x≤512, 0≤y≤384` → track.
- Для каждого объекта: пропустить нажатия `< obj.time−win50`; если `press ≤ obj.time+win50` — матч (press потребляется), ошибка `press.t−obj.time`; иначе miss. Для объектов после `end_t+win50+30` — цикл прерывается.
- Допущения: одно нажатие = один следующий hit object (круги и головы слайдеров); отсутствие удержания через несколько объектов; rising edge всегда означает намеренное нажатие; слайдеры/спиннеры не отличаются; порядок объектов совпадает с порядком нажатий; окно `±win50` (неверное для DT/HT/leniency) достаточно.

### 4.4. Проверка соответствия итоговых результатов

- **Replay:** единственная сверка — `if header_total > 0` заменяет `summary.notes/hits/misses` на счётчики хедера. Нет сверки:
  - количества записей `notes` с числом кругов+голов слайдеров+спиннеров карты;
  - распределения verdicts (300/100/50/miss) с хедерными `count300/100/50/miss`;
  - `notes` (после обрезки/раннего конца) с `notes[]`;
  - score/combo/accuracy с рассчитанными.
- **Live:** сверки нет вообще: `summary` живёт отдельно от `gameplay.hits`/`result`, хотя эти данные уже читаются в том же `RawGameplay`. Нет проверки `notes` с `object_count` карты из памяти (`raw_map.object_count`), нет сравнения с результатом после карты.
- **Тесты:** см. раздел 8 — ни один тест не проверяет соответствие реальному результату stable; `parses_and_analyzes_newest_local_replay_if_present` лишь assert-ит, что поля непустые/положительные.

---

## 5. Часть 4. Stable judgement (osu!standard, osu!stable)

Источник правил: osu! wiki «Overall difficulty» (проверено 2026-12-28) и референс `ppy/osu` `LegacyScoreDecoder.cs` для replay-формата.

### 5.1. Окна и округление

Для osu!standard:
- 300: `80 − 6·OD` мс
- 100: `140 − 8·OD` мс
- 50: `200 − 10·OD` мс

Стабильная версия:
- попадание считается внутри окна, если **`hit error < round(hit window)`** (в osu! и taiko; эффективно окно до 0.5 мс короче с каждой стороны; в mania `<= round`). В коде `beatmap.rs` — `abs(err) <= f32_win` без `round` и без строгого `<` → границы и округлённые значения могут классифицироваться иначе.
- В song select показываются именно округлённые значения; код не воспроизводит округление.
- Знак ошибки (early/late) в коде не валидирован: `record_hit` считает `err>0` = late, `err<0` = early; в `analyze_frames` `press.t − obj.time` (позже = плюс). Соответствие знака памяти stable не проверено.

### 5.2. EZ / HR

- Easy: OD × 0.5. HardRock: OD × 1.4, максимум 10.
- Код (`beatmap.rs:128-136`) применяет это к OD до формулы окон — направление верное, но без стабильного округления/округления промежуточных значений и без проверки граничных OD (например, HR при OD<7.14 даёт дробное значение; как stable округляет — не проверено).
- CS/radius: HR ×1.3 cap10, EZ ×0.5; формула радиуса `(54.4−4.48·CS).max(8)` — не проверена на реальных границах попадания (включая размер курсора/edge).

### 5.3. DT / NC / HT

По osu! wiki:
- OD не меняется, но из-за изменения скорости игры **hit windows в реальном времени на 33% короче при DT/NC (×1.5 скорость) и на 33% длиннее при HT (×0.75)**, причём масштабирование различается для 300/100/50 (после округления).
- Код делит время объектов на `speed` (`beatmap.rs:146`), но **оставляет `win300/win100/win50` без деления/умножения на `speed`**. Следствия: в live (clock в реальном времени?) и replay (press-время в реальном времени) для DT окно завышено в 1.5 раза, для HT занижено в 1/0.75≈1.33 раза. Неверны: verdict, miss cutoff (`win50+70`), press-матчинг, edge/UR/timing-классификации и даже пропуск late-нажатий.
- Не учтено: комбинации DT+HT (конфликт модов), Nightcore меняет только аудио-тон/частоту, скорость та же; impact на `audio_time` live не проверен (если `audio_time` в map-time, live-сопоставление времени в DT/HT сломано ещё и по шкале).

### 5.4. Круги, слайдеры, спиннеры, notelock

- **Круги:** hit window как выше; учитывается notelock (следующий объект недоступен, пока предыдущий не исчезнет/не засчитан); при нажатии вне 50-окна или вне круга — miss; ранний клик вне окна не даёт попадания и может заблокировать/не засчитать объект.
- **Слайдеры:** голова судится по hit window; при `ScoreV2` выкл. действует **slider leniency**: голова/слайдер засчитывается как 300, если нажата в пределах 50-окна (100/50 не выставляются за тайминг головы); тело/тики/хвост имеют собственные правила (ticks/ends/tail misses), влияют на combo/miss; при ScoreV2 leniency убирается. Код Analyzer: слайдер = одна нота в момент головы; тело/тики/конец не парсятся (`HitObject` содержит только время головы, x/y, radius, kind); verdict головы считается как у круга (без leniency); ScoreV2-бит не учитывается (в `hub.rs:937` он снимается только для menu_mods, но не для gameplay mods). Код комментария `beatmap.rs:116` «Spinners (8) do not produce a standard hit error entry» — недоказанное утверждение; спиннеры полностью отсутствуют в notes.
- **Спиннеры:** имеют собственную механику заполнения/бонусов; в Analyzer отсутствуют.
- **ScoreV2:** меняет механику подсчёта (и убирает slider leniency); в Analyzer не влияет на разбор, кроме строки модов.

### 5.5. Что это означает для метрик

- Любая метка `300/100/50/miss` Analyzer — **не** judgement stable для модифицированных карт (DT/HT), слайдеров (при ScoreV2 off), объектов с leniency, notelock-ситуаций и спиннеров.
- Классификация `not_reached/timing/edge/late/early` не является частью правил stable; это эвристики Analyzer.

---

## 6. Часть 5. Root Cause Analysis

### 6.1. Причинно-следственная цепочка

```
[Память: неизвестная семантика hit_errors, offsets/AOB, clock domain]     [Replay: спецкадры/шаг 16мс/old offset]      [Карта: только круги+головы слайдеров, окна без speed/rounding]
                 │                                                                  │                                            │
                 ▼                                                                  ▼                                            ▼
  неверное сопоставление hit error ↔ объект (live)                квантованные/потерянные press-события         неверные окна/leniency/ScoreV2/notelock
                 │                                                                  │                                            │
                 └──────────────────────────────┬───────────────────────────────────┴────────────────────────────────────────────┘
                                                ▼
        timing_ms (ошибка знака/единиц/сопоставления/квантования)  +  verdict (ложные 300/100/50/miss)
                                                │
                 ┌──────────────────────────────┼───────────────────────────────────────────┐
                 ▼                              ▼                                           ▼
     UR/sigma/mean/late/early          cursor→aim_px/r/dx/dy                       notes/hits/misses/replay header override
                 │                     (координаты/время/без интерполяции)                │
                 │                              │                                           │
                 │                              ├──► edge_share / reason edge/late/early     │
                 │                              ├──► peak_speed (шум/окна/шаги кадров)       │
                 │                              └──► jump_dist/jump_time (геометрия карты)   │
                 │                                           │                               │
                 └──────────────────────────┬────────────────┴───────────────────────────────┘
                                            ▼
                      speed_pressure / precision_pressure (произвольные формулы, разные величины)
                                            │
                                            ▼
                      tablet::advise → shrink/enlarge/keep + причинные тексты в UI
                                            │
                      history/advice_cache/aggregate across sessions (без версий/метаданных) → повторное тиражирование ошибок
```

### 6.2. Реестр проблем

#### Critical

| ID | Проблема | Где | Доказательство/следствие |
|---|---|---|---|
| C1 | Live: `hit_errors` из памяти сопоставляются с объектами без доказанной семантики и без сверки со счётчиками stable; допущение «один элемент = следующий объект» | `osu/reader.rs:57,545-548`; `live.rs:421-454` | Нет проверки соответствия `notes` ↔ `hit300/100/50/miss`, знака, состава (слайдер-тики/хвосты/спиннеры/промахи), нет валидации offset/AOB. Один сдвиг/лишний элемент → все последующие `timing_ms`, `aim_*`, `peak_speed`, `verdict`, `reason` и агрегаты неверны |
| C2 | Live: привязка игрового времени к `Instant` и координатная привязка курсора не валидированы (clock domain, тик 33 мс, ±15 мс, `to_osu`, DPI/режим окна) | `live.rs:194-203, 281-391, 419`; `cursor.rs:56-66, 79-110, 134-247`; `hub.rs:1195-1224` | `audio_time`/`play_time` опциональны и не проверены на rate/domain (DT/HT), `read_at` — после чтения; `nearest` возвращает позицию без интерполяции; `to_osu` — жёсткая формула без калибровки. Aim/peak/edge/precision могут быть смещены на десятки мс/пикселей |
| C3 | Окна judgement не соответствуют stable: нет speed scaling DT/HT, нет `round`/`<`, нет slider leniency/ScoreV2, нет слайдеров (тело/тики/хвост), спиннеров, notelock | `beatmap.rs:49-61, 116-118, 128-152`; `live.rs:354-370, 448-454`; `replay.rs:590-645` | Прямое противоречие osu! wiki (DT окна −33%, HT +33%, `hit error < round(window)`, slider leniency до ScoreV2). Неверные verdict/miss cutoff/матчинг для большинства карт с модами/слайдерами/ScoreV2 |
| C4 | Replay: per-note события реконструируются по кадрам ~16–17 мс без интерполяции; спецкадры и отрицательные/обратные дельты обрабатываются не полностью по правилам stable (seed `-12345`, dummy `(256,-500)`, пропуск позиции/клавиш на кадрах с `delta<0`, обратный ход времени, `beatmapOffset` <v5) | `replay.rs:296-326, 554-708`; референс `LegacyScoreDecoder.cs` | В 5/5 локальных реплеях есть `-12345` (добавляется в `t`, не игнорируется как seed), в 4/5 есть dummy/отрицательные кадры в начале; код пропускает их x/y/key и меняет `prev_keys`, что может подавить первое нажатие; `parse_frames` не отбрасывает обратные кадры; кадры 16–17 мс дают квантование press-времени порядка окна 300 при высоком OD (начальные отрицательные дельты при этом являются частью timeline stable и корректно суммируются) |
| C5 | Verdict/итоги Analyzer не являются judgement stable и внутренне несогласованы: replay summary перезаписывается хедерными counts, но notes/производные — нет; live verdict берётся из эвристики, а не из памяти-счётчиков; слайдеры/спиннеры не учитываются | `live.rs:115-192, 354-370`; `replay.rs:631-704, 774-783` | Невозможно интерпретировать «hits/misses» и «verdict» как реальные результаты; `summary.notes` может не совпадать с `notes.length`; UI-таблица противоречит карточке |
| C6 | Tablet Advisor основан на невалидной модели: сравнение несовместимых величин, произвольные пороги/коэффициенты, смешанные сессии, причинные утверждения без доказательств, отсутствие abstain/CI | `tablet.rs:36-170`; `live.rs:523-572`; `analyzerText.ts:27-108`; `AnalyzerBody.tsx:553-585` | Рекомендации shrink/enlarge/keep могут быть вредны/ложны; UI прямо утверждает причину («рука не успевает», «точности не хватает») по корреляциям; нет проверки на held-out данных |

#### High

| ID | Проблема | Где | Следствие |
|---|---|---|---|
| H1 | Replay хедер используется как «истина» для totals без проверки; `analyze_latest` при отсутствии нужного MD5 молча берёт самый новый `.osr` другой карты | `replay.rs:774-783, 801-848` | Чат/UI покажет чужой реплей/карту и несоответствие notes; нет сообщения об ошибке |
| H2 | `parse_frames`/`parse_osr`: эвристики (0x0b, 6/7 shorts, life ASCII, version), не учитывается lazer `compressedScoreInfo` (version≥30000001), `beatmapOffset` <v5, дробные delta округляются до int, ключи маскируются `0x0F`, seed не распознаётся по значению `-12345` | `replay.rs:128-208, 296-326, 720-759` | Потеря/искажение событий, отказ/ложный разбор на части файлов; неполная совместимость |
| H3 | Live lifecycle: `will_restart` по sig/retries/play_time/длине ошибок; baseline `prev_errors_len` берётся на `begin`; паузы, mid-map attach, сбросы списка, одновременные тики, `status==2` без фильтра игра/пауза | `live.rs:235-279, 393-460`; `hub.rs:1004-1013, 1116-1148` | Потерянные/задвоенные ноты, склейка сессий, неверные `prev_errors_len`; при retry счётчики обрабатываются эвристически; live не сверяется с памятью |
| H4 | Координатная система live: `client_rect` выбирает самое большое видимое окно процесса, `to_osu` жёстко задаёт позицию playfield без проверки разрешения/DPI/режима/мультимонитора; нет проверки DPI-awareness процесса Aura | `cursor.rs:134-247` | Систематические ошибки aim/peak на не-4:3, не-1080p, fullscreen/borderless, DPI≠100%, multi-monitor |
| H5 | Курсорный сэмплер: `thread::sleep(4ms)` без high-resolution timer, ring 2048, `between` обрезает до последних 512, нет фильтра пауз/телепортов/потери фокуса, нет интерполяции/оценки неопределённости | `cursor.rs:12-13, 37-54, 112-130, 205-232`; `live.rs:205-232` | Фактическая частота может быть ≠250 Гц; окна длиннее 512 сэмплов теряют начало; ложные пики скорости; высокий шум |
| H6 | Tablet auto-detect: жадный поиск `Width/Height` в произвольном JSON, первый файл, не проверяет активный профиль/absolute mode; osu! cfg сканирует все `osu!*.cfg`, берёт `nums[2], nums[3]` (без вычитания origin) и не сверяет `Tablet=1` в том же файле; автосохранение в prefs без подтверждения | `tablet.rs:182-318, 344-447, 468-579`; `live.rs:934-945` | Неверная область → неверные мм в advice и советы; скрытая запись настройки |
| H7 | История/агрегация: нет версии метрик/схемы; summary при усечении notes (4000) не пересчитывается; при чтении и в `analyzer_history_get`/`analyzer_report` в summary подставляется текущий aggregate advice (включая live/replay/другие сессии), подменяя сохранённый; `saved_at` только сек; в записи нет MD5/разрешения/области/качества/сырых данных | `history.rs:13-16, 18-40, 71-89`; `live.rs:505-572, 840-855` | Нельзя воспроизвести/пересчитать метрики; старые и новые формулы смешиваются; «сессия» в архиве показывает чужие советы и числа |
| H8 | UI/ярлыки: `edge/late/early/not_reached/timing` без доказательной базы; фильтр edge использует `aimR>0.85` и reason; HitError widget считает early/late по последним 40 ошибкам и показывает UR в «ms»; два разных UR (виджет vs Analyzer); `±8 мс` и `0.85R/0.55R/0.35R` произвольны | `AnalyzerBody.tsx:357-374`; `AnalyzerViz.tsx:88-100, 360-420`; `Widgets.tsx` (HitErrorWidgetImpl); `hub.rs:444-460, 984-994` | Пользователь получает ложные/противоречивые выводы и «причины» |
| H9 | Тестирование не покрывает корректность: 4 теста в live.rs (1 ignore), 1 в replay.rs (зависит от локальных файлов, почти без проверок), нет golden-фикстур, нет границ окон/модов/слайдеров/парсинга кадров/часов/курсора/советов | `live.rs:985-1163`; `replay.rs:850-902` | Ошибки C1–C6 не обнаруживаются; регрессии не ловятся |

#### Medium

| ID | Проблема | Где |
|---|---|---|
| M1 | Синхронные тяжёлые команды на main thread: `analyze_latest_replay` (sync, скан/хеширование .osu до 40k + LZMA), `detect_tablet_area`, `analyzer_report`/`analyzer_history_get` (sync, lock + clone) | `live.rs:777-945`; `replay.rs:436-468` |
| M2 | `analyze_latest` ищет MD5 только в 40 последних `.osr`; при неудаче — fallback на самый новый; нет ошибки «реплей этой карты не найден» | `replay.rs:828-847` |
| M3 | Beatmap parser: нет `beatmapOffset` версии <5, нет `ScoreV2`, нет слайдер-геометрии/тика/конца/спиннеров; молчаливые дефолты (`CS=5`, `OD=5`), пропуск битых строк, `Mode` отсутствует → 0; ключ кэша без MD5; второй парсер метаданных (`pp_engine::parse_osu_meta`) | `beatmap.rs:64-164`; `live.rs:241-250` |
| M4 | Округления/единицы/статистика: round2/round3/0.1 мс; percentile nearest-rank; `early/late` dead zone; `UR` population σ (не сверено sample/population и с определением osu community); `aim_p95` не считается; `win*` дефолты 32/76/120 | `live.rs:97-113, 121-191`; `tablet.rs:10-21` |
| M5 | Производительность: `AnalyzerBody` опрашивает отчёт+историю каждые 900 мс (даже скрытый/без фокуса); `analyzer_report` при replay_view копирует весь report и считает advice по всем history (до 64k нот); history JSON перезаписывается на каждое архивирование | `AnalyzerBody.tsx:242-251`; `live.rs:521-572, 777-806`; `history.rs:61-68` |
| M6 | Persistence: неатомарная `fs::write`, ошибки игнорируются, `load` при ошибке парсинга молча даёт пустую историю; нет миграций/резервных копий; `replay_view` только в памяти | `history.rs:50-68`; `hub.rs:90` |
| M7 | Live clock/timing: `instant_before` считает `(play_time − event_time)` как wall-мс; при DT/HT или паузе/лаге чтения связь нелинейна; `audio_time` опционален; `read_at` один на весь тик; ошибки приходят пачкой | `live.rs:194-203, 282, 332-333`; `reader.rs:640-641` |
| M8 | Нет обработки Pause/Resume/Seek/повторного входа; `status==2` может включать паузу; `will_restart` может не сработать при смене карты с теми же именами/модами; `next_index` при mid-map attach может пропустить/сдвинуть | `live.rs:235-279, 393-460`; `hub.rs:1004-1013` |
| M9 | Demo: `demo_for` синтетика помечена `source="demo"`, но `analyzer_report` при demo_mode всегда возвращает demo до проверки replay_view; `analyze_latest_replay` при demo не отображается; в истории/советах demo не отфильтрован от реальных (demo не архивируется — ок) | `live.rs:758-787, 906-930` |

#### Low

| ID | Проблема | Где |
|---|---|---|
| L1 | Мертвый код/неиспользуемые поля: `ParsedMap` allow(dead_code), `let _ = map_name`, `let _ = hdr.max_combo`, `let _ = early_share`, `aspect` в advice никогда не выставляется (ветка UI достижима только вручную) | `beatmap.rs:29`; `replay.rs:706,783`; `tablet.rs:128`; `analyzerText.ts:76-79` |
| L2 | Единицы/подписи: UR в HitError виджете подписан «ms» (UR = 10×σ, не мс); `avg` в HitError по последним 40; «Поздних/Ранних» в AnalyzerViz/таблице основаны на ±8 | `Widgets.tsx`; `AnalyzerViz.tsx`; `AnalyzerBody.tsx` |
| L3 | Моды: `speed_for_mods` не учитывает одновременные DT+HT; NC обрабатывается как DT (корректно по скорости); ScoreV2 не учитывается в judgement; `mods_to_string` — отдельный формат | `beatmap.rs:42-57`; `replay.rs:764` |
| L4 | Live summary не заполняет player/mods/score/accuracy/replay_file (ложные нули/пустые строки; UI их скрывает для live, но контракт допускает ошибку) | `live.rs:163-172` |
| L5 | `replay.rs::analyze_file` игнорирует `max_combo`, не использует результат `rosu-pp` для сверки PP/сложности; не проверяет MD5 загруженного `.osu` (полагается на find_map) | `replay.rs:737-739, 783` |
| L6 | `cursor.rs`: `nearest` truncates `as_millis` и использует `Instant` (не системное время); тестовые helpers под `cfg(test)`; `ClientRect` берётся один раз на тик `handle`; при смене окна/разрешения во время игры не обновляется до следующего `handle` | `cursor.rs:79-110, 134-207`; `live.rs:419` |

---

## 7. Эмпирические наблюдения по локальным реплеям (O)

Метод: Python 3.15, `lzma.LZMADecompressor(FORMAT_ALONE)`, ручной разбор заголовка `.osr`; только чтение; скрипты вне репозитория. Выборка: 5 последних `.osr` в `H:\osu!\Replays` (21–24.12.2026). Это не репрезентативная статистика, но достаточное доказательство формата.

Наблюдения:

1. **Отрицательные дельты присутствуют в каждом файле.** У 4 из 5 в начале есть dummy-кадры stable: `0|256|-500|0`, `-1|256|-500|0`, затем кадр с отрицательной дельтой (например `-290|230.6667|123.6667|1`, `-661|...|0`, `-1070|165|247.6667|0`) и далее положительные дельты. У всех в конце есть кадр `-12345|0|0|<keys>` (в одном файле `<keys>=1316197`).
   - По `LegacyScoreDecoder.cs` (ppy/osu): `-12345` — **seed**, его нужно игнорировать (`split[0] == "-12345" → continue`); первые два кадра `(256,-500)` — служебные dummy-кадры stable (удаляются); отрицательные/обратные времена обрабатываются по правилам stable (в т.ч. отбрасывание обратного движения времени). В Analyzer `parse_frames`/`analyze_frames` вместо этого:
     - добавляет `-12345` к `t` (в конце обычно не влияет на `end_t`, но семантика нарушена; при иной позиции seed сдвинет время);
     - для всех `delta<0` пропускает запись позиции/нажатия и перезаписывает `prev_keys = keys & 0x0F` — так, в `Flight of the Bumblebee` кадр `-290|230.66|123.66|1` теряет и позицию, и rising edge (следующий кадр `16|231.33|123.33|1` не считается новым нажатием); dummy-кадры `(256,-500)` не распознаются явно;
     - не отбрасывает кадры с обратным временем (просто суммирует).
2. **Шаг кадров в реальных реплеях ≈16–17 мс** (60 Гц): в `Flight of the Bumblebee` — 1802 кадра Δ=17 мс и 1249 Δ=16 мс из 5963; в `Toumei Elegy` — 5170×17 и 3842×16 из 15 933. Также есть мелкие Δ=1..14 мс, но большинство — 16–17 мс. Следовательно, восстановленное по кадру время нажатия имеет шаг/дрожание того же порядка, что и 300-окно на высоких OD (20–32 мс). `timing_ms` replay — величина с квантованием, а не эквивалент hit error stable (который stable считает в момент ввода).
3. **В `Hardware Store` есть один Δ=139 241 мс** между кадрами (падение/пауза/длинный пропуск) — код никак не помечает такие разрывы: `track`/`peak_between`/`prev_time`/`stop_after` обрабатывают их как обычное время (влияет на `end_t`, `peak_between` интервалы, `stop_after`).
4. **Первый объект карты `[Challenge]` Flight of the Bumblebee — 1493 мс**; при корректном суммировании отрицательных дельт (как в `LegacyScoreDecoder`) время кадров идёт от −291 мс и первый обнаруженный кодом rising press (после пропуска dummy) — около 1477 мс, что согласуется с картой. Это подтверждает, что отрицательные дельты в начале — часть реального timeline stable, а **не** сдвиг, который надо просто «выбросить»; ошибка не в суммировании как таковом, а в пропуске позиции/клавиш/seed/dummy/backwards и в квантовании 16–17 мс.
5. **Header counts vs map objects:** для Flight `[Challenge]` `.osu` содержит 644 объекта (543 круга, 100 слайдеров, 1 спиннер; первый объект time=1493), а хедер реплея — `300=616, 100=11, 50=0, geki=130, katu=11, miss=15` (сумма 300+100+50+miss = 642). Это показывает, что нельзя слепо предполагать равенство `header_total` числу разобранных Analyzer нот (спиннеры/слайдеры/особенности подсчёта требуют отдельной сверки; `geki/katu` в standard тоже не равны нулю в этом реплее и кодом игнорируются).
6. **Моды/OD/окна:** в выборке есть реплей с mods=16 (HR) и карты с OD 9.5/8.8 и др.; ни один тест Analyzer не проверял окна на этих реальных картах.

---

## 8. Часть 7. Test Plan (план проверки и валидации)

Цель: доказать/опровергнуть каждое определение метрики на детерминированных входах и реальных данных, до включения Analyzer 2.0 в UI.

### 8.1. Тестовые активы

1. **Golden-фикстуры `.osr`** (5–10 реальных реплеев из локальной папки, с согласия; можно обезличить имена): сохранить как read-only fixtures в `tests/fixtures/replays/`; для каждого — ожидаемый хедер (counts, mods, md5, score, accuracy, player) и эталон, снятый с osu!stable (скриншот результата + при возможности прямой лог/память).
2. **Golden `.osu`** для этих реплеев (по MD5) + маленькие синтетические карты:
   - `od5_circles.osu`: 3–5 кругов на фиксированных временах, OD 5, CS 4;
   - `od8_mix.osu`: круги + слайдеры + спиннер + перекрытие по notelock;
   - `od10_notes.osu`, `od0_notes.osu`;
   - карта с `ScoreV2`, карта с `DT`, `HT`, `HR`, `EZ`, `NC`;
   - карта version 4 (старый формат) для `beatmapOffset`.
3. **Калибровочные live-сессии:** osu!stable запускается в оконном/бордерлесс/полноэкранном (16:9, 16:10, 4:3; 100%/125%/150% DPI; multi-monitor), выполняется заранее записанный `.osr` с известными таймингами (или реплей стабильного результата), live-адаптер и replay-адаптер сравниваются на одном и том же входе. Для чистоты — синтетические события в тестовом harness (без процесса игры), подставленные в `Feed`/`RawSample`.
4. **Эталонные реализации:** отдельный декодер legacy-реплеев по `LegacyScoreDecoder` (единая семантика кадров); эталонный расчёт hit windows stable с округлением и speed scaling; независимый UR-калькулятор; визуальная/ручная разметка нескольких карт.

### 8.2. Модульные тесты (unit)

**Beatmap / окна:**
- OD ∈ {0, 5, 8, 9.5, 10}, моды {NM, EZ, HR, DT, NC, HT, DT+HT}; ожидаемые `win300/100/50` по формуле + `round` + `speed` (DT ×1/1.5, HT ×1/0.75) — границы, равенство, на 0.001 мс внутри/снаружи; сравнение со значениями, показанными в osu! song select.
- Парсинг: спиннер/слайдер/круг, BOM, комментарии, недостающие секции/поля, нестандартный Mode, дробные OD/CS, version<5, `ScoreV2`; инварианты `objects.len()`; ошибка при повреждённом файле (не молчаливые дефолты).
- `radius_for_cs` на CS 0..10 + HR/EZ; проверка границ попадания с учётом реального hit-test stable (эксперимент в игре).

**Replay decoder:**
- кадры: `0|256|-500|0`, `-1|256|-500|0`, отрицательная дельта, `-12345` seed в начале/середине/конце, обратный ход времени, дробные дельты, `keys` с битами >0x0F, разрывы 139 241 мс, пустой/битый LZMA, обрезанный файл, неверные version/mode/md5.
- проверки: время после seed/dummy/backwards; `prev_keys` не подавляет первое реальное нажатие; seed не сдвигает время; MD5 → карта; отсутствие чужого fallback (ошибка `replay_for_map_not_found`).
- LZMA: 0/1 leading byte, header/unpacked size, лимиты 32/64 МБ (отказ без OOM).
- парсинг хедера: counts/geki/katu/miss/score/combo/mods/accuracy; lazer-версии ≥30000001 (compressedScoreInfo) — корректная обработка или явный отказ.
- сверка с эталонным декодером на 5+ реальных `.osr`: число/время/координаты/keys кадров, hит-счётчики.

**Live / Timing engine (детерминированный harness):**
- синтетические `Feed`-тики с известными `hit_errors`, `audio_time`/`play_time` в map-time и real-time (DT/HT), разными частотами 30/60/250 Гц, джиттером/лагом чтения, паузами, retry, mid-map attach; проверка сопоставления с эталонными объектами; инвариант: никакой объект не получает две ошибки; ошибки не теряются; пауза не создаёт miss/peak.
- тест на семантику списка `hit_errors`: сценарии (miss внутри списка или нет, слайдер-тик, хвост, ScoreV2) — до реализации live-адаптера нужно подтвердить формат на реальной osu!stable (`hit_errors` на карте только с кругами, затем со слайдерами/спиннерами; сверка с `hit300/100/50/miss` и результатом).
- `instant_before`/clock reconciliation: постоянная скорость, DT/HT, пауза; ошибка привязки ≤ допуска; тест насыщения/переполнения.
- курсор: `nearest` границы max_ms, пустое кольцо, разрывы > max_ms, переполнение 2048/512; `to_osu`/`to_screen` round-trip для известных ClientRect; DPI/разрешения; фильтр выбросов/телепортов; тест высокой частоты (фактический интервал).

**Spatial / Judgement:**
- объекты с известным положением курсора в момент нажатия (синтетический track): `aim_px`, `aim_r`, `dx/dy`, `edge`; границы `0`, `radius`, `radius±ε`, отсутствие сэмпла → null/unknown; не подменять `miss` эвристикой без доказательств.
- verdict: все комбинации OD/модов/ScoreV2/слайдер leniency/notelock/спиннер; границы `hit error = round(window)−ε`, `=round(window)`, `=round(window)+ε`; ранний клик вне 50-окна; удержание клавиши через объект; нажатие вне круга; слайдер-хвост.
- сверка с эталонным stable-simulator/2–3 реальными картами (записать реплей с известными результатами, сравнить counts).

**Statistics:**
- timing mean/σ/UR на фиксированных последовательностях: zero error, all equal, early/late, sample vs population, границы; проверить определение UR (sample/population, включать ли слайдеры/спиннеры) и сверить с известным калькулятором; `timing_ms = None` не попадает в timed; dead zone early/late (или заменить на параметр OD); p90 nearest-rank на известных массивах; n=0/1; `notes/hits/misses` инвариант `notes[]`.

**Tablet Advisor:**
- юнит-тесты формул на граничных значениях (0.30, 40 нот, vmax=100, отсутствие площади);
- статистические тесты: отсутствие рекомендаций при недостатке данных/неопределённости; чувствительность к выбросам/смешанным сессиям; проверка, что совет не выдаётся при низком качестве данных;
- детект: фикстуры OTD `settings.json` (несколько профилей, Tablet=0, вложенные Width/Height), логи (несколько планшетов), osu! cfg (Tablet=0/1, несколько файлов, area с ненулевым origin, мм vs условные единицы);
- пилот на реальных сессиях: две группы (изменение области vs контроль), заранее определённые метрики, доверительные интервалы; без этого — не выпускать совет как рекомендацию.

### 8.3. Интеграционные / end-to-end

- `analyze_latest_replay` на реальном `.osr`: корректный выбор по MD5, ошибка при отсутствии, совпадение `notes` с количеством объектов (с учётом слайдеров/спиннеров), совпадение summary counts с хедером (если хедер — эталон) и с эталонным подсчётом; никакого fallback на чужой реплей.
- live на реальной игре: запись сырых данных (hit_errors с тиками, clock, cursor) → офлайн-повтор в детерминированном harness; сравнение с `.osr` того же забега (play → save replay): live/replay должны сходиться по числу объектов, timing (в пределах доказанной погрешности), verdict/miss (после реализации stable judgement); любые расхождения объяснять и фиксировать в data quality.
- pause/resume/retry/exit mid-map/song-select transitions; смена модов/карты; 30/5/2 Гц; отсутствие зависаний UI; CPU/память курсорного потока (≤ бюджета).
- persistence: сохранение/загрузка/миграция/усечение/повреждение; повторный расчёт производных метрик из сырых данных даёт идентичный результат; смешение версий запрещено.
- UI: контрактные тесты (snapshot → компоненты) на `unknown/insufficient data`, отсутствие ложных причинных подписей, единицы измерения, совпадение UR между виджетом и Analyzer (или явное разделение).

### 8.4. Критерии приёмки (предложение)

- Для всех эталонных входов — точное совпадение там, где правило детерминировано (парсинг, окна, judgement на синтетике), и документированный допуск там, где источник приблизителен (live/replay timing).
- Нет расхождений live vs replay сверх объявленной погрешности; все расхождения объяснены.
- `notes/hits/misses` согласованы между summary и notes; replay header и decoded counts объяснены.
- Все метрики имеют версию, определение, тестовый набор и отметку `verified/experimental/disabled`.
- Tablet advice отсутствует, пока не пройдена статистическая валидация.

---

## 9. Ограничения аудита

- Не запускался реальный забег с osu!stable и не сравнивались live-счётчики с памятью в реальном времени (Нет код-изменений и доступа к управляемому забегу в этой сессии); выводы о семантике `hit_errors`, `audio_time`, `retries`, `ClientRect`/`to_osu` основаны на коде и требуют эмпирического подтверждения (это включено в тестовый план и в вопросы к live-адаптеру 2.0).
- Не проверялись все версии osu!stable и все версии `.osr` (выборка 5 локальных реплеев; lazer-replays не тестировались).
- Внешние правила stable цитированы по osu! wiki (Overall difficulty) и `ppy/osu` (LegacyScoreDecoder); для точных границ `round`/speed-scaling и поведения слайдеров/ScoreV2 требуется прямая проверка на конкретной сборке osu!stable при реализации.
- Исходные файлы проекта не изменялись; созданы только отчёты `ANALYZER_AUDIT.md`, `ANALYZER_METRICS.md`, `ANALYZER_2_0_SPEC.md`.

---

## 10. Обязательные итоги

### 10.1. Топ-10 наиболее критичных проблем

1. **C1** Live: `hit_errors` из памяти сопоставляются с объектами без подтверждённой семантики/порядка/знака и без сверки со счётчиками stable.
2. **C3** Окна judgement не по stable: нет DT/HT speed scaling, stable rounding `< round(window)`, slider leniency, ScoreV2, слайдеров/спиннеров/notelock.
3. **C4** Replay-реконструкция по кадрам ~16–17 мс без интерполяции + неверная обработка seed/dummy, пропуск позиции/клавиш на `delta<0`, обратные кадры и `beatmapOffset`.
4. **C2** Live timing/cursor привязка: clock domain (`audio_time/play_time`), тик 33 мс, ±15 мс, `to_osu` без калибровки DPI/окна → aim/peak/edge смещены.
5. **C5** Verdict и итоги не являются judgement stable и противоречат друг другу (replay header vs notes; live notes vs counts памяти).
6. **C6** Tablet Advisor: невалидная модель/произвольные пороги/причинные утверждения/смешанные сессии/нет abstain.
7. **H1** `analyze_latest` молча берёт чужой самый новый `.osr`, если не нашёл MD5; replay totals доверяют хедеру без сверки.
8. **H3** Live lifecycle (retry/pause/baseline errors/mid-map) и отсутствие сверки с `RawGameplay` счётчиками.
9. **H7** История/агрегация без версий/метаданных/сырых данных; усечение notes ломает summary; советы перезаписываются текущим aggregate.
10. **H4/H5/H6** Координатная/сэмплинг-неопределённость курсора, произвольные фильтры/пороги и небезопасный auto-detect планшета, усиливающие ошибки всех spatial/tablet метрик.

### 10.2. Метрики, которые необходимо полностью переписать

- `timing_ms` (live и replay) и всё, что от него зависит: `verdict`, `timing_mean`, `timing_sigma`, `UR`, `early_share`, `late_share`, `reason` late/early/timing.
- `verdict`/`miss` и подсчёт нот (`notes/hits/misses`), включая слайдеры/спиннеры/ScoreV2/notelock.
- `win300/win100/win50` (stable-совместимый расчёт с модами и округлением).
- `aim_px`, `aim_r`, `aim_dx`, `aim_dy`, `edge_share`, `edge`/`not_reached` причины (новая spatial-модель с неопределённостью и калибровкой).
- `peak_speed`, `speed_pressure`, `precision_pressure`, весь `tablet::advise` и причинные тексты.
- Replay decoder/анализ кадров (полный rewrite адаптера).
- `analyze_latest` (выбор реплея) и правило агрегации/истории.

### 10.3. Что можно сохранить (после переопределения контрактов/тестов)

- Общую идею структуры данных `AnalyzerNote`/`AnalyzerReport` (как UI-контракт, но с версией/качеством/`unknown`).
- Арифметику среднего/СКО/перцентилей как библиотечные функции (после фиксации определений sample/population, inclusion sets и тестов).
- `public_accuracy` (формула стандартная; проверить хедерные counts и совпадение с stable).
- `speed_for_mods`, `radius_for_cs` — как базу, после проверки stable-формул/округлений и добавления speed scaling к окнам.
- `jump_dist`/`jump_time` — как **геометрические/тайминговые свойства карты** (не метрики игрока), после явной документации и учёта слайдеров/спиннеров.
- UI-каркас (AnalyzerWindow/AnalyzerBody/AnalyzerViz) и отображение истории — после привязки к новым контрактам, версиям и меткам достоверности.
- `AnalyzerHistory` как хранилище — после добавления версии схемы, метаданных, сырых данных/retention и атомарной записи.

### 10.4. Метрики, которые пока невозможно достоверно вычислить из текущих источников

- Точную per-object judgement stable в live из памяти (без подтверждённого формата `hit_errors`, доступа к per-object judgement/нажатиям) и точное время нажатия stable.
- Точную ошибку тайминга/позицию курсора на момент нажатия в live (из-за `Instant↔game clock`, тика 33 мс, `GetCursorPos`/DPI/окна; без нового сэмплера/калибровки).
- Точную ошибку тайминга и «aim at press» из `.osr` с миллисекундной/суб-16мс точностью (кадры ~60 Гц; только интерполяция с оценкой неопределённости, не точное значение).
- Точные slider-body/ticks/end и spinner judgements (нужна полная модель объектов и правил stable, а не только круг/голова слайдера).
- `edge`/`not_reached`/`timing` как **причины** промаха (нужны доказательства: нажатие, позиция с неопределённостью, notelock и т.д.; иначе только `unknown`/`insufficient data`).
- Валидные `speed_pressure`/`precision_pressure` и tablet-area рекомендации (нужна проверенная модель связи «область → движение/точность» и статистическая валидация; текущие входные величины не доказывают причинность).

### 10.5. Порядок исправления

1. **Заморозить/пометить как experimental** все проблемные метрики в UI (особенно tablet advice, edge/not_reached/timing/UR/verdict), ввести версию метрик и `unknown`/`insufficient_data`; выключить auto-detect автосохранение без подтверждения.
2. **Контракты + тестовый harness** (`analyzer_core`, фикстуры, golden-тесты) — до переписывания алгоритмов; зафиксировать определения и единицы.
3. **Replay adapter 2.0**: строгий legacy-decoder (seed/dummy/backwards/offset/version), хедер и counts, запрет чужого fallback; golden-тесты на реальных `.osr`.
4. **Beatmap + Judgement engine**: полная карта (слайдеры/спиннеры/тики/концы), stable-окна (EZ/HR/DT/HT, round, `<`, slider leniency/ScoreV2/notelock), сверка с stable-результатами.
5. **Live adapter 2.0**: сначала подтвердить семантику `hit_errors`/часов/счётчиков на реальной osu!stable, затем новый сэмплер/синхронизация (QPC/high-res, калибровка playfield, DPI), сопоставление с counters; перевести live на тот же Core.
6. **Timing/Statistics**: пересчитать UR/sigma/mean/early/late на валидных событиях с версионированными определениями и тестами; отделить official/estimated.
7. **Spatial engine**: калибровка transform, интерполяция/неопределённость, переопределение edge/not_reached как evidence/unknown.
8. **Persistence/History**: версия схемы, сырые данные, метаданные, пересчёт, миграции; исправить агрегацию/перезапись history summary.
9. **Tablet Advisor 2.0**: только после валидированной модели/пилота; до этого — `experimental`/отключён, с abstain и без причинных обещаний; отдельно починить auto-detect.
10. **UI/производительность/финальная верификация**: async-команды, polling, метки достоверности, синхронизация UR виджета и Analyzer, сквозные live/replay тесты на реальных данных.

---

## 11. Статус реализации Analyzer 2.0 (обновляется)

### Milestone 1 (v1.1.2)
- Beatmap: stable hit windows (`80−6OD` и т.д., округление, строгое `<`), EZ/HR модификаторы OD/CS, slider leniency/ScoreV2, ранний offset 24 мс для format < 5, подсчёт объектов/spinner.
- Replay: строгий legacy-decoder (seed `-12345`, dummy `(256,-500)`, отрицательные дельты как часть timeline, backwards drop, дробные дельты, beatmap offset), сверка summary с `notes`, `analyze_latest` не подставляет чужой `.osr`.
- Live: judgement через `map.judge`, miss reason `unknown` вместо `timing`.

### Milestone 2 (v1.1.3)
- Эмпирическая проверка 699 локальных `.osr`: кадры реплея идут в map-time (DT ~25 мс/кадр, HT ~12.5 мс/кадр). Убрано деление времени объектов на speed; DT/HT меняют только real-time скорость (`map_to_real_ms`, `real_time_window_ms`).
- Live `instant_before` пересчитывает map-time → wall-clock с учётом speed для выборки курсора; `peak_speed` пересчитывает в реальные px/s.
- `cursor.rs`: `timeBeginPeriod(1)`, кольцо 8192, `between` до 4096 сэмплов, планирование по дедлайнам.
- `analyzer_report`, `analyze_latest_replay`, `detect_tablet_area` вынесены в `spawn_blocking`.

### Milestone 3 (v1.1.4)
- `ANALYZER_METRIC_VERSION`, `Analyzer.quality`: `label` (estimated/demo), `clockSource`, `notesSource`, `countsMatch`, official vs estimated counts. Live сверяет счётчики stable из памяти; replay — с хедером `.osr`.
- `AnalyzerHistory.version`: старые файлы помечаются v1, новые — версия метрик.
- Автоопределение планшета только читает конфиги; сохраняет пользователь кнопкой «Сохранить».
- Совет по планшету помечен как experimental; добавлена оговорка об отсутствии доказанной причинной связи.

### Milestone 4 (v1.1.5, текущий)
- **Beatmap object model**: `HitObject.end_time_ms/repeats/pixel_length`; парсинг `SliderMultiplier`, `[TimingPoints]` (uninherited beat length + inherited SV `-beatLength/100`), длительность слайдера с учётом повторов, список `spinners` с явным `endTime`. Тесты на SV/повторы/спиннер.
- **Statistics (`analyzer::stats`)**: явные определения — population σ (делитель n), UR = 10σ, mean CI95 (t-квантиль), UR CI95 (приближение Wilson–Hilferty по χ²), p50/p90/p99 `|error|` линейной интерполяцией, early/late по точному знаку, статусы `ok` / `insufficient_data` (<10 нот) / `no_data`. UI показывает `—` для недостоверных распределений и подсказку с n/CI.
- **Spatial uncertainty**: `AnalyzerNote.aim_uncertainty_px` — оценка `speed * (gap/2) + 0.5 px` по каденции сэмплов/кадров и локальной скорости курсора (live — кольцо курсора, replay — соседние кадры). `not_reached` теперь выставляется только если `distance − uncertainty > radius`; иначе `unknown` (не доказанная причина).
- **reason late/early** приведён к точному знаку ошибки (убрана эвристика ±8 мс и в core, и в UI-фильтрах); demo-ноты согласованы.

### Milestone 5 (v1.1.6, текущий)
- **History schema v2**: `HISTORY_SCHEMA_VERSION = 2`; `SessionRecord` получил `schemaVersion`, `notesTotal`, `notesTruncated`, `raw: SessionRaw` (map md5/folder/osu_file/title, mods, clock_source/notes_source, first/last clock, retries, raw `hit_errors` с ограничением 50k, эффективные OD/CS/speed/окна, format_version, score_v2, счётчики объектов, app_version/os/arch).
- **Миграции/пересчёт**: при загрузке старые v1-сессии получают `schemaVersion=2`, `notesTotal`, `notesTruncated`; нетронутые усечением сессии с устаревшим `metricVersion` пересчитываются из полного списка notes через `stats::recompute_core` (ядро статистики/aim/счётчики), метаданные/quality/advice сохраняются. Усечённые legacy-сессии не пересчитываются и сохраняют старую версию метрик.
- **Честное усечение**: `push` сохраняет полный `notesTotal` и флаг `notesTruncated`, полная сводка остаётся по всей сессии; `AnalyzerReport` отдаёт `notesTotal`/`notesArchived`, UI показывает строку «В архиве сохранено X из Y нот».
- **Атомарная запись истории** (tmp-файл + rename с fallback) и сохранение advice/сводки на момент архива (история больше не перезаписывается текущим кросс-сессионным aggregate).
- `tablet.rs` использует ту же линейно-интерполированную функцию перцентилей, что и статистика.
- Тесты: миграция v1 + пересчёт, усечение с сохранением полной сводки, legacy-усечённая сессия без пересчёта, `recompute_core`.

### Milestone 6 (v1.1.7, текущий)
- **Tablet Advisor abstain**: `TabletAdvice` получил `abstain`, `abstain_reason`, `experimental_code`, `model = "heuristic_v1_unvalidated"`. Без валидированной модели совет больше не выдаётся: `code = "abstain"` (`no_validated_model`), старые классы (`keep/shrink/enlarge/balanced`) остаются только как явно экспериментальная оценка (`experimental_code`, `rec_w/rec_h/delta_pct`). `no_area`/`collecting` также помечены как abstain. Причинные формулировки («рука не успевает», «точности не хватает», «увеличь область — станет точнее») удалены из UI-текстов; остались описательные числа и явная оговорка, что связь не проверена.
- **DQ-гейты**: `AnalyzerQuality.flags` с кодами `counts_mismatch`, `counts_unknown`, `timing_missing`, `timing_insufficient`, `cursor_missing`, `live_clock_unverified`, `live_events_unverified`, `replay_frame_quantization`. Флаги считаются в `build_quality` (live/replay/demo) и пересчитываются в `stats::recompute_core`; UI показывает их предупреждающими чипами и в tooltip качества/флагах.
- Обновлены TS-типы (`TabletAdvice`, `AnalyzerQuality`, `EMPTY_*`), `analyzerText` (переводы флагов, abstain-заголовки/пояснения), стили чипов.
- Тесты: проверка abstain для no_area/collecting/no_validated_model, experimental_code для keep/enlarge, DQ-флагов.

### Milestone 7 (v1.1.8, текущий)
- **Загрузка произвольного реплея в Analyzer**: кнопка «Загрузить реплей» в карточке сессии (`AnalyzerBody`), выбор `.osr` через файловый диалог WebView, чтение в base64 (`FileReader`) и новая async-команда `analyze_replay_bytes(data_b64, file_name)`.
- Backend: проверка размера (≤32 МБ), base64-decode, безопасный временный путь в `%TEMP%/osu-aura-replays` (санитизация имени, без `..`/разделителей, удаление после анализа), поиск карты по MD5 из `.osr` в `osu!.db`/`Songs` (с fallback без `osu!.db`), анализ тем же `replay::analyze_file`, показ результата в Analyzer и запоминание исходного имени файла в `replayFile`. Ошибки (`map_not_found`, `format`, `lzma`, `mode`, `size` и т.д.) переводятся в понятные сообщения в UI.
- Тест на санитизацию/безопасность temp-пути; обновлены `api.ts`, типы/строки RU/EN, стили.

### Milestone 8 (v1.1.9, текущий)
- **Интерактивный таймлайн в Analyzer** (`AnalyzerTimeline.tsx`): дорожка с маркерами всех нот по времени (цвет по вердикту 300/100/50/miss, промахи выше и заметнее; для больших сессий >1200 нот агрегация в бакеты с сохранением худшего вердикта).
- Управление: перетаскивание/клик по дорожке (pointer capture), play/pause с анимацией по реальному времени (1× map-time), шаг ‹/› по нотам, клавиши ←/→/↑/↓, Home/End, пробел; отображение текущего времени/длительности и активной ноты (#, вердикт, timing, aim, время).
- Текущая нота подсвечивается в таблице (`is-current`, авто-scroll в table-view), клик по строке таблицы перематывает таймлайн; в визуализации подсвечивается вертикаль/точка на графике тайминга и кольцо/точка на AimMap.
- Сброс позиции при смене сессии/истории/загруженного реплея; live-режим по умолчанию следует к концу (последняя нота), после ручной прокрутки держит позицию.

### Milestone 9 (v1.1.10, текущий)
- **Игровое поле Analyzer 2.0**: в блоке визуализации появился режим «Игра» (по умолчанию) с переключателем «Игра / Аим» (старая карта ошибок сохранена).
- **Курсор и траектория**: backend отдаёт `AnalyzerReport.cursor_track` (точки `{t,x,y}` в osu! px на map-time): для реплеев — из кадров `.osr` (валидные координаты, дедуп по времени, downsampling до 12k точек), для live — сэмплы из кольца курсора ~30 Гц (лимит 30k). В «Игре» рисуется тусклый весь путь, яркий недавний трейл (~3.5 с, последние 1.2 с ярче) и сам курсор (кольцо + перекрестие), с интерполяцией между сэмплами и отказом от интерполяции через разрыв >300 мс.
- **Ноты как в игре**: `AnalyzerNote.radius` (CS+mods) и `AnalyzerSummary.ar/approach_ms` (эффективный AR после EZ/HR, preempt-формула stable: AR<5 `1200+120·(5−AR)`, AR≥5 `1200−150·(AR−5)`); на игровом поле показываются только ноты в окне `[time − approach, hit/window]`, с окружностью подхода, сжимающейся к моменту ноты, появлением/затуханием и исчезновением после нажатия/окна; промахи помечаются крестом после 50-окна; активная нота подсвечивается.
- Таймлайн теперь сообщает точное время (`onTime`), для реплея/истории по умолчанию стартует с начала (ноты появляются по мере воспроизведения), для live — с конца/следит за концом; переключение режимов и производительность: график тайминга/AimMap мемоизированы и не перерисовываются каждый кадр.
- Тесты: `ar_preempt_and_mods`, `cursor_track_filters_and_downsamples`.

### Milestone 10 (v1.1.11, текущий)
- **Отображение кликов в игровом поле**: `ClickEvent { t, x, y, key, down }` и `AnalyzerReport.clicks/clicks_source`.
- **Реплеи**: `click_events_from_frames` извлекает реальные переходы клавиш из кадров `.osr` (нижние 4 бита `keys`: K1/K2/K3/K4, нажатие/отпускание, координаты кадра в пределах поля, cap 20k событий), `clicks_source = "replay_frames"`.
- **Live**: сырые состояния клавиш не читаются из памяти; клики приближённо строятся по моментам попаданий (`clicks_from_notes`: импульс K1 60 мс на каждый hit, позиция из cursor-track рядом с нажатием или центр ноты), `clicks_source = "live_hits"`. История — без кликов.
- **UI игрового поля**: пульсирующие круги-риплы на месте клика (450 мс, цвет по клавише), HUD состояния клавиш слева сверху (K1…K4 подсвечиваются, пока нажаты), в подвале поля — источник данных о кликах (реплей / live-приближение / нет данных).
- Тесты: `click_events_track_press_and_release_transitions`, `live_clicks_from_notes_emit_press_and_release`.

### Milestone 11 (v1.1.12, текущий)
- **Сохранение настроек виджетов между апдейтами**: layout/profiles теперь дублируются в `%APPDATA%/<id>/layout.json` через Tauri-команды `load_layout`/`save_layout` (атомарная запись), а не только в WebView localStorage (который NSIS-обновление очищает). При старте `main.tsx` до первого рендера восстанавливает layout из файла; при изменении — debounce-запись в файл + flush на `pagehide`/`beforeunload`. Окна лаунчера/анализатора больше не перезаписывают позиции виджетов своими размерами окна (merge сохраняет pos/size/visible).
- **Таймлайн перенесён под игровое поле**: в режиме «Визуализация» таймлайн рендерится внутри блока плейфилда под «Игра/Аим»; в режимах «Таблица»/«Характеристики» остаётся сверху.
- **Вкладка «Характеристики»** (`AnalyzerTraits.tsx`, `analyzerTraits.ts`, traits metric v1): описательные метрики сессии — Скорость (NPS, пик 5с, скорость джампов, индекс), Стамина (непрерывная плотная серия, доля плотных нот, дрейф σ последней трети к первой, индекс), Аим (средний/p90 aimR, edge, доля промахов, индекс), Точность тайминга (σ/UR/среднее/p90/ранние-поздние, индекс относительно 50-окна, только при ≥10 нот), Стабильность (hit rate, CV σ по отрезкам), Условия (AR/preempt, окна, длительность, клики/холд/клавиши) и таблица по отрезкам сессии. Все индексы 0–100 — явно помеченная эвристическая шкала с формулами в подсказках; формулы AR/preempt и OD-окон сверены с osu! wiki (Approach rate, Overall difficulty).
- Примечание: индексы характеристик — описательные session-метрики, не официальный рейтинг osu! и не валидированная модель навыка.

### Ещё не проверено/не сделано (честно)
- Семантика `hit_errors`/`audio_time`/`play_time`/`retries` на живой osu!stable всё ещё не подтверждена контролируемым забегом; `countsMatch` — метаданные, не гарантия.
- Полные правила слайдеров (тики/концы/повторы judgement), notelock, spinner judgement и учёт слайдеров в notes не реализованы — только метаданные длительности/повторов.
- Tablet Advisor теперь формально abstain (`no_validated_model`) и не содержит причинных обещаний, но сама модель/пилот валидации всё ещё не построены; экспериментальные индексы — прежняя невалидированная эвристика.
- Пространственная неопределённость — приближённая оценка (не статистический доверительный интервал); калибровка playfield/DPI не проверена на реальном окне.
- История хранит raw-метаданные и наблюдаемый список `hit_errors`, но не хранит cursor-track/клики/покадровые события live; в архивных сессиях игровое поле показывает ноты без траектории курсора и кликов (для реплеев и текущей live-сессии они есть; live-клики — приближённые, по попаданиям).
- Live/replay parity на одном и том же забеге не проверялась.
