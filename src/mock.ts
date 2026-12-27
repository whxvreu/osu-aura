import {
  DEFAULT_PALETTE,
  type ChatChannel,
  type ChatMessage,
  type Diag,
  type Gameplay,
  type Hits,
  type IslandHoldEvent,
  type MapInfo,
  type MapMedia,
  type OsuBeatmap,
  type OsuBeatmapScores,
  type OsuBeatmapset,
  type OsuBeatmapsetDetail,
  type OsuRankingResult,
  type OsuSearchResult,
  type OsuUser,
  type OsuUserProfileData,
  type OsuUserSearchResult,
  type Palette,
  type Snapshot,
  type AnalyzerNote,
  type AnalyzerSummary,
  type TabletAdvice,
} from "./types";

// Browser-only demo backend so the UI can be previewed without Tauri.

export function chatChannels(): ChatChannel[] {
  return [
    { channelId: 1024, name: "vibecoddd", description: "", icon: null, type: "PM", lastMessageId: 9150005052, lastReadId: 9150005051, unread: true, canMessage: true },
    { channelId: 5, name: "#osu", description: "The official osu! channel (english only).", icon: null, type: "public", lastMessageId: 9150004980, lastReadId: 9150004980, unread: false, canMessage: true },
    { channelId: 1031, name: "Mrekk", description: "", icon: null, type: "PM", lastMessageId: 9150004711, lastReadId: 9150004711, unread: false, canMessage: true },
    { channelId: 1038, name: "peppy", description: "", icon: null, type: "PM", lastMessageId: 9150004402, lastReadId: 9150004402, unread: false, canMessage: true },
  ];
}

export function chatMessages(channelId: number): ChatMessage[] {
  const base: ChatMessage[] = [
    { id: 9150005001, senderId: 2, senderName: "peppy", avatarUrl: null, colour: "#3366FF", content: "welcome to osu! chat! :D", timestamp: "2026-12-21T15:10:04Z", action: false },
    { id: 9150005002, senderId: 15511196, senderName: "AXAXAXAXA", avatarUrl: null, colour: "#FF66AA", content: "привет! а чат прямо в оверлее открывается?", timestamp: "2026-12-21T15:10:31Z", action: false },
    { id: 9150005003, senderId: 2, senderName: "peppy", avatarUrl: null, colour: "#3366FF", content: "да, всё с сайта osu! — сообщения, личка и каналы", timestamp: "2026-12-21T15:11:12Z", action: false },
    { id: 9150005004, senderId: 90210, senderName: "mrekk", avatarUrl: null, colour: "#FFD966", content: "gg, 1.2k pp on the new map O_O", timestamp: "2026-12-21T15:14:48Z", action: false },
    { id: 9150005005, senderId: 15511196, senderName: "AXAXAXAXA", avatarUrl: null, colour: "#FF66AA", content: "это оно!", timestamp: "2026-12-21T15:15:02Z", action: false },
  ];
  if (channelId === 5) {
    return [
      { id: 9150004971, senderId: 441, senderName: "BanchoBot", avatarUrl: null, colour: "#FFCC22", content: "Welcome to #osu! Be nice to each other.", timestamp: "2026-12-21T14:58:02Z", action: false },
      { id: 9150004972, senderId: 88213, senderName: "Cookiezi", avatarUrl: null, colour: "#FF8AD8", content: "anyone up for multiplayer?", timestamp: "2026-12-21T15:02:41Z", action: false },
      { id: 9150004973, senderId: 15511196, senderName: "AXAXAXAXA", avatarUrl: null, colour: "#FF66AA", content: "i'm in, invite me", timestamp: "2026-12-21T15:03:10Z", action: false },
    ];
  }
  if (channelId === 1024) {
    return [
      { id: 9150005041, senderId: 15511196, senderName: "AXAXAXAXA", avatarUrl: null, colour: "#FF66AA", content: "скинь карту, которую играл вчера", timestamp: "2026-12-21T16:40:12Z", action: false },
      { id: 9150005042, senderId: 102, senderName: "vibecoddd", avatarUrl: null, colour: "#8E6BFF", content: "Midnight Circuit — Kurokotei, Insane, 5.87★ https://osu.ppy.sh/beatmapsets/2620668#osu/5544332", timestamp: "2026-12-21T16:41:03Z", action: false },
      { id: 9150005043, senderId: 102, senderName: "vibecoddd", avatarUrl: null, colour: "#8E6BFF", content: "щас в оверлее скачаю и гляну", timestamp: "2026-12-21T16:41:20Z", action: false },
    ];
  }
  return base.map((m) => ({ ...m, id: m.id + (channelId % 100) * 10 }));
}

const palette: Palette = {
  accent: "#FF6B8B",
  accent2: "#8E6BFF",
  tint: "#170F2B",
  ink: "#F8F4FF",
  isDark: true,
  bgAvg: "#2C1B52",
};

function mockPalette(): Palette {
  const light =
    typeof window !== "undefined" && new URLSearchParams(window.location.search).has("light");
  return light
    ? {
        accent: "#c2410c",
        accent2: "#7c3aed",
        tint: "#f2ebdf",
        ink: "#2b2520",
        isDark: false,
        bgAvg: "#dcd2c0",
      }
    : palette;
}

const map: MapInfo = {
  key: "demo|synthwave.osu",
  folder: "demo",
  osuFile: "synthwave.osu",
  artist: "Kurokotei",
  title: "Midnight Circuit (Night Drive Mix)",
  creator: "vibecoddd",
  version: "Insane",
  ar: 9.4,
  cs: 4,
  od: 9,
  hp: 5.5,
  stars: 5.87,
  previewPp: 312.4,
  maxCombo: 1042,
  lengthMs: 154000,
  firstObjMs: 1100,
  bpm: 174,
  mods: 24,
  modsStr: "HDHR",
  beatmapId: 0,
  setId: 0,
  bgName: "bg.jpg",
  hasBg: true,
};

function makeBackground(): string {
  if (typeof document === "undefined") return "";
  const c = document.createElement("canvas");
  c.width = 960;
  c.height = 600;
  const g = c.getContext("2d")!;
  const sky = g.createLinearGradient(0, 0, 0, 600);
  sky.addColorStop(0, "#100a2c");
  sky.addColorStop(0.45, "#3b1a6e");
  sky.addColorStop(0.72, "#c33d7d");
  sky.addColorStop(1, "#ff9a62");
  g.fillStyle = sky;
  g.fillRect(0, 0, 960, 600);
  // stars
  for (let i = 0; i < 140; i++) {
    const x = Math.random() * 960;
    const y = Math.random() * 300;
    g.fillStyle = `rgba(255,255,255,${0.15 + Math.random() * 0.6})`;
    g.fillRect(x, y, 1.5, 1.5);
  }
  // sun
  const sun = g.createLinearGradient(0, 250, 0, 440);
  sun.addColorStop(0, "#ffe27a");
  sun.addColorStop(0.5, "#ff8e6e");
  sun.addColorStop(1, "#ff4f9a");
  g.fillStyle = sun;
  g.beginPath();
  g.arc(480, 350, 125, 0, Math.PI * 2);
  g.fill();
  // sun stripes
  g.globalCompositeOperation = "destination-out";
  for (let i = 0; i < 5; i++) {
    g.fillRect(330, 360 + i * 18, 300, 5 + i * 1.5);
  }
  g.globalCompositeOperation = "source-over";
  // hills
  g.fillStyle = "#1a0d3a";
  g.beginPath();
  g.moveTo(0, 440);
  g.lineTo(140, 360);
  g.lineTo(300, 450);
  g.lineTo(460, 390);
  g.lineTo(660, 460);
  g.lineTo(830, 370);
  g.lineTo(960, 430);
  g.lineTo(960, 600);
  g.lineTo(0, 600);
  g.closePath();
  g.fill();
  // grid
  g.strokeStyle = "rgba(142,107,255,0.55)";
  g.lineWidth = 1.2;
  for (let i = 0; i < 12; i++) {
    g.beginPath();
    g.moveTo(480 + (i - 6) * 26, 500);
    g.lineTo(480 + (i - 6) * 150, 600);
    g.stroke();
  }
  for (let i = 0; i < 5; i++) {
    const y = 505 + i * i * 4.5 + i * 8;
    g.beginPath();
    g.moveTo(0, y);
    g.lineTo(960, y);
    g.stroke();
  }
  return c.toDataURL("image/jpeg", 0.86);
}

function makeAvatar(letter: string): string {
  if (typeof document === "undefined") return "";
  const c = document.createElement("canvas");
  c.width = 128;
  c.height = 128;
  const g = c.getContext("2d")!;
  const grad = g.createLinearGradient(0, 0, 128, 128);
  grad.addColorStop(0, "#FF6B8B");
  grad.addColorStop(0.55, "#A066FF");
  grad.addColorStop(1, "#4F7DFF");
  g.fillStyle = grad;
  g.fillRect(0, 0, 128, 128);
  g.fillStyle = "rgba(255,255,255,0.16)";
  g.beginPath();
  g.arc(96, 26, 56, 0, Math.PI * 2);
  g.fill();
  g.fillStyle = "#FFFFFF";
  g.font = "800 64px Inter, Segoe UI, sans-serif";
  g.textAlign = "center";
  g.textBaseline = "middle";
  g.fillText(letter.toUpperCase(), 64, 70);
  return c.toDataURL("image/png");
}

let bgData: string | null = null;
let avatarData: string | null = null;

function ensureArt() {
  if (typeof document === "undefined") return;
  if (!bgData) bgData = makeBackground();
  if (!avatarData) avatarData = makeAvatar("V");
}

let snapshotValue: Snapshot | null = null;
const stateListeners = new Set<(s: Snapshot) => void>();
const editListeners = new Set<(v: boolean) => void>();
const hoverListeners = new Set<(v: boolean) => void>();
const holdListeners = new Set<(e: IslandHoldEvent) => void>();

let hover = false;
let down = false;
let holding = false;
let holdStart = 0;
let editMode = false;
let demoEnabled = true;
let holdMs = 700;

const started = Date.now() - 46_000;
const errorLog: number[] = [];

function hash(n: number): number {
  let x = (n ^ 0x9e3779b9) >>> 0;
  x = Math.imul(x ^ (x >>> 16), 0x7feb352d) >>> 0;
  x = Math.imul(x ^ (x >>> 15), 0x846ca68b) >>> 0;
  return ((x ^ (x >>> 16)) >>> 0) / 4294967296;
}

function mockAnalyzer(errorLog: number[], now: number): AnalyzerSummary {
  const t = Math.max(0, now - started);
  const recent: AnalyzerNote[] = errorLog.slice(-12).map((e, i) => {
    const r = hash(i * 31 + 5);
    const aimR = 0.18 + r * 0.42;
    const miss = r > 0.955;
    return {
      index: Math.max(0, errorLog.length - 12 + i),
      timeMs: Math.round(t - (12 - i) * 380),
      kind: i % 3 === 0 ? "slider" : "circle",
      x: 80 + ((i * 97) % 340),
      y: 70 + ((i * 61) % 240),
      timingMs: miss ? null : Math.round(e * 10) / 10,
      aimPx: miss ? null : Math.round(aimR * 28 * 10) / 10,
      aimR: miss ? null : Math.round(aimR * 1000) / 1000,
      aimDx: miss ? null : Math.round(Math.cos(i * 0.73) * aimR * 26 * 10) / 10,
      aimDy: miss ? null : Math.round(Math.sin(i * 0.73) * aimR * 26 * 10) / 10,
      jumpDist: 40 + ((i * 53) % 180),
      jumpTime: 140 + ((i * 37) % 240),
      peakSpeed: miss ? null : 1400 + ((i * 131) % 900),
      verdict: miss ? "miss" : Math.abs(e) <= 20 ? "300" : Math.abs(e) <= 60 ? "100" : "50",
      reason: miss ? "not_reached" : aimR > 0.85 ? "edge" : e > 8 ? "late" : e < -8 ? "early" : "",
    };
  });
  const hits = recent.filter((n) => n.verdict !== "miss");
  const times = hits.map((n) => n.timingMs ?? 0);
  const mean = times.length ? times.reduce((a, b) => a + b, 0) / times.length : 0;
  const variance = times.length
    ? times.reduce((a, b) => a + (b - mean) * (b - mean), 0) / times.length
    : 0;
  const aims = hits.map((n) => n.aimR ?? 0);
  const aimMean = aims.length ? aims.reduce((a, b) => a + b, 0) / aims.length : 0;
  const advice: TabletAdvice = {
    haveArea: true,
    areaW: 85,
    areaH: 53,
    source: "manual",
    code: "shrink",
    recW: 78.2,
    recH: 48.8,
    deltaPct: -8,
    speedPressure: 0.42,
    precisionPressure: 0.24,
    notes: Math.max(48, errorLog.length),
    notesNeeded: 40,
    sessions: 1,
    lateShare: 0.18,
    edgeShare: 0.12,
  };
  return {
    source: "demo",
    active: true,
    mapName: `${map.artist} - ${map.title} [${map.version}]`,
    player: "vibecoddd",
    mods: "NM",
    score: Math.floor((t / 1000) * 1000),
    accuracy: 97.5,
    replayFile: "",
    win300: 32,
    win100: 76,
    win50: 120,
    notes: Math.max(48, errorLog.length),
    hits: Math.max(44, hits.length),
    misses: 2,
    timingMean: Math.round(mean * 100) / 100,
    timingSigma: Math.round(Math.sqrt(variance) * 1000) / 1000,
    ur: Math.round(Math.sqrt(variance) * 1000) / 100,
    aimMeanR: Math.round(aimMean * 1000) / 1000,
    aimP90R: Math.round(Math.max(...aims, 0) * 1000) / 1000,
    lateShare: 0.18,
    earlyShare: 0.15,
    edgeShare: 0.12,
    speedPressure: advice.speedPressure,
    precisionPressure: advice.precisionPressure,
    last: recent[recent.length - 1] ?? null,
    recent,
    advice,
  };
}

function simulate(now: number): Snapshot {
  ensureArt();
  const t = Math.max(0, now - started);
  const mods = map.mods;
  const rate = 10.6;
  const estTotal = Math.floor((map.lengthMs / 1000) * rate * 0.86);
  const target = Math.min(estTotal, Math.floor((t / 1000) * rate * 0.86));
  while (errorLog.length < Math.min(target, 64)) {
    const idx = 46 * rate * 0.86 + errorLog.length;
    errorLog.push((hash(idx) - 0.5) * 34 + Math.sin(idx * 0.045) * 5);
  }
  if (errorLog.length > 64) errorLog.splice(0, errorLog.length - 64);
  const hits: Hits = { n300: 0, n100: 0, n50: 0, miss: 0, sliderBreaks: 0 };
  let combo = 0;
  let maxCombo = 0;
  for (let i = 0; i < target; i++) {
    const r = hash(i + 7);
    const miss = (i >= 120 && i < 122) || hash(i + 0xabc) < 0.006;
    if (miss) {
      hits.miss++;
      combo = 0;
      continue;
    }
    if (r < 0.095) hits.n100++;
    else if (r < 0.108) hits.n50++;
    else hits.n300++;
    combo++;
    if (combo > maxCombo) maxCombo = combo;
  }
  const total = hits.n300 + hits.n100 + hits.n50 + hits.miss;
  const accuracy =
    total > 0
      ? ((hits.n300 * 300 + hits.n100 * 100 + hits.n50 * 50) / (total * 300)) * 100
      : 100;
  let grade = "-";
  if (total > 0) {
    if (hits.n100 === 0 && hits.n50 === 0 && hits.miss === 0) grade = "SS";
    else if (accuracy >= 95 || (accuracy >= 93 && hits.miss === 0)) grade = "S";
    else if (accuracy >= 90) grade = "A";
    else if (accuracy >= 80) grade = "B";
    else if (accuracy >= 70) grade = "C";
    else grade = "D";
  }
  const progress = Math.min(1, t / map.lengthMs);
  const basePp = 118 + 190 * Math.pow(progress, 1.35) + (accuracy - 97) * 24;
  const fc = 312.6;
  const live = Math.max(0, basePp + Math.sin(t / 2400) * 0.35);
  const fcLive = basePp * 1.09 + 24;
  const recent = errorLog.slice(-10);
  const mean = recent.reduce((a, b) => a + b, 0) / Math.max(1, recent.length);
  const variance =
    recent.reduce((a, b) => a + (b - mean) * (b - mean), 0) / Math.max(1, recent.length);
  const ur = recent.length > 1 ? Math.sqrt(variance) * 10 : 0;
  const hp = Math.min(1, Math.max(0.08, 0.9 + 0.055 * Math.sin(now / 1300) - hits.miss * 0.006));
  const score = Math.floor((hits.n300 * 300 + hits.n100 * 100 + hits.n50 * 50) * (1 + combo / 25));
  const gameplay: Gameplay = {
    active: true,
    paused: false,
    score,
    accuracy,
    combo,
    maxCombo,
    hp,
    hits,
    timeMs: Math.floor(t),
    progress,
    hitErrors: errorLog.map((e) => Math.round(e * 10) / 10),
    ur,
    pp: { live, fc: fcLive || fc, delta: Math.cos(t / 900) * 0.6 },
    grade,
  };
  return {
    connected: true,
    demo: demoEnabled,
    gameState: "playing",
    tick: Math.floor(t / 33),
    map: { ...map, mods },
    player: { name: "vibecoddd", uid: 2 },
    gameplay,
    result: null,
    palette: mockPalette(),
    editMode,
    message: null,
    analyzer: mockAnalyzer(errorLog, now),
  };
}

function emitState() {
  const s = simulate(Date.now());
  snapshotValue = s;
  stateListeners.forEach((cb) => cb(s));
}

let timer: number | null = null;
function ensureTimer() {
  if (timer != null) return;
  timer = window.setInterval(emitState, 33);
  window.setInterval(tickHold, 16);
}

let prevDown = false;
function tickHold() {
  if (!hover || !down) {
    if (holding) {
      holding = false;
      holdListeners.forEach((cb) => cb({ phase: "cancel", progress: 0 }));
    }
    prevDown = false;
    return;
  }
  if (!holding && !prevDown) {
    holding = true;
    holdStart = performance.now();
    holdListeners.forEach((cb) => cb({ phase: "start", progress: 0 }));
  }
  prevDown = down;
  if (!holding) return;
  const p = (performance.now() - holdStart) / Math.max(100, holdMs);
  if (p >= 1) {
    holding = false;
    holdListeners.forEach((cb) => cb({ phase: "complete", progress: 1 }));
  } else {
    holdListeners.forEach((cb) => cb({ phase: "progress", progress: p }));
  }
}

export function onState(cb: (s: Snapshot) => void): () => void {
  ensureTimer();
  stateListeners.add(cb);
  emitState();
  return () => stateListeners.delete(cb);
}
export function onEdit(cb: (v: boolean) => void): () => void {
  editListeners.add(cb);
  return () => editListeners.delete(cb);
}
export function onHover(cb: (v: boolean) => void): () => void {
  ensureTimer();
  hoverListeners.add(cb);
  return () => hoverListeners.delete(cb);
}
export function onHold(cb: (e: IslandHoldEvent) => void): () => void {
  ensureTimer();
  holdListeners.add(cb);
  return () => holdListeners.delete(cb);
}
export function snapshot(): Snapshot {
  ensureArt();
  if (!snapshotValue) snapshotValue = simulate(Date.now());
  return snapshotValue;
}
export function media(): MapMedia {
  ensureArt();
  return { key: map.key, bgData, palette: mockPalette() };
}
export function getAvatar(_uid: number): string | null {
  ensureArt();
  return avatarData;
}
export function diag(): Diag {
  return {
    processFound: false,
    processName: null,
    pid: 0,
    base: "",
    size: 0,
    patterns: [],
    statusRaw: null,
    mode: null,
    notes: [
      "Browser preview: mock backend active",
      "Real memory reading runs in the Tauri desktop app",
    ],
    osuDir: "H:\\osu!",
    demo: true,
  };
}
export function setEdit(v: boolean) {
  editMode = v;
  editListeners.forEach((cb) => cb(v));
  emitState();
}
export function setDemo(v: boolean) {
  demoEnabled = v;
  emitState();
}
export function setUid(_uid: string | null) {}
export function setName(_name: string | null) {}
export function setHoldMs(ms: number) {
  holdMs = Math.max(100, Math.min(5000, Math.round(ms)));
}

// Dev-only hook for the browser preview / automated UI checks.
if (import.meta.env.DEV && typeof window !== "undefined") {
  (window as unknown as { __mock?: Record<string, unknown> }).__mock = {
    getSnapshot: snapshot,
    setEdit,
    setDemo,
    setHoldMs,
    pointerHover,
    pointerDown,
  };
}

const mockSets: OsuBeatmapset[] = [
  {
    id: 252002,
    artist: "Kurokotei",
    title: "Midnight Circuit (Night Drive Mix)",
    creator: "vibecoddd",
    status: "ranked",
    bpm: 174,
    favourite_count: 4210,
    play_count: 1184000,
    ranked_date: "2024-05-11T10:00:00+00:00",
    beatmaps: [
      { id: 1, version: "Hard", difficulty_rating: 3.42, mode: "osu", total_length: 154, ar: 7.5, cs: 4 },
      { id: 2, version: "Insane", difficulty_rating: 5.87, mode: "osu", total_length: 154, ar: 9.4, cs: 4 },
      { id: 3, version: "Another", difficulty_rating: 6.61, mode: "osu", total_length: 154, ar: 10, cs: 4 },
    ],
  },
  {
    id: 1083470,
    artist: "Camellia",
    title: "Ghost",
    creator: "Asphyxia",
    status: "ranked",
    bpm: 212,
    favourite_count: 18320,
    play_count: 4200000,
    ranked_date: "2021-08-19T08:00:00+00:00",
    beatmaps: [
      { id: 4, version: "Reality", difficulty_rating: 6.14, mode: "osu", total_length: 212, ar: 9.7, cs: 4 },
      { id: 5, version: "Extra", difficulty_rating: 7.02, mode: "osu", total_length: 212, ar: 10, cs: 4 },
    ],
  },
  {
    id: 774965,
    artist: "xi",
    title: "FREEDOM DiVE",
    creator: "Nakagawa-Kanon",
    status: "ranked",
    bpm: 222.22,
    favourite_count: 29400,
    play_count: 9600000,
    ranked_date: "2012-04-05T06:00:00+00:00",
    beatmaps: [
      { id: 6, version: "FOUR DIMENSIONS", difficulty_rating: 7.42, mode: "osu", total_length: 130, ar: 10, cs: 4 },
      { id: 7, version: "Hyper", difficulty_rating: 5.11, mode: "osu", total_length: 130, ar: 9, cs: 4 },
    ],
  },
];

export function search(query: string, status: string): OsuSearchResult {
  const q = query.trim().toLowerCase();
  let sets = mockSets.filter(
    (s) =>
      (!q ||
        s.title.toLowerCase().includes(q) ||
        s.artist.toLowerCase().includes(q) ||
        s.creator.toLowerCase().includes(q)) &&
      (!status || status === "ranked" ? true : s.status === status),
  );
  if (!sets.length) return { beatmapsets: [] };
  return { beatmapsets: sets };
}

const mockUsers: OsuUser[] = [
  {
    id: 2,
    username: "peppy",
    avatarUrl: null,
    countryCode: "AU",
    isActive: true,
    isSupporter: true,
    joinDate: "2007-08-25T00:00:00+00:00",
    pp: 5312.4,
    globalRank: 12841,
    countryRank: 312,
    accuracy: 96.42,
    playCount: 43210,
    level: 87,
    levelProgress: 42,
    playTime: 3456789,
    totalHits: 1234567,
    maximumCombo: 2145,
    rankedScore: 12345678901,
    totalScore: 23456789012,
    replaysWatched: 1200,
    gradeCounts: { ss: 120, s: 340, a: 410 },
  },
  {
    id: 4787150,
    username: "vibecoddd",
    avatarUrl: null,
    countryCode: "RU",
    isActive: true,
    isSupporter: true,
    joinDate: "2019-03-14T00:00:00+00:00",
    pp: 3420.5,
    globalRank: 48210,
    countryRank: 1290,
    accuracy: 94.18,
    playCount: 15876,
    level: 72,
    levelProgress: 18,
    playTime: 1234567,
    totalHits: 654321,
    maximumCombo: 1420,
    rankedScore: 5234567890,
    totalScore: 9234567890,
    replaysWatched: 320,
    gradeCounts: { ss: 34, s: 96, a: 187 },
  },
  {
    id: 124493,
    username: "Cookiezi",
    avatarUrl: null,
    countryCode: "KR",
    isActive: true,
    isSupporter: true,
    joinDate: "2009-11-02T00:00:00+00:00",
    pp: 12420.7,
    globalRank: 2,
    countryRank: 1,
    accuracy: 98.12,
    playCount: 98210,
    level: 100,
    levelProgress: 71,
    playTime: 9876543,
    totalHits: 3876543,
    maximumCombo: 4210,
    rankedScore: 32345678901,
    totalScore: 52345678901,
    replaysWatched: 9800,
    gradeCounts: { ss: 1200, s: 2100, a: 900 },
  },
];

export function userSearch(query: string): OsuUserSearchResult {
  const q = query.trim().toLowerCase();
  if (!q) return { users: [] };
  const users = mockUsers.filter(
    (u) => u.username.toLowerCase().includes(q) || String(u.id) === q,
  );
  return { users };
}

export function userProfile(user: string): OsuUserProfileData {
  const q = user.trim().toLowerCase();
  const found =
    mockUsers.find((u) => u.username.toLowerCase() === q || String(u.id) === q) ??
    mockUsers.find((u) => u.username.toLowerCase().includes(q)) ??
    { ...mockUsers[0], username: user.trim() || mockUsers[0].username };
  const topScores = mockSets.slice(0, 3).map((s, i) => {
    const b = (s.beatmaps ?? []).find((x) => x.mode === "osu") ?? s.beatmaps?.[0];
    return {
      rank: ["S", "A", "S"][i % 3],
      pp: [412.6, 287.1, 214.8][i % 3],
      accuracy: 0.9782 - i * 0.009,
      score: 12345678 - i * 2345678,
      combo: 1200 - i * 210,
      mods: ["HDHR", "DT", ""][i % 3],
      createdAt: s.ranked_date ?? null,
      weightPct: [100, 95, 90][i % 3],
      beatmapsetId: s.id,
      artist: s.artist,
      title: s.title,
      cover: null,
      version: b?.version ?? "Insane",
      difficultyRating: b?.difficulty_rating ?? 5.5,
      beatmapId: b?.id ?? 0,
    };
  });
  return { profile: found, topScores };
}

export function rankings(rankingType: string, country: string, page: number): OsuRankingResult {
  const countries = country ? [country] : ["KR", "RU", "US", "AU", "PL", "UA", "DE", "JP"];
  const base = mockUsers.slice();
  const users: OsuUser[] = [];
  const offset = (page - 1) * 8;
  for (let i = 0; i < 8; i++) {
    const src = base[(i + offset) % base.length];
    const mul = rankingType === "score" ? 1000 : 1;
    users.push({
      ...src,
      id: src.id + (i + offset) * 1000,
      username: i < base.length && page === 1 ? src.username : `${src.username}_${i + offset + 1}`,
      avatarUrl: null,
      countryCode: country || countries[i % countries.length],
      pp: rankingType === "score" ? null : Math.max(100, (src.pp ?? 1000) - (i + offset) * 37.5),
      globalRank: i + offset + 1,
      countryRank: country ? i + offset + 1 : Math.floor((i + offset) / 3) + 1,
      rankedScore:
        rankingType === "score"
          ? Math.max(1, 900000000000 - (i + offset) * 12345678901) * mul
          : src.rankedScore ?? null,
    });
  }
  return { users, nextPage: page < 3 ? page + 1 : null, page };
}

export function beatmapset(setId: number): OsuBeatmapsetDetail {
  ensureArt();
  const set: OsuBeatmapset = mockSets.find((s) => s.id === setId) ?? mockSets[0];
  const diffs = (set.beatmaps ?? []).map((b: OsuBeatmap, i: number) => ({
    id: b.id,
    version: b.version,
    difficultyRating: b.difficulty_rating,
    mode: b.mode,
    ar: b.ar ?? 9,
    cs: b.cs ?? 4,
    hp: 5 + i,
    od: 8 + i * 0.5,
    totalLength: b.total_length ?? 154,
    hitLength: (b.total_length ?? 154) - 5,
    bpm: set.bpm ?? 174,
    maxCombo: 400 + i * 213,
    playcount: 120000 + i * 54000,
    circles: 240 + i * 30,
    sliders: 170 + i * 15,
    spinners: 1 + i,
  }));
  return {
    id: set.id,
    artist: set.artist,
    title: set.title,
    creator: set.creator,
    status: set.status,
    bpm: set.bpm ?? 174,
    favouriteCount: set.favourite_count ?? 1000,
    playCount: set.play_count ?? 100000,
    rankedDate: set.ranked_date ?? null,
    tags: "demo mock rhythm electronic",
    description:
      "Демо-описание карты для превью страницы. Здесь мог бы быть текст от маппера, но в mock-режиме он статичный.",
    covers: { list: bgData ?? undefined, card: bgData ?? undefined },
    video: false,
    storyboard: true,
    beatmaps: diffs,
  };
}

export function beatmapScores(beatmapId: number, _leaderboardType: string): OsuBeatmapScores {
  const ranks = ["XH", "SH", "S", "A", "A", "B", "A", "S", "B", "C"];
  const mods = ["HDHRNC", "HDDT", "DT", "", "HDHR", "HR", "HD", "DT", "", "HT"];
  const scores = Array.from({ length: 10 }, (_, i) => {
    const u = mockUsers[(i + beatmapId) % mockUsers.length];
    return {
      position: i + 1,
      rank: ranks[i % ranks.length],
      pp: Math.max(50, 420.5 - i * 33.7),
      score: 12345678 - i * 812345,
      accuracy: 0.992 - i * 0.0075,
      combo: 1240 - i * 70,
      mods: mods[i % mods.length],
      createdAt: "2026-04-10T10:47:03Z",
      user: {
        id: u.id + i * 17,
        username: i === 0 ? u.username : `${u.username}${i}`,
        avatarUrl: null,
        countryCode: u.countryCode,
      },
    };
  });
  return { total: 120345, scores };
}

// Called from DynamicIsland pointer handlers in browser preview mode.
export function pointerHover(over: boolean) {
  if (hover === over) return;
  hover = over;
  hoverListeners.forEach((cb) => cb(over));
}
export function pointerDown(pressed: boolean) {
  down = pressed;
}
