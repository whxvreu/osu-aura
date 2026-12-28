/* osu! Aura landing page — i18n, gallery lightbox and interactive Analyzer demo. */
(function () {
  "use strict";

  var FEATURE_STYLE = [
    { icon: "⚡", bg: "linear-gradient(135deg,#ff4fa3,#ff7ab8)" },
    { icon: "▱", bg: "linear-gradient(135deg,#6a5cff,#9a7bff)" },
    { icon: "≋", bg: "linear-gradient(135deg,#2fc9b8,#5ee0d0)" },
    { icon: "▦", bg: "linear-gradient(135deg,#3b9cff,#6cc0ff)" },
    { icon: "⌕", bg: "linear-gradient(135deg,#ffb340,#ffd060)" },
    { icon: "◉", bg: "linear-gradient(135deg,#ff6b5e,#ff8b73)" },
    { icon: "◍", bg: "linear-gradient(135deg,#5b6cff,#8a7bff)" },
    { icon: "↻", bg: "linear-gradient(135deg,#b35cff,#9b7bff)" }
  ];

  var I18N = {
    en: {
      title: "osu! Aura — Dynamic Island overlay for osu!standard",
      meta: "osu! Aura — Dynamic Island overlay for osu!standard: live PP, widgets, beatmap search, profiles, leaderboards, chat, Discord Rich Presence and Analyzer 2.0.",
      nav_features: "Features", nav_analyzer: "Analyzer", nav_screens: "Screenshots", nav_download: "Download", nav_dl_short: "Download",
      hero_kicker: "DYNAMIC ISLAND OVERLAY FOR OSU!STANDARD",
      hero_tag: "Live PP, accuracy, combo and hit error, beatmap search and one-click .osz downloads, profiles, leaderboards, in-island chat, Discord Rich Presence and a full replay Analyzer — all in one floating island.",
      hero_dl: "Download for Windows", hero_explore: "Explore Analyzer 2.0",
      hero_meta: "Windows 10 / 11 · osu!standard (stable) · Rust · Tauri · React · auto-update",
      hero_max: "max 1,042x",
      w_accuracy: "ACCURACY", w_ingame: "in game", w_livepp: "LIVE PP", w_combo: "COMBO",
      chips: ["Live PP & stats", "Beatmap search & .osz", "Profiles & leaderboards", "9 widgets", "Discord RP", "Analyzer 2.0"],
      stats: [["9", "widgets & layout profiles"], ["2.0", "Analyzer with timeline"], ["100%", "local memory & data"], ["6", "README & site languages"]],
      feat_kicker: "FEATURES", feat_title: "Everything for osu! — in one island",
      feat_sub: "An overlay for osu!standard that replaces a pile of windows and browser tabs.",
      features: [
        ["Live statistics", "Live PP, accuracy, combo, hits, HP and map progress — read from osu! memory in real time."],
        ["Dynamic Island", "Compact pill in game, expands while holding LMB: detailed numbers, results and PP for the play."],
        ["Audio visualizer", "EQ bars inside the island react to the real track audio, synchronized with game time."],
        ["9 widgets", "Accuracy, Grade, Combo, Live and Map PP, Score, Hit Error, Player HP, Map Progress — drag and resize."],
        ["Beatmap search & .osz", "osu! API v2 search with filters and one-click .osz download — osu! imports the map itself."],
        ["Profiles & tops", "Player profiles, best scores, ranks and a beatmap page with the selected difficulty leaderboard."],
        ["Discord Rich Presence", "Current map, accuracy and PP in Discord status with the Aura logo. osu! activity can be suppressed."],
        ["Editor & updates", "Magnets (Alt), axis lock (Shift), layout profiles, RU / EN interface and auto-update from GitHub."]
      ],
      an_kicker: "ANALYZER 2.0", an_title: "See every click, cursor and mistake",
      an_sub: "A dedicated window for live sessions, saved history and any uploaded .osr replay: timeline, game-like playfield with cursor trail and clicks, statistics and session traits.",
      demo_title: "Analyzer · replay", demo_sub: "osu!standard · session analysis", demo_badge: "replay",
      demo_hit: "Accuracy", demo_miss: "Misses", demo_hint: "drag the timeline · step notes · play/pause",
      demo_source: "clicks: keys from replay frames",
      traits: [["Speed", 74], ["Stamina", 61], ["Aim", 82], ["Timing", 68]],
      an_bullets: [
        ["Replay upload & timeline", "Load any .osr, drag the timeline, play/pause at 1× map time and step through notes with ←/→ or Space."],
        ["Game playfield", "Cursor trail, click ripples, K1–K4 key HUD and notes that appear by AR with approach circles — like in game."],
        ["Statistics & data quality", "σ, UR = 10σ, 95% CI, percentiles, early/late, insufficient_data states and flags comparing estimated vs official counts."],
        ["Traits & history", "Speed, stamina, aim, timing and consistency as explicit descriptive scales; versioned history with migrations."]
      ],
      scr_kicker: "SCREENSHOTS", scr_title: "Made to live on top of osu!",
      scr_sub: "Every screen is localized for the interface language, and the Analyzer works with replays too.",
      screens: [
        ["search", "Beatmap search with one-click .osz download", true],
        ["gameplay", "Live gameplay overlay with widgets and audio visualizer", true],
        ["mappage", "Beatmap page, difficulties and leaderboard", false],
        ["profile", "Player profile, stats and best scores", false],
        ["ranking", "Performance / Score rankings", false],
        ["light", "Light theme and adaptive palette", false]
      ],
      dl_kicker: "INSTALLATION", dl_title: "Ready in under a minute",
      dl_sub: "Download the installer, launch osu! and Aura — the overlay attaches automatically and stays up to date.",
      dl_btn: "Download osu-aura-setup.exe", dl_all: "All releases",
      steps: [
        ["Download", "Get osu-aura-setup.exe from Releases and run it — per-user install, no admin required."],
        ["Launch", "Start osu! first, then Aura. It finds osu!.exe automatically and reads its memory read-only."],
        ["Optional API", "For search, profiles, leaderboards and chat, paste your own osu! OAuth app keys in the panel."]
      ],
      dl_req: "Requirements: Windows 10 / 11 x64, osu!stable installed · auto-update from GitHub Releases · layout saved in %APPDATA%\\dev.vibecoddd.aura",
      foot_tag: "Dynamic Island overlay and replay Analyzer for osu!standard. Not affiliated with osu! / ppy.",
      foot_links: "Links", foot_docs: "README",
      foot_dis: "Built for osu!standard · Windows 10 / 11 · updates from GitHub Releases"
    },
    ru: {
      title: "osu! Aura — Dynamic Island-оверлей для osu!standard",
      meta: "osu! Aura — Dynamic Island-оверлей для osu!standard: live PP, виджеты, поиск карт, профили, лидерборды, чат, Discord Rich Presence и Analyzer 2.0.",
      nav_features: "Возможности", nav_analyzer: "Analyzer", nav_screens: "Скриншоты", nav_download: "Скачать", nav_dl_short: "Скачать",
      hero_kicker: "DYNAMIC ISLAND OVERLAY ДЛЯ OSU!STANDARD",
      hero_tag: "Live PP, точность, комбо и график ошибок, поиск карт и скачивание .osz в один клик, профили, лидерборды, чат в island, Discord Rich Presence и полноценный Analyzer реплеев — всё в одном плавающем острове.",
      hero_dl: "Скачать для Windows", hero_explore: "Открыть Analyzer 2.0",
      hero_meta: "Windows 10 / 11 · osu!standard (stable) · Rust · Tauri · React · автообновление",
      hero_max: "макс. 1,042x",
      w_accuracy: "ТОЧНОСТЬ", w_ingame: "в игре", w_livepp: "LIVE PP", w_combo: "КОМБО",
      chips: ["Live PP и статистика", "Поиск карт и .osz", "Профили и лидерборды", "9 виджетов", "Discord RP", "Analyzer 2.0"],
      stats: [["9", "виджетов и профили раскладки"], ["2.0", "Analyzer с таймлайном"], ["100%", "локальные данные и память"], ["6", "языков README и сайта"]],
      feat_kicker: "ВОЗМОЖНОСТИ", feat_title: "Всё нужное для osu! — в одном острове",
      feat_sub: "Оверлей для osu!standard, который заменяет кучу окон и вкладок браузера.",
      features: [
        ["Live-статистика", "Live PP, точность, комбо, хиты, HP и прогресс карты — читаются из памяти osu! в реальном времени."],
        ["Dynamic Island", "Компактная пилюля в игре и раскрытие удержанием ЛКМ: подробные цифры, результат и PP за скор."],
        ["Аудио-визуализатор", "Эквалайзер в острове реагирует на реальный звук трека, синхронизированный со временем игры."],
        ["9 виджетов", "Accuracy, Grade, Combo, Live и Map PP, Score, Hit Error, Player HP, Map Progress — двигай и растягивай."],
        ["Поиск карт и .osz", "Поиск по osu! API v2 с фильтрами и скачивание .osz в один клик — osu! сам импортирует карту."],
        ["Профили и топы", "Профили игроков, лучшие скоры, рейтинги и страница карты с лидербордом выбранной сложности."],
        ["Discord Rich Presence", "Текущая карта, точность и PP в статусе Discord с логотипом Aura. Активность osu! можно отключить."],
        ["Редактор и обновления", "Магниты (Alt), блокировка оси (Shift), профили раскладок, язык RU / EN и автообновление с GitHub."]
      ],
      an_kicker: "ANALYZER 2.0", an_title: "Видно каждый клик, курсор и ошибку",
      an_sub: "Отдельное окно для live-сессий, сохранённой истории и любого загруженного .osr-реплея: таймлайн, игровое поле с траекторией курсора и кликами, статистика и характеристики сессии.",
      demo_title: "Analyzer · реплей", demo_sub: "osu!standard · разбор сессии", demo_badge: "реплей",
      demo_hit: "Точность", demo_miss: "Промахи", demo_hint: "тяни таймлайн · шаг по нотам · play/pause",
      demo_source: "клики: клавиши из кадров реплея",
      traits: [["Скорость", 74], ["Стамина", 61], ["Аим", 82], ["Тайминг", 68]],
      an_bullets: [
        ["Загрузка реплея и таймлайн", "Загрузи любой .osr, тяни таймлайн, ставь play/pause на 1× map-time и шагай по нотам через ←/→ или Space."],
        ["Игровое поле", "Траектория курсора, риплы кликов, HUD клавиш K1–K4 и ноты, появляющиеся по AR с окружностью подхода — как в игре."],
        ["Статистика и качество данных", "σ, UR = 10σ, 95% ДИ, перцентили, early/late, статусы insufficient_data и флаги сравнения оценок с официальными счётчиками."],
        ["Характеристики и история", "Скорость, стамина, аим, тайминг и стабильность как явные описательные шкалы; версионированная история с миграциями."]
      ],
      scr_kicker: "СКРИНШОТЫ", scr_title: "Создано, чтобы жить поверх osu!",
      scr_sub: "Каждый экран локализован под язык интерфейса, а Analyzer работает и с реплеями.",
      screens: [
        ["search", "Поиск карт со скачиванием .osz в один клик", true],
        ["gameplay", "Live-оверлей в игре с виджетами и визуализатором", true],
        ["mappage", "Страница карты, сложности и лидерборд", false],
        ["profile", "Профиль игрока, статистика и лучшие скоры", false],
        ["ranking", "Рейтинги Performance / Score", false],
        ["light", "Светлая тема и адаптивная палитра", false]
      ],
      dl_kicker: "УСТАНОВКА", dl_title: "Готово меньше чем за минуту",
      dl_sub: "Скачай установщик, запусти osu! и Aura — оверлей подключится сам и будет обновляться.",
      dl_btn: "Скачать osu-aura-setup.exe", dl_all: "Все релизы",
      steps: [
        ["Скачать", "Скачай osu-aura-setup.exe из Releases и запусти — установка для пользователя, без администратора."],
        ["Запуск", "Сначала запусти osu!, затем Aura. Она сама найдёт osu!.exe и читает память только на чтение."],
        ["Опционально API", "Для поиска, профилей, лидербордов и чата вставь свои ключи OAuth-приложения osu! в панели."]
      ],
      dl_req: "Требования: Windows 10 / 11 x64, установленная osu!stable · автообновление с GitHub Releases · раскладка хранится в %APPDATA%\\dev.vibecoddd.aura",
      foot_tag: "Dynamic Island-оверлей и Analyzer реплеев для osu!standard. Не связан с osu! / ppy.",
      foot_links: "Ссылки", foot_docs: "README",
      foot_dis: "Сделано для osu!standard · Windows 10 / 11 · обновления из GitHub Releases"
    },
    zh: {
      title: "osu! Aura — osu!standard 灵动岛覆盖层",
      meta: "osu! Aura — 面向 osu!standard 的灵动岛覆盖层：实时 PP、小部件、谱面搜索、资料、排行榜、聊天、Discord Rich Presence 和 Analyzer 2.0。",
      nav_features: "功能", nav_analyzer: "Analyzer", nav_screens: "截图", nav_download: "下载", nav_dl_short: "下载",
      hero_kicker: "OSU!STANDARD 灵动岛覆盖层",
      hero_tag: "实时 PP、准确率、连击和打击误差，谱面搜索与一键 .osz 下载，玩家资料、排行榜、岛内聊天、Discord Rich Presence 以及完整的回放 Analyzer——全在一个悬浮灵动岛中。",
      hero_dl: "下载 Windows 版", hero_explore: "了解 Analyzer 2.0",
      hero_meta: "Windows 10 / 11 · osu!standard (stable) · Rust · Tauri · React · 自动更新",
      hero_max: "最大 1,042x",
      w_accuracy: "准确率", w_ingame: "游戏中", w_livepp: "实时 PP", w_combo: "连击",
      chips: ["实时 PP 与统计", "谱面搜索与 .osz", "资料与排行榜", "9 个小部件", "Discord RP", "Analyzer 2.0"],
      stats: [["9", "个小部件与布局配置"], ["2.0", "带时间轴的 Analyzer"], ["100%", "本地内存与数据"], ["6", "种 README 与网站语言"]],
      feat_kicker: "功能", feat_title: "osu! 所需的一切——都在一个灵动岛里",
      feat_sub: "面向 osu!standard 的覆盖层，取代一堆窗口和浏览器标签页。",
      features: [
        ["实时统计", "从 osu! 内存实时读取实时 PP、准确率、连击、命中、HP 和谱面进度。"],
        ["Dynamic Island", "游戏中紧凑胶囊，按住鼠标左键展开：详细数据、成绩和本局 PP。"],
        ["音频可视化", "灵动岛中的均衡器条响应真实音轨，并与游戏时间同步。"],
        ["9 个小部件", "Accuracy、Grade、Combo、Live 与 Map PP、Score、Hit Error、Player HP、Map Progress——可拖动和缩放。"],
        ["谱面搜索与 .osz", "带筛选的 osu! API v2 搜索与一键下载 .osz——osu! 会自动导入谱面。"],
        ["资料与最佳成绩", "玩家资料、最佳成绩、排名，以及所选难度排行榜的谱面页面。"],
        ["Discord Rich Presence", "在 Discord 状态中显示当前谱面、准确率和 PP，并使用 Aura 标志。可屏蔽 osu! 活动。"],
        ["编辑器与更新", "磁吸（Alt）、轴锁定（Shift）、布局配置、RU / EN 界面以及从 GitHub 自动更新。"]
      ],
      an_kicker: "ANALYZER 2.0", an_title: "看清每一次点击、光标和失误",
      an_sub: "独立窗口支持实时会话、保存的历史和任意上传的 .osr 回放：时间轴、带光标轨迹和点击的游戏场地、统计数据与会话特征。",
      demo_title: "Analyzer · 回放", demo_sub: "osu!standard · 会话分析", demo_badge: "回放",
      demo_hit: "准确率", demo_miss: "失误", demo_hint: "拖动时间轴 · 逐音符 · 播放/暂停",
      demo_source: "点击：来自回放帧的按键",
      traits: [["速度", 74], ["耐力", 61], ["瞄准", 82], ["时序", 68]],
      an_bullets: [
        ["回放上传与时间轴", "加载任意 .osr，拖动时间轴，以 1× map time 播放/暂停，用 ←/→ 或空格逐音符前进。"],
        ["游戏场地", "光标轨迹、点击波纹、K1–K4 按键 HUD，以及按 AR 提前出现并带缩圈的音符——和游戏内一样。"],
        ["统计与数据质量", "σ、UR = 10σ、95% 置信区间、百分位、early/late、insufficient_data 状态，以及估算与官方计数对比标记。"],
        ["特征与历史", "速度、耐力、瞄准、时序和稳定性作为明确的描述量表；带迁移的版本化历史记录。"]
      ],
      scr_kicker: "截图", scr_title: "专为显示在 osu! 之上而打造",
      scr_sub: "每个界面都随界面语言本地化，Analyzer 同样支持回放。",
      screens: [
        ["search", "谱面搜索与一键下载 .osz", true],
        ["gameplay", "带小部件和音频可视化的游戏内覆盖层", true],
        ["mappage", "谱面页面、难度与排行榜", false],
        ["profile", "玩家资料、统计与最佳成绩", false],
        ["ranking", "Performance / Score 排行", false],
        ["light", "浅色主题与自适应配色", false]
      ],
      dl_kicker: "安装", dl_title: "一分钟内即可就绪",
      dl_sub: "下载安装程序，启动 osu! 和 Aura——覆盖层自动连接并保持更新。",
      dl_btn: "下载 osu-aura-setup.exe", dl_all: "全部版本",
      steps: [
        ["下载", "从 Releases 获取 osu-aura-setup.exe 并运行——按用户安装，无需管理员权限。"],
        ["启动", "先启动 osu!，再启动 Aura。它会自动找到 osu!.exe 并只读其内存。"],
        ["可选 API", "如需搜索、资料、排行榜和聊天，在面板中填入你自己的 osu! OAuth 应用密钥。"]
      ],
      dl_req: "要求：Windows 10 / 11 x64，已安装 osu!stable · 从 GitHub Releases 自动更新 · 布局保存在 %APPDATA%\\dev.vibecoddd.aura",
      foot_tag: "面向 osu!standard 的灵动岛覆盖层与回放 Analyzer。与 osu! / ppy 无关。",
      foot_links: "链接", foot_docs: "README",
      foot_dis: "为 osu!standard 打造 · Windows 10 / 11 · 更新来自 GitHub Releases"
    },
    ja: {
      title: "osu! Aura — osu!standard 向け Dynamic Island オーバーレイ",
      meta: "osu! Aura — osu!standard 向け Dynamic Island オーバーレイ：ライブ PP、ウィジェット、譜面検索、プロフィール、ランキング、チャット、Discord Rich Presence、Analyzer 2.0。",
      nav_features: "機能", nav_analyzer: "Analyzer", nav_screens: "スクリーンショット", nav_download: "ダウンロード", nav_dl_short: "ダウンロード",
      hero_kicker: "OSU!STANDARD 向け DYNAMIC ISLAND オーバーレイ",
      hero_tag: "ライブ PP、精度、コンボ、ヒットエラー、譜面検索とワンクリック .osz ダウンロード、プロフィール、ランキング、アイランド内チャット、Discord Rich Presence、そして本格的なリプレイ Analyzer——すべてを 1 つの浮かぶアイランドに。",
      hero_dl: "Windows 版をダウンロード", hero_explore: "Analyzer 2.0 を見る",
      hero_meta: "Windows 10 / 11 · osu!standard (stable) · Rust · Tauri · React · 自動更新",
      hero_max: "最大 1,042x",
      w_accuracy: "精度", w_ingame: "プレイ中", w_livepp: "ライブ PP", w_combo: "コンボ",
      chips: ["ライブ PP と統計", "譜面検索と .osz", "プロフィールとランキング", "9 ウィジェット", "Discord RP", "Analyzer 2.0"],
      stats: [["9", "ウィジェットとレイアウト"], ["2.0", "タイムライン付き Analyzer"], ["100%", "ローカルなメモリとデータ"], ["6", "README / サイト言語"]],
      feat_kicker: "機能", feat_title: "osu! に必要なすべてを、ひとつのアイランドに",
      feat_sub: "大量のウィンドウやブラウザタブを置き換える osu!standard 用オーバーレイ。",
      features: [
        ["ライブ統計", "ライブ PP、精度、コンボ、ヒット、HP、譜面進行度を osu! のメモリからリアルタイムで読み取り。"],
        ["Dynamic Island", "ゲーム中はコンパクトなピル。左クリック長押しで展開し、詳細な数値・リザルト・PP を表示。"],
        ["オーディオビジュアライザー", "アイランド内の EQ バーが実際の曲の音に反応し、ゲーム時間と同期します。"],
        ["9 ウィジェット", "Accuracy、Grade、Combo、Live/Map PP、Score、Hit Error、Player HP、Map Progress——移動・リサイズ自由。"],
        ["譜面検索と .osz", "フィルター付き osu! API v2 検索とワンクリック .osz ダウンロード。osu! が自動でインポート。"],
        ["プロフィールとトップ", "プレイヤープロフィール、ベストスコア、ランク、選択難易度のランキング付き譜面ページ。"],
        ["Discord Rich Presence", "現在の譜面・精度・PP を Aura ロゴ付きで Discord ステータスに表示。osu! のアクティビティは抑制可能。"],
        ["エディターと更新", "マグネット（Alt）、軸ロック（Shift）、レイアウトプロフィール、RU / EN、GitHub からの自動更新。"]
      ],
      an_kicker: "ANALYZER 2.0", an_title: "すべてのクリック、カーソル、ミスを可視化",
      an_sub: "ライブセッション、保存履歴、アップロードした任意の .osr リプレイに対応する専用ウィンドウ：タイムライン、カーソル軌跡とクリック付きのゲームフィールド、統計とセッション特性。",
      demo_title: "Analyzer · リプレイ", demo_sub: "osu!standard · セッション分析", demo_badge: "リプレイ",
      demo_hit: "精度", demo_miss: "ミス", demo_hint: "タイムラインをドラッグ · ノート送り · 再生/停止",
      demo_source: "クリック：リプレイフレームのキー",
      traits: [["スピード", 74], ["スタミナ", 61], ["エイム", 82], ["タイミング", 68]],
      an_bullets: [
        ["リプレイ読み込みとタイムライン", "任意の .osr を読み込み、タイムラインをドラッグ、1× map time で再生/停止、←/→ や Space でノート送り。"],
        ["ゲームフィールド", "カーソル軌跡、クリックリップル、K1–K4 キー HUD、AR に応じてアプローチサークル付きで出現するノート——ゲーム内と同じ。"],
        ["統計とデータ品質", "σ、UR = 10σ、95% 信頼区間、パーセンタイル、early/late、insufficient_data 状態、推定値と公式カウントの比較フラグ。"],
        ["特性と履歴", "スピード、スタミナ、エイム、タイミング、安定性を明示的な記述スケールで表示。移行付きのバージョン管理履歴。"]
      ],
      scr_kicker: "スクリーンショット", scr_title: "osu! の上で生きるために作られました",
      scr_sub: "各画面は UI 言語に合わせてローカライズされ、Analyzer はリプレイにも対応します。",
      screens: [
        ["search", "ワンクリック .osz ダウンロード付きの譜面検索", true],
        ["gameplay", "ウィジェットとビジュアライザー付きのプレイ中オーバーレイ", true],
        ["mappage", "譜面ページ、難易度、ランキング", false],
        ["profile", "プレイヤープロフィール、統計、ベストスコア", false],
        ["ranking", "Performance / Score ランキング", false],
        ["light", "ライトテーマと適応パレット", false]
      ],
      dl_kicker: "インストール", dl_title: "1 分以内で準備完了",
      dl_sub: "インストーラーをダウンロードし、osu! と Aura を起動するだけ——オーバーレイは自動で接続し更新されます。",
      dl_btn: "osu-aura-setup.exe をダウンロード", dl_all: "すべてのリリース",
      steps: [
        ["ダウンロード", "Releases から osu-aura-setup.exe を取得して実行——ユーザー単位インストール、管理者不要。"],
        ["起動", "先に osu! を起動し、次に Aura を起動。osu!.exe を自動検出し、メモリを読み取り専用で参照します。"],
        ["任意の API", "検索・プロフィール・ランキング・チャットには osu! OAuth アプリのキーをパネルに入力します。"]
      ],
      dl_req: "必要環境：Windows 10 / 11 x64、osu!stable インストール済み · GitHub Releases から自動更新 · レイアウトは %APPDATA%\\dev.vibecoddd.aura に保存",
      foot_tag: "osu!standard 向け Dynamic Island オーバーレイとリプレイ Analyzer。osu! / ppy とは無関係です。",
      foot_links: "リンク", foot_docs: "README",
      foot_dis: "osu!standard 向け · Windows 10 / 11 · GitHub Releases から更新"
    },
    ko: {
      title: "osu! Aura — osu!standard용 Dynamic Island 오버레이",
      meta: "osu! Aura — osu!standard용 Dynamic Island 오버레이: 실시간 PP, 위젯, 비트맵 검색, 프로필, 리더보드, 채팅, Discord Rich Presence, Analyzer 2.0.",
      nav_features: "기능", nav_analyzer: "Analyzer", nav_screens: "스크린샷", nav_download: "다운로드", nav_dl_short: "다운로드",
      hero_kicker: "OSU!STANDARD용 DYNAMIC ISLAND 오버레이",
      hero_tag: "실시간 PP, 정확도, 콤보, 히트 에러, 비트맵 검색과 원클릭 .osz 다운로드, 프로필, 리더보드, 아일랜드 채팅, Discord Rich Presence, 그리고 본격적인 리플레이 Analyzer — 모두 하나의 떠다니는 아일랜드에.",
      hero_dl: "Windows용 다운로드", hero_explore: "Analyzer 2.0 보기",
      hero_meta: "Windows 10 / 11 · osu!standard (stable) · Rust · Tauri · React · 자동 업데이트",
      hero_max: "최대 1,042x",
      w_accuracy: "정확도", w_ingame: "게임 중", w_livepp: "실시간 PP", w_combo: "콤보",
      chips: ["실시간 PP와 통계", "비트맵 검색과 .osz", "프로필과 리더보드", "9개 위젯", "Discord RP", "Analyzer 2.0"],
      stats: [["9", "개 위젯과 레이아웃"], ["2.0", "타임라인 Analyzer"], ["100%", "로컬 메모리와 데이터"], ["6", "README 및 사이트 언어"]],
      feat_kicker: "기능", feat_title: "osu!에 필요한 모든 것을 하나의 아일랜드에",
      feat_sub: "수많은 창과 브라우저 탭을 대체하는 osu!standard용 오버레이.",
      features: [
        ["실시간 통계", "실시간 PP, 정확도, 콤보, 히트, HP, 맵 진행도를 osu! 메모리에서 실시간으로 읽습니다."],
        ["Dynamic Island", "게임 중에는 컴팩트한 알약, 마우스 왼쪽 버튼을 누르고 있으면 상세 수치·결과·PP로 확장됩니다."],
        ["오디오 시각화", "아일랜드의 EQ 바가 실제 트랙 오디오에 반응하며 게임 시간과 동기화됩니다."],
        ["9개 위젯", "Accuracy, Grade, Combo, Live/Map PP, Score, Hit Error, Player HP, Map Progress — 이동·크기 조절 자유."],
        ["비트맵 검색과 .osz", "필터가 있는 osu! API v2 검색과 원클릭 .osz 다운로드 — osu!가 자동으로 맵을 가져옵니다."],
        ["프로필과 최고 기록", "플레이어 프로필, 최고 기록, 랭킹, 선택한 난이도의 리더보드가 있는 맵 페이지."],
        ["Discord Rich Presence", "현재 맵, 정확도, PP를 Aura 로고와 함께 Discord 상태에 표시. osu! 활동은 억제할 수 있습니다."],
        ["편집기와 업데이트", "자석(Alt), 축 고정(Shift), 레이아웃 프로필, RU / EN, GitHub 자동 업데이트."]
      ],
      an_kicker: "ANALYZER 2.0", an_title: "모든 클릭, 커서, 실수를 한눈에",
      an_sub: "라이브 세션, 저장된 기록, 업로드한 모든 .osr 리플레이를 위한 전용 창: 타임라인, 커서 궤적과 클릭이 있는 게임 필드, 통계와 세션 특성.",
      demo_title: "Analyzer · 리플레이", demo_sub: "osu!standard · 세션 분석", demo_badge: "리플레이",
      demo_hit: "정확도", demo_miss: "미스", demo_hint: "타임라인 드래그 · 노트 이동 · 재생/정지",
      demo_source: "클릭: 리플레이 프레임의 키",
      traits: [["속도", 74], ["지구력", 61], ["에임", 82], ["타이밍", 68]],
      an_bullets: [
        ["리플레이 업로드와 타임라인", "임의의 .osr을 불러오고 타임라인을 드래그, 1× map time으로 재생/정지, ←/→ 또는 Space로 노트 이동."],
        ["게임 필드", "커서 궤적, 클릭 물결, K1–K4 키 HUD, AR에 따라 어프로치 서클과 함께 나타나는 노트 — 게임과 동일."],
        ["통계와 데이터 품질", "σ, UR = 10σ, 95% 신뢰구간, 백분위, early/late, insufficient_data 상태, 추정치와 공식 카운트 비교 플래그."],
        ["특성과 기록", "속도, 지구력, 에임, 타이밍, 안정성을 명시적 설명 척도로 표시. 마이그레이션이 있는 버전 관리 기록."]
      ],
      scr_kicker: "스크린샷", scr_title: "osu! 위에서 살아가도록 만들어졌습니다",
      scr_sub: "모든 화면이 UI 언어에 맞춰 현지화되며 Analyzer는 리플레이도 지원합니다.",
      screens: [
        ["search", "원클릭 .osz 다운로드가 있는 비트맵 검색", true],
        ["gameplay", "위젯과 시각화가 있는 게임 중 오버레이", true],
        ["mappage", "맵 페이지, 난이도, 리더보드", false],
        ["profile", "플레이어 프로필, 통계, 최고 기록", false],
        ["ranking", "Performance / Score 랭킹", false],
        ["light", "라이트 테마와 적응형 팔레트", false]
      ],
      dl_kicker: "설치", dl_title: "1분 안에 준비 완료",
      dl_sub: "설치 프로그램을 받아 osu!와 Aura를 실행하세요 — 오버레이가 자동으로 연결되고 최신 상태를 유지합니다.",
      dl_btn: "osu-aura-setup.exe 다운로드", dl_all: "모든 릴리스",
      steps: [
        ["다운로드", "Releases에서 osu-aura-setup.exe를 받아 실행 — 사용자 설치, 관리자 권한 불필요."],
        ["실행", "osu!를 먼저 실행한 뒤 Aura를 실행하세요. osu!.exe를 자동으로 찾고 메모리를 읽기 전용으로 읽습니다."],
        ["선택 API", "검색·프로필·리더보드·채팅을 위해 패널에 자신의 osu! OAuth 앱 키를 입력하세요."]
      ],
      dl_req: "요구 사항: Windows 10 / 11 x64, osu!stable 설치 · GitHub Releases 자동 업데이트 · 레이아웃은 %APPDATA%\\dev.vibecoddd.aura에 저장",
      foot_tag: "osu!standard용 Dynamic Island 오버레이와 리플레이 Analyzer. osu! / ppy와 무관합니다.",
      foot_links: "링크", foot_docs: "README",
      foot_dis: "osu!standard용 · Windows 10 / 11 · GitHub Releases에서 업데이트"
    },
    es: {
      title: "osu! Aura — overlay estilo Dynamic Island para osu!standard",
      meta: "osu! Aura — overlay estilo Dynamic Island para osu!standard: PP en vivo, widgets, búsqueda de mapas, perfiles, rankings, chat, Discord Rich Presence y Analyzer 2.0.",
      nav_features: "Funciones", nav_analyzer: "Analyzer", nav_screens: "Capturas", nav_download: "Descargar", nav_dl_short: "Descargar",
      hero_kicker: "OVERLAY ESTILO DYNAMIC ISLAND PARA OSU!STANDARD",
      hero_tag: "PP en vivo, precisión, combo y error de golpe, búsqueda de mapas y descarga de .osz en un clic, perfiles, rankings, chat integrado, Discord Rich Presence y un Analyzer completo de replays — todo en una isla flotante.",
      hero_dl: "Descargar para Windows", hero_explore: "Ver Analyzer 2.0",
      hero_meta: "Windows 10 / 11 · osu!standard (stable) · Rust · Tauri · React · autoactualización",
      hero_max: "máx. 1,042x",
      w_accuracy: "PRECISIÓN", w_ingame: "en partida", w_livepp: "PP EN VIVO", w_combo: "COMBO",
      chips: ["PP en vivo y stats", "Búsqueda y .osz", "Perfiles y rankings", "9 widgets", "Discord RP", "Analyzer 2.0"],
      stats: [["9", "widgets y perfiles de diseño"], ["2.0", "Analyzer con línea de tiempo"], ["100%", "memoria y datos locales"], ["6", "idiomas de README y web"]],
      feat_kicker: "FUNCIONES", feat_title: "Todo para osu! — en una sola isla",
      feat_sub: "Un overlay para osu!standard que reemplaza un montón de ventanas y pestañas del navegador.",
      features: [
        ["Estadísticas en vivo", "PP en vivo, precisión, combo, golpes, HP y progreso del mapa — leídos de la memoria de osu! en tiempo real."],
        ["Dynamic Island", "Píldora compacta en partida, se expande manteniendo clic izquierdo: cifras detalladas, resultado y PP de la jugada."],
        ["Visualizador de audio", "Las barras del ecualizador en la isla reaccionan al audio real de la pista, sincronizadas con el tiempo de juego."],
        ["9 widgets", "Accuracy, Grade, Combo, Live y Map PP, Score, Hit Error, Player HP, Map Progress — arrastra y redimensiona."],
        ["Búsqueda y .osz", "Búsqueda con osu! API v2, filtros y descarga de .osz en un clic — osu! importa el mapa solo."],
        ["Perfiles y tops", "Perfiles de jugador, mejores puntuaciones, rangos y página de mapa con el ranking de la dificultad elegida."],
        ["Discord Rich Presence", "Mapa actual, precisión y PP en el estado de Discord con el logo de Aura. La actividad de osu! se puede suprimir."],
        ["Editor y actualizaciones", "Imanes (Alt), bloqueo de eje (Shift), perfiles de diseño, interfaz RU / EN y autoactualización desde GitHub."]
      ],
      an_kicker: "ANALYZER 2.0", an_title: "Mira cada clic, cursor y error",
      an_sub: "Una ventana dedicada para sesiones en vivo, historial guardado y cualquier replay .osr subido: línea de tiempo, campo de juego con trayectoria del cursor y clics, estadísticas y rasgos de sesión.",
      demo_title: "Analyzer · replay", demo_sub: "osu!standard · análisis de sesión", demo_badge: "replay",
      demo_hit: "Precisión", demo_miss: "Fallos", demo_hint: "arrastra la línea de tiempo · avanza notas · play/pausa",
      demo_source: "clics: teclas de los frames del replay",
      traits: [["Velocidad", 74], ["Resistencia", 61], ["Puntería", 82], ["Timing", 68]],
      an_bullets: [
        ["Subir replay y línea de tiempo", "Carga cualquier .osr, arrastra la línea de tiempo, reproduce/pausa a 1× map time y avanza notas con ←/→ o Space."],
        ["Campo de juego", "Trayectoria del cursor, ondas de clic, HUD de teclas K1–K4 y notas que aparecen según AR con círculos de aproximación — como en el juego."],
        ["Estadísticas y calidad de datos", "σ, UR = 10σ, IC 95%, percentiles, early/late, estados insufficient_data y flags que comparan estimaciones con contadores oficiales."],
        ["Rasgos e historial", "Velocidad, resistencia, puntería, timing y consistencia como escalas descriptivas explícitas; historial versionado con migraciones."]
      ],
      scr_kicker: "CAPTURAS", scr_title: "Hecho para vivir encima de osu!",
      scr_sub: "Cada pantalla está localizada al idioma de la interfaz y el Analyzer también funciona con replays.",
      screens: [
        ["search", "Búsqueda de mapas con descarga .osz en un clic", true],
        ["gameplay", "Overlay en partida con widgets y visualizador", true],
        ["mappage", "Página del mapa, dificultades y ranking", false],
        ["profile", "Perfil del jugador, estadísticas y mejores puntuaciones", false],
        ["ranking", "Rankings Performance / Score", false],
        ["light", "Tema claro y paleta adaptativa", false]
      ],
      dl_kicker: "INSTALACIÓN", dl_title: "Listo en menos de un minuto",
      dl_sub: "Descarga el instalador, inicia osu! y Aura — el overlay se conecta solo y se mantiene actualizado.",
      dl_btn: "Descargar osu-aura-setup.exe", dl_all: "Todas las versiones",
      steps: [
        ["Descargar", "Obtén osu-aura-setup.exe de Releases y ejecútalo — instalación por usuario, sin administrador."],
        ["Iniciar", "Abre osu! primero y luego Aura. Encuentra osu!.exe automáticamente y lee su memoria en solo lectura."],
        ["API opcional", "Para búsqueda, perfiles, rankings y chat, pega tus claves de app OAuth de osu! en el panel."]
      ],
      dl_req: "Requisitos: Windows 10 / 11 x64, osu!stable instalado · autoactualización desde GitHub Releases · diseño guardado en %APPDATA%\\dev.vibecoddd.aura",
      foot_tag: "Overlay Dynamic Island y Analyzer de replays para osu!standard. Sin afiliación con osu! / ppy.",
      foot_links: "Enlaces", foot_docs: "README",
      foot_dis: "Hecho para osu!standard · Windows 10 / 11 · actualizaciones desde GitHub Releases"
    }
  };

  var LANG_NAMES = { en: "en", ru: "ru", zh: "zh-CN", ja: "ja", ko: "ko", es: "es" };
  var currentLang = "en";

  function el(tag, cls, html) {
    var node = document.createElement(tag);
    if (cls) node.className = cls;
    if (html != null) node.innerHTML = html;
    return node;
  }

  function esc(s) {
    return String(s).replace(/[&<>"]/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", "\"": "&quot;" }[c];
    });
  }

  function buildHeroEq() {
    var wrap = document.getElementById("hero-eq");
    if (!wrap || wrap.childElementCount) return;
    var heights = [12, 24, 16, 34, 22, 40, 18, 30, 36, 14, 28, 20, 32, 16, 24, 12];
    heights.forEach(function (h, i) {
      var bar = el("i");
      bar.style.setProperty("--h", h + "px");
      bar.style.setProperty("--d", (i * 0.07).toFixed(2) + "s");
      wrap.appendChild(bar);
    });
  }

  function buildDemoTrack() {
    var track = document.getElementById("demo-track");
    if (!track) return;
    track.innerHTML = "";
    var colors = ["#32d74b", "#32d74b", "#32d74b", "#ffd60a", "#32d74b", "#ff5d55", "#32d74b", "#ffd65a", "#32d74b", "#ff5d55", "#32d74b", "#32d74b", "#ff9f0a", "#32d74b", "#ff5d55", "#32d74b", "#32d74b", "#ffd60a", "#32d74b", "#32d74b", "#32d74b", "#ff5d55", "#32d74b", "#32d74b", "#ffd60a", "#32d74b", "#32d74b", "#ff5d55", "#32d74b", "#32d74b", "#32d74b", "#ffd60a", "#32d74b", "#32d74b", "#ff5d55", "#32d74b"];
    colors.forEach(function (c, i) {
      var x = ((i + 0.7) / colors.length) * 100;
      var h = c === "#ff5d55" ? 30 : c === "#ffd65a" || c === "#ffd60a" ? 18 : c === "#ff9f0a" ? 23 : 12;
      var m = el("span", "mark");
      m.style.left = x.toFixed(2) + "%";
      m.style.height = h + "px";
      m.style.background = c;
      track.appendChild(m);
    });
  }

  function renderI18n() {
    var t = I18N[currentLang];
    document.title = t.title;
    var meta = document.querySelector('meta[name="description"]');
    if (meta) meta.setAttribute("content", t.meta);
    document.documentElement.lang = LANG_NAMES[currentLang];
    document.querySelectorAll("[data-i]").forEach(function (node) {
      var k = node.getAttribute("data-i");
      if (typeof t[k] === "string") node.textContent = t[k];
    });
    var hm = document.getElementById("hero-max");
    if (hm) hm.textContent = t.hero_max;

    // chips
    var chips = document.getElementById("hero-chips");
    if (chips) {
      chips.innerHTML = "";
      var dots = ["#ff4fa3", "#8a5cff", "#3b9cff", "#4fd1c5", "#8a5cff", "#ffd60a"];
      t.chips.forEach(function (label, i) {
        var c = el("span", "chip", esc(label));
        c.style.setProperty("--dot", dots[i % dots.length]);
        chips.appendChild(c);
      });
    }

    // stat strip
    var strip = document.getElementById("stat-strip");
    if (strip) {
      strip.innerHTML = "";
      t.stats.forEach(function (s) {
        var cell = el("div", "stat-cell");
        cell.appendChild(el("b", null, esc(s[0])));
        cell.appendChild(el("span", null, esc(s[1])));
        strip.appendChild(cell);
      });
    }

    // features
    var grid = document.getElementById("features-grid");
    if (grid) {
      grid.innerHTML = "";
      t.features.forEach(function (f, i) {
        var style = FEATURE_STYLE[i % FEATURE_STYLE.length];
        var card = el("div", "fcard reveal");
        var icon = el("div", "ficon", esc(style.icon));
        icon.style.background = style.bg;
        card.appendChild(icon);
        card.appendChild(el("h3", null, esc(f[0])));
        card.appendChild(el("p", null, esc(f[1])));
        grid.appendChild(card);
      });
    }

    // analyzer bullets
    var bullets = document.getElementById("analyzer-bullets");
    if (bullets) {
      bullets.innerHTML = "";
      t.an_bullets.forEach(function (b, i) {
        var row = el("div", "an-bullet");
        row.appendChild(el("span", "num", String(i + 1).padStart(2, "0")));
        var box = el("div");
        box.appendChild(el("b", null, esc(b[0])));
        box.appendChild(el("p", null, esc(b[1])));
        row.appendChild(box);
        bullets.appendChild(row);
      });
    }

    // demo traits
    var traits = document.getElementById("demo-traits");
    if (traits) {
      traits.innerHTML = "";
      t.traits.forEach(function (tr) {
        var box = el("div", "demo-trait");
        var head = el("span");
        head.appendChild(el("span", null, esc(tr[0])));
        var val = el("b", null, String(tr[1]));
        head.appendChild(val);
        box.appendChild(head);
        var bar = el("i");
        var fill = el("em");
        fill.style.width = tr[1] + "%";
        bar.appendChild(fill);
        box.appendChild(bar);
        traits.appendChild(box);
      });
    }

    // screenshots
    var sgrid = document.getElementById("screens-grid");
    if (sgrid) {
      sgrid.innerHTML = "";
      t.screens.forEach(function (s) {
        var fig = el("figure", "screen-card reveal" + (s[2] ? " wide" : ""));
        var img = el("img");
        img.src = "assets/readme/" + currentLang + "/" + s[0] + ".png";
        img.alt = s[1];
        img.loading = "lazy";
        fig.appendChild(img);
        fig.appendChild(el("figcaption", null, esc(s[1])));
        fig.addEventListener("click", function () {
          openLightbox(img.src, s[1]);
        });
        sgrid.appendChild(fig);
      });
    }

    // steps
    var steps = document.getElementById("steps");
    if (steps) {
      steps.innerHTML = "";
      t.steps.forEach(function (s, i) {
        var card = el("div", "step");
        card.appendChild(el("div", "n", String(i + 1)));
        card.appendChild(el("b", null, esc(s[0])));
        card.appendChild(el("p", null, esc(s[1])));
        steps.appendChild(card);
      });
    }

    document.querySelectorAll(".reveal").forEach(observeReveal);
    var sel = document.getElementById("lang-select");
    if (sel) sel.value = currentLang;
  }

  var revealObserver = null;
  function observeReveal(node) {
    if (!("IntersectionObserver" in window)) {
      node.classList.add("in");
      return;
    }
    if (!revealObserver) {
      revealObserver = new IntersectionObserver(function (entries) {
        entries.forEach(function (entry) {
          if (entry.isIntersecting) {
            entry.target.classList.add("in");
            revealObserver.unobserve(entry.target);
          }
        });
      }, { threshold: 0.12 });
    }
    revealObserver.observe(node);
  }

  // lightbox
  function openLightbox(src, caption) {
    var box = document.getElementById("lightbox");
    var img = document.getElementById("lightbox-img");
    var cap = document.getElementById("lightbox-cap");
    if (!box || !img) return;
    img.src = src;
    img.alt = caption || "";
    if (cap) cap.textContent = caption || "";
    box.hidden = false;
    document.body.style.overflow = "hidden";
  }
  function closeLightbox() {
    var box = document.getElementById("lightbox");
    if (!box) return;
    box.hidden = true;
    document.body.style.overflow = "";
  }
  document.addEventListener("click", function (e) {
    var box = document.getElementById("lightbox");
    if (box && !box.hidden && (e.target === box || e.target.id === "lightbox-close")) closeLightbox();
  });
  document.addEventListener("keydown", function (e) {
    if (e.key === "Escape") {
      closeLightbox();
    }
  });

  // interactive Analyzer demo
  function initDemo() {
    var svg = document.getElementById("demo-svg");
    var path = document.getElementById("demo-path");
    var cursor = document.getElementById("demo-cursor");
    var trail = document.getElementById("demo-trail");
    var notesG = document.getElementById("demo-notes");
    var ripplesG = document.getElementById("demo-ripples");
    var playhead = document.getElementById("demo-playhead");
    var timeLabel = document.getElementById("demo-time");
    var key1 = document.getElementById("demo-key1");
    var key2 = document.getElementById("demo-key2");
    if (!svg || !path || !cursor || !trail || !notesG) return;

    var reduce = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    var len = path.getTotalLength();
    var noteDefs = [
      { p: 0.10, x: 96, y: 248, verdict: "#32d74b", label: "1" },
      { p: 0.30, x: 176, y: 168, verdict: "#32d74b", label: "2" },
      { p: 0.50, x: 252, y: 214, verdict: "#ffd60a", label: "3" },
      { p: 0.68, x: 332, y: 170, verdict: "#32d74b", label: "4" },
      { p: 0.84, x: 412, y: 236, verdict: "#ff5d55", label: "5" }
    ];
    var ns = "http://www.w3.org/2000/svg";
    var noteEls = noteDefs.map(function (def) {
      var g = document.createElementNS(ns, "g");
      var appr = document.createElementNS(ns, "circle");
      appr.setAttribute("cx", def.x);
      appr.setAttribute("cy", def.y);
      appr.setAttribute("fill", "none");
      appr.setAttribute("stroke", def.verdict);
      appr.setAttribute("stroke-width", "1.6");
      appr.setAttribute("stroke-opacity", "0.75");
      var circle = document.createElementNS(ns, "circle");
      circle.setAttribute("cx", def.x);
      circle.setAttribute("cy", def.y);
      circle.setAttribute("r", "26");
      circle.setAttribute("fill", "rgba(12,16,24,.55)");
      circle.setAttribute("stroke", def.verdict);
      circle.setAttribute("stroke-width", "1.8");
      var txt = document.createElementNS(ns, "text");
      txt.setAttribute("x", def.x);
      txt.setAttribute("y", def.y + 4);
      txt.setAttribute("text-anchor", "middle");
      txt.setAttribute("font-size", "11");
      txt.setAttribute("font-weight", "700");
      txt.setAttribute("fill", "rgba(255,255,255,.7)");
      txt.textContent = def.label;
      g.appendChild(appr);
      g.appendChild(circle);
      g.appendChild(txt);
      notesG.appendChild(g);
      return { def: def, g: g, appr: appr, circle: circle };
    });
    var rippleEls = noteDefs.map(function (def) {
      var c = document.createElementNS(ns, "circle");
      c.setAttribute("cx", def.x);
      c.setAttribute("cy", def.y);
      c.setAttribute("fill", "none");
      c.setAttribute("stroke", def.verdict);
      c.setAttribute("stroke-width", "2");
      c.setAttribute("opacity", "0");
      ripplesG.appendChild(c);
      return c;
    });

    var totalMs = 154000; // 2:34
    var loopMs = 15000;
    var start = performance.now();
    var lastPts = [];
    var trailAcc = 0;

    function fmt(ms) {
      var s = Math.max(0, Math.round(ms / 1000));
      return Math.floor(s / 60) + ":" + String(s % 60).padStart(2, "0");
    }

    function setKey(node, on, color) {
      if (!node) return;
      var rect = node.querySelector("rect");
      var text = node.querySelector("text");
      rect.setAttribute("fill", on ? color : "rgba(255,255,255,.07)");
      rect.setAttribute("stroke", on ? color : "rgba(255,255,255,.2)");
      text.setAttribute("fill", on ? "#0b0d12" : "rgba(255,255,255,.55)");
    }

    function draw(now) {
      var elapsed = (now - start) % loopMs;
      var p = elapsed / loopMs;
      var pt = path.getPointAtLength(p * len);
      cursor.setAttribute("transform", "translate(" + pt.x.toFixed(1) + " " + pt.y.toFixed(1) + ")");
      trailAcc += 1;
      if (trailAcc >= 2) {
        trailAcc = 0;
        lastPts.push([pt.x, pt.y]);
        if (lastPts.length > 42) lastPts.shift();
        trail.setAttribute("points", lastPts.map(function (q) { return q[0].toFixed(1) + "," + q[1].toFixed(1); }).join(" "));
      }
      playhead.style.left = (p * 100).toFixed(2) + "%";
      if (timeLabel) {
        timeLabel.textContent = fmt(p * totalMs) + " / " + fmt(totalMs);
      }

      var k1 = false;
      var k2 = false;
      noteEls.forEach(function (ne, i) {
        var def = ne.def;
        var dt = def.p - p;
        var appear = dt <= 0.16 && dt > -0.045;
        if (!appear) {
          ne.g.setAttribute("opacity", "0");
        } else {
          var prog = dt > 0 ? Math.min(1, dt / 0.16) : 0;
          ne.g.setAttribute("opacity", dt > 0 ? (0.35 + 0.65 * (1 - prog)).toFixed(2) : "0.55");
          var r = 26 * (1 + 1.9 * prog);
          ne.appr.setAttribute("r", r.toFixed(1));
          ne.appr.setAttribute("stroke-opacity", (0.75 * (1 - prog * 0.6)).toFixed(2));
          if (dt <= 0 && dt > -0.045) {
            if (i % 2 === 0) k1 = true;
            else k2 = true;
          }
        }
        var age = p - def.p;
        if (age >= 0 && age <= 0.05) {
          var rp = 12 + age / 0.05 * 28;
          rippleEls[i].setAttribute("r", rp.toFixed(1));
          rippleEls[i].setAttribute("opacity", (0.85 * (1 - age / 0.05)).toFixed(2));
        } else {
          rippleEls[i].setAttribute("opacity", "0");
        }
      });
      setKey(key1, k1, "#8ad8fb");
      setKey(key2, k2, "#ffd60a");
    }

    if (reduce) {
      draw(start + 0.42 * loopMs);
      return;
    }
    function tick(now) {
      draw(now);
      requestAnimationFrame(tick);
    }
    requestAnimationFrame(tick);
  }

  function initLang() {
    var params = new URLSearchParams(window.location.search);
    var q = params.get("lang");
    var saved = null;
    try { saved = localStorage.getItem("aura-site-lang"); } catch (_) {}
    if (q && I18N[q]) currentLang = q;
    else if (saved && I18N[saved]) currentLang = saved;
    else {
      var nav = (navigator.language || "en").toLowerCase();
      if (nav.indexOf("ru") === 0) currentLang = "ru";
      else if (nav.indexOf("zh") === 0) currentLang = "zh";
      else if (nav.indexOf("ja") === 0) currentLang = "ja";
      else if (nav.indexOf("ko") === 0) currentLang = "ko";
      else if (nav.indexOf("es") === 0) currentLang = "es";
    }
    var sel = document.getElementById("lang-select");
    if (sel) {
      sel.value = currentLang;
      sel.addEventListener("change", function () {
        currentLang = I18N[sel.value] ? sel.value : "en";
        try { localStorage.setItem("aura-site-lang", currentLang); } catch (_) {}
        try {
          var url = new URL(window.location.href);
          url.searchParams.set("lang", currentLang);
          history.replaceState(null, "", url.toString());
        } catch (_) {}
        renderI18n();
      });
    }
    renderI18n();
  }

  buildHeroEq();
  buildDemoTrack();
  initLang();
  initDemo();
  document.querySelectorAll(".reveal").forEach(observeReveal);
})();
