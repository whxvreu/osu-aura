<p align="center">
  <a href="README.md">English</a> ·
  <a href="README.ru.md">Русский</a> ·
  <a href="README.zh-CN.md">简体中文</a> ·
  <b>日本語</b> ·
  <a href="README.ko.md">한국어</a> ·
  <a href="README.es.md">Español</a>
</p>

<p align="center">
  <a href="https://whxvreu.github.io/osu-aura/"><b>🌐 Website</b></a>
</p>


<p align="center">
  <img src="assets/readme/ja/hero.png" alt="osu! Aura — osu!standard 用 Dynamic Island オーバーレイ" width="100%" />
</p>

<p align="center">
  <a href="../../releases/latest"><img alt="Release" src="https://img.shields.io/github/v/release/whxvreu/osu-aura?style=for-the-badge&label=release&color=ff4fa3" /></a>
  <a href="../../releases/latest"><img alt="Downloads" src="https://img.shields.io/github/downloads/whxvreu/osu-aura/total?style=for-the-badge&label=downloads&color=5e8bff" /></a>
  <img alt="Platform" src="https://img.shields.io/badge/platform-Windows%2010%20%2F%2011-7c5cff?style=for-the-badge" />
  <img alt="Mode" src="https://img.shields.io/badge/mode-osu!standard-ff6bb5?style=for-the-badge" />
  <img alt="Languages" src="https://img.shields.io/badge/README-6%20languages-4fd1c5?style=for-the-badge" />
</p>

<p align="center">
  <b>osu!standard（osu! stable）向け Dynamic Island 風オーバーレイ：</b>ライブ PP、精度、コンボ、ヒットエラー、オーディオビジュアライザー、<br/>
  ワンクリックで譜面検索・ダウンロード、プロフィール、ランキング、アイランド内チャット、Discord Rich Presence——<br/>
  すべてをゲームの上に表示します。osu! のファイルは変更しません。
</p>

<p align="center">
  <a href="../../releases/latest"><b>⬇ 最新リリースをダウンロード</b></a>
  &nbsp;·&nbsp; <a href="#インストール">インストール</a>
  &nbsp;·&nbsp; <a href="#analyzer-20">Analyzer</a>
  &nbsp;·&nbsp; <a href="#操作">操作</a>
  &nbsp;·&nbsp; <a href="#ソースからビルド">ビルド</a>
</p>

<p align="center">
  <img src="assets/readme/ja/gameplay.png" width="100%" alt="プレイ中の osu! Aura" />
  <br/><sub>プレイ中：アイランドが展開し、精度・コンボ・ライブ PP・スコア・ヒット統計を表示。</sub>
</p>

---

## 機能

<p align="center">
  <img src="assets/readme/ja/features.png" width="100%" alt="osu! Aura の機能" />
</p>

### Dynamic Island
- **待機中：**osu! の状態、プレイヤー名と状態、コンパクトな検索ボタン、そして**オプションのリアルタイムオーディオビジュアライザー**（osu! の音声ストリームを WebAudio で取得し、ゲーム内の曲に同期）。
- **プレイ中：**アイランドが展開し、精度 + グレードリング、コンボ、ライブ PP（この譜面での増減）と FC PP、スコア、300/100/50/miss カウント、曲の進行/時間を表示。マウスホバー（0.3–2 秒、調整可能）でスムーズに詳細モードへ切り替わります。
- **リザルト/リプレイ画面：**そのプレイで得た PP、リザルトカードをクリックするとこの譜面の Analyzer を開く、さらに完全なリザルト内訳（精度、コンボ、スコア、PP、Map PP、Mod、ヒット、時間）。
- **オーバーレイのみ：**Aura は osu! のメモリを読み取り、ゲームの上に描画するだけ。osu! のファイルには書き込みません。

### ウィジェット
| ウィジェット | サイズ | 内容 |
| --- | --- | --- |
| Accuracy | 148×148 | 精度リングと 300/100/50/miss カウンター |
| Grade | 148×148 | リアルタイムグレード：SS / S / A… |
| Combo | 148×148 | 現在のコンボと最大コンボへの進捗 |
| Live PP | 176×54 | プレイ中のライブ PP（待機時はコンパクト） |
| Map PP | 308×112 | 選択中の譜面の獲得 PP（SS FC、現在の Mod） |
| Score | 308×148 | スコア、精度、コンボ、グレード |
| Hit Error · UR | 308×148 | メモリからのヒットエラーグラフ、UR、early/late、平均 |
| Player HP | 308×148 | アバター、プレイヤー名、HP バー |
| Map Progress | 440×112 | 譜面、Mod、BPM、オブジェクト数、時間、ヒット、グレード |

すべてのウィジェットは移動・リサイズ・グリッド吸着・表示切替が可能で、**レイアウトプロフィール**（プレイ、配信、リプレイなど）に保存できます。

### Analyzer 2.0
**ライブセッション**、**保存履歴**、**アップロードした任意の `.osr` リプレイ**に対応する Analyzer ウィンドウ（ランチャーの `Analyzer`）：
- **リプレイ読み込み：**セッションカードの **「Load replay」** から任意の `.osr` を選択。リプレイの MD5 で `osu!\Songs` / `osu!.db` から譜面を検索し、エラーは分かりやすいメッセージで表示します。
- **タイムライン：**全ノートを判定色（300/100/50/miss）で表示。ドラッグ/クリックで移動、再生/一時停止（1× map time）、`‹/›` または `←/→` でノート送り、`Home/End`、`Space`。ビジュアライザーではプレイフィールドの下、テーブル/特性タブでは上部に表示されます。
- **ゲームプレイフィールド：**ノートは AR に応じて先行表示され、アプローチサークルが縮小し、ヒットまたは 50 ウィンドウ後に消えます（ゲーム内と同じ）。カーソルと軌跡（全体は薄く、直近は明るく）、クリックリップル、K1–K4 キー状態 HUD を描画（リプレイは実際のキー遷移、ライブはヒットに基づく近似パルス）。「Aim」モードでは従来のエイムエラーマップを表示。
- **ノート別テーブルとタイミンググラフ：**OD ウィンドウ付きタイミンググラフ、エイムエラーマップ、フィルタ可能なテーブル。行クリックでタイムラインを移動。
- **統計：**母集団 σ、UR = 10σ、平均と UR の 95% 信頼区間、p50/p90/p99 |誤差|、符号による early/late、`ok / insufficient_data / no_data` 状態とデータ品質フラグ。推定カウントは公式カウント（リプレイヘッダー / ライブメモリ）と比較し、不一致を表示します。
- **「特性」タブ：**セッションの記述的特性——スピード（NPS、5 秒ピーク、ジャンプ速度）、スタミナ（高密度の連続区間、σ ドリフト）、エイム（aimR、端ヒット、ミス）、タイミング精度（σ、UR、偏り）、安定性（ヒット率、区間ごとの σ のばらつき）、譜面/入力条件（AR/preempt、判定窓、クリック頻度/ホールド時間）と区間テーブル。0–100 の指標は**ヒューリスティックな記述スケール**であり、公式 osu! レーティングや検証済みスキルモデルではないと明記しています。
- **履歴：**スキーマ/指標バージョン、生キャプチャメタデータ、ノート切り詰めフラグ、旧アーカイブの移行/再計算を備えてセッションを保存。
- **正直な制限：**リプレイフレームからのノート判定は推定（約 60 Hz のフレーム間隔）です。ライブの `hit_errors`/時計の意味論は実機検証が必要です。スライダーのティック/末尾や notelock はまだ完全にはモデル化されていません。タブレット助言はモデル検証まで推奨を控えます。

### osu! 検索・プロフィール・譜面・チャット（アイランド内）
検索パネルはアイランドまたは選曲画面から開けます：
- **検索：**osu! API v2（自分の OAuth アプリキーで認証）で譜面・プレイヤー・ランキング・プロフィールを検索：星数、Mod、ステータス、BPM、長さ、スコアプレビュー。譜面カードの**ダウンロード**で `.osz` を取得し osu! に自動インポート。
- **譜面：**譜面ページに難易度ごとのスコア、全体ランキング、カバー/プレビュー、直接 `.osz` ダウンロード、オーナーリンク。
- **プロフィール：**最近のプレイ、ベストプレイ、ランク、PP、精度、レベル、国、supporter、SS/S/A 評価（silver 含む）、トップ 5 スコア。
- **ランキング：**グローバル / Performance / Score。
- **チャット：**ブラウザセッションでメッセージ送信（osu.ppy.sh から手動でコピーした `osu_session` Cookie を `%APPDATA%\dev.vibecoddd.aura\chat.dat` にローカル保存し、osu.ppy.sh へのリクエストのみに使用）。`Enter` で送信、`Shift+Enter` で改行、`/me ...` でアクション。プロフィールリンクはプロフィール表示、譜面リンクはアイランド内譜面ページを開き、「メッセージ」ボタンで PM を開始。
- `Esc` で検索パネルを閉じます。

<p align="center">
  <img src="assets/readme/ja/search.png" width="100%" alt="譜面検索パネル" />
  <br/><sub>検索パネル：譜面/プレイヤーフィルターとワンクリック <code>.osz</code> ダウンロード</sub>
</p>

<table>
<tr>
<td width="50%"><img src="assets/readme/ja/mappage.png" alt="譜面ページとランキング" /></td>
<td width="50%"><img src="assets/readme/ja/profile.png" alt="プレイヤープロフィール" /></td>
</tr>
<tr>
<td align="center"><sub>譜面ページ：難易度、評価、ランキング</sub></td>
<td align="center"><sub>プレイヤープロフィール：ランク、統計、トッププレイ</sub></td>
</tr>
<tr>
<td width="50%"><img src="assets/readme/ja/ranking.png" alt="グローバルランキング" /></td>
<td width="50%"><img src="assets/readme/ja/light.png" alt="ライトカラーパレット" /></td>
</tr>
<tr>
<td align="center"><sub>ランキング：Performance / Score フィルター</sub></td>
<td align="center"><sub>ライトテーマ：譜面背景に合わせてパレットが適応</sub></td>
</tr>
</table>

### Discord Rich Presence
- 現在のアクティビティを表示：譜面（`Artist - Title [Difficulty]`、`97.42% · 523x · 214pp`）、経過時間、選曲/リザルト状態と譜面カバー。
- **大きな/小さなアクティビティ画像は Aura ロゴ / 現在の状態を使用。**
- **osu! Rich Presence の抑制：**Aura は osu! 設定に `DiscordRichPresence = 0` を書き込み（バックアップし終了時に復元）、Aura の Presence のみ表示。無効にすると元に戻ります。
- 既定の Application ID は `1584567020026859583`（設定で変更可能）。

### レイアウトエディターとプロフィール
- **Ctrl+Alt+O**（またはトレイ → Edit layout）：ウィジェットをドラッグ、ハンドルでリサイズ、グリッド吸着。移動中に **Alt** でガイドライン、**Shift** で水平線のみ吸着、**Alt+Shift** で垂直線のみ吸着。
- **プロフィール**で用途別にウィジェットの位置/サイズ/表示を保存（プレイ、配信、リプレイ）。
- レイアウトとプロフィールは `%APPDATA%\dev.vibecoddd.aura\layout.json` に保存（WebView localStorage にもミラー）されるため、更新でウィジェット位置がリセットされません。

### 自動更新
起動時に GitHub Releases を確認（ランチャー → 設定 → 更新確認でも可）。新バージョンがあればポータブル `.exe` をダウンロードし、SHA-256 を検証して置き換え、再起動します。`osu-aura-overlay.exe` を手動でダウンロードしてポータブル実行することもできます。

---

## インストール

1. [Releases](../../releases/latest) から **`osu-aura-setup.exe`** をダウンロードして実行（ユーザー単位インストール、管理者権限不要）。
2. osu! を起動してから Aura を起動。オーバーレイは osu! を自動検出します（`osu!.exe`、レジストリ、`OSU_DIR`、標準パス、フォールバック `H:\osu!`）。
3. osu! API 機能（検索/プロフィール/ランキング/チャット/譜面ダウンロード）を使うには、検索パネルで OAuth アプリキーを入力：
   - [osu.ppy.sh → Account → OAuth Applications](https://osu.ppy.sh/home/account/edit) で OAuth アプリを作成し、Redirect URI に `http://127.0.0.1:17372/callback` を設定；
   - **Client ID** と **Client Secret** を Aura に貼り付け。ローカルサーバーで認証し、トークンは `%APPDATA%\dev.vibecoddd.aura\oauth.json` にローカル保存されます。
4. **ランチャー → 設定**（`Ctrl+Alt+O`）でレイアウト、言語（ロシア語 / 英語）、Discord RP、osu! プレイヤープロフィールを設定します。

**必要環境：**Windows 10/11 x64、osu! stable がインストール済みであること。

---

## 操作

| 操作 | 方法 |
| --- | --- |
| レイアウトエディター | `Ctrl+Alt+O` または トレイ → Edit layout |
| エディター / 検索を閉じる | `Esc` |
| 移動中にスナップ | `Alt` を押したまま |
| 水平線のみスナップ | `Shift` を押したまま |
| 垂直線のみスナップ | `Alt+Shift` を押したまま |
| 検索を開く | アイランドまたは検索ボタンをクリック |
| Analyzer タイムライン | トラックをドラッグ/クリック、`←/→` ノート送り、`Space` 再生/停止、`Home/End` |
| 任意のリプレイを読み込み | Analyzer → 「Load replay」→ `.osr` を選択 |

---

## ソースからビルド

Node.js 20+、Rust（stable、MSVC ツールチェーン）、Windows Build Tools が必要です。

```bat
npm install
npm run tauri build
```

ポータブル exe：`src-tauri\target\release\osu-aura-overlay.exe`；インストーラー：`src-tauri\target\release\bundle\nsis\`。

プロジェクト構成：
- `src-tauri/src/osu/` — osu!.exe メモリ読み取り（AOB シグネチャ、`Ruleset`、`Beatmap`、gameplay、results）；
- `src-tauri/src/pp_engine.rs` — `rosu-pp`：星数、ライブ/FC PP、Map PP；
- `src-tauri/src/theme.rs` — パレット、背景・音声抽出；
- `src-tauri/src/osu_api.rs` — OAuth 2.0、osu! API v2（検索・プロフィール・ランキング・`.osz` ダウンロード）、`osu_session` によるアイランド内チャット；
- `src-tauri/src/analyzer/` — Analyzer コア：譜面パーサー/stable 判定窓、legacy リプレイデコーダー、ライブセッション、統計、履歴、タブレット検出、特性データ；
- `src-tauri/src/discord.rs` — Discord Rich Presence（IPC）；
- `src-tauri/src/updater.rs` — GitHub Releases からの自動更新；
- `src-tauri/src/input.rs`、`hub.rs`、`lib.rs` — オーバーレイ状態ループ、メモリ読み取り、ウィンドウ、トレイ；
- `src/` — React + TypeScript + Vite フロントエンド（Dynamic Island、ウィジェット、エディター、プロフィール、検索、チャット、RU/EN i18n、Analyzer / タイムライン / 特性）。

---

<p align="center">
  <a href="README.md">English</a> ·
  <a href="README.ru.md">Русский</a> ·
  <a href="README.zh-CN.md">简体中文</a> ·
  <a href="README.ko.md">한국어</a> ·
  <a href="README.es.md">Español</a>
</p>

<p align="center"><sub>osu! / ppy とは無関係です。osu!standard 向け · <a href="../../releases/latest">Releases</a> · <a href="../../issues">Issues</a></sub></p>
