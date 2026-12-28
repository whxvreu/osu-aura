import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import type {
  ChatChannel,
  ChatMessage,
  Diag,
  DiscordPrefs,
  DownloadUpdate,
  IslandHoldEvent,
  MapMedia,
  OAuthStatus,
  OsuBeatmapScores,
  OsuBeatmapsetDetail,
  OsuRankingResult,
  OsuSearchResult,
  OsuUserProfileData,
  OsuUserSearchResult,
  Snapshot,
  UpdateStatus,
  AnalyzerHistoryEntry,
  AnalyzerReport,
  AnalyzerSummary,
  DetectResult,
} from "./types";
import * as mock from "./mock";

export const IS_TAURI =
  typeof window !== "undefined" && "__TAURI_INTERNALS__" in window;

type Unsub = () => void;

async function listenTauri<T>(event: string, cb: (payload: T) => void): Promise<Unsub> {
  const unlisten = await listen<T>(event, (e) => cb(e.payload));
  return unlisten;
}

export async function getSnapshot(): Promise<Snapshot> {
  return IS_TAURI ? invoke<Snapshot>("get_snapshot") : mock.snapshot();
}

export async function getDiag(): Promise<Diag> {
  return IS_TAURI ? invoke<Diag>("get_diag") : mock.diag();
}

export async function getAudio(key: string): Promise<string | null> {
  if (!IS_TAURI) return null;
  try {
    return await invoke<string | null>("get_audio", { key });
  } catch {
    return null;
  }
}

export async function getAvatar(uid: number): Promise<string | null> {
  if (!IS_TAURI) return mock.getAvatar(uid);
  try {
    return await invoke<string | null>("get_avatar", { uid });
  } catch {
    return null;
  }
}

export async function onAvatar(cb: () => void): Promise<Unsub> {
  if (!IS_TAURI) return () => {};
  return listenTauri<unknown>("avatar", () => cb());
}

export async function getMedia(key: string): Promise<MapMedia | null> {
  if (!IS_TAURI) {
    const m = mock.media();
    return m.key === key ? m : null;
  }
  return invoke<MapMedia | null>("get_media", { key });
}

export async function setEditMode(enabled: boolean): Promise<void> {
  if (!IS_TAURI) {
    mock.setEdit(enabled);
    return;
  }
  await invoke("set_edit_mode", { enabled });
}

export async function setDemo(enabled: boolean): Promise<void> {
  if (!IS_TAURI) {
    mock.setDemo(enabled);
    return;
  }
  await invoke("set_demo", { enabled });
}

export async function setHoldMs(ms: number): Promise<void> {
  if (!IS_TAURI) {
    mock.setHoldMs(ms);
    return;
  }
  try {
    await invoke("set_hold_ms", { ms: Math.round(ms) });
  } catch {
    // ignored
  }
}

export async function getDiscordPrefs(): Promise<DiscordPrefs> {
  if (!IS_TAURI) {
    return { enabled: true, suppressOsuRp: true, appId: "1584567020026859583" };
  }
  return invoke<DiscordPrefs>("get_discord_prefs");
}

export async function setDiscordPrefs(prefs: DiscordPrefs): Promise<DiscordPrefs> {
  if (!IS_TAURI) return prefs;
  return invoke<DiscordPrefs>("set_discord_prefs", { prefs });
}

export async function appVersion(): Promise<string> {
  if (!IS_TAURI) return "1.0.0";
  return invoke<string>("app_version");
}

export async function updateStatus(): Promise<UpdateStatus> {
  if (!IS_TAURI) return { phase: "idle", current: "1.0.0" };
  return invoke<UpdateStatus>("update_status");
}

export async function checkUpdate(): Promise<void> {
  if (!IS_TAURI) return;
  await invoke("check_update");
}

export async function onUpdateStatus(cb: (s: UpdateStatus) => void): Promise<Unsub> {
  if (!IS_TAURI) return () => {};
  return listenTauri<UpdateStatus>("update-status", cb);
}

export async function setOverlayInteractive(on: boolean): Promise<void> {
  if (!IS_TAURI) return;
  try {
    await invoke("set_overlay_interactive", { on });
  } catch {
    // ignored
  }
}

export async function oauthStatus(): Promise<OAuthStatus> {
  if (!IS_TAURI) {
    return {
      hasCredentials: true,
      loggedIn: true,
      username: "vibecoddd",
      userId: 2,
      authorizing: false,
      clientId: "",
      hasSecret: true,
    };
  }
  return invoke<OAuthStatus>("oauth_status");
}

export async function oauthSaveCredentials(
  clientId: string,
  clientSecret: string,
): Promise<OAuthStatus> {
  if (!IS_TAURI) return oauthStatus();
  return invoke<OAuthStatus>("oauth_save_credentials", { clientId, clientSecret });
}

export async function oauthLogin(): Promise<void> {
  if (!IS_TAURI) return;
  await invoke("oauth_login");
}

export async function oauthLogout(): Promise<void> {
  if (!IS_TAURI) return;
  await invoke("oauth_logout");
}

export async function openUrl(url: string): Promise<void> {
  if (!IS_TAURI) {
    window.open(url, "_blank", "noopener,noreferrer");
    return;
  }
  try {
    await invoke("open_url", { url });
  } catch {
    // ignored
  }
}

export async function osuSearch(
  query: string,
  status: string,
  sort: string,
  cursor: string,
  genre = "",
  language = "",
  extra = "",
): Promise<OsuSearchResult> {
  if (!IS_TAURI) return mock.search(query, status);
  return invoke<OsuSearchResult>("osu_search", {
    query,
    status,
    sort,
    cursor,
    genre,
    language,
    extra,
  });
}

export async function osuUserSearch(query: string): Promise<OsuUserSearchResult> {
  if (!IS_TAURI) return mock.userSearch(query);
  return invoke<OsuUserSearchResult>("osu_user_search", { query });
}

export async function osuUserProfile(user: string): Promise<OsuUserProfileData> {
  if (!IS_TAURI) return mock.userProfile(user);
  return invoke<OsuUserProfileData>("osu_user_profile", { user });
}

export async function osuRankings(
  rankingType: string,
  country: string,
  page: number,
): Promise<OsuRankingResult> {
  if (!IS_TAURI) return mock.rankings(rankingType, country, page);
  return invoke<OsuRankingResult>("osu_rankings", { rankingType, country, page });
}

export async function osuBeatmapset(setId: number): Promise<OsuBeatmapsetDetail> {
  if (!IS_TAURI) return mock.beatmapset(setId);
  return invoke<OsuBeatmapsetDetail>("osu_beatmapset", { setId });
}

export async function osuBeatmapScores(
  beatmapId: number,
  leaderboardType: string,
): Promise<OsuBeatmapScores> {
  if (!IS_TAURI) return mock.beatmapScores(beatmapId, leaderboardType);
  return invoke<OsuBeatmapScores>("osu_beatmap_scores", {
    beatmapId,
    leaderboardType,
    mods: "",
  });
}

export async function osuChatChannels(): Promise<ChatChannel[]> {
  if (!IS_TAURI) return mock.chatChannels();
  return invoke<ChatChannel[]>("osu_chat_channels");
}

export async function osuChatMessages(channelId: number): Promise<ChatMessage[]> {
  if (!IS_TAURI) return mock.chatMessages(channelId);
  return invoke<ChatMessage[]>("osu_chat_messages", { channelId });
}

export async function osuChatSend(channelId: number, message: string): Promise<ChatMessage> {
  if (!IS_TAURI) {
    return {
      id: Date.now(),
      senderId: 2,
      senderName: "vibecoddd",
      avatarUrl: null,
      colour: "#8E6BFF",
      content: message,
      timestamp: new Date().toISOString(),
      action: false,
    };
  }
  return invoke<ChatMessage>("osu_chat_send", { channelId, message });
}

export async function osuChatNew(
  targetId: number,
  message: string,
): Promise<{ channelId: number; message: ChatMessage }> {
  if (!IS_TAURI) {
    return {
      channelId: 1024,
      message: {
        id: Date.now(),
        senderId: 2,
        senderName: "vibecoddd",
        avatarUrl: null,
        colour: "#8E6BFF",
        content: message,
        timestamp: new Date().toISOString(),
        action: false,
      },
    };
  }
  return invoke<{ channelId: number; message: ChatMessage }>("osu_chat_new", { targetId, message });
}

export async function osuBeatmapLookup(beatmapId: number): Promise<{ setId: number; beatmapId: number }> {
  if (!IS_TAURI) return { setId: 2620668, beatmapId };
  return invoke<{ setId: number; beatmapId: number }>("osu_beatmap_lookup", { beatmapId });
}

export async function osuChatSetCookie(cookie: string): Promise<void> {
  if (!IS_TAURI) return;
  await invoke("osu_chat_set_cookie", { cookie });
}

export async function osuChatLogout(): Promise<void> {
  if (!IS_TAURI) return;
  try {
    await invoke("osu_chat_logout");
  } catch {
    // ignored
  }
}

export async function osuDownload(setId: number): Promise<void> {
  if (!IS_TAURI) return;
  await invoke("osu_download", { setId });
}

export async function onOauthChanged(cb: (s: OAuthStatus) => void): Promise<Unsub> {
  if (!IS_TAURI) return () => {};
  return listenTauri<OAuthStatus>("oauth-changed", cb);
}

export async function onOauthError(cb: (msg: string) => void): Promise<Unsub> {
  if (!IS_TAURI) return () => {};
  return listenTauri<string>("oauth-error", cb);
}

export async function onOsuDownload(cb: (u: DownloadUpdate) => void): Promise<Unsub> {
  if (!IS_TAURI) return () => {};
  return listenTauri<DownloadUpdate>("osu-download", cb);
}

export async function setUid(uid: string | null): Promise<number | null> {
  if (!IS_TAURI) {
    mock.setUid(uid);
    return null;
  }
  return invoke<number | null>("set_uid", { uid });
}

export async function setName(name: string | null): Promise<void> {
  if (!IS_TAURI) {
    mock.setName(name);
    return;
  }
  await invoke("set_name", { name });
}

export interface CssRect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export async function reportIslandRect(rect: CssRect, dpr: number): Promise<void> {
  if (!IS_TAURI) return;
  try {
    await invoke("set_island_rect", { rect, dpr });
  } catch {
    // ignored: window may be closing
  }
}

export async function onState(cb: (s: Snapshot) => void): Promise<Unsub> {
  return IS_TAURI ? listenTauri<Snapshot>("state", cb) : mock.onState(cb);
}

export async function onDiag(cb: (d: Diag) => void): Promise<Unsub> {
  if (!IS_TAURI) return () => {};
  return listenTauri<Diag>("diag", cb);
}

export async function onEditMode(cb: (v: boolean) => void): Promise<Unsub> {
  return IS_TAURI ? listenTauri<boolean>("edit-mode", cb) : mock.onEdit(cb);
}

export async function onIslandHover(cb: (over: boolean) => void): Promise<Unsub> {
  return IS_TAURI ? listenTauri<boolean>("island-hover", cb) : mock.onHover(cb);
}

export async function onIslandHold(cb: (e: IslandHoldEvent) => void): Promise<Unsub> {
  return IS_TAURI ? listenTauri<IslandHoldEvent>("island-hold", cb) : mock.onHold(cb);
}

// ------------------------------------------------------------------ launcher

export interface LauncherInfo {
  osuDir: string | null;
  osuExe: string | null;
  running: boolean;
  pid: number | null;
  overlayPinned: boolean;
}

export interface LaunchResult {
  launched: boolean;
  alreadyRunning: boolean;
  path: string;
}

export async function launcherInfo(): Promise<LauncherInfo> {
  if (!IS_TAURI) {
    return {
      osuDir: "H:\\osu!",
      osuExe: "H:\\osu!\\osu!.exe",
      running: true,
      pid: 4242,
      overlayPinned: false,
    };
  }
  return invoke<LauncherInfo>("get_launcher_info");
}

export async function showOverlay(): Promise<void> {
  if (!IS_TAURI) return;
  await invoke("show_overlay");
}

export async function hideOverlay(): Promise<void> {
  if (!IS_TAURI) return;
  await invoke("hide_overlay");
}

export async function launchOsu(): Promise<LaunchResult> {
  if (!IS_TAURI) {
    return { launched: true, alreadyRunning: false, path: "H:\\osu!\\osu!.exe" };
  }
  return invoke<LaunchResult>("launch_osu");
}

export async function hideLauncher(): Promise<void> {
  if (!IS_TAURI) return;
  try {
    await invoke("hide_launcher");
  } catch {
    // ignored
  }
}

export async function minimizeLauncher(): Promise<void> {
  if (!IS_TAURI) return;
  try {
    await invoke("minimize_launcher");
  } catch {
    // ignored
  }
}

export async function openSearchFromLauncher(): Promise<void> {
  if (!IS_TAURI) return;
  await invoke("open_search_from_launcher");
}

export async function onOpenSearch(cb: () => void): Promise<Unsub> {
  if (!IS_TAURI) return () => {};
  return listenTauri<null>("open-search", () => cb());
}

// ------------------------------------------------------------------ analyzer

function mockAnalyzerReport(): AnalyzerReport {
  const s = mock.snapshot().analyzer;
  return { summary: s, notes: s.recent };
}

export async function getAnalyzerReport(): Promise<AnalyzerReport> {
  if (!IS_TAURI) return mockAnalyzerReport();
  return invoke<AnalyzerReport>("analyzer_report");
}

export async function getAnalyzerHistory(): Promise<AnalyzerHistoryEntry[]> {
  if (!IS_TAURI) return [];
  return invoke<AnalyzerHistoryEntry[]>("analyzer_history");
}

export async function getAnalyzerHistorySession(
  id: number,
): Promise<AnalyzerReport | null> {
  if (!IS_TAURI) return null;
  return invoke<AnalyzerReport | null>("analyzer_history_get", { id });
}

export async function resetAnalyzer(): Promise<AnalyzerSummary> {
  if (!IS_TAURI) return mock.snapshot().analyzer;
  return invoke<AnalyzerSummary>("analyzer_reset");
}

export async function setTabletArea(
  width: number | null,
  height: number | null,
): Promise<AnalyzerSummary> {
  if (!IS_TAURI) {
    const s = mock.snapshot().analyzer;
    if (width != null && height != null) {
      s.advice = {
        ...s.advice,
        haveArea: true,
        areaW: width,
        areaH: height,
        source: "manual",
      };
    } else {
      s.advice = {
        ...s.advice,
        haveArea: false,
        code: "no_area",
        areaW: 0,
        areaH: 0,
        source: "",
      };
    }
    return s;
  }
  return invoke<AnalyzerSummary>("set_tablet_area", { width, height });
}

export async function detectTabletArea(): Promise<DetectResult> {
  if (!IS_TAURI) {
    return {
      found: null,
      probes: [{ name: "OpenTabletDriver", ok: false, detail: "browser preview" }],
    };
  }
  return invoke<DetectResult>("detect_tablet_area");
}

export async function analyzeLatestReplay(): Promise<AnalyzerReport> {
  if (!IS_TAURI) return mockAnalyzerReport();
  return invoke<AnalyzerReport>("analyze_latest_replay");
}

export async function analyzeReplayBytes(
  dataB64: string,
  fileName: string,
): Promise<AnalyzerReport> {
  if (!IS_TAURI) return mockAnalyzerReport();
  return invoke<AnalyzerReport>("analyze_replay_bytes", { dataB64, fileName });
}

export async function loadLayout(): Promise<string | null> {
  if (!IS_TAURI) return null;
  try {
    return await invoke<string | null>("load_layout");
  } catch {
    return null;
  }
}

export async function saveLayout(data: string): Promise<void> {
  if (!IS_TAURI) return;
  await invoke("save_layout", { data });
}

export async function useLiveAnalyzer(): Promise<AnalyzerSummary> {
  if (!IS_TAURI) return mock.snapshot().analyzer;
  return invoke<AnalyzerSummary>("analyzer_use_live");
}

export async function openAnalyzer(): Promise<void> {
  if (!IS_TAURI) {
    window.open(`?view=analyzer`, "_blank");
    return;
  }
  await invoke("open_analyzer");
}

export async function minimizeAnalyzer(): Promise<void> {
  if (!IS_TAURI) return;
  await invoke("minimize_analyzer");
}

export async function hideAnalyzer(): Promise<void> {
  if (!IS_TAURI) return;
  await invoke("hide_analyzer");
}

export const api = {
  getSnapshot,
  getDiag,
  loadLayout,
  saveLayout,
  getAvatar,
  onAvatar,
  getMedia,
  getAudio,
  setEditMode,
  setDemo,
  setHoldMs,
  getDiscordPrefs,
  setDiscordPrefs,
  appVersion,
  updateStatus,
  checkUpdate,
  onUpdateStatus,
  setOverlayInteractive,
  oauthStatus,
  oauthSaveCredentials,
  oauthLogin,
  oauthLogout,
  openUrl,
  osuSearch,
  osuUserSearch,
  osuUserProfile,
  osuRankings,
  osuBeatmapset,
  osuBeatmapScores,
  osuChatChannels,
  osuChatMessages,
  osuChatSetCookie,
  osuChatSend,
  osuChatNew,
  osuBeatmapLookup,
  osuChatLogout,
  osuDownload,
  onOauthChanged,
  onOauthError,
  onOsuDownload,
  setUid,
  setName,
  reportIslandRect,
  onState,
  onDiag,
  onEditMode,
  onIslandHover,
  onIslandHold,
  launcherInfo,
  launchOsu,
  showOverlay,
  hideOverlay,
  hideLauncher,
  minimizeLauncher,
  openSearchFromLauncher,
  onOpenSearch,
  getAnalyzerReport,
  getAnalyzerHistory,
  getAnalyzerHistorySession,
  resetAnalyzer,
  setTabletArea,
  detectTabletArea,
  analyzeLatestReplay,
  analyzeReplayBytes,
  useLiveAnalyzer,
  openAnalyzer,
  minimizeAnalyzer,
  hideAnalyzer,
};

export const mockPointer = {
  hover: (over: boolean) => {
    if (!IS_TAURI) mock.pointerHover(over);
  },
  down: (pressed: boolean) => {
    if (!IS_TAURI) mock.pointerDown(pressed);
  },
};
