export interface MapInfo {
  key: string;
  folder: string;
  osuFile: string;
  artist: string;
  title: string;
  creator: string;
  version: string;
  ar: number;
  cs: number;
  od: number;
  hp: number;
  stars: number;
  previewPp: number;
  maxCombo: number;
  lengthMs: number;
  firstObjMs: number;
  bpm: number;
  mods: number;
  modsStr: string;
  beatmapId: number;
  setId: number;
  bgName: string;
  hasBg: boolean;
}

export interface Hits {
  n300: number;
  n100: number;
  n50: number;
  miss: number;
  sliderBreaks: number;
}

export interface PpInfo {
  live: number;
  fc: number;
  delta: number;
}

export interface Gameplay {
  active: boolean;
  paused: boolean;
  score: number;
  accuracy: number;
  combo: number;
  maxCombo: number;
  hp: number;
  hits: Hits;
  timeMs: number;
  progress: number;
  hitErrors: number[];
  ur: number;
  pp: PpInfo | null;
  grade: string;
}

export interface Player {
  name: string;
  uid: number;
}

export interface Palette {
  accent: string;
  accent2: string;
  tint: string;
  ink: string;
  isDark: boolean;
  bgAvg: string;
}

export interface ResultInfo {
  score: number;
  accuracy: number;
  combo: number;
  hits: Hits;
  pp: number | null;
  grade: string;
  mods: number;
  modsStr: string;
}

export interface CursorPoint {
  t: number;
  x: number;
  y: number;
}

export interface ClickEvent {
  t: number;
  x: number;
  y: number;
  key: number;
  down: boolean;
}

export interface AnalyzerNote {
  index: number;
  timeMs: number;
  kind: string;
  x: number;
  y: number;
  radius?: number;
  timingMs: number | null;
  aimPx: number | null;
  aimR: number | null;
  aimDx: number | null;
  aimDy: number | null;
  aimUncertaintyPx?: number | null;
  jumpDist: number;
  jumpTime: number;
  peakSpeed: number | null;
  verdict: string;
  reason: string;
}

export interface TabletAreaPrefs {
  width: number;
  height: number;
  source?: string;
}

export interface TabletAdvice {
  haveArea: boolean;
  areaW: number;
  areaH: number;
  source: string;
  code: string;
  abstain?: boolean;
  abstainReason?: string;
  experimentalCode?: string;
  model?: string;
  recW: number;
  recH: number;
  deltaPct: number;
  speedPressure: number;
  precisionPressure: number;
  notes: number;
  notesNeeded: number;
  sessions?: number;
  lateShare: number;
  edgeShare: number;
}

export interface AnalyzerHistoryEntry {
  id: number;
  savedAt: number;
  summary: AnalyzerSummary;
}

export interface AnalyzerQuality {
  label: string;
  clockSource: string;
  notesSource: string;
  countsMatch: boolean | null;
  officialNotes: number | null;
  officialHits: number | null;
  officialMisses: number | null;
  estimatedNotes: number;
  estimatedHits: number;
  estimatedMisses: number;
  flags?: string[];
}

export interface AnalyzerSummary {
  metricVersion?: number;
  quality?: AnalyzerQuality;
  source: string;
  active: boolean;
  mapName: string;
  player: string;
  mods: string;
  score: number;
  accuracy: number;
  replayFile: string;
  win300: number;
  win100: number;
  win50: number;
  ar?: number;
  approachMs?: number;
  notes: number;
  hits: number;
  misses: number;
  timingMean: number;
  timingSigma: number;
  ur: number;
  timingN?: number;
  timingP90Abs?: number | null;
  urCiLow?: number | null;
  urCiHigh?: number | null;
  statsStatus?: string;
  aimMeanR: number;
  aimP90R: number;
  lateShare: number;
  earlyShare: number;
  edgeShare: number;
  speedPressure: number;
  precisionPressure: number;
  last: AnalyzerNote | null;
  recent: AnalyzerNote[];
  advice: TabletAdvice;
}

export interface AnalyzerReport {
  summary: AnalyzerSummary;
  notes: AnalyzerNote[];
  notesTotal?: number | null;
  notesArchived?: number | null;
  cursorTrack?: CursorPoint[] | null;
  clicks?: ClickEvent[] | null;
  clicksSource?: string;
}

export interface DetectProbe {
  name: string;
  ok: boolean;
  detail: string;
}

export interface DetectResult {
  found: TabletAreaPrefs | null;
  probes: DetectProbe[];
}

export const EMPTY_ADVICE: TabletAdvice = {
  haveArea: false,
  areaW: 0,
  areaH: 0,
  source: "",
  code: "no_area",
  abstain: true,
  abstainReason: "no_area",
  experimentalCode: "",
  model: "heuristic_v1_unvalidated",
  recW: 0,
  recH: 0,
  deltaPct: 0,
  speedPressure: 0,
  precisionPressure: 0,
  notes: 0,
  notesNeeded: 40,
  sessions: 0,
  lateShare: 0,
  edgeShare: 0,
};

export const EMPTY_ANALYZER: AnalyzerSummary = {
  metricVersion: 3,
  quality: {
    label: "",
    clockSource: "",
    notesSource: "",
    countsMatch: null,
    officialNotes: null,
    officialHits: null,
    officialMisses: null,
    estimatedNotes: 0,
    estimatedHits: 0,
    estimatedMisses: 0,
    flags: [],
  },
  source: "live",
  active: false,
  mapName: "",
  player: "",
  mods: "",
  score: 0,
  accuracy: 0,
  replayFile: "",
  win300: 32,
  win100: 76,
  win50: 120,
  ar: 0,
  approachMs: 0,
  notes: 0,
  hits: 0,
  misses: 0,
  timingMean: 0,
  timingSigma: 0,
  ur: 0,
  timingN: 0,
  timingP90Abs: null,
  urCiLow: null,
  urCiHigh: null,
  statsStatus: "no_data",
  aimMeanR: 0,
  aimP90R: 0,
  lateShare: 0,
  earlyShare: 0,
  edgeShare: 0,
  speedPressure: 0,
  precisionPressure: 0,
  last: null,
  recent: [],
  advice: EMPTY_ADVICE,
};

export interface Snapshot {
  connected: boolean;
  demo: boolean;
  gameState: string;
  tick: number;
  map: MapInfo | null;
  player: Player;
  gameplay: Gameplay;
  result: ResultInfo | null;
  palette: Palette;
  editMode: boolean;
  message: string | null;
  analyzer: AnalyzerSummary;
}

export interface MapMedia {
  key: string;
  bgData: string | null;
  palette: Palette;
}

export interface PatternStatus {
  name: string;
  pattern: string;
  ok: boolean;
  addr: string | null;
}

export interface Diag {
  processFound: boolean;
  processName: string | null;
  pid: number;
  base: string;
  size: number;
  patterns: PatternStatus[];
  statusRaw: number | null;
  mode: number | null;
  notes: string[];
  osuDir: string | null;
  demo: boolean;
}

export interface IslandHoldEvent {
  phase: "start" | "progress" | "complete" | "cancel";
  progress: number;
}

export interface DiscordPrefs {
  enabled: boolean;
  suppressOsuRp: boolean;
  appId: string | null;
}

export interface UpdateStatus {
  phase: "idle" | "checking" | "uptodate" | "downloading" | "installing" | "error" | string;
  current: string;
  version?: string | null;
  error?: string | null;
  percent?: number | null;
}

export interface OAuthStatus {
  hasCredentials: boolean;
  loggedIn: boolean;
  username: string | null;
  userId: number | null;
  authorizing: boolean;
  clientId: string;
  hasSecret: boolean;
}

export interface DownloadUpdate {
  setId: number;
  phase: "downloading" | "importing" | "done" | "error";
  received: number;
  total: number;
  error: string | null;
}

export interface OsuBeatmap {
  id: number;
  version: string;
  difficulty_rating: number;
  mode: string;
  ar?: number;
  cs?: number;
  drain?: number;
  total_length?: number;
  hit_length?: number;
}

export interface OsuBeatmapset {
  id: number;
  artist: string;
  title: string;
  creator: string;
  status: string;
  covers?: { list?: string; card?: string; cover?: string; slimcover?: string };
  bpm?: number;
  favourite_count?: number;
  play_count?: number;
  ranked_date?: string | null;
  beatmaps?: OsuBeatmap[];
}

export interface OsuSearchResult {
  beatmapsets: OsuBeatmapset[];
  cursor_string?: string | null;
}

export interface OsuGradeCounts {
  ss?: number;
  ssh?: number;
  s?: number;
  sh?: number;
  a?: number;
}

export interface OsuUser {
  id: number;
  username: string;
  avatarUrl: string | null;
  countryCode: string | null;
  isActive: boolean;
  isSupporter: boolean;
  joinDate?: string | null;
  pp: number | null;
  globalRank: number | null;
  countryRank: number | null;
  accuracy: number | null;
  playCount: number | null;
  level: number | null;
  levelProgress?: number | null;
  playTime?: number | null;
  totalHits?: number | null;
  maximumCombo?: number | null;
  rankedScore?: number | null;
  totalScore?: number | null;
  replaysWatched?: number | null;
  gradeCounts?: OsuGradeCounts | null;
}

export interface OsuUserSearchResult {
  users: OsuUser[];
}

export interface OsuUserScore {
  rank: string | null;
  pp: number | null;
  accuracy: number | null;
  score: number | null;
  combo: number | null;
  mods: string;
  createdAt: string | null;
  weightPct: number | null;
  beatmapsetId: number | null;
  artist: string | null;
  title: string | null;
  cover: string | null;
  version: string | null;
  difficultyRating: number | null;
  beatmapId: number | null;
}

export interface OsuUserProfileData {
  profile: OsuUser;
  topScores: OsuUserScore[];
  scoresError?: string | null;
}

export interface OsuRankingResult {
  users: OsuUser[];
  nextPage: number | null;
  page: number;
}

export interface OsuBeatmapDiff {
  id: number;
  version: string;
  difficultyRating: number;
  mode: string;
  ar?: number | null;
  cs?: number | null;
  hp?: number | null;
  od?: number | null;
  totalLength?: number | null;
  hitLength?: number | null;
  bpm?: number | null;
  maxCombo?: number | null;
  playcount?: number | null;
  circles?: number | null;
  sliders?: number | null;
  spinners?: number | null;
}

export interface OsuBeatmapsetDetail {
  id: number;
  artist: string;
  title: string;
  creator: string;
  status: string;
  bpm?: number | null;
  favouriteCount?: number | null;
  playCount?: number | null;
  rankedDate?: string | null;
  tags?: string | null;
  description?: string | null;
  covers?: { list?: string; card?: string; cover?: string; slimcover?: string; card_2x?: string };
  video?: boolean;
  storyboard?: boolean;
  beatmaps: OsuBeatmapDiff[];
}

export interface OsuBeatmapScoreUser {
  id: number | null;
  username: string | null;
  avatarUrl: string | null;
  countryCode: string | null;
}

export interface OsuBeatmapScore {
  position: number;
  rank: string | null;
  pp: number | null;
  score: number | null;
  accuracy: number | null;
  combo: number | null;
  mods: string;
  createdAt: string | null;
  user: OsuBeatmapScoreUser;
}

export interface OsuBeatmapScores {
  total: number | null;
  scores: OsuBeatmapScore[];
}

export interface ChatChannel {
  channelId: number;
  name: string;
  description: string;
  icon: string | null;
  type: string;
  lastMessageId: number;
  lastReadId: number;
  unread: boolean;
  canMessage: boolean;
  users?: number[];
}

export interface ChatMessage {
  id: number;
  senderId: number;
  senderName: string;
  avatarUrl: string | null;
  colour: string | null;
  content: string;
  timestamp: string;
  action: boolean;
}

export const DEFAULT_PALETTE: Palette = {
  accent: "#0A84FF",
  accent2: "#5E5CE6",
  tint: "#1C1C1E",
  ink: "#F5F5F7",
  isDark: true,
  bgAvg: "#141418",
};

export const EMPTY_SNAPSHOT: Snapshot = {
  connected: false,
  demo: false,
  gameState: "offline",
  tick: 0,
  map: null,
  player: { name: "player", uid: 0 },
  gameplay: {
    active: false,
    paused: false,
    score: 0,
    accuracy: 100,
    combo: 0,
    maxCombo: 0,
    hp: 1,
    hits: { n300: 0, n100: 0, n50: 0, miss: 0, sliderBreaks: 0 },
    timeMs: 0,
    progress: 0,
    hitErrors: [],
    ur: 0,
    pp: null,
    grade: "-",
  },
  result: null,
  palette: DEFAULT_PALETTE,
  editMode: false,
  message: null,
  analyzer: EMPTY_ANALYZER,
};
