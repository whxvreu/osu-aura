<p align="center">
  <img src="assets/readme/hero.png" alt="osu! Aura — Dynamic Island overlay для osu!standard" width="100%" />
</p>

<p align="center">
  <a href="../../releases/latest"><img alt="Release" src="https://img.shields.io/github/v/release/whxvreu/osu-aura?style=for-the-badge&label=release&color=ff4fa3" /></a>
  <a href="../../releases/latest"><img alt="Downloads" src="https://img.shields.io/github/downloads/whxvreu/osu-aura/total?style=for-the-badge&label=downloads&color=5e8bff" /></a>
  <img alt="Platform" src="https://img.shields.io/badge/platform-Windows%2010%20%2F%2011-7c5cff?style=for-the-badge" />
  <img alt="Mode" src="https://img.shields.io/badge/mode-osu!standard-ff6bb5?style=for-the-badge" />
  <img alt="Language" src="https://img.shields.io/badge/interface-RU%20%2F%20EN-4fd1c5?style=for-the-badge" />
</p>

<p align="center">
  <b>Dynamic Island-стиль оверлей для osu!standard (osu! stable):</b> live PP, точность, комбо, поиск и скачивание карт,<br/>
  профили игроков, лидерборды и Discord Rich Presence — всё в одном плавающем острове.
</p>

<p align="center">
  <a href="../../releases/latest"><b>⬇ Скачать последний релиз</b></a>
  &nbsp;·&nbsp; <a href="#установка">Установка</a>
  &nbsp;·&nbsp; <a href="#возможности">Возможности</a>
  &nbsp;·&nbsp; <a href="#управление">Управление</a>
  &nbsp;·&nbsp; <a href="#сборка-из-исходников">Сборка</a>
</p>

<p align="center">
  <img src="assets/readme/gameplay.png" width="100%" alt="osu! Aura во время игры" />
  <br/><sub>Во время игры: мини-пилюля с эквалайзером и кольцо прогресса карты, а вокруг — виджеты статистики</sub>
</p>

---

## Возможности

<p align="center">
  <img src="assets/readme/features.png" width="100%" alt="Возможности osu! Aura" />
</p>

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
- **Чат** — кнопка слева от профиля открывает твои сообщения из [чата osu!](https://osu.ppy.sh/community/chat) **прямо в острове**: список личных диалогов и публичных каналов, история сообщений, автообновление. При первом открытии Aura попросит вставить cookie `osu_session` из браузера (там ты уже авторизован): `F12` → **Application** → **Cookies** → `https://osu.ppy.sh` → скопировать значение `osu_session`. Cookie хранится локально в `%APPDATA%\dev.vibecoddd.aura` и используется только для запросов к osu.ppy.sh. Сообщения можно отправлять прямо из острова (`Enter` — отправить, `Shift+Enter` — перенос строки, `/me ...` — действие); клик по нику/аватарке открывает профиль игрока в панели (там же кнопка **«Написать»**, чтобы сразу открыть личку с этим игроком; в своём профиле её нет), а ссылки на карты (`osu.ppy.sh/beatmapsets/...`, `/b/...`) открывают страницу карты с лидербордом.
- Панель закрывается кликом в любом пустом месте вне острова, крестиком или **Esc**. Размер панели настраивается в редакторе.

<p align="center">
  <img src="assets/readme/search.png" width="100%" alt="Поиск карт" />
  <br/><sub>Поиск карт: фильтры, сложности со звёздами и скачивание <code>.osz</code> в один клик</sub>
</p>

<table>
<tr>
<td width="50%"><img src="assets/readme/mappage.png" alt="Страница карты с лидербордом" /></td>
<td width="50%"><img src="assets/readme/profile.png" alt="Профиль игрока" /></td>
</tr>
<tr>
<td align="center"><sub>Страница карты: описание, сложности и лидерборд</sub></td>
<td align="center"><sub>Профиль игрока: ранг, статистика и топ-скоры</sub></td>
</tr>
<tr>
<td width="50%"><img src="assets/readme/ranking.png" alt="Рейтинг игроков" /></td>
<td width="50%"><img src="assets/readme/light.png" alt="Виджеты на фоне светлой карты" /></td>
</tr>
<tr>
<td align="center"><sub>Рейтинг игроков: Performance / Score, фильтр по стране</sub></td>
<td align="center"><sub>Светлые обложки: карточки автоматически затемняются</sub></td>
</tr>
</table>

### Лаунчер в стиле оверлея
При запуске Aura открывается окно-лаунчер, оформленное в том же стиле, что и Dynamic Island: статус osu! (запущен / подключён / демо), текущая карта и live-статистика, большая кнопка **«Запустить osu!»** (ищет `osu!.exe` через реестр, `OSU_DIR` или стандартные пути; если игра уже открыта — переключает на её окно), кнопка **«Показать оверлей»** (сворачивает лаунчер в трей и показывает оверлей прямо поверх рабочего стола), быстрые действия **«Редактор виджетов»**, **«Поиск карт»**, **«Демо-режим»** и **«Discord Rich Presence»**, а также удержание острова и язык интерфейса. Закрытие лаунчера прячет его в трей — Aura продолжает работать; вернуть окно можно кликом по иконке в трее или пунктом «Открыть лаунчер».

### Discord Rich Presence
- Aura выводит собственную активность в Discord: что играет в osu! (`Артист — Название [сложность]`, `97.42% · 523x · 214pp`), полосу прогресса карты, а также состояние song select, экрана результата и главного меню.
- **Большая картинка активности и мини-иконка (small image) — логотип Aura**: обе подставляются автоматически, ничего загружать в Discord не нужно.
- **«Убрать активность osu!»** — Aura записывает `DiscordRichPresence = 0` в конфиг osu! (когда игра закрыта, применяется после выхода osu!), чтобы в Discord осталась только её активность; при выключении возвращает прежнее значение.
- По умолчанию используется Application ID `1584567020026859583`, свой можно указать в настройках.

### Редактор и настройки
- **Ctrl+Alt+O** (или меню в трее) — режим редактора: карточки можно двигать и растягивать; **Alt** — магнитная привязка к краям/центру экрана и другим виджетам с направляющими; **Shift** — движение только по одной (доминирующей) оси; **Alt+Shift** — привязка по свободной оси.
- **Библиотека** — включение/выключение виджетов.
- **Профили** — сохранённые раскладки под разные задачи (создать из текущей, применить, переименовать, перезаписать, удалить).
- **Настройки** — удержание острова, размер панели поиска, Discord RP и Discord ID, язык интерфейса (**Русский / English**), профиль osu! (UID/ник), проверка обновлений.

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
4. Откройте меню **«Редактор → Настройки»** (`Ctrl+Alt+O`), чтобы при желании изменить язык, размеры острова/панели или параметры Discord.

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
- `src-tauri/src/osu_api.rs` — OAuth 2.0, osu! API v2 (поиск карт и игроков, профили, лидерборды, скачивание `.osz`), чат с сайта osu! по cookie `osu_session` из браузера;
- `src-tauri/src/discord.rs` — Discord Rich Presence через локальный IPC;
- `src-tauri/src/updater.rs` — автообновление с GitHub Releases;
- `src-tauri/src/input.rs`, `hub.rs`, `lib.rs` — глобальный опрос курсора и жест удержания, цикл состояния, команды;
- `src/` — React + TypeScript + Vite интерфейс (Dynamic Island, 9 виджетов, редактор, профили, поиск, i18n RU/EN).

---

## English (short)

**osu! Aura** is a Dynamic Island–style overlay for osu!standard (osu! stable) for Windows: live PP / accuracy / combo widgets, real audio visualizer, built-in beatmap search with one-click `.osz` download & auto-import, player search, profiles, leaderboards, in-island beatmap page, Discord Rich Presence (the Aura logo is the activity image and the current beatmap cover is the mini-icon), layout profiles, Alt/Shift snapping, RU/EN interface and auto-update from this repository's releases.

Download `osu-aura-setup.exe` from [Releases](../../releases/latest), run osu! and Aura, then enter your osu! OAuth application keys (Redirect URI `http://127.0.0.1:17372/callback`) when the search panel asks for them. Keys are stored locally in `%APPDATA%\dev.vibecoddd.aura\oauth.json`.

---

<p align="center"><sub>Сделано с ♥ для osu!standard · <a href="../../releases/latest">Releases</a> · <a href="../../issues">Issues</a></sub></p>
