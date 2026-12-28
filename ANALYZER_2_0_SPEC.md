# osu! Aura Analyzer 2.0 — техническая спецификация

**Статус:** проект архитектуры; реализация на этом этапе не начата (в рамках аудита код не изменялся).  
**Основание:** `ANALYZER_AUDIT.md`, `ANALYZER_METRICS.md`.  
**Ограничение:** Analyzer 2.0 не должен добавлять новые метрики до того, как существующие высокорисковые метрики получат валидированные определения, тесты и контроль качества.

---

## 1. Цели, принципы и границы

### 1.1. Цели

1. Единое ядро расчётов для live и replay с одинаковыми определениями и версионированием.
2. Разделение **наблюдаемых данных** (сырые события, кадры, память, часы), **производных метрик** (явные формулы) и **интерпретаций** (причины, советы).
3. Соответствие правилам osu!stable (osu!standard): окна, округление, EZ/HR/DT/HT/NC, слайдеры (leniency/ScoreV2), спиннеры, notelock.
4. Явная неопределённость и `unknown`/`insufficient_data` вместо выдуманных причин и рекомендаций.
5. Воспроизводимость: хранение сырых данных и версии метрик, возможность пересчитать любой отчёт после изменения алгоритмов.
6. Производительность: никаких блокирующих операций на main/UI-потоке; bounded CPU/память.

### 1.2. Не-цели (на первом этапе)

- Новые виды метрик/графиков до валидации базовых.
- Автоматические рекомендации по области планшета как «факт» — только experimental/off до отдельной валидации.
- Поддержка не-osu!standard режимов (mania/taiko/catch) и osu!lazer как источника live (в будущем — через отдельный адаптер).

### 1.3. Инварианты

- **I1:** Ни один выход не маркируется как judgement stable, если он не получен из проверенного per-object judgement источника или не воспроизводит правила stable (и не прошёл golden-тест).
- **I2:** Каждая метрика имеет `metric_version`; отчёты с разными версиями не сравниваются и не агрегируются молча.
- **I3:** `unknown` — полноценное значение; отсутствие данных не заменяется нулём/эвристикой по умолчанию без флага качества.
- **I4:** Live и replay используют один `core`; адаптеры отвечают только за сбор/декодирование сырых событий и их provenance.
- **I5:** Причинность не выводится из корреляции. Классификация промаха — только при наличии доказательств; иначе `unknown`.
- **I6:** Tablet advice не выдаётся при недостаточном объёме/неопределённости данных; не содержит причинных утверждений без модели.
- **I7:** Сырой ввод/сырые кадры сохраняются (в разумных пределах) для пересчёта; секреты/персональные данные не логируются.

---

## 2. Архитектура

### 2.1. Схема

```
                 ┌──────────────────────────────┐
                 │        Analyzer Core         │  (чистый Rust, без Tauri/OS/IO, детерминированный)
                 │  contracts, clock model,     │
                 │  matching, judgement,        │
                 │  spatial, statistics, DQ     │
                 └───────────────▲──────────────┘
                                 │ RawSession (events + map context + metadata)
        ┌────────────────────────┴─────────────────────────┐
        │                                                  │
┌───────┴────────┐                               ┌─────────┴──────────┐
│  Live Adapter  │                               │  Replay Adapter    │
│ memory reader, │                               │ strict legacy .osr │
│ val. offsets,  │                               │ decoder, .osu+MD5, │
│ clock sync,    │                               │ header validation  │
│ cursor sampler │                               │                    │
└───────┬────────┘                               └─────────┬──────────┘
        │ raw samples/events                               │ raw frames/events
        └──────────────────────┬───────────────────────────┘
                               ▼
                     ┌───────────────────┐
                     │ Session Store     │  raw JSON/binary + manifest (schema_version, metric_version, env metadata)
                     └─────────┬─────────┘
                               ▼
             ┌─────────────────────────────────┐
             │ Report / Diagnostics (DTO)      │
             │ summary, notes, metrics, DQ,    │
             │ confidence, unknown/abstain     │
             └───────────────┬─────────────────┘
                             ▼
        ┌────────────────────┴─────────────────────┐
        │ Tauri commands (async/off-main-thread)   │
        │ React: AnalyzerBody/AnalyzerViz/Widgets  │
        └──────────────────────────────────────────┘
```

### 2.2. Модули и зависимости

| Модуль | Ответственность | Зависит от | Не зависит от |
|---|---|---|---|
| `analyzer_core::contracts` | Типы данных, единицы, инварианты, `MetricVersion`, `Confidence`, `DataQuality`, `Unknown` | — | OS, Tauri, IO |
| `analyzer_core::clock` | Модель времени: monotonic QPC/Instant ↔ game clock, rate (DT/HT), паузы, интерполяция, погрешность | contracts | живой памяти |
| `analyzer_core::matching` | Сопоставление событий (hit error/press) с объектами с учётом неопределённости и ограничений (не жадный ±15 мс) | contracts, clock | UI |
| `analyzer_core::judgement` | Правила osu!stable: окна, round/`<`, EZ/HR/DT/HT, слайдеры/leniency/ScoreV2, спиннеры, notelock, combo/miss; сверка с официальными счётчиками | contracts, map model | live IO |
| `analyzer_core::spatial` | Калиброванная transform-модель, позиция в момент события (интерполяция + ошибка), расстояния/смещения/edge margin/скорость с неопределённостью | contracts, clock | рекомендации |
| `analyzer_core::statistics` | Определения/версии средних, σ, UR, перцентилей, early/late, inclusion/missing, n/CI | contracts | сырые OS API |
| `analyzer_core::data_quality` | Оценка качества сессии: gap/дрейф/сэмплирование/рассинхрон/расхождения, правила abstain | contracts, statistics | UI |
| `analyzer_core::tablet` | **Experimental** модель/правила (см. §8); по умолчанию выключена | contracts, statistics, DQ | live IO |
| `analyzer_adapters::live` | Чтение памяти, валидация сигнатур/оффсетов, захват сырых hit errors/clock/counters, курсорный сэмплер с high-res временем, калибровка окна/DPI, запись RawSession | contracts, core | UI, replay |
| `analyzer_adapters::replay` | Строгий legacy-decoder (seed/dummy/negative/backwards/old offset/fractional delta/keys), поиск карты по MD5 без fallback, парсинг карты, запись RawSession | contracts, core, beatmap parser | live IO |
| `analyzer_adapters::live_sim` | Подача RawSession в core в детерминированном времени (для тестов live/replay parity) | contracts, core | — |
| `analyzer_storage` | Версионированные сессии, сырые данные + manifest, атомарная запись, миграции, retention | contracts | представляющий UI |
| `analyzer_commands` (Tauri) | Асинхронные команды, события, DTO; без тяжёлого I/O на main thread | все адаптеры/ядро | — |
| `frontend` | Отображение, фильтры, confidence/unknown, без собственных расчётов метрик (кроме форматирования) | DTO | — |

**Направление зависимостей:** `adapters → core::contracts`; `core` не импортирует Tauri/OS/IO; `statistics` и `tablet` не зависят от адаптеров и UI; UI не пересчитывает метрики (сейчас, например, `AnalyzerBody` фильтрует/интерпретирует `±8 мс`, `aimR>0.85` — должно уйти в core/DTO).

---

## 3. Контракты данных (v2, черновик)

Все единицы явно в именах/полях; времена — `i64/f64` в мс, а также `u64` monotonic ns для сырых событий. Все структуры сериализуются с `schema_version`.

### 3.1. `MapContext`

```text
MapContext {
  schema_version: u32,
  map_id?: u32, set_id?: u32,
  md5: string,                       // обязательно; проверяется при загрузке
  osu_version: u32, mode: "standard",
  title/artist/creator/version: string,
  od_raw: f64, cs_raw: f64, ar_raw: f64, hp_raw: f64,
  mods: u32,                         // stable legacy bitmask; нормализованный список
  mods_list: [string],
  speed_multiplier: f64,             // 1.5 DT/NC, 0.75 HT, 1.0
  score_version: "v1" | "v2",        // ScoreV2 бит
  timing_offset_ms: f64,             // beatmapOffset для version<5 и др. проверенные поправки
  objects: [MapObject],
  object_count: u32,                 // сверяется с raw_map/памятью/картой
}

MapObject {
  index: u32,                        // исходный индекс в .osu
  kind: "circle" | "slider" | "spinner",
  start_ms: f64,                     // map time (исходный)
  end_ms?: f64,                      // для slider/spinner (из .osu геометрии/таймингов)
  position: {x: f32, y: f32},        // osu px
  radius: f32,                       // osu px, вычислен по stable-правилам (CS+mods)
  stack?: u32,
  slider?: { repeats: u32, length_px: f64, end_position, duration_ms, ticks: [...] },
  spinner?: { max_ticks: u32, duration_ms: f64 },
  hit_windows: StableHitWindows,     // см. ниже; всегда рассчитаны для map+mods+score version
}
```

### 3.2. `StableHitWindows`

```text
StableHitWindows {
  metric_version: u32,
  score_version: "v1"|"v2",
  // значения в РЕАЛЬНОМ времени (после speed scaling), уже с округлением stable:
  w300_real_ms: f64, w100_real_ms: f64, w50_real_ms: f64,
  rounding_rule: "stable_lt_round" | "...", // документированное правило
  raw_formula_values_ms: {w300,w100,w50},   // до speed/round — для диагностики
  od_effective: f64, cs_effective: f64,
}
```

**Правило (подлежит подтверждению тестами на конкретной сборке):** `OD_eff`: EZ×0.5, HR×1.4 cap10; windows `80−6·OD`, `140−8·OD`, `200−10·OD`; stable-округление (`hit error < round(hit_window)` для osu!/taiko) и speed scaling (`/1.5` DT/NC, `/0.75` HT — уточнить, как именно stable округляет каждое окно); в ScoreV2 выключена slider leniency.

### 3.3. Сырые события (`RawSession.events`)

```text
EventEnvelope {
  seq: u64,
  t_mono_ns: u64,            // QPC/monotonic, одинаковый для всех источников сессии
  t_game_ms?: f64,           // по clock-модели; необязательно для уже-в-реальном-времени
  source: "memory" | "replay" | "derived",
  confidence: 0..1,
  data: EventData,
}
EventData =
  | CursorSample { x_screen: i32, y_screen: i32, x_osu: f32, y_osu: f32, screen_rect_id?: u32, gap_ms?: f64 }
  | KeyState { buttons: u8, changed_mask: u8 }           // из replay-кадра или live-ввода
  | HitErrorObserved { value_ms: i32, raw_index: u64 }    // ТОЛЬКО как наблюдение памяти, без привязки к объекту
  | GameStateChange { from, to, clock_ms: f64 }
  | PauseResume { paused: bool, clock_ms: f64 }
  | FrameBoundary { source_frame_index: u64, delta_raw: f64, keys_raw: u32 }
  | ...
```

Ключевые правила:
- `HitErrorObserved`/`KeyState` — **вход**, а не judgement. Привязка к объектам выполняется в `core::matching` с явной моделью и confidence, а не в адаптере/по индексу.
- Для replay `KeyState` извлекается строгим декодером; кадры с `-12345` (seed), dummy `(256,-500)`, обратным временем обрабатываются по правилам stable и **не превращаются в события курсора/клавиш**; `delta<0` в начале сохраняется как часть реального timeline (см. аудит §7), а не отбрасывается наивно.
- Для live `CursorSample` содержит как сырые экранные координаты, так и результат калиброванной transform (или transform применяется в core); сохраняется `screen_rect_id`/параметры, чтобы пересчитать после смены разрешения/DPI.

### 3.4. Запись результата по объекту (`NoteRecord`)

```text
NoteRecord {
  object_index: u32,
  kind: "circle"|"slider"|"spinner",
  start_ms: f64,                 // real gameplay time (после speed/offset)
  // Тайминг:
  timing: { value_ms: f64, source: "memory_hit_error"|"replay_press"|"derived",
            uncertainty_ms: f64, quality: "verified"|"estimated"|"unknown" } | null,
  // Judgement:
  judgement: {
     result: "300"|"100"|"50"|"miss"|"unknown",
     source: "stable_reference"|"stable_rules_estimated"|"unknown",
     confidence: f32, errors?: [string]
  },
  // Пространство (только если есть валидная позиция в момент события):
  spatial?: {
     distance_px: f32, distance_r: f32, dx_px: f32, dy_px: f32,
     position_uncertainty_px: f32, timing_uncertainty_ms: f32,
     source: "cursor_interpolated"|"replay_frame"|"memory_sample",
     quality: ...
  },
  // Движение/карта:
  movement?: { jump_distance_px: f32, jump_time_ms: f32 },  // явно map geometry, не player metric
  peak_speed?: { value_px_s: f32, uncertainty_px_s: f32, method, n_samples },
  // Интерпретация — отдельно и только с доказательствами:
  miss_evidence?: {
     press_observed: bool, press_time_uncertainty_ms?: f64,
     cursor_at_object: bool, cursor_distance_r?: f32,
     notelock_suspected?: bool, slider_tail?: bool,
     cause: "unknown"|"no_cursor_data"|"outside_window"|... // только доказанные классы
  }
}
```

Поля `reason: edge/late/early/not_reached/timing` в старом виде **не сохраняются** как факт; UI получает согласованные с core фильтры и явные evidence-поля (см. §6, §8).

### 3.5. Сессия и отчёт

```text
SessionManifest {
  schema_version: u32, metric_version: u32,
  session_id: u64, started_at_unix_ms, ended_at_unix_ms,
  source: "live"|"replay"|"demo",
  map: MapContext,
  device: { screen_w, screen_h, dpi_scale, window_mode, client_rect, monitor, cursor_source: "os"|"replay", tablet_area?: {w_mm,h_mm,source,verified: bool} },
  osu_version?: string, aura_version: string,
  header?: ReplayHeaderInfo,     // для replay
  raw_trace_ref: string,         // путь к сырому файлу (сжатому) или inline
  data_quality: DataQuality,
}
DataQuality {
  overall: "good"|"fair"|"poor"|"insufficient",
  clock_sync_error_ms: f32,
  cursor_gap_fraction: f32,
  cursor_sampling_hz_median/p95,
  game_counter_mismatch: { notes, hits300, hits100, hits50, misses, header?, delta } | null,
  map_md5_verified: bool, same_clock_domain: bool,
  flags: [string],
}
ReportV2 {
  schema_version, metric_version, source, active,
  map: MapContext (summary), player/mods/score/accuracy (с provenance),
  counts: { objects, judged, hits300, hits100, hits50, misses, unknown, source: "stable"|"estimated"|"mixed" },
  notes: [NoteRecord],
  stats: {
     timing: { n, mean_ms, sigma_ms, ur, ur_definition_version, ci? } | { n, unavailable },
     early_late: { neutral_band_ms, early, late, neutral, n } | ...,
     spatial: { n, mean_r, p90_r, coverage } | ...,
     edge: { n, threshold_r, share, misses_included? } | ...
  },
  advice?: { ... } // только если включён experimental tablet advisor; см. §8
}
```

### 3.6. Правила отсутствия данных

- Если `timing` отсутствует/невалиден — `null`, статистика считает только валидные значения и публикует `n` и `missing`/coverage.
- Если `judgement` не доказан — `unknown`, а не `miss`/`300`.
- Если позиция курсора отсутствует/устарела — `spatial=null`, `quality="unknown"`.
- `insufficient_data` — для любой агрегированной метрики, не прошедшей гейты DQ (см. §7).

---

## 4. Адаптеры

### 4.1. Live adapter (osu!stable)

**Ответственность:** получить сырые наблюдения с проверяемым качеством, ничего не «домысливая» о judgement.

1. **Валидация памяти:** проверять AOB-сигнатуры и смещения по версии osu!.exe (версия/сборка в `SessionManifest`); обязательные поля — `status`, `score_base`, `hit300/100/50/miss`, `hit_errors`, `play_time`/`audio_time`, `mods`, `map` (folder/osu_file/md5/object_count). Если обязательное поле/счётчик отсутствует — сессия не начинается (или `data_quality=insufficient`), а не подставляется молча.
2. **Часы:** одновременно (в одном критическом чтении/с минимальным окном) снимать `t_mono_ns` (QPC), `audio_time`, `play_time`, `game_state`, `hit_errors.len/counters`; вести калибровку `game_ms ↔ mono_ns` (линейная регрессия на участке без пауз, отдельные сегменты после pause/retry/seek), хранить её; при DT/HT учитывать реальную скорость clock (проверить, в каких единицах `audio_time`/`play_time` — map/real — и зафиксировать тестами); при паузе создавать разрыв сегмента, а не растягивать время.
3. **Hit errors:** рассматривать список только как **наблюдения**; на старте и при изменениях фиксировать `hit300/100/50/miss`, `combo`, `score`, `object_count`, `hit_errors` (полный снимок/лайфтайм). Привязка к объектам делается в core с учётом counters и known object model; если невозможно однозначно сопоставить — `unknown`/не включать в метрики, не «досыпать» miss по cutoff. Обязательна валидация на реальных картах (только круги → слайдеры → спиннеры → промахи → ScoreV2).
4. **Курсор:** отдельный поток с high-resolution timer (QPC `Sleep`/waitable timer; проверить фактический интервал), кольцо с явным временем `mono_ns`, без потери данных на окне анализа (динамический буфер/сегменты), без `sleep(4ms)` допущения; сохранять сырые экранные координаты и `ClientRect`/DPI; при смене окна/разрешения/фокуса/паузы — новый сегмент. В core — калиброванная `to_osu` с проверкой на 16:9/16:10/4:3, 100/125/150% DPI, windowed/borderless/fullscreen, multi-monitor; предпочтительно получать raw/игровые координаты, если доступны; иначе явно указывать `position_uncertainty`.
5. **Lifecycle:** явные состояния `menu/select/playing/paused/results/retry/exit`; старт/конец сессии по фактам (а не только по `status==2`/эвристикам); при mid-map attach — сессия помечается `partial` (coverage/notes before attach), без синтетических miss.
6. **Производительность:** вся работа — в фоновом потоке; UI получает только готовый `ReportV2` (и/или дельты); никаких синхронных тяжёлых операций в Tauri-командах на main thread.

### 4.2. Replay adapter

1. **Строгий legacy-decoder** по `ppy/osu` `LegacyScoreDecoder` (и сверка с реальными stable-реплеями):
   - заголовок: mode/version/md5/player/rmd5/counts (включая geki/katu/miss)/score/max_combo/perfect/mods/life/timestamp/replay_len; строгая проверка границ/типов; поддержка `version` и `beatmapOffset` для карт version<5; для новых/lazer-версий (≥30000001) — либо полная поддержка `compressedScoreInfo`, либо явный отказ (не молчаливый неверный разбор);
   - LZMA: стандартный заголовок 5+8 байт, ограничения размера; leading byte variations — только с проверкой и логированием;
   - кадры: целочисленные/дробные delta по правилам stable; `-12345` — seed (игнорировать, при необходимости сохранить в метаданные); dummy-кадры `(256,-500)` (time 0 / SkipBoundary−1) удалять по правилам stable; обратный ход времени — правило stable/`LegacyScoreDecoder` (не пропускать произвольно); negative deltas в начале — часть timeline; keys не маскировать без документации (для standard допустимые биты отдельно); сохранять frame index/delta в сырых событиях;
   - границы: неполный/обрезанный файл → явная ошибка, не частичный «успех»; размеры файлов/декомпрессии — лимиты.
2. **Поиск карты:** только точный MD5; никакого fallback на другой `.osr`/карту. Если MD5 не найден — ошибка `map_not_found` с понятным кодом в UI; кэш MD5→path; если `osu!.db` не парсится — скан с ограничением/прогрессом в фоне (не main thread).
3. **Сопоставление с картой:** парсить полную карту (объекты/слайдеры/спиннеры/тайминги) в `MapContext`; проверять `mode`, версию, MD5; для header counts — сохранить как **официальные счётчики** и сравнить с независимо рассчитанными/декодированными; расхождение → `data_quality` warning/unknown для затронутых метрик, не перезапись скрытно.
4. **Парсинг `.osu`:** версия/формат, `CircleSize/OverallDifficulty/AR/HP`, `HitObjects` всех типов (включая slider path/repeats/length/ticks/end, spinner), `TimingPoints` при необходимости, BOM/комментарии, строгие ошибки; один общий парсер с live (или эталонный `rosu-map`/аналог) вместо двух независимых.
5. **События:** из кадров строить `RawSession` (frame boundaries, cursor samples, key states) в исходном времени; не считать rising edge нажатием «в вакууме» — сохранять key state и передавать в `core::matching`.

### 4.3. Live Sim adapter (для тестов и валидации)

- Превращает `RawSession` (например, из `.osr` или синтетики) в детерминированное событие-время и прогоняет через `core` с эмуляцией тиков, задержек/джиттера, пауз; позволяет проверять live и replay на одном входе и регрессии без запуска игры.

---

## 5. Ядро: движки

### 5.1. Matching engine

Вход: `MapContext.objects` (в real-времени, с учётом `speed` и offset), сырые события/наблюдения (hit errors, press/key states, counters), clock-модель.

Задачи и правила:
- Не привязывать `hit_errors[i]` к объекту только по индексу. Сначала проверить/определить семантику источника (тестами на stable): сколько записей, какие объекты, знак, единицы, включаются ли miss/slider ticks. До подтверждения — держать их как `observed`, а не judgement.
- Использовать официальные счётчики stable (если доступны) как ограничения/сверку (сколько 300/100/50/miss/objects); расхождения → `data_quality` и `unknown` для неоднозначных объектов.
- Для replay: модель нажатий по key-state (down/up) с учётом удержания/notelock/слайдеров; кадры `KeyState` + временная неопределённость (`t_frame ± delta/2`), интерполяция позиции только с оценкой ошибки; если событие попадает в неоднозначное окно (два объекта/notelock/граница) — приоритет stable-правилам и явный `unknown` при неустранимой неоднозначности.
- Алгоритм соответствия: монотонное сопоставление (DP/интервальная проверка) по объектам и событиям с учётом `event_time_uncertainty` и `hit_windows`; не жадный `next_index` с ±15 мс. Возвращать для каждого объекта `matched_event | none | ambiguous` + confidence.
- Паузы/провалы/seed/dummy/retry — границы сегментов; не сопоставлять события через разрыв.

### 5.2. Judgement engine (stable rules)

- Реализовать отдельный **stable rules engine** с версией правил и тестами:
  * окна: OD/EZ/HR, speed scaling DT/NC/HT, stable rounding (`< round(window)` — проверить на сборке), граничные значения, `ScoreV2`;
  * объекты: круги, слайдеры (голова, leniency при ScoreV2 off, тики/концы/хвосты/промахи), спиннеры;
  * notelock/перекрытие окон;
  * источник judgement:
    - **official** — если получен из проверенного per-object источника (в live — только после подтверждения, что память даёт per-object judgement; иначе не использовать),
    - **estimated** — если воспроизведён правилами stable по событиям нажатий/позициям,
    - **replay_reported** — только суммарные счётчики хедера (для totals/сверки),
    - **unknown** — при неоднозначности.
  * `judgement` никогда не смешивает estimated-verdict и official-counts в одном поле: отдельно `summary.counts.official`, `summary.counts.estimated`, `mismatch`.
- Тесты: таблица OD/моды/границы; карты с слайдерами/спиннерами/ScoreV2; синтетические сценарии notelock/early/late; сверка с реальными результатами stable.

### 5.3. Timing engine / clock model

- Часы: `ClockModel` = сегменты `(mono_start, mono_end, game_start_ms, rate, offset, quality)`; калибровка по живым наблюдениям/декодеру; паузы создают разрыв (rate=0, отдельный сегмент); в live — учитывать DT/HT rate (проверить, в каких единицах приходит `audio_time/play_time`); хранить оценку погрешности (`sync_error_ms`).
- Позиция/время события: для live — интерполяция между соседними синхронизированными точками с границами ошибки; для replay — `t_frame` и `delta` с интервалом неопределённости (`±delta/2` или по документированному правилу stable).
- `to_osu`: калиброванная функция playfield transform на основе проверенных параметров клиента (размер клиента, DPI-awareness, режим окна, letterboxing, multi-monitor); тесты round-trip/эталонной сетки; при несоответствии — `spatial=unknown` с флагом.
- Cursor interpolation: линейная (или модель движения) между сэмплами с ошибкой `position_uncertainty_px`; не выдавать точку без погрешности; при `gap > threshold` — `unknown`.

### 5.4. Spatial engine

- Выходы: `distance_px`, `distance_r`, `dx/dy`, `edge margin` (например `radius_px − distance_px` с явным знаком), `position_uncertainty_px/miss`, `peak_speed` с методом/погрешностью.
- `edge`: не бинарный ярлык 0.85R; используем измеряемую величину `distance_r` + неопределённость + порог, явно объявленный как эвристика/параметр версии; для miss — только если есть валидная позиция в момент предполагаемого нажатия/окна; иначе `unknown`.
- `miss evidence`: отдельные факты: было ли нажатие (и когда/с какой неопределённостью), где был курсор в окне, был ли объект заблокирован notelock, слайдер-хвост/тик; `cause` — только при доказанной классификации; иначе `unknown` с перечнем имеющихся фактов.
- `peak_speed`: метод и версия (частота сэмплов/интерполяция/окно/фильтры), оценка погрешности; не смешивать с «требуемой скоростью» карты.

### 5.5. Statistics engine

- Зафиксировать определения и версии:
  * включение объектов (круги/головы/слайдеры/спиннеры; misses/unknown), `n`, `missing`;
  * `timing_mean/sigma` — явно population/sample, только валидные `timing` с указанием n/погрешности; при малом n — `insufficient`;
  * `UR` — отдельное определение (например, sample/population; какие объекты; как обрабатываются отсутствующие/границы), версия; согласовать с UI (не путать с 10×σ без определения; исправить подпись «ms»);
  * `early/late`: нейтральная зона должна быть явно определена (например, доля от окна/OD или 0 — как отдельная метрика «знак ошибки»), не фиксированные ±8 мс без обоснования; публиковать `early/late/neutral,n`;
  * перцентили: явный метод (nearest-rank/linear interpolation) и версия; при малом n — `insufficient`;
  * все агрегаты — только по сессиям с совместимой `metric_version`/`schema_version`; не смешивать live/replay/разные источники в одну статистику без разделения.
- Отделять `summary.counts` (official/estimated) от `stats`.

### 5.6. Data Quality & abstain

- `DataQuality`: см. §3.5; вычисляется по сырым данным: доля пропусков курсора, частота/джиттер сэмплирования, ошибка синхронизации часов, паузы/ретраи, расхождение official/estimated counts, `map_md5_verified`, `same_clock_domain`, число валидных/невалидных нот.
- Гейты: если `overall < fair` или ключевые поля отсутствуют → метрики помечаются `insufficient_data`, UI показывает причину; никаких рекомендаций/причинных выводов.
- Публиковать `n`, `missing`, `coverage`, `confidence` рядом с каждой метрикой.

### 5.7. Persistence / Session Store

- `sessions/<id>/manifest.json` (SessionManifest) + `raw` (сжатый бинарный/JSON поток событий/кадров; retention настраиваемый, например 16 последних сессий/лимит МБ) + `reports/<metric_version>.json` (пересчитываемые).
- Атомарная запись (temp+rename), контрольные суммы, версия схемы, миграции; при повреждении — явная ошибка/карантин, не тихий default.
- Хранить окружение сессии: разрешение/DPI/окно, tablet area (с `verified`), источник курсора, версия osu!/Aura, моды/ScoreV2, MD5, header counts.
- Пересчёт всех производных при смене `metric_version`; старые отчёты остаются с своей версией и не сравниваются молча.
- Убрать `advice`-override при чтении истории: совет — свойство отчёта/агрегата с явной областью действия (сессия/агрегат) и версией.

---

## 6. Tablet Advisor 2.0 (experimental, off by default)

**Требование:** до подтверждения связи «область планшета → движение/точность» совет не выдаётся как рекомендация.

Этапы:
1. **Сбор валидированных признаков:** только из core: распределение ошибок попадания в px/мм (после калибровки/неопределённости), скорость/ускорение движения с доверительными интервалами, частота пропусков/крайних попаданий, размер выборки, разнообразие паттернов; никаких смешанных сессий без нормализации.
2. **Модель:** явно заданная (физическая/регрессионная) связь `area_size → hand_travel_mm_per_px`, `precision_limit` с оценкой неопределённости; валидация на предрегистрированном пилоте (изменение области vs контроль, заранее определённые исходы, CI); отдельно проверить, что рекомендация улучшает исход, а не коррелирует.
3. **Правила abstain:** `no_area`, `collecting(n<N)`, `insufficient_quality`, `ambiguous_pressure` (оба высоких/низких), `no_validated_model`, `high_uncertainty`; пороги — из модели/данных, не произвольные; публиковать `n`, `uncertainty`, `effect_size`, `confidence`.
4. **Тексты:** только описательные факты/измеренные величины и явная оговорка об экспериментальности; запрещены причинные утверждения без модели («рука не успевает», «точности не хватает»).
5. **UI:** скрыть/помечать experimental до прохождения пилота; переключатель осознанного включения; показ основания/чисел/неопределённости.
6. **Auto-detect:** только с подтверждением пользователя перед сохранением; проверка активного профиля/режима/единиц; фикстуры; никогда не подменять введённую вручную область молча.

---

## 7. Frontend/UI контракт

- Все метрики приходят из core/DTO с полями `metric_version`, `quality`, `confidence`, `n`, `missing`, `unknown`, `insufficient_data`; UI не пересчитывает и не придумывает пороги (убрать локальные `±8`, `aimR>0.85`, edge-фильтр и т.п. — они должны быть частью определения/параметров в DTO).
- Явно разделять:
  * official/estimated/unknown judgement;
  * measured vs approximate spatial;
  * причину промаха (evidence) vs unknown;
  * UR/σ с корректными единицами и определением (не подписывать UR как ms).
- История: показывать версию метрик и качество сессии; запретить смешивать советы/агрегаты между версиями; «Сессия» vs «Агрегат» — разные объекты.
- Виджеты (`HitErrorWidget`, `AnalyzerWidget`) используют тот же core-контракт (не отдельный `calc_ur` по сырому списку памяти); при нехватке данных — `—`/`unknown`, без ложных нулей.
- Производительность: Tauri-команды асинхронные/off-main-thread; polling адаптивный/по событиям; тяжёлые расчёты не в UI-потоке.

---

## 8. Производительность и конкурентность

- Live-сэмплер курсора: high-resolution ожидание (waitable timer/QPC) с измерением фактического интервала; bounded ring с сегментацией; при переполнении — сохранять статистику пропусков, не терять молча; бюджет CPU измерить (например <1–2% ядра в игре).
- Состояние/снимок: не пересчитывать тяжёлые агрегаты на каждом 33 мс тике; кэшировать по изменению/версии; `AnalyzerBody` — 1–2 Гц при видимости, пауза при скрытом окне.
- Команды: `analyze_latest_replay` (поиск MD5/скан/декомпрессия/парсинг) — только `spawn_blocking`/async; `analyzer_report` — лёгкая выдача подготовленного отчёта; `detect_tablet_area` — async, с подтверждением.
- Блокировки: не держать мьютексы во время I/O/тяжёлых расчётов; poison-safe обработка; события наружу — только после снятия локов.

---

## 9. Порядок миграции (без одновременного переписывания всего)

**Фаза 0 — стабилизация/безопасность (сразу):**
- Пометить в UI как experimental/отключить причинные советы tablet advisor и метки `edge/not_reached/timing` как «факты»; показать предупреждение о достоверности/скрыть проблемные метрики.
- Выключить автосохранение auto-detect area без подтверждения; запретить `analyze_latest` fallback на чужой `.osr` (ошибка вместо чужого реплея).
- Ввести `metric_version`/`schema_version` и `unknown`; не смешивать старые архивы с новыми.
- Перенести тяжёлые команды в async/off-main-thread.

**Фаза 1 — контракты и тестовый фундамент:**
- Выделить `analyzer_core` (contracts, clock, matching, judgement stub, spatial stub, statistics, DQ), `RawSession`, фикстуры `.osr/.osu` и golden-тесты; собрать эталонный legacy-decoder; подтвердить семантику stable-правил.

**Фаза 2 — replay adapter 2.0:**
- Строгий декодер, seed/dummy/negative/backwards/old offset/fractional/version, запрет fallback, полный парсинг карты, header vs decoded validation; golden-тесты на реальных `.osr`; выдать `ReportV2 source=replay` с official counts + estimated per-note + DQ.

**Фаза 3 — map + judgement engine:**
- Полный `MapContext` (слайдеры/спиннеры/тики/концы/ScoreV2/notelock), стабильные окна/modы/speed/rounding; тесты границ и реальных результатов; сверка counts.

**Фаза 4 — live adapter 2.0:**
- Эмпирически подтвердить семантику `hit_errors`, clocks, counters, смещений на osu!stable; новый сэмплер/синхронизация/калибровка; перевести на общий core; live_sim + parity-тесты с replay; миграция lifecycle/пауз/ретраев.

**Фаза 5 — spatial/statistics/DQ:**
- Калиброванная spatial-модель с неопределённостью; переопределение edge/evidence; версионированные statistics (UR/σ/early-late/percentiles/CI); DQ-гейты и abstain; обновить UI-контракты и виджеты; исправить единицы/дубли UR.

**Фаза 6 — history/persistence 2.0 и tablet:**
- Session store с сырыми данными/метаданными/версиями/миграциями; пересчёт; убрать override советов в истории; затем (только после валидации) experimental tablet advisor 2.0 с пилотом/abstain/UI-переключателем; финальные e2e/нагрузочные тесты.

**Критерии перехода между фазами:** golden-тесты зелёные; live/replay parity в объявленных допусках; `notes/counts` согласованы; DQ-гейты проверены; ревью (aura-reviewer) подтверждает контракты и отсутствие скрытых эвристик.

---

## 10. Тестирование (инфраструктура, детали — в `ANALYZER_AUDIT.md` §8)

- **Фикстуры:** реальные `.osr` + соответствующие `.osu` (MD5), синтетические `.osr`/`.osu`, OTD/osu cfg фикстуры; версионируются в `tests/fixtures/`, не зависят от локальной машины.
- **Golden layer:** эталонный legacy-decoder (по `ppy/osu`), эталонный stable-window/judgement расчёт, ожидаемые `RawSession`/`ReportV2` JSON; CI-проверка.
- **Property/unit тесты:** границы окон/rounding, seed/dummy/negative/backwards, курсор/clock/transform, statistics inclusion/UR/percentiles, DQ/abstain, persistence migration/corruption.
- **Parity:** `live_sim` vs `replay` на одном `.osr`; live-захват на реальной игре vs `.osr` того же забега; допуски и объяснения расхождений.
- **Реальные проверки:** минимум N записей с результатами stable (скриншоты/память), сверка counts/accuracy/score; controlled test maps (OD, слайдеры, спиннеры, ScoreV2, DT/HT, version<5); ручная разметка small maps.
- **UX/производительность:** нагрузочные тесты 30/60/250 Гц, CPU/память, отсутствие блокировки main thread, UI-контрактные тесты на unknown/confidence/единицы.

---

## 11. Что будет считаться завершённым (Definition of Done для Analyzer 2.0)

- Каждая публикуемая метрика имеет: определение, единицы, версию, источник/качество, тесты и статус (`verified`/`experimental`/`disabled`).
- Live и replay проходят parity-тесты; official counts stable сверяются с результатами; расхождения объяснены/помечены.
- `unknown/insufficient_data` используются корректно; tablet advice отсутствует или строго experimental с abstain и без причинных обещаний.
- Сырые данные/метаданные/версии сохраняются, отчёты пересчитываемы; история не смешивает версии/агрегаты.
- Производительность в игре в пределах бюджета; тяжёлые операции не на main thread.
- Независимое ревью (`aura-reviewer`) подтверждает отсутствие неподтверждённых формул/причинных выводов и полноту тестов.
