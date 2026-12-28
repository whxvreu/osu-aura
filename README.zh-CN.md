<p align="center">
  <a href="README.md">English</a> ·
  <a href="README.ru.md">Русский</a> ·
  <b>简体中文</b> ·
  <a href="README.ja.md">日本語</a> ·
  <a href="README.ko.md">한국어</a> ·
  <a href="README.es.md">Español</a>
</p>

<p align="center">
  <a href="https://whxvreu.github.io/osu-aura/"><b>🌐 Website</b></a>
</p>


<p align="center">
  <img src="assets/readme/zh/hero.png" alt="osu! Aura — osu!standard 灵动岛覆盖层" width="100%" />
</p>

<p align="center">
  <a href="../../releases/latest"><img alt="Release" src="https://img.shields.io/github/v/release/whxvreu/osu-aura?style=for-the-badge&label=release&color=ff4fa3" /></a>
  <a href="../../releases/latest"><img alt="Downloads" src="https://img.shields.io/github/downloads/whxvreu/osu-aura/total?style=for-the-badge&label=downloads&color=5e8bff" /></a>
  <img alt="Platform" src="https://img.shields.io/badge/platform-Windows%2010%20%2F%2011-7c5cff?style=for-the-badge" />
  <img alt="Mode" src="https://img.shields.io/badge/mode-osu!standard-ff6bb5?style=for-the-badge" />
  <img alt="Languages" src="https://img.shields.io/badge/README-6%20languages-4fd1c5?style=for-the-badge" />
</p>

<p align="center">
  <b>面向 osu!standard（osu! stable）的灵动岛风格覆盖层：</b>实时 PP、准确率、连击和打击误差，音频可视化，<br/>
  一键搜索并下载谱面，玩家资料、排行榜、岛内聊天与 Discord Rich Presence——<br/>
  全部显示在游戏上方，不修改游戏文件。
</p>

<p align="center">
  <a href="../../releases/latest"><b>⬇ 下载最新版本</b></a>
  &nbsp;·&nbsp; <a href="#安装">安装</a>
  &nbsp;·&nbsp; <a href="#analyzer-20">分析器</a>
  &nbsp;·&nbsp; <a href="#操作">操作</a>
  &nbsp;·&nbsp; <a href="#从源码构建">构建</a>
</p>

<p align="center">
  <img src="assets/readme/zh/gameplay.png" width="100%" alt="游戏中的 osu! Aura" />
  <br/><sub>游戏进行时：灵动岛展开，显示准确率、连击、实时 PP、分数和命中统计。</sub>
</p>

---

## 功能

<p align="center">
  <img src="assets/readme/zh/features.png" width="100%" alt="osu! Aura 功能" />
</p>

### 灵动岛
- **待机状态：**osu! 状态、玩家名和状态、紧凑的搜索入口，以及**可选的实时音频可视化**（通过 WebAudio 采集 osu! 音频流，与游戏内歌曲同步）。
- **游戏进行时：**灵动岛展开，显示准确率 + 评级环、连击、实时 PP（含本图增减）和 FC PP、分数、300/100/50/miss 计数以及歌曲进度/时间。鼠标悬停（0.3–2 秒，可调）会平滑切换到详细模式。
- **结算/回放界面：**显示本局获得的 PP；点击成绩卡片可直接打开该谱面的分析器；同时展示完整结算数据（准确率、连击、分数、PP、Map PP、Mod、命中、时间）。
- **纯覆盖层：**Aura 只读取 osu! 内存并在游戏上方绘制，不会写入 osu! 文件。

### 小部件
| 小部件 | 尺寸 | 内容 |
| --- | --- | --- |
| Accuracy | 148×148 | 准确率环和 300/100/50/miss 计数 |
| Grade | 148×148 | 实时评级：SS / S / A… |
| Combo | 148×148 | 当前连击与最大连击进度 |
| Live PP | 176×54 | 游戏中的实时 PP，待机时紧凑显示 |
| Map PP | 308×112 | 所选谱面可得 PP（SS FC，按当前 Mod） |
| Score | 308×148 | 分数、准确率、连击和评级 |
| Hit Error · UR | 308×148 | 来自内存的打击误差图、UR、early/late、平均值 |
| Player HP | 308×148 | 头像、玩家名和血条 |
| Map Progress | 440×112 | 谱面、Mod、BPM、物件数、时间、命中和评级 |

所有小部件都可拖动、缩放、吸附网格、显示/隐藏，并保存到**布局配置**（例如游戏、直播、回放）。

### Analyzer 2.0（分析器）
完整的 Analyzer 窗口（启动器中的 `Analyzer`），支持**实时会话**、**保存的历史**和**任意上传的 `.osr` 回放**：
- **上传回放：**在会话卡片点击 **“Load replay / 加载回放”**，选择任意 `.osr`。通过回放 MD5 在 `osu!\Songs` / `osu!.db` 中查找谱面；各类错误均有可读提示。
- **时间轴：**标记所有音符（按 300/100/50/miss 着色）。拖动/点击跳转，播放/暂停（1× map time），`‹/›` 或 `←/→` 逐音符步进，`Home/End`，`Space`。在“可视化”模式下时间轴位于游戏场地下方，在“表格/特征”标签页中显示在上方。
- **游戏场地：**音符按 AR 提前出现，缩圈靠近，命中或在 50 窗口后消失，和游戏内一样。绘制光标及其轨迹（完整淡色路径 + 近期亮色拖尾）、点击波纹和 K1–K4 按键 HUD（回放使用真实按键状态；live 为基于命中的近似脉冲）。“Aim” 模式保留经典瞄准误差图。
- **逐音符表格与误差图：**带 OD 窗口的时序图、瞄准误差图、可筛选表格；点击行可跳转时间轴。
- **统计：**总体 σ、UR = 10σ、均值与 UR 的 95% 置信区间、p50/p90/p99 |误差|、按符号划分的 early/late、`ok / insufficient_data / no_data` 状态和数据质量标记。估算命中数与官方计数（回放头 / live 内存）对比并标记差异。
- **“特征”标签页：**描述性的本局特征——速度（NPS、5 秒峰值、跳跃速度）、耐力（高密度连续段、σ 漂移）、瞄准（aimR、边缘占比、miss）、时序精度（σ、UR、偏移）、稳定性（命中率、分段 σ 波动）、谱面/输入条件（AR/preempt、判定窗口、点击频率/按住时间）以及分段表。0–100 指数明确标注为**启发式描述量表**，不是官方 osu! 评级或经过验证的能力模型。
- **历史记录：**会话带 schema/指标版本、原始采集元数据、明确的音符截断标记，以及旧档案迁移/重算。
- **诚实限制：**基于回放帧的逐音符判定为估算（约 60 Hz 帧率）；live 的 `hit_errors`/时钟语义仍需实机验证；滑条 tick/尾端和 notelock 尚未完整建模；平板建议在模型验证前会弃权。

### osu! 搜索、资料、谱面与聊天（岛内）
搜索面板可从灵动岛或选歌界面打开：
- **搜索：**通过 osu! API v2（使用你自己的 OAuth 应用密钥授权）搜索谱面、玩家、排行榜和资料：星数、Mod、状态、BPM、时长、成绩预览。点击谱面卡片上的**下载**即可下载 `.osz` 并自动导入 osu!。
- **谱面：**谱面页面含各难度成绩、完整排行榜、封面/试听、直接下载 `.osz` 和谱师链接。
- **资料：**最近成绩、最佳成绩、排名、PP、准确率、等级、国家、supporter、SS/S/A 评级（含 silver）和 Top-5 成绩。
- **排行榜：**全球 / Performance / Score 排行。
- **聊天：**使用浏览器会话发送消息（从 osu.ppy.sh 手动复制 `osu_session` cookie，本地保存在 `%APPDATA%\dev.vibecoddd.aura\chat.dat`，仅用于 osu.ppy.sh 请求）。`Enter` 发送，`Shift+Enter` 换行，`/me ...` 表情动作；玩家链接打开资料页，谱面链接打开岛内谱面页，“发消息”按钮创建私信。
- 按 `Esc` 关闭搜索面板。

<p align="center">
  <img src="assets/readme/zh/search.png" width="100%" alt="谱面搜索面板" />
  <br/><sub>搜索面板：谱面/玩家筛选与一键下载 <code>.osz</code></sub>
</p>

<table>
<tr>
<td width="50%"><img src="assets/readme/zh/mappage.png" alt="谱面页面与排行榜" /></td>
<td width="50%"><img src="assets/readme/zh/profile.png" alt="玩家资料" /></td>
</tr>
<tr>
<td align="center"><sub>谱面页面：难度、评分与排行榜</sub></td>
<td align="center"><sub>玩家资料：排名、统计与最佳成绩</sub></td>
</tr>
<tr>
<td width="50%"><img src="assets/readme/zh/ranking.png" alt="全球排行榜" /></td>
<td width="50%"><img src="assets/readme/zh/light.png" alt="浅色配色" /></td>
</tr>
<tr>
<td align="center"><sub>排行榜：Performance / Score 筛选</sub></td>
<td align="center"><sub>浅色主题：配色自动适配谱面背景</sub></td>
</tr>
</table>

### Discord Rich Presence
- 显示当前活动：谱面（`Artist - Title [Difficulty]`、`97.42% · 523x · 214pp`）、已进行时间，以及选歌/结算状态与封面。
- **大/小活动图片使用 Aura 标志 / 当前状态。**
- **屏蔽 osu! Rich Presence：**Aura 在 osu! 配置中写入 `DiscordRichPresence = 0`（带备份，退出时恢复），只显示 Aura 的状态；关闭选项时恢复。
- 默认 Application ID 为 `1584567020026859583`，可在设置中修改。

### 布局编辑器与配置
- **Ctrl+Alt+O**（或托盘 → Edit layout）：拖动小部件、拖拽缩放、网格吸附。移动时按住 **Alt** 显示参考线；**Shift** 仅吸附水平线；**Alt+Shift** 仅吸附垂直线。
- **配置**保存不同用途下的小部件位置/尺寸/可见性（游戏、直播、回放）。
- 布局与配置保存在 `%APPDATA%\dev.vibecoddd.aura\layout.json`（WebView localStorage 中另有镜像），更新不会重置小部件位置。

### 自动更新
Aura 启动时检查 GitHub Releases（也可在启动器 → 设置 → 检查更新中手动检查）。有新版本时下载便携 `.exe`、校验 SHA-256、替换并重启。也可手动下载 `osu-aura-overlay.exe`（附 SHA-256）便携运行。

---

## 安装

1. 从 [Releases](../../releases/latest) 下载 **`osu-aura-setup.exe`** 并运行（按当前用户安装，无需管理员权限）。
2. 启动 osu! 再启动 Aura。覆盖层会自动寻找 osu!（`osu!.exe`，通过注册表、`OSU_DIR` 或标准路径，兜底 `H:\osu!`）。
3. 如需 osu! API 功能（搜索/资料/排行榜/聊天/谱面下载），在搜索面板提示时输入你的 OAuth 应用密钥：
   - 在 [osu.ppy.sh → Account → OAuth Applications](https://osu.ppy.sh/home/account/edit) 创建 OAuth 应用，Redirect URI 填 `http://127.0.0.1:17372/callback`；
   - 将 **Client ID** 和 **Client Secret** 填入 Aura，授权通过本地服务器完成，令牌保存在 `%APPDATA%\dev.vibecoddd.aura\oauth.json`（仅本地）。
4. 打开**启动器 → 设置**（`Ctrl+Alt+O`）选择布局、语言（俄语 / 英语）、Discord RP 和 osu! 玩家资料。

**要求：**Windows 10/11 x64，已安装 osu! stable。

---

## 操作

| 操作 | 方法 |
| --- | --- |
| 打开布局编辑器 | `Ctrl+Alt+O` 或 托盘 → Edit layout |
| 关闭编辑器 / 搜索 | `Esc` |
| 拖动时吸附 | 按住 `Alt` |
| 仅吸附水平线 | 按住 `Shift` |
| 仅吸附垂直线 | 按住 `Alt+Shift` |
| 打开搜索 | 点击灵动岛或搜索按钮 |
| 分析器时间轴 | 拖动/点击轨道，`←/→` 逐音符，`Space` 播放/暂停，`Home/End` |
| 加载任意回放 | 分析器 → “Load replay” → 选择 `.osr` |

---

## 从源码构建

需要 Node.js 20+、Rust（stable，MSVC 工具链）和 Windows Build Tools。

```bat
npm install
npm run tauri build
```

便携 exe：`src-tauri\target\release\osu-aura-overlay.exe`；安装包：`src-tauri\target\release\bundle\nsis\`。

项目结构：
- `src-tauri/src/osu/` — osu!.exe 内存读取（AOB 签名、`Ruleset`、`Beatmap`、gameplay、results）；
- `src-tauri/src/pp_engine.rs` — `rosu-pp`：星数、live/FC PP、Map PP；
- `src-tauri/src/theme.rs` — 配色，背景与音频提取；
- `src-tauri/src/osu_api.rs` — OAuth 2.0、osu! API v2（搜索、资料、排行榜、`.osz` 下载）以及基于 `osu_session` 的岛内聊天；
- `src-tauri/src/analyzer/` — 分析器核心：谱面解析/stable 判定窗口、legacy 回放解码、live 会话、统计、历史、数位板检测、特征数据；
- `src-tauri/src/discord.rs` — Discord Rich Presence（IPC）；
- `src-tauri/src/updater.rs` — GitHub Releases 自动更新；
- `src-tauri/src/input.rs`、`hub.rs`、`lib.rs` — 覆盖层状态循环、内存读取、窗口和托盘；
- `src/` — React + TypeScript + Vite 前端（灵动岛、小部件、编辑器、配置、搜索、聊天、RU/EN 界面、分析器/时间轴/特征）。

---

<p align="center">
  <a href="README.md">English</a> ·
  <a href="README.ru.md">Русский</a> ·
  <a href="README.ja.md">日本語</a> ·
  <a href="README.ko.md">한국어</a> ·
  <a href="README.es.md">Español</a>
</p>

<p align="center"><sub>与 osu! / ppy 无关。为 osu!standard 打造 · <a href="../../releases/latest">Releases</a> · <a href="../../issues">Issues</a></sub></p>
