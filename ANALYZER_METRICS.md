# Analyzer — реестр метрик и проверка достоверности

**Связанные документы:** `ANALYZER_AUDIT.md` (общий аудит, причины, тест-план), `ANALYZER_2_0_SPEC.md` (архитектура).  
**Дата:** 2026-12-28.  
**Обозначения:** **O** — observed (непосредственно из источника), **D** — derived (вычисление), **I** — interpretation (ярлык/объяснение), **H** — hypothesis. Статусы: `VERIFIED` / `UNVERIFIED` / `WRONG` / `NOT COMPUTABLE` / `EXPERIMENTAL`. Формулы приведены ровно так, как в коде (с точностью до округлений).

> Важно: **ни одна метрика Analyzer не подтверждена** эталонными тестами против osu!stable. «Формула верна» ниже означает только, что арифметика соответствует заявленной формуле; входные данные и правила при этом могут быть неверны. Реальная достоверность указана в каждой карточке.

---

## 0. Сводная таблица

| # | Метрика / поле | Тип | Формула/источник | Ед. изм. | Статус |
|---|---|---|---|---|---|
| 1 | `timeMs` (note) | O/D | `parse_osu_object_time / speed_mods`, round 0.1 | мс (map/real clock — см. ниже) | UNVERIFIED (нет версии карты/offset, clock domain) |
| 2 | `x`, `y` (note) | O | `.osu` координаты центра объекта, round 2 | osu px (512×384) | VERIFIED как геометрия карты |
| 3 | `kind` | O | тип объекта `ty&1`→circle, `ty&2`→slider, спиннеры пропущены | — | WRONG/неполно (нет spinner/slider body) |
| 4 | `timingMs` live | O/H | `hit_errors[i]` из памяти как int → f32, round 0.1 | мс (предположительно) | UNVERIFIED (семантика/знак/сопоставление/клок) |
| 5 | `timingMs` replay | D | `frame_time_press − obj.time_ms`, round 0.1 | мс | UNVERIFIED/приблизительно (кадры 16–17 мс; формат) |
| 6 | `aimPx` | D | `√((cx−x)²+(cy−y)²)` в момент нажатия/мисса, round 2 | osu px | UNVERIFIED/приблизительно |
| 7 | `aimR` | D | `aim_px / obj.radius`, round 3; `radius = (54.4−4.48·CS_eff).max(8)` | доли радиуса (R) | UNVERIFIED (источник+радиус+порог) |
| 8 | `aimDx`, `aimDy` | D | `cx−x`, `cy−y` (курсор − центр), round 2 | osu px | UNVERIFIED/приблизительно |
| 9 | `verdict` | I/D | live: `|err|≤win300/100/50`; replay: press∈[t−win50,t+win50] затем пороги; иначе miss | — | WRONG/UNVERIFIED |
| 10 | `reason` | I | `edge` если `aimR>0.85`, иначе `late/early` по `±8 мс`; miss: `not_reached` если `aim_px>1.10R`, иначе `timing`; нет курсора — `unknown` | — | EXPERIMENTAL/INTERPRETATION |
| 11 | `win300/win100/win50` | D | `OD_eff`: HR×1.4 cap10 / EZ×0.5; `(80−6OD).max(10)`, `(140−8OD).max(win300+10)`, `(200−10OD).max(win100+10)` | мс | WRONG для DT/HT; UNVERIFIED rounding |
| 12 | `jumpDist` | D (карта) | расстояние центров соседних обработанных объектов, round 2; первый = 0 | osu px | VERIFIED как геометрия (но не метрика игрока; ограничения) |
| 13 | `jumpTime` | D (карта) | `obj.time_ms − prev_obj.time_ms` (max 0), round 2 | мс | VERIFIED как разность времён объектов; не время движения |
| 14 | `peakSpeed` | D | `max(√(dx²+dy²)/dt)` по сэмплам/кадрам между предыдущим и текущим нажатием; фильтры; round 0.1 | osu px/с | UNVERIFIED/приблизительно |
| 15 | `notes`, `hits`, `misses` | D | live: `notes=len`, `hits=!miss`, `misses=notes−hits`; replay: override `header_total` при `>0` | шт. | UNVERIFIED/несогласовано |
| 16 | `timingMean` | D | `Σ timing / n` по hits с `timing_ms`, round 2 | мс | D поверх UNVERIFIED |
| 17 | `timingSigma` | D | `√(Σ(t−mean)²/n)` (population), round 2 | мс | D поверх UNVERIFIED; определение не сверено |
| 18 | `ur` | D | `timingSigma × 10`, round 2 (в `summarize`) | условные (10×σ) | UNVERIFIED (определение/выборка/вход) |
| 19 | `earlyShare`, `lateShare` | D | доля `timing < −8` / `> +8` среди timed hits, round 3 | доля 0..1 | EXPERIMENTAL (порог не обоснован) |
| 20 | `aimMeanR` | D | среднее `aimR` по hits, round 3 | R | D поверх UNVERIFIED; misses исключены |
| 21 | `aimP90R` | D | nearest-rank 90-й перцентиль `aimR` по hits, round 3 | R | D поверх UNVERIFIED; метод не сверен |
| 22 | `edgeShare` | D | доля hits с `aimR > 0.85`, round 3 | доля | EXPERIMENTAL |
| 23 | `speedPressure` | D/I | см. §3.1; произвольные пороги 0.55/0.45/0.30 | 0..1 | EXPERIMENTAL / не валидна |
| 24 | `precisionPressure` | D/I | см. §3.2; `clamp01((aimR−0.30)/0.55)` + 1 за miss `not_reached` | 0..1 | EXPERIMENTAL / не валидна |
| 25 | `advice.code/recW/recH/deltaPct` | I | см. §3.3; шаги 0.45/0.03/0.04..0.15 | код + мм / % | EXPERIMENTAL (причинность не доказана) |
| 26 | `last`, `recent[12]` | D | последняя нота / последние 12 нот | — | D поверх UNVERIFIED |
| 27 | HitError: `hitErrors[]` (snapshot) | O/H | последние 48 `hit_errors` из памяти, rev→rev | мс (предп.) | UNVERIFIED (сырой список) |
| 28 | HitError: `early/late/avg` | D/I | последние 40: `e<0`, `e>0`, `Σ/n` | шт./мс | UNVERIFIED (знак/clamp ±60) |
| 29 | HitError: `UR` | D | `populationσ(last 10 hit_errors)×10`, round 2 (`hub::calc_ur`) | 10×σ | UNVERIFIED; не совпадает с Analyzer UR |
| 30 | replay `score/accuracy/player/mods/replayFile/mapName` | O/D | хедер `.osr`; `accuracy = ((300n300+100n100+50n50)/(300·total))·100`, round 2; map name из `pp_engine::parse_osu_meta` | — | Формула accuracy VERIFIED; хедер/имя карты не сверены |
| 31 | `win*` defaults / demo | O/D | 32/76/120 по умолчанию; demo-ноты синтетические | мс | не реальные данные (demo) |
| 32 | detect probes / `TabletAreaPrefs` | O/H | парсинг OTD JSON/settings/log, osu! cfg | мм (предп.) | UNVERIFIED |
| 33 | history metadata (`savedAt`, `id`) | O | unix sec, next_id | с / id | VERIFIED как факт хранения |

---

## 1. Данные и единицы (общие допущения)

1. **Playfield:** 512×384 osu!px. `radius_for_cs(cs) = (54.4 − 4.48·cs).max(8.0)` (`beatmap.rs:59-61`). Для HR/EZ применяется `cs_eff` (`×1.3 cap10` / `×0.5`). Формула радиуса в stable и границы hit-test (радиус + курсор?) требуют отдельной проверки.
2. **Время объектов:** `time_ms = raw_time_ms / speed_for_mods(mods)`, `speed = 1.5` для DT/NC, `0.75` для HT, иначе 1.0 (`beatmap.rs:49-57, 143-151`). Предполагается, что это «реальное время»; но hit windows код не масштабирует (ошибка для DT/HT), а live clock (`audio_time`/`play_time`) в map-time/real-time не подтверждён.
3. **Старые карты:** в `ppy/osu` `LegacyScoreDecoder` есть `beatmapOffset = EARLY_VERSION_TIMING_OFFSET` для версии карты < 5, применяемый ко времени кадров реплея. Analyzer это не учитывает.
4. **Округления:** `round2(x)=(x·100).round()/100`, `round3(x)=(x·1000).round()/1000`; времена в note округляются до 0.1 мс, но `timing_ms` live — целые мс из памяти, replay — из целочисленных дельт кадров.
5. **Знак timing:** live `record_hit` считает `err>0` = late, `err<0` = early; replay `press_t − obj_t` (позже = плюс). Соответствие знака сырого списка `hit_errors` в памяти osu!stable не проверено.

---

## 2. Per-note метрики

### 2.1. `timeMs` (время объекта)

- **Источник:** `.osu [HitObjects]`, поле времени (парсится как f64), `beatmap.rs::parse`.
- **Формула:** `time_ms = raw_time / speed_for_mods(mods)`; сортировка объектов по raw time; `round(0.1)` при записи в `AnalyzerNote`.
- **Единицы:** миллисекунды; по замыслу — время реального игрового clock (после DT/HT), но см. §1.2.
- **Допущения:** mods корректны; DT/HT применяются как чистое деление; нет `beatmapOffset` (v<5); нет иных модов скорости; объект — круг или голова слайдера (спиннеры и хвосты отсутствуют); стабильная сортировка.
- **Возможные ошибки:** неверный `mods` (в live — XOR-поля памяти, в replay — хедер); DT/HT несовместимы с clock; `v<5` offset; пропуск слайдер-хвостов/спиннеров; неверная обработка одинаковых времён; молчаливый fallback времени `0.0` при parse error.
- **Подтверждено:** формула деления/сортировки — да; соответствие actual stable времени объектов и учтённым модам/версии — **нет**.
- **Как проверить:** карты с известными временами и version 4/5/14; DT/HT; сравнение с `.osr`-таймлайном (эталонный декодер) и с live clock на реальной игре; тест на дубликаты времён и спиннеры.

### 2.2. `x`, `y`, `kind`, `radius`

- **Источник:** `.osu` (поля x,y,type, CircleSize/OverallDifficulty, Mode), `beatmap.rs::parse`.
- **Формула:** `x,y` как float (round2); `kind`: `ty&1 != 0` → Circle, иначе `ty&2 != 0` → Slider, иначе пропуск (спиннеры/прочее); `radius = max(8, 54.4 − 4.48·CS_eff)`; CS_eff: HR `min(10, CS·1.3)`, EZ `CS·0.5`.
- **Единицы:** osu!px (512×384); радиус — osu!px.
- **Допущения:** x,y — центр; все стандартные объекты — circle/slider; спиннеры не участвуют в метриках; type bit `new combo`/`color` не мешает; Mode=0.
- **Возможные ошибки:** неполный парсинг карт (нет проверки MD5/версии формата, молчаливые дефолты CS/OD=5, Mode=0 при отсутствии); спиннеры выпадают из notes; слайдер-хвост/тики отсутствуют; `radius` не проверен на реальном hit-test (и возможно не учитывает курсор/edge).
- **Подтверждено:** x,y/kind как `O` из `.osu` — да (при условии корректного файла); полнота модели объектов — **нет**; радиус — формула не проверена на стабильном.
- **Как проверить:** golden `.osu` с кругами/слайдерами/спиннерами; сверка с `raw_map.object_count` (память) / подсчётом объектов; эксперимент в игре на границе попадания для CS 0..10 HR/EZ.

### 2.3. Live `timingMs`

- **Источник:** `OsuReader::read_gameplay()` → `hit_errors` = список i32 из памяти (`[[[Ruleset + 0x64] + 0x38] + 0x38]`, до 20 000, layout List<int>) → `Feed.hit_errors` → `AnalyzerSession::handle`.
- **Формула:** для каждого нового элемента `e` после `prev_errors_len`: `timing_ms = e as f32`, round 0.1; объект выбирается из `map.objects[next_index]` по `lo = clock_prev − e − 15`, `hi = clock_now − e + 15`; если `time <= hi` и ≥ `lo` → `record_hit`, `next_index++`; `clock_of = audio_time.unwrap_or(play_time)`.
- **Единицы:** предполагаемые мс; знак не валидирован.
- **Допущения (все не проверены):** список содержит ровно по одному значению на каждый hit object (круги + головы слайдеров?) в порядке карты; пропущенные/неудачные объекты представлены/не представлены предсказуемо; `e` — ошибка именно следующего объекта; `obj.time_ms` и clock в одной шкале (map vs real); частота опроса 33 мс достаточна, ошибка приходит в пределах ±15 мс от `clock_now − e`; сброс/ретрай списка корректен; пауз нет.
- **Возможные ошибки:** сдвиг сопоставления на 1+ объект (если в списке есть слайдер-тики/хвосты/спиннеры/промахи или элементы не в порядке объектов); неверный знак; clock в map-time при DT/HT; целочисленное квантование 1 мс; пропуск/опоздание ошибки при тике; авто-миссы (cutoff `hi_base − win50 − 70`) не совпадают с реальным моментом; ошибки при паузе/ретрае; `hit_errors` читается разорванно с counters/clock; отсутствие проверки соответствия `notes` и `hit300/100/50/miss`.
- **Подтверждено:** формула присваивания — да; корректность источника/сопоставления — **нет**.
- **Как проверить:** на osu!stable записать карты: (a) только круги; (b) с слайдерами/спиннерами; (c) с промахами; (d) ScoreV2; одновременно снимать `hit_errors` и memory-счётчики; сравнить списки с `.osr` того же забега и с экраном результата; проверить знак при намеренно ранних/поздних нажатиях; DT/HT — сравнить с объектными временами.

### 2.4. Replay `timingMs`

- **Источник:** `replay.rs::parse_frames` (LZMA-текст кадров `delta|x|y|keys`) → `Frame`; `analyze_frames` накапливает `t += delta`; `Press {t,x,y}` на rising edge `keys&0x0F`; сопоставление с объектом.
- **Формула:** `err = (press.t − obj.time_ms)`; round 0.1; `Some(err)` если press попал в `[obj.time_ms − win50, obj.time_ms + win50]`; иначе miss (без timing).
- **Единицы:** мс (суммарные целочисленные дельты кадров).
- **Допущения:** кадры — точные времена нажатий; rising edge = нажатие; кадр `x,y` — позиция в момент нажатия; окно ±win50 — корректное окно; объект и кнопка соответствуют друг другу; отрицательные дельты/seed/dummy/обратные кадры/старый offset не искажают время; один press = один следующий объект.
- **Возможные ошибки (подтверждены наблюдениями, §7 аудита):** шаг кадров 16–17 мс → квантование timing; `-12345` seed добавляется в `t` (вместо игнорирования по `LegacyScoreDecoder`); кадры с `delta<0` пропускают x/y/key и перезаписывают `prev_keys` (теряют rising edge/позицию); dummy-кадры `(256,-500)` не распознаются; обратный ход времени не отбрасывается; `beatmapOffset` v<5 отсутствует; дробные delta округляются до int; keys маскируются 0x0F; stop_after по `end_t`; большие паузы-дыры (139241 мс) не помечаются; press может быть пропущен/задвоен из-за удержания/notelock; неверное окно DT/HT/leniency/ScoreV2.
- **Подтверждено:** арифметика `press − obj` — да; корректность реконструкции — **нет**, есть конкретные расхождения с эталонным декодером.
- **Как проверить:** golden-тесты на 5 локальных `.osr` (seed/dummy/отрицательные/пауза), сравнение с эталонным декодером (`LegacyScoreDecoder`) по кадрам и временам; сравнение timing с live-ошибками того же забега при высокой частоте; синтетический `.osr` с известными press-временами; проверка квантования на 60 Гц.

### 2.5. `aimPx`

- **Источник:** live — `cursor::osu_at(press_instant, rect, 45)` (nearest sample из кольца, для miss — `osu_at(when, 60)`), `live.rs::record_hit/record_miss`; replay — `p.x/p.y` кадра нажатия (для miss — `track_nearest(track, obj.time, 120)`), `analyze_frames`.
- **Формула:** `dx = cx − obj.x`, `dy = cy − obj.y`, `aim_px = √(dx²+dy²)`, round 2. Live: `press_instant = instant_before(now, clock, obj.time_ms + err)`; `when = instant_before(now, clock, obj.time_ms)`. Replay: `cx,cy` из кадра/ближайшей валидной точки (`0≤x≤512, 0≤y≤384`).
- **Единицы:** osu!px (после `cursor::to_osu` для live).
- **Допущения:** live — `GetCursorPos`/`to_osu` точно отражает позицию курсора в playfield в момент `press_instant`; `press_instant` соответствует реальному моменту нажатия в пределах единиц мс; хватит сэмпла в пределах 45/60 мс; replay — позиция кадра нажатия равна позиции в момент нажатия (без интерполяции); для промаха позиция в номинальный момент объекта характеризует «промах».
- **Возможные ошибки:** неверный Instant (clock domain/DT/HT, тик 33 мс, `read_at` после чтения памяти, лаг); неверная формула `to_osu`/DPI/режим окна/мультимонитор; выбор не того окна `client_rect`; `nearest` берёт ближайший сырой сэмпл (без интерполяции), при 4 мс sleep фактический интервал может быть ~15 мс; для miss — измерение в номинальное время, а не в момент промаха; replay — позиция кадра нажатия без интерполяции + спецкадры; отсутствие сэмпла → `None` (иногда трактуется как unknown).
- **Подтверждено:** формула расстояния — да; точность позиции/времени — **нет**.
- **Как проверить:** калибровка `to_osu` на 16:9/16:10/4:3, 100/125/150% DPI, windowed/borderless/fullscreen; синтетический курсор с известной траекторией и известным моментом нажатия; сравнить live и replay на одном входе; оценить распределение ошибки `nearest` при разных интервалах; тест отсутствия сэмпла/долгих пропусков.

### 2.6. `aimR`

- **Формула:** `aim_r = aim_px / obj.radius.max(1.0)`, round 3; `obj.radius = max(8, 54.4 − 4.48·CS_eff)`.
- **Единицы:** безразмерная доля радиуса (1.0 = на окружности).
- **Допущения:** радиус stable совпадает с формулой; hit-test граница = радиус; позиция курсора из §2.5; порог 0.85R — «край».
- **Возможные ошибки:** наследует ошибки `aim_px`; радиус/CS_eff не проверены на границе; вводятся пороги 0.85/0.6/0.55/0.35 (UI/edge/aimTone) без обоснования; miss с `None` не учитывается в агрегатах; для слайдеров используется радиус головы.
- **Подтверждено:** формула деления — да; точность — **нет**.
- **Как проверить:** см. §2.5 + эксперимент с попаданием/промахом на плавно смещаемом курсоре относительно окружности при CS 3/5/8 + HR/EZ; проверить, совпадает ли реальная граница hit-test с `radius`.

### 2.7. `aimDx`, `aimDy`

- **Формула:** `aim_dx = round2(cx − obj.x)`, `aim_dy = round2(cy − obj.y)`; live/replay — те же источники, что `aimPx`; для miss — также из `osu_at/track_nearest`.
- **Единицы:** osu!px; знак: курсор минус центр.
- **Ошибки/проверка:** идентичны §2.5; в `AimMap` точка = `(n.x+dx, n.y+dy)` с клампом в [0,512]×[0,384]; радиус круга восстанавливается из `aimPx/aimR` или fallback 26 px (`AnalyzerViz.tsx:303-306`) — визуальная эвристика.

### 2.8. `verdict`

- **Источник:** live — `live.rs::record_hit/record_miss/handle`; replay — `replay.rs::analyze_frames`; summary replay — хедер `.osr` (`replay.rs:774-783`).
- **Формула:**
  - live hit: `|err| ≤ map.win300 → "300"`, иначе `≤ win100 → "100"`, иначе `"50"`; miss = `"miss"` (объект без нового hit error к cutoff `clock_now − win50 − 70` или пропущенный `while time < lo`).
  - replay match: press в `[obj.time − win50, obj.time + win50]`; `|err| ≤ win300/100/50` так же; иначе `"miss"`; объекты после `end_t+win50+30` не обрабатываются.
  - summary replay: `if header_total>0 { notes=header_total; hits=count300+count100+count50; misses=count_miss }` (перезаписывает summary; **not** notes[]).
- **Допущения:** формула окон/раундинга stable; `hit_errors`/press-мэтчинг корректен; слайдеры/спиннеры/ScoreV2/notelock не меняют трактовку; хедер — истина для totals.
- **Возможные ошибки (см. аудит C1–C5):** DT/HT окна не масштабированы; нет `round`/`<`; slider leniency (300 при попадании в 50-окно) и ScoreV2; слайдеры как круги, нет хвостов/тиков; спиннеры отсутствуют; notelock; replay press вне круга всё равно hit; live не сверяется с памятью `hit300/100/50/miss`; хедер и notes могут противоречить; `early press` до окна может быть отброшен как miss, но notelock/удержание не учтены.
- **Подтверждено:** нет; для модифицированных/слайдерных карт — **WRONG** относительно правил stable.
- **Как проверить:** golden-тесты окон (OD 0..10, EZ/HR/DT/HT/NC, границы `round(win)±ε`), карты с слайдерами (leniency, ScoreV2), спиннеры, notelock; сравнить distribution verdicts с результатом/хедером стабильного забега и с памятью `hit300/100/50/miss`; проверить, что `notes[]` покрывает ровно объекты карты.

### 2.9. `reason`

- **Формула:**
  - hit: `aim_r.map(|r| r>0.85).unwrap_or(false)` → `"edge"`; иначе `err > 8.0` → `"late"`; иначе `err < −8.0` → `"early"`; иначе `""`.
  - miss: `aim_px > radius*1.10` → `"not_reached"`; `Some(_)` (≤1.10R) → `"timing"`; `None` → `"unknown"`.
- **Единицы/приоритет:** edge имеет приоритет над late/early; «timing» здесь означает «курсор был в пределах 1.10R в номинальное время объекта», а не измеренную ошибку тайминга.
- **Допущения:** радиус/порог 0.85R/1.10R и ±8 мс релевантны; `aim_px` в момент нажатия/missa точен; отсутствие press в replay = miss по таймингу/недоезду.
- **Ошибки:** произвольные пороги; причина miss не доказана (нет нажатия, outside window, notelock, slider, key hold, pause); `aim_r=None` у hit не даёт edge/late/early; у miss `not_reached/timing` основаны на одной позиции, а не на траектории; UI-фильтр `early/late` использует `(timingMs ?? 0) > 8/< -8`, поэтому miss не попадает; `edge` в UI = `reason==="edge" || aimR>0.85`.
- **Подтверждено:** нет; это **интерпретация/эвристика**, требующая замены на evidence/unknown.
- **Как проверить:** синтетические сценарии (курсор в центре, клавиша не нажата; нажатие вне окна; notelock; слайдер; курсор на краю; отсутствие сэмпла) и сверка с реальным логом/видео; проверить, что `timing/not_reached` не противоречат фактам.

### 2.10. `jumpDist`, `jumpTime`

- **Источник:** последовательные `map.objects` в порядке обработки live/replay (`last_obj`), `beatmap.rs` геометрия.
- **Формула:** `d = √((obj.x−px)²+(obj.y−py)²)`, round2; `dt = max(0, obj.time_ms − pt)`, round2; первый объект → 0,0; `last_obj` обновляется на каждом `record_hit`, `record_miss`, `analyze_frames` (hit/miss).
- **Единицы:** osu!px и мс (уже с `/speed`).
- **Допущения:** переход — между центрами предыдущего и текущего объектов; предыдущий объект = предыдущая обработанная нота (не спиннер/хвост слайдера); время перехода = разность времён старта; одинаково для live/replay.
- **Ошибки/ограничения:** не отражает движение руки/курсора (это свойства карты); для слайдера используется голова, а не конец/центр тела; для `last_obj` после слайдера следующий jump_time включает длительность слайдера, а jump_dist измеряется от головы; спиннеры выпадают; при mid-map attach первый объект получает 0; при слайдер-цепочках/перекрытиях не отражает реальный путь; используется в speed_pressure как «требуемая скорость» без обоснования.
- **Подтверждено:** formula как геометрия/разность — да; как «jump length/time» игрока — нет (это не измерение игрока).
- **Как проверить:** golden карты с слайдерами/спиннерами/равными временами; проверка `dt` для карт DT/HT; согласованность live/replay на одном map input.

### 2.11. `peakSpeed`

- **Источник:** live — `cursor::between(prev_press_instant, press_instant)` (кольцо `Sample{Instant,x,y}`, cap 512) + `to_osu` + `peak_speed_between`; replay — `track: Vec<(t,x,y)>` валидных кадров + `peak_between(&track, prev_time, p.t)`.
- **Формула:**
  - live: по соседним сэмплам `(dx,dy)` в osu px, `dt = as_secs_f32`; если `dt ≥ 0.001`: `v = √(dx²+dy²)/dt`; `peak = max(v)` при `v < 30000`; если `peak > 50`: `round1(peak)` иначе `None`.
  - replay: `dt=(p.0−pt)/1000` (сек); если `0.001 ≤ dt < 0.5`: аналогично; `v<30000`; `peak>50`; `round1`; `between prev_time` = время последнего **matched** нажатия (misses не обновляют `prev_time`).
- **Единицы:** osu!px/с (скорость в координатах playfield).
- **Допущения:** курсор движется по прямой между сэмплами; сэмплы точны по времени/позиции; интервал от предыдущего нажатия до текущего — подходящее окно для «скорости»; `dt<1 мс`/`v≥30000` — выбросы; порог 50 px/с отсекает шум; live и replay сопоставимы.
- **Ошибки:** live — фактическая частота `sleep(4ms)` зависит от таймера ОС; `between` обрезает до 512 последних сэмплов; `nearest/Instant` привязка неточна; пропуски/паузы/телепорты курсора/смена окна; replay — кадры 60 Гц (16–17 мс), хорда между кадрами, нет интерполяции, паузы-дыры (139241 мс) не отделяются; misses по-разному обновляют prev (live — `when`, replay — нет); нет фильтра по фокусу/паузе; выбранный максимум чувствителен к одному выбросу; порог `v<30000` и `peak>50` произвольны; live-значения в px/с по `to_osu`, replay — уже в osu px.
- **Подтверждено:** арифметика — да; точность/сопоставимость — **нет**.
- **Как проверить:** синтетические траектории с известной скоростью (линейное движение, синус, ступенька, телепорт) и фиксированными интервалами; сравнение live-сэмплера и replay на одном replay-треке; тест на паузу/пропуск/большой gap; оценка чувствительности к частоте сэмплирования и одному выбросу; отдельно проверить `between` cap 512.

---

## 3. Aggregate-метрики и Tablet Advisor

### 3.1. `speedPressure`

- **Источник:** `tablet.rs::advise_refs` (передаются notes из history + live + replay; `build_advice` в `live.rs:523-572`).
- **Формула:**
  1. `hits = notes.filter(verdict != "miss")`.
  2. `peaks = hits.filter(verdict=="300").filter_map(peak_speed).filter(>100)`; если пусто — `hits.filter_map(peak_speed)`.
  3. `vmax = percentile(peaks, 0.90)` (nearest-rank: `idx = round((n−1)·0.90)`).
  4. Если `vmax > 100`: для **всех** `notes` с `1 < jump_time < 2000` и `jump_dist > 5`: `req = jump_dist / (jump_time/1000)`; `val = clamp01((req/vmax − 0.55)/0.45)`; `speed_pressure = mean(val)`; иначе 0.
- **Единицы:** `req`, `vmax` — osu px/с; pressure — доли 0..1 (round 3).
- **Допущения:** средняя скорость «центр→центр» между объектами сравнима с мгновенным пиком скорости курсора; пороги 0.55/0.45/0.30, `vmax>100`, `peak>100`, `jump_time<2000`, `jump_dist>5` осмысленны; misses/слайдеры/спиннеры не искажают; notes — репрезентативны; все сессии сравнимы.
- **Возможные ошибки:** сравниваются разные физические величины (средняя требуемая скорость перемещения между целями vs 90-й перцентиль мгновенной скорости сэмплов курсора); `jump_dist`/`jump_time` — геометрия карты, не движение руки; в `speed_vals` входят и miss-ноты; при пустых 300-хитах fallback на все hits; один выброс `vmax`/`peak_speed` меняет pressure; произвольные коэффициенты; зависимость от `aim_r`/peak ошибок; смешение карт с разным OD/CS/скоростью; числа не проверялись.
- **Подтверждено:** нет; **EXPERIMENTAL/не валидна** как основание для совета.
- **Как проверить:** синтетические notes с известными jump/peak (монотонные, выбросы, пустые), проверка границ; корреляционный/предсказательный анализ на реальных сессиях с валидированными метриками; сравнение с внешними метриками движения; до этого — не использовать для рекомендаций.

### 3.2. `precisionPressure`

- **Источник:** `tablet.rs::advise_refs`.
- **Формула:** `aims = hits.filter_map(aim_r)`; `prec_vals = aims.map(r → clamp01((r − 0.30)/0.55))`; для каждой `note` с `verdict=="miss" && reason=="not_reached"` добавить `1.0`; `precision_pressure = mean(prec_vals)` (или 0).
- **Единицы:** 0..1.
- **Допущения:** `aim_r` отражает точность наведения; порог 0.30 и диапазон 0.55; miss `not_reached` — свидетельство нехватки точности; misses без `not_reached` не влияют; среднее по хитам показательно.
- **Возможные ошибки:** `aim_r` — приблизительная позиция курсора (см. §2.5–2.6); misses исключены, кроме эвристического `not_reached` (циклическая зависимость от другой непроверенной эвристики); пропуски/паузы/отсутствие сэмплов; пороги произвольны; нет разделения по OD/CS/типу паттерна; `aim_r` у слайдеров — только голова; нет доверительного интервала; смешение сессий.
- **Подтверждено:** нет; **EXPERIMENTAL/не валидна**.
- **Как проверить:** тесты границ (0.30, 0.85, пустой массив), синтетические данные с известным распределением; проверка устойчивости к выбросам и размеру выборки; валидация на реальных данных против независимого измерения точности; до этого не использовать.

### 3.3. `advice.code`, `recW`, `recH`, `deltaPct`

- **Источник:** `tablet.rs::advise_refs`; вызывается из `summarize` (для notes) и затем из `live` (`advice_cached`/`advice_fresh`, `build_advice` — поверх history+live+replay).
- **Формула:**
  - `have_area = area.is_some() && area.valid()` (5..600 мм); иначе `code="no_area"` (ранний return; pressure-значения уже посчитаны и возвращаются).
  - `total = notes.len()` (в `advise_refs`); если `total < 40` → `code="collecting"` (после установки area/rec=area), return.
  - `high_speed = speed_pressure > 0.30`; `high_prec = precision_pressure > 0.30`.
  - if both → `code="balanced"`, `factor=1.0`.
  - else if `high_speed && speed_pressure >= precision_pressure` → `code="shrink"`, `step = clamp((speed_pressure−0.30)·0.45 + 0.03, 0.04, 0.15)`, `factor = 1−step`.
  - else if `high_prec` → `code="enlarge"`, `step = clamp((precision_pressure−0.30)·0.45 + 0.03, 0.04, 0.15)`, `factor = 1+step`.
  - else `code="keep"`, `factor=1`.
  - `rec_w = round1(area.width·factor)`, `rec_h = round1(area.height·factor)`, `delta_pct = round1((factor−1)·100)`.
  - `advice.late_share/edge_share` — пересчитаны по aggregate; `advice.notes` = total aggregate; `advice.sessions` = число сессий (в `build_advice`); `notesNeeded=40`.
  - `advice.source` = area.source (`manual`/`otd`/`osu-cfg`); `areaW/areaH`.
- **Единицы:** code — enum-строка; recW/H — мм (предполагается); deltaPct — %; pressure — 0..1.
- **Допущения:** планшетное отображение линейно и пропорционально (x/y одинаковый factor, без aspect/offset/smoothing/rotation); уменьшение области повышает скорость руки и снижает точность, увеличение — наоборот; 40 нот достаточно; пороги и шаги отражают реальную связь; inputs валидны; агрегация сессий допустима; `late_share/edge_share` осмысленны.
- **Возможные ошибки:** нет модели/калибровки связи «область ↔ движение/точность»; причинные тексты в `analyzerText.ts` («рука не успевает», «точности не хватает», «перелёты») не следуют из данных; нет доверительных интервалов/abstain/мощности; `aspect` никогда не выставляется (`tablet.rs:183` упоминает, но код не проверяет пропорции); `early_share` не используется; `rec_w/rec_h` масштабируют оба измерения одинаково, не сохраняя/не проверяя 4:3; `notes` для advice смешивает history (до 16 сессий) + live + replay; при `total<40` pressure уже показаны; при отсутствии area `no_area` возвращает pressure, но UI показывает совет «введи область»; сохранённые summary в истории перезаписываются текущим aggregate advice; «sessions» считается по непустым записям, но `notes` — суммарное число нот; `notesNeeded=40` произвольно; авто-детект может подставить неверную area (см. §3.4).
- **Подтверждено:** нет; **EXPERIMENTAL/не валидна**; текущие рекомендации и причинные подписи не должны считаться достоверными.
- **Как проверить:** (1) юнит-тесты границ кода (0.30, 40 нот, факторы, округления); (2) тест abstain/недостатка данных; (3) симуляция чувствительности к шуму/выбросам/пропускам; (4) предрегистрированный пилот на реальных игроках: изменение области vs контроль, объективные исходные метрики (например, валидированная точность/скорость по новому core), доверительные интервалы, power; (5) до прохождения — только experimental/скрыть рекомендации; (6) отдельно проверить auto-detect на фикстурах.

### 3.4. `lateShare`, `edgeShare` в advice / summary

- **Формула:** те же, что §2.9/§2.8: `late = count(t>8)/timed.count`; `edge = count(aim_r>0.85)/aims.count`; в `advise_refs` считаются по aggregate `notes`; в `summarize` — по notes сессии; в `AnalyzerBody` отображаются проценты округлением.
- **Ошибки/статус:** как выше (произвольные пороги; misses исключены из edge; `early` не входит в `advice.late_share`? advice считает `early_share`, но не сохраняет его в `TabletAdvice`; в summary early есть); **EXPERIMENTAL**.

### 3.5. История/агрегация

- **Источник:** `history.rs` (`analyzer_history.json`), `live.rs::archive_session/build_advice/advice_cached/advice_fresh`, `analyzer_report/history/history_get/reset/use_live/analyze_latest_replay`.
- **Формулы/правила:** `push(summary, notes)`: `summary.active=false`, `notes` обрезаются до последних 4000 (drain первых), хранится ≤16 сессий (удаляются старейшие); `MIN_NOTES_TO_ARCHIVE=10`; `entries` — реверс; `build_advice` — refs из всех записей history + незаархивированная live + replay_view (или переданный replay notes); `advice_fresh`/`cached` и `apply_advice` заменяют `summary.advice` (и `speed_pressure`, `precision_pressure`) на агрегат; `analyzer_history_get` тоже применяет текущий aggregate к архивной summary.
- **Единицы:** id/saved_at (unix sec); всё остальное — смешанные производные.
- **Ошибки:** нет версии схемы/метрик; при обрезке notes summary остаётся от полного набора (несоответствие); при загрузке старых/битых данных — тихий default; сохранение неатомарное, ошибки игнорируются; нет сырых данных/метаданных (MD5 карты, разрешение, DPI, область на момент забега, источник, качество, версия osu); советы перезаписываются текущим агрегатом (архивная сессия показывает чужие цифры); `saved_at` сек; demo отделён по source, но `analyzer_report` в demo игнорирует replay/normal.
- **Подтверждено:** формат хранения/лимиты — по коду; достоверность данных — нет.

### 3.6. HitError widget (вне Analyzer, общий источник памяти)

- **Источник:** `hub.rs:984-994, 992-994`; `RawGameplay.hit_errors`; `calc_ur`; `Widgets.tsx::HitErrorWidgetImpl`.
- **Формулы:**
  - `snapshot.gameplay.hit_errors = errors_f`: последние 48 значений `g.hit_errors` в хронологическом порядке (rev→take48→rev), как f32.
  - Виджет: `recent = hitErrors.slice(-40)`; `early = count(e<0)`; `late = count(e>0)`; `avg = Σrecent/n` (0 если пусто); тик-по-x `left = 50 + clamp(e/60,−1,1)·50%`; высота декоративная `34+((i·37)%46)` (не зависит от e); `errorColor(e)` по знаку/величине; подписи `−60/+60`; `UR` отображается из `gameplay.ur` с подписью `<value> ms` (ошибка единицы: UR = 10·σ, не мс).
  - `gameplay.ur = calc_ur(last10)`: `last10 = g.hit_errors.rev().take(10)`; population variance по этим 10; `ur = sqrt(var)·10`; round 0.01.
- **Единицы:** hit errors — предполагаемые мс; avg — мс; UR — 10×мс (условно).
- **Допущения/ошибки:** знак/состав `hit_errors` не проверены; early/late = только знаки последних 40, ноль не считается; окно ±60 произвольно; UR по последним 10 ошибкам ≠ UR Analyzer (все hits с timing); единица «ms» у UR неверна; пропуски/паузы/рестарт не обрабатываются; нет привязки к объектам/OD.
- **Статус:** UNVERIFIED; **не согласовано** с Analyzer.

---

## 4. Replay-метаданные и точность

- **`player`, `mods`, `score`, `replayFile`, `mapName`:** из хедера `.osr` (`player`, `mods` → `pp_engine::mods_to_string`, `score`) и имени файла/`pp_engine::parse_osu_meta`; `mapName` = `"artist - title [version]"` или имя файла. **O**; точность зависит от парсера; в `parse_osu_meta` — второй парсер `.osu` (потенциальные расхождения с `beatmap.rs`).
- **`accuracy` replay:** `public_accuracy(h)` = `((300·n300 + 100·n100 + 50·n50)/(300·(n300+n100+n50+nmiss)))·100`, округление до 0.01 (`round(…*10000)/100`). **D**; формула стандартная для osu!standard accuracy, но вход — хедер; live `accuracy` в `Analyzer` = `0.0` (не заполняется; фактическая accuracy в `Snapshot.gameplay` считается отдельно `calc_accuracy`).
- **Live `player/mods/score/accuracy/replayFile`:** в `summarize` пустые/нули (`source="live"`); моды используются только для парсинга карты. UI для live их не показывает, но контракт `Analyzer` содержит вводящие в заблуждение нули. **NOT FILLED**.
- **`public_accuracy` vs `hub.calc_accuracy`:** формулы совпадают по смыслу; `hub.calc_accuracy` используется для `Snapshot.gameplay.accuracy`; результат `raw_state.result` считается `calc_accuracy` без проверки `r.hit_miss` (используется); не путать с Analyzer replay accuracy.
- **Header counts (`.osr`):** `parse_osr` читает 6 u16 (при `shorts=6`): `count300, count100, count50, geki, katu, miss`; `count_miss=counts[5]`. `geki/katu` не используются и в standard могут быть ненулевыми (наблюдение: 130/11). Суммы `300+100+50+miss` не проверяются против числа объектов карты/спиннеров/слайдеров. **UNVERIFIED** как «число нот».

---

## 5. Tablet auto-detect и area

- **Источник:** `tablet.rs::detect_otd_settings` (ищет `OpenTabletDriver.Daemon.exe`, `userdata/settings.json`, `settings.json`, `%LOCALAPPDATA%/OpenTabletDriver/settings.json`, `%APPDATA%/OpenTabletDriver/settings.json`; читает `Profiles[].Tablet`, `AbsoluteModeSettings.Tablet.Width/Height`; выбирает профиль по последнему упоминанию `"Group": "<tablet>"` в самом свежем логе `userdata/Logs/*.json`), `detect_otd` (`%LOCALAPPDATA%/OpenTabletDriver/Config/*.json`, рекурсивный поиск объекта с `Width/Height` 5..600, допустимый aspect 0.2..5 или наличие x), `detect_osu_cfg_in` (все `osu!*.cfg` в папке osu!: ключи, содержащие `tablet`; `lower=="tablet"` → `v=="1"`; при ключе с `area` — `numbers_in(v)`: если ≥4 чисел берёт `nums[2], nums[3]`, если 2 — `nums[0], nums[1]`; проверка 5..600; возвращает первый найденный).
- **Формулы/единицы:** значения трактуются как миллиметры (`TabletAreaPrefs {width,height, source}`; `valid` 5..600 мм). Для osu! cfg origin не вычитается; для OTD — значение из JSON без проверки единиц/Emitter/absolute mode.
- **Допущения:** первый валидный кандидат — активная область включённого планшета в мм; OTD лог/профиль указывает нужный профиль; `Width/Height` — область в мм; `Tablet=1` в активном конфиге; `nums[2],nums[3]` — width/height.
- **Ошибки:** жадный рекурсивный поиск может взять не тот JSON-объект (например, размер дисплея/окна); не проверяется `AbsoluteModeSettings.Enable`/`Tablet`/`Enabled`; несколько cfg-файлов (разные пользователи/старые) — вернёт первый по сортировке, даже если `Tablet=0` в активном; `numbers_in` берёт только положительные валидные числа и теряет `-`/дробные? (парсер поддерживает `.`/`-`/`,`); неверная интерпретация координат; автосохранение в `prefs.tablet_area` в `detect_tablet_area` без подтверждения пользователя; **O/H**.
- **Подтверждено:** нет; детект не проверялся на фикстурах/реальных установках OTD; юнит-тестов нет.
- **Как проверить:** фикстуры settings/логов/конфигов (несколько профилей, Tablet=0/1, origin≠0, aspect, не-mm единицы, отсутствие/повреждение), ручная сверка на реальной установке OTD и osu!cfg; требовать подтверждения перед сохранением.

---

## 6. Demo-метрики (не реальные данные)

- `demo_notes(tick)` (`live.rs:675-741`): синтетические 48 нот, `time_ms = 60+0.42i`, `x=100+(f·70)%320`, `y=80+(f·41)%220`, `timing = sin(phase+0.55i)·11+2`, `aim_r=0.22+0.16·(sin(...)+1)/2`, miss каждый 17-й (i%17==5), verdict по `|timing|≤20/60`, `reason` по тем же эвристикам (edge >0.85, late>8, early<−8; miss not_reached/timing по чётности), `peak_speed = 1400+(f·131)%900`, `jump_dist=40+(f·37)%180`, `jump_time=140+(f·53)%240`.
- `demo_summary`/`demo_for`: `summarize(demo_notes,..., "Demo map", demo_area или prefs)`, `source="demo"`, win=32/76/120, advice.sessions=1.
- Назначение: только UI-демо; `source="demo"` позволяет отличить. **Не использовать как проверку реальных формул**: synthetic `advice` и `summary` не доказывают корректность (и могут маскировать проблемы).
- Проверка: unit-тест, что demo не попадает в историю/агрегаты реальных сессий; UI явно помечает demo.

---

## 7. Матрица «подтверждено / надо переписать / сохранить»

| Метрика/блок | Статус | Решение |
|---|---|---|
| `time_ms`/`x/y/kind` объекта | частично O; модель неполна | Сохранить парсинг как основу → расширить (slider ticks/end/spinner, version offset, stable metadata); тесты |
| `win300/100/50` | WRONG для DT/HT/round | Переписать (stable rules) |
| `timingMs` live/replay | UNVERIFIED | Переписать (live adapter semantics + replay decoder), версионировать |
| `verdict`, `miss` | WRONG/UNVERIFIED | Переписать (Judgement engine) |
| `reason` (`edge/late/early/not_reached/timing`) | EXPERIMENTAL/I | Заменить на evidence/unknown; определить заново |
| `aimPx/aimR/aimDx/aimDy` | UNVERIFIED/приблизительно | Переписать spatial engine (калибровка/интерполяция/uncertainty) |
| `edgeShare` | EXPERIMENTAL | Переписать/переопределить (по валидированной метрике и с учётом misses/CI) |
| `jumpDist/jumpTime` | D (карта), ограничения | Сохранить как map geometry с чёткими ограничениями/тестами |
| `peakSpeed` | UNVERIFIED/приблизительно | Переписать (time sync/фильтрация/uncertainty) |
| `timingMean/Sigma/UR` | D поверх UNVERIFIED | Переписать вход + зафиксировать определение (sample/population, inclusion, версия) |
| `earlyShare/lateShare` | EXPERIMENTAL | Переписать порог (привязать к окнам/OD или убрать) |
| `aimMeanR/aimP90R` | D поверх UNVERIFIED | Переписать после spatial; явно исключать/включать misses и писать n |
| `speedPressure/precisionPressure` | EXPERIMENTAL/не валидна | Убрать/переписать с нуля только после валидации |
| `advice` (shrink/enlarge/keep/rec/delta) | EXPERIMENTAL/не валидна | Отключить/скрыть до пилота; затем переписать с abstain/CI |
| `notes/hits/misses` | UNVERIFIED/несогласовано | Переписать (единый источник/сверка) |
| Replay metadata (`score/accuracy/player/mods`) | O/D (accuracy формула верна) | Сохранить с валидацией хедера |
| HitError widget (`hitErrors/early/late/avg/UR`) | UNVERIFIED/несогласовано | Переписать на новый core; исправить единицу UR |
| History (`analyzer_history.json`) | O/D, без версий/сырья | Сохранить формат как основу → версия/метаданные/сырьё/атомарность |
| Auto-detect tablet | UNVERIFIED | Переписать с подтверждением и фикстурами |
| Demo | synthetic | Сохранить только как demo с явной маркировкой |

---

## 8. Как проверять каждую группу (сводка)

1. **Beatmap/windows:** golden `.osu` + таблица OD/моды/скорости/границы; сравнение с song select/эталонным stable расчётом; unit-тесты округлений.
2. **Replay:** фикстуры `.osr` (реальные 5 + синтетические), эталонный декодер `LegacyScoreDecoder`; тесты seed/dummy/negative/backwards/fractional/old-offset/truncated/lazer; проверка frame-time vs press-time; запрет fallback на чужой реплей.
3. **Live:** подтверждение семантики `hit_errors`/counters/clocks на реальной osu!stable (карты: только круги; круги+слайдеры; спиннеры; промахи; ScoreV2; DT/HT); синхронный harness `Feed`; сверка с `.osr` и экраном результата; калибровка курсора/DPI/окон; нагрузочный тест 30 Гц.
4. **Spatial/Judgement:** синтетические траектории/нажатия; границы `round(win)±ε`, slider leniency/ScoreV2/notelock/спиннеры; проверка границ радиуса в игре; отдельно evidence-классификация промахов.
5. **Stats:** фиксированные последовательности timing; определения sample/population, inclusion, missing; сверка UR с независимым калькулятором; тест границ n=0/1/выбросы.
6. **Tablet:** юнит-тесты формул/границ; фикстуры auto-detect; пилот на реальных данных с предрегистрацией и abstain; запрет причинных текстов до подтверждения.
7. **Persistence/UI:** миграции/усечение/коррупция/повторный расчёт; контрактные тесты UI на unknown/confidence/единицы; согласованность UR/счётчиков между виджетом, Analyzer и результатами.
8. **End-to-end:** live vs replay на одном забеге; совпадение counts/результата; отсутствие зависаний main thread; CPU/память курсорного потока.
