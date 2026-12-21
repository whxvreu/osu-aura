<p align="center">
  <img src="assets/aura-logo.png" width="160" alt="osu! Aura logo" />
</p>

<h1 align="center">osu! Aura</h1>

<p align="center">
  <b>Dynamic Island‑стиль оверлей для osu!standard (osu! stable)</b><br/>
  live PP, точность, комбо, поиск и скачивание карт, профили игроков, лидерборды и Discord Rich Presence — всё в одном плавающем острове.
</p>

<p align="center">
  <a href="../../releases/latest"><img alt="Release" src="https://img.shields.io/github/v/release/whxvreu/osu-aura?style=for-the-badge&color=ff4fa3" /></a>
  <img alt="Platform" src="https://img.shields.io/badge/platform-Windows%2010%2F11-5e8bff?style=for-the-badge" />
  <img alt="Game" src="https://img.shields.io/badge/mode-osu!standard-ff6bb5?style=for-the-badge" />
</p>

<p align="center">
  <img src="assets/screenshots/gameplay.png" width="900" alt="Aura во время игры" />
</p>

---

## Возможности

### Dynamic Island
- **Компактный вид:** обложка карты, название, артист · сложность, моды и **визуализатор реального звука** (WebAudio-анализ аудиофайла карты, синхронизированный со временем игры из памяти osu!).
- **Во время игры** остров сжимается в мини-пилюлю 150×58, а рядом появляется отдельное кольцо прогресса карты. Удержание ЛКМ (время настраивается, 0.3–2 с) раскрывает подробную панель: accuracy + грейд, счёт, live PP (+ дельта) и FC PP, комбо, хиты 300/100/50/miss, прогресс и время.
- **Экран результата / реплея:** рядом с островом — PP-кружок за этот скор; при раскрытии он «вливается» в остров, и показывается статистика именно этого скора (accuracy, грейд, счёт, PP за скор и Map PP, комбо, хиты, моды, звёзды).
- Оверлей виден **только поверх osu!** — при переключении в другое приложение он скрывается и возвращается вместе с игрой.

### Виджеты
| Виджет | Размер | Содержимое |
| --- | --- | --- |
| Accuracy | 148×148 | кольцо точности, хиты 300/100/50/miss |
| Grade | 148×148 | текущая оценка SS / S / A… |
| Combo | 148×148 | текущее комбо и мини-полоса до максимума карты |
| Live PP | 176×54 | компактный live PP во время игры и в idle |
| Map PP | 308×112 | сколько PP даст выбранная карта (SS FC, с учётом модов) |
| Score | 308×148 | счёт, точность, комбо, грейд |
| Hit Error · UR | 308×148 | график ошибок попаданий, UR, early/late, среднее |
| Player HP | 308×148 | аватар, ник и полоса здоровья |
| Map Progress | 440×112 | карта, звёзды, BPM, прогресс, время, хиты, грейд |

Все виджеты перетаскиваются, растягиваются за уголок (контент масштабируется), скрываются в «Библиотеке» и раскладываются по профилям.

### Поиск по osu! прямо в острове
В главном меню или song select зажми ЛКМ на острове — он раскроется в панель поиска, которая работает через osu! API v2 (OAuth-вход через основной браузер):

- **Карты** — поиск по названию/артисту/мапперу, статус, сортировка, фильтры по жанру, языку, наличию видео и сториборда; обложки, сложности со звёздами, BPM, избранное, прослушивания. Кнопка **«Скачать»** тянет `.osz` и автоматически открывает его в osu! для импорта.
- **Игроки** — подвкладки **Поиск / Performance / Score**: поиск игроков по нику или ID и лидерборды как на сайте osu! с фильтром по стране и подгрузкой страниц.
- **Профиль игрока** — аватар, флаг, PP, глобальный и страновой ранг, точность, уровень, время в игре, хиты, комбо, счётчики SS/S/A (включая silver) и топ-5 лучших скоров.
- **Страница карты** — открывается кликом по карточке карты или по скору в профиле: описание, теги, выбор сложности и **лидерборд** выбранной сложности (глобальный / по стране), скачивание `.osz`, переход на osu.ppy.sh.
- Панель закрывается кликом в любом пустом месте вне острова, крестиком или **Esc**. Размер панели настраивается в редакторе.

<p align="center">
  <img src="assets/screenshots/search.png" width="780" alt="Поиск карт" /><br/>
  <img src="assets/screenshots/mappage.png" width="780" alt="Страница карты с лидербордом" /><br/>
  <img src="assets/screenshots/profile.png" width="780" alt="Профиль игрока" />
</p>

### Discord Rich Presence
- Aura выводит собственную активность в Discord: что играет в osu! (`Артист — Название [сложность]`, `97.42% · 523x · 214pp`), полосу прогресса карты, а также состояние song select, экрана результата и главного меню.
- **«Убрать активность osu!»** — Aura записывает `DiscordRichPresence = 0` в конфиг osu! (когда игра закрыта, применяется после выхода osu!), чтобы в Discord осталась только её активность; при выключении возвращает прежнее значение.
- Большая картинка активности — иконка Discord-приложения. Загрузите [`assets/aura-logo.png`](assets/aura-logo.png) в Discord Developer Portal → ваше приложение → **General Information → App Icon**.
- По умолчанию используется Application ID `1584567020026859583`, свой можно указать в настройках.

### Редактор и настройки
- **Ctrl+Alt+O** (или меню в трее) — режим редактора: карточки можно двигать и растягивать; **Alt** — магнитная привязка к краям/центру экрана и другим виджетам с направляющими; **Shift** — движение только по одной (доминирующей) оси; **Alt+Shift** — привязка по свободной оси.
- **Библиотека** — включение/выключение виджетов.
- **Профили** — сохранённые раскладки под разные задачи (создать из текущей, применить, переименовать, перезаписать, удалить).
- **Настройки** — удержание острова, размер панели поиска, Discord RP и Discord ID, язык интерфейса (**Русский / English**), профиль osu! (UID/ник), проверка обновлений.
- Светлые обложки карт: карточки виджетов автоматически затемняются, текст остаётся светлым (без грязных теней).

<p align="center">
  <img src="assets/screenshots/light.png" width="780" alt="Светлая карта: затемнённые карточки" />
</p>

### Автообновление
Aura сама проверяет [последний релиз](../../releases/latest) этого репозитория при запуске и раз в 6 часов. Если вышла новая версия — скачивает `osu-aura-overlay.exe` (с проверкой размера и SHA-256), заменяет себя и перезапускается. Вручную: **Редактор → Настройки → Проверить обновления**.

---

## Установка

1. Скачайте **`osu-aura-setup.exe`** со страницы [Releases](../../releases/latest) и запустите (установка для текущего пользователя, права администратора не нужны).
2. Запустите osu! и Aura. Оверлей появится поверх игры в верхней части экрана.
3. Для поиска карт и профилей нужен доступ к osu! API v2:
   - при первом открытии панели поиска Aura попросит **Client ID** и **Client Secret** OAuth-приложения osu!;
   - создайте приложение на [osu.ppy.sh → Account → OAuth Applications](https://osu.ppy.sh/home/account/edit) с Redirect URI `http://127.0.0.1:17372/callback`, вставьте ключи — Aura сама откроет страницу авторизации в вашем браузере;
   - ключи и токены хранятся локально в `%APPDATA%\dev.vibecoddd.aura\oauth.json` и никуда не отправляются.
4. (Опционально) Загрузите [`assets/aura-logo.png`](assets/aura-logo.png) как **App Icon** вашего Discord-приложения из шага выше — тогда в Discord рядом с активностью будет логотип Aura.

Портативный вариант: `osu-aura-overlay.exe` из релиза можно запускать без установки; автообновление работает и для него.

**Требования:** Windows 10/11 x64, установленный osu! stable (ищется через реестр, `OSU_DIR` или стандартные пути, например `H:\osu!`).

---

## Управление

| Действие | Как |
| --- | --- |
| Раскрыть остров | Навести и удерживать ЛКМ (по умолчанию 0.7 с) |
| Настройки / редактирование | `Ctrl+Alt+O` или трей → Edit layout |
| Выйти из редактора | `Esc` / «Готово» |
| Магниты при перетаскивании | Зажать `Alt` |
| Движение по одной оси | Зажать `Shift` |
| Закрыть панель поиска | Клик вне острова, крестик или `Esc` |
| Скрыть/показать оверлей | Автоматически по активному окну osu! |

---

## Сборка из исходников

Нужны Node.js 20+, Rust (stable, MSVC toolchain) и Windows Build Tools.

```bat
npm install
npm run tauri build
```

Готовый exe: `src-tauri\target\release\osu-aura-overlay.exe`, установщик — в `src-tauri\target\release\bundle\nsis\`.

Структура проекта:

- `src-tauri/src/osu/` — чтение памяти osu!.exe (AOB-сигнатуры, `Ruleset`, `Beatmap`, gameplay, results);
- `src-tauri/src/pp_engine.rs` — `rosu-pp`: сложность, live/FC PP, PP за скор;
- `src-tauri/src/theme.rs` — обложка, палитра и медиа карты;
- `src-tauri/src/osu_api.rs` — OAuth 2.0, osu! API v2 (поиск карт и игроков, профили, лидерборды, скачивание `.osz`);
- `src-tauri/src/discord.rs` — Discord Rich Presence через локальный IPC;
- `src-tauri/src/updater.rs` — автообновление с GitHub Releases;
- `src-tauri/src/input.rs`, `hub.rs`, `discord.rs` — глобальный опрос курсора и жест удержания, цикл состояния, команды;
- `src/` — React + TypeScript + Vite интерфейс (Dynamic Island, 9 виджетов, редактор, профили, поиск, i18n RU/EN).

---

## English (short)

**osu! Aura** is a Dynamic Island–style overlay for osu!standard (osu! stable) for Windows: live PP / accuracy / combo widgets, real audio visualizer, built-in beatmap search with one-click `.osz` download & auto-import, player search, profiles, leaderboards, in-island beatmap page, Discord Rich Presence, layout profiles, Alt/Shift snapping, RU/EN interface and auto-update from this repository's releases.

Download `osu-aura-setup.exe` from [Releases](../../releases/latest), run osu! and Aura, then enter your osu! OAuth application keys (Redirect URI `http://127.0.0.1:17372/callback`) when the search panel asks for them. Keys are stored locally in `%APPDATA%\dev.vibecoddd.aura\oauth.json`.

---

<p align="center"><sub>Сделано с ♥ для osu!standard · <a href="../../releases/latest">Releases</a></sub></p>
