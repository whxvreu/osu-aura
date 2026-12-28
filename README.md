<p align="center">
  <b>English</b> ·
  <a href="README.ru.md">Русский</a> ·
  <a href="README.zh-CN.md">简体中文</a> ·
  <a href="README.ja.md">日本語</a> ·
  <a href="README.ko.md">한국어</a> ·
  <a href="README.es.md">Español</a>
</p>

<p align="center">
  <a href="https://whxvreu.github.io/osu-aura/"><b>🌐 Website</b></a>
</p>


<p align="center">
  <img src="assets/readme/en/hero.png" alt="osu! Aura — Dynamic Island overlay for osu!standard" width="100%" />
</p>

<p align="center">
  <a href="../../releases/latest"><img alt="Release" src="https://img.shields.io/github/v/release/whxvreu/osu-aura?style=for-the-badge&label=release&color=ff4fa3" /></a>
  <a href="../../releases/latest"><img alt="Downloads" src="https://img.shields.io/github/downloads/whxvreu/osu-aura/total?style=for-the-badge&label=downloads&color=5e8bff" /></a>
  <img alt="Platform" src="https://img.shields.io/badge/platform-Windows%2010%20%2F%2011-7c5cff?style=for-the-badge" />
  <img alt="Mode" src="https://img.shields.io/badge/mode-osu!standard-ff6bb5?style=for-the-badge" />
  <img alt="Languages" src="https://img.shields.io/badge/README-6%20languages-4fd1c5?style=for-the-badge" />
</p>

<p align="center">
  <b>Dynamic Island-style overlay for osu!standard (osu! stable):</b> live PP, accuracy, combo and hit error, song visualizer,<br/>
  beatmap search with one-click download, profiles, leaderboards, in-island chat and Discord Rich Presence —<br/>
  all on top of the game, without touching its files.
</p>

<p align="center">
  <a href="../../releases/latest"><b>⬇ Download latest release</b></a>
  &nbsp;·&nbsp; <a href="#installation">Installation</a>
  &nbsp;·&nbsp; <a href="#analyzer-20">Analyzer</a>
  &nbsp;·&nbsp; <a href="#controls">Controls</a>
  &nbsp;·&nbsp; <a href="#build-from-source">Build</a>
</p>

<p align="center">
  <img src="assets/readme/en/gameplay.png" width="100%" alt="osu! Aura during gameplay" />
  <br/><sub>Live gameplay: compact island expanded with accuracy, combo, live PP, score and hit stats.</sub>
</p>

---

## Features

<p align="center">
  <img src="assets/readme/en/features.png" width="100%" alt="osu! Aura features" />
</p>

### Dynamic Island
- **Idle island:** osu! status, player name and state, compact PP/search panel trigger and an **optional real-game audio visualizer** (WebAudio capture of the osu! audio stream, synced to the song playing in osu!).
- **During gameplay:** the island expands to show accuracy + grade ring, combo, live PP (+ delta on this map) and FC PP, score, per-hit counts (300/100/50/miss), and song progress/time. With a mouse hover (0.3–2 s, configurable) it smoothly switches to detailed mode.
- **Results/replay screen:** PP earned on the play, click the results card to open the Analyzer for that map, plus the full results breakdown (accuracy, combo, score, PP, map PP, mods, hits, time).
- **Overlay only:** Aura reads osu! memory and renders over the game; it never writes into osu! files.

### Widgets
| Widget | Size | Contents |
| --- | --- | --- |
| Accuracy | 148×148 | Accuracy ring and 300/100/50/miss counters |
| Grade | 148×148 | Live grade: SS / S / A… |
| Combo | 148×148 | Current combo, max combo progress |
| Live PP | 176×54 | Real-time live PP during gameplay, compact in idle |
| Map PP | 308×112 | How much PP the selected map gives (SS FC, with current mods) |
| Score | 308×148 | Score, accuracy, combo and grade |
| Hit Error · UR | 308×148 | Hit error graph from memory, UR, early/late, average |
| Player HP | 308×148 | Avatar, player name and HP bar |
| Map Progress | 440×112 | Map, mods, BPM, objects, time, hits and grade |

All widgets are resizable, moved around the screen, snapped to a grid (optional), hidden/shown, and saved in **layout profiles** (e.g. play, stream, replays).

### Analyzer 2.0
A full Analyzer window (`Analyzer` in the launcher) that works on **live sessions**, **saved history** and **any uploaded `.osr` replay**:
- **Load a replay:** press **“Load replay”** in the session card and pick any `.osr`. The map is found by the replay's MD5 in `osu!\Songs` / `osu!.db`; supported errors are explained in human-readable form.
- **Timeline:** annotation track with every note coloured by verdict (300/100/50/miss). Drag/click to scrub, play/pause (1× map time), step through notes with `‹/›` or `←/→`, `Home/End`, `Space`. The timeline sits under the playfield; in the Table/Traits tabs it is shown above.
- **Game playfield:** notes appear ahead of time by AR with shrinking approach circles and fade out after being hit / the 50-window, like in the game. The cursor and its trail (full faint path, recent bright trail) are drawn on the playfield, with click ripples and a K1–K4 key-state HUD (real key transitions for replays, approximate hit pulses for live). An “Aim” mode keeps the classic aim-error map.
- **Per-note table & timing chart:** timing error graph with OD windows, aim error map, sortable/filterable per-note table; clicking a row seeks the timeline.
- **Statistics:** population σ, UR = 10σ, 95% CI for mean and UR, p50/p90/p99 |error|, early/late by sign, `ok / insufficient_data / no_data` and data-quality flags. Estimated counts are compared with official counters (replay header / live memory) and mismatches are flagged.
- **Traits tab:** descriptive session traits — Speed (NPS, 5-second peak, jump speed), Stamina (dense stretches, σ drift), Aim (aimR, edge share, misses), Timing precision (σ, UR, bias), Consistency (hit rate, σ spread across segments), map/input context (AR/preempt, windows, click rate/hold) and a per-segment table. The 0–100 indices are explicitly labelled **heuristic descriptive scales**, not an official osu! rating or a validated skill model.
- **Swipe history:** Analyzer sessions are archived with schema/metric versions, raw capture metadata, honest note-truncation flags and migration/recompute of old archives.
- **Honest limits:** per-note judgements from replay frames are estimates (frame cadence ~60 Hz); live `hit_errors`/clock semantics still require in-game validation; slider ticks/tails and notelock are not fully modelled yet. The Tablet Advisor abstains from recommendations until its model is validated.

### osu! search, profiles, maps and chat (in the island)
The search panel opens from the island with one click or from song select:
- **Search:** beatmaps, players, leaderboards and profiles via osu! API v2 (OAuth authorization with your own OAuth application keys): star rating, mods, status, BPM, length, score preview. Press **Download** on a map card — `.osz` is downloaded and imported into osu! automatically.
- **Maps:** map page with beatmaps/difficulties, scores for each difficulty, full leaderboard, cover/preview, direct `.osz` download, owner link.
- **Profiles:** recent plays, best plays, ranks, PP, accuracy, level, country, supporter, SS/S/A grades (including silver) and top-5 scores.
- **Leaderboards:** global / performance / score rankings.
- **Chat:** sends messages in the browser session (cookie `osu_session` pasted from osu.ppy.sh, stored locally in `%APPDATA%\dev.vibecoddd.aura\chat.dat`, used only for osu.ppy.sh requests). `Enter` sends, `Shift+Enter` inserts a newline, `/me ...` emote; links to profiles (`osu.ppy.sh/users/...`) open the profile view, beatmap links open the in-island map page; the “Message” button starts a PM thread.
- The search panel closes with `Esc`.

<p align="center">
  <img src="assets/readme/en/search.png" width="100%" alt="Beatmap search panel" />
  <br/><sub>Search panel: beatmap/player filters and one-click <code>.osz</code> download</sub>
</p>

<table>
<tr>
<td width="50%"><img src="assets/readme/en/mappage.png" alt="Beatmap page and leaderboard" /></td>
<td width="50%"><img src="assets/readme/en/profile.png" alt="Player profile" /></td>
</tr>
<tr>
<td align="center"><sub>Beatmap page: difficulties, ratings and leaderboard</sub></td>
<td align="center"><sub>Player profile: rank, stats and top plays</sub></td>
</tr>
<tr>
<td width="50%"><img src="assets/readme/en/ranking.png" alt="Global leaderboard" /></td>
<td width="50%"><img src="assets/readme/en/light.png" alt="Light color palette" /></td>
</tr>
<tr>
<td align="center"><sub>Leaderboards: Performance / Score filters</sub></td>
<td align="center"><sub>Light theme: palette adapts to the map background</sub></td>
</tr>
</table>

### Discord Rich Presence
- Shows current activity: map (`Artist - Title [Difficulty]`, `97.42% · 523x · 214pp`), elapsed map time, and song-select / results states with the current map cover.
- **Large and small activity images use the Aura logo / current state.**
- **Suppress osu! Rich Presence:** Aura writes `DiscordRichPresence = 0` into osu!'s config (with backup, restored when Aura exits) so only Aura's presence is shown, and restores it when disabled.
- Default Application ID `1584567020026859583`; you can set your own in Settings.

### Layout editor & profiles
- **Ctrl+Alt+O** (or tray → Edit layout): drag widgets, resize them with the handle, snap to grid. Hold **Alt** for a guide line while moving; **Shift** to snap only a horizontal line; **Alt+Shift** to snap a vertical line.
- **Profiles** save widget positions/sizes/visibility for different tasks (play, stream, replays).
- The layout and profiles are stored in `%APPDATA%\dev.vibecoddd.aura\layout.json` (with a mirror in WebView localStorage), so updates do not reset widget positions.

### Auto-update
Aura checks GitHub Releases at startup (and on demand from Launcher → Settings → Check for updates). If a newer version exists, it downloads the portable `.exe`, verifies SHA-256, replaces itself and restarts. You can also download `osu-aura-overlay.exe` manually (with the matching SHA-256) for a portable run.

---

## Installation

1. Download **`osu-aura-setup.exe`** from [Releases](../../releases/latest) and run it (per-user install, no admin required).
2. Launch osu! and then Aura. The overlay attaches to osu! automatically (process search by `osu!.exe`, `OSU_DIR` env or the standard install path).
3. For osu! API features (search/profiles/leaderboards/chat/map download), enter your OAuth application keys when the search panel asks:
   - create an OAuth application at [osu.ppy.sh → Account → OAuth Applications](https://osu.ppy.sh/home/account/edit) with Redirect URI `http://127.0.0.1:17372/callback`;
   - paste **Client ID** and **Client Secret** into Aura — it performs the OAuth flow in a local server and saves tokens to `%APPDATA%\dev.vibecoddd.aura\oauth.json` (stored only locally).
4. Open **Launcher → Settings** (`Ctrl+Alt+O`) to choose layout, language (Russian / English), Discord RP and osu! player profile.

**Requirements:** Windows 10/11 x64, osu! stable installed (auto-detected via registry, `OSU_DIR` or default paths, fallback `H:\osu!`).

---

## Controls

| Action | How |
| --- | --- |
| Toggle layout editor | `Ctrl+Alt+O` or tray → Edit layout |
| Close editor / search | `Esc` |
| Snap while moving | Hold `Alt` |
| Snap only to horizontal guide | Hold `Shift` |
| Snap only to vertical guide | Hold `Alt+Shift` |
| Open search | Click the island or press the search button |
| Analyzer timeline | Drag/click track, `←/→` step notes, `Space` play/pause, `Home/End` |
| Load any replay | Analyzer → “Load replay” → pick `.osr` |

---

## Build from source

Needs Node.js 20+, Rust (stable, MSVC toolchain) and Windows Build Tools.

```bat
npm install
npm run tauri build
```

Portable exe: `src-tauri\target\release\osu-aura-overlay.exe`; installer: `src-tauri\target\release\bundle\nsis\`.

Project layout:
- `src-tauri/src/osu/` — osu!.exe memory reader (AOB signatures, `Ruleset`, `Beatmap`, gameplay, results);
- `src-tauri/src/pp_engine.rs` — `rosu-pp`: star rating, live/FC PP, map PP;
- `src-tauri/src/theme.rs` — palette and background/audio extraction;
- `src-tauri/src/osu_api.rs` — OAuth 2.0, osu! API v2 (search, profiles, leaderboards, `.osz` download) and island chat via `osu_session`;
- `src-tauri/src/analyzer/` — Analyzer core: beatmap parser/stable windows, legacy replay decoder, live session, statistics, history, tablet detect, traits-related data;
- `src-tauri/src/discord.rs` — Discord Rich Presence over IPC;
- `src-tauri/src/updater.rs` — auto-update from GitHub Releases;
- `src-tauri/src/input.rs`, `hub.rs`, `lib.rs` — overlay state loop, memory reading, windows, tray;
- `src/` — React + TypeScript + Vite frontend (Dynamic Island, widgets, editor, profiles, search, chat, i18n RU/EN, Analyzer / timeline / traits).

---

<p align="center">
  <a href="README.ru.md">Русский</a> ·
  <a href="README.zh-CN.md">简体中文</a> ·
  <a href="README.ja.md">日本語</a> ·
  <a href="README.ko.md">한국어</a> ·
  <a href="README.es.md">Español</a>
</p>

<p align="center"><sub>Not affiliated with osu! / ppy. Built for osu!standard · <a href="../../releases/latest">Releases</a> · <a href="../../issues">Issues</a></sub></p>
