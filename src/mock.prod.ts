// Production stub for `./mock` — swapped in by the Vite build so the browser
// preview fixtures and generators never ship in the desktop bundle. The
// non-Tauri branches in api.ts are unreachable in the Tauri WebView.
import { EMPTY_SNAPSHOT } from "./types";
import type {
  ChatChannel,
  ChatMessage,
  Diag,
  IslandHoldEvent,
  MapMedia,
  OsuBeatmapScores,
  OsuBeatmapsetDetail,
  OsuRankingResult,
  OsuSearchResult,
  OsuUserProfileData,
  OsuUserSearchResult,
  Snapshot,
} from "./types";

const noop = () => {};

export function snapshot(): Snapshot {
  return EMPTY_SNAPSHOT;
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
    notes: [],
    osuDir: null,
    demo: false,
  };
}
export function media(): MapMedia {
  return {
    key: "",
    bgData: null,
    palette: {
      accent: "#0A84FF",
      accent2: "#5E5CE6",
      tint: "#1C1C1E",
      ink: "#F5F5F7",
      isDark: true,
      bgAvg: "#141418",
    },
  };
}
export function getAvatar(_uid: number): string | null {
  return null;
}
export function search(_query: string, _status: string): OsuSearchResult {
  return { beatmapsets: [], cursor_string: null };
}
export function userSearch(_query: string): OsuUserSearchResult {
  return { users: [] };
}
export function userProfile(_user: string): OsuUserProfileData {
  return { profile: {} as OsuUserProfileData["profile"], topScores: [] };
}
export function rankings(_type: string, _country: string, page: number): OsuRankingResult {
  return { users: [], nextPage: null, page };
}
export function beatmapset(_setId: number): OsuBeatmapsetDetail {
  return {} as OsuBeatmapsetDetail;
}
export function beatmapScores(_beatmapId: number, _type: string): OsuBeatmapScores {
  return { total: null, scores: [] };
}
export function chatChannels(): ChatChannel[] {
  return [];
}
export function chatMessages(_channelId: number): ChatMessage[] {
  return [];
}
export function setEdit(_v: boolean) {}
export function setDemo(_v: boolean) {}
export function setUid(_uid: string | null) {}
export function setName(_name: string | null) {}
export function setHoldMs(_ms: number) {}
export function onState(_cb: (s: Snapshot) => void): () => void {
  return noop;
}
export function onEdit(_cb: (v: boolean) => void): () => void {
  return noop;
}
export function onHover(_cb: (v: boolean) => void): () => void {
  return noop;
}
export function onHold(_cb: (e: IslandHoldEvent) => void): () => void {
  return noop;
}
export function pointerHover(_over: boolean) {}
export function pointerDown(_pressed: boolean) {}
