import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { api, IS_TAURI } from "../api";
import { fmtInt } from "../format";
import { dict, useLang } from "../i18n";
import { Dropdown, type DropdownOption } from "./Dropdown";
import { MapPage } from "./MapPage";
import { UserProfile } from "./UserProfile";
import { OsuChat, type ChatTarget } from "./OsuChat";
import type {
  DownloadUpdate,
  OAuthStatus,
  OsuBeatmap,
  OsuBeatmapset,
  OsuUser,
  OsuUserProfileData,
} from "../types";

const STATUS_FILTERS: DropdownOption[] = [
  { value: "ranked", label: "Ranked" },
  { value: "qualified", label: "Qualified" },
  { value: "loved", label: "Loved" },
  { value: "pending", label: "Pending" },
  { value: "graveyard", label: "Graveyard" },
];

const GENRES: DropdownOption[] = [
  { value: "2", label: "Video Game" },
  { value: "3", label: "Anime" },
  { value: "4", label: "Rock" },
  { value: "5", label: "Pop" },
  { value: "6", label: "Other" },
  { value: "7", label: "Novelty" },
  { value: "8", label: "Hip Hop" },
  { value: "9", label: "Electronic" },
  { value: "10", label: "Metal" },
  { value: "11", label: "Classical" },
  { value: "12", label: "Folk" },
  { value: "13", label: "Jazz" },
];

const LANGUAGES: DropdownOption[] = [
  { value: "2", label: "English" },
  { value: "3", label: "Chinese" },
  { value: "4", label: "French" },
  { value: "5", label: "German" },
  { value: "6", label: "Italian" },
  { value: "7", label: "Japanese" },
  { value: "8", label: "Korean" },
  { value: "9", label: "Spanish" },
  { value: "10", label: "Swedish" },
  { value: "11", label: "Russian" },
  { value: "12", label: "Polish" },
  { value: "13", label: "Instrumental" },
  { value: "14", label: "Other" },
];

const COUNTRY_LIST: Array<[string, string, string]> = [
  ["RU", "Россия", "Russia"],
  ["UA", "Украина", "Ukraine"],
  ["KZ", "Казахстан", "Kazakhstan"],
  ["BY", "Беларусь", "Belarus"],
  ["US", "США", "United States"],
  ["GB", "Великобритания", "United Kingdom"],
  ["CA", "Канада", "Canada"],
  ["AU", "Австралия", "Australia"],
  ["KR", "Корея", "South Korea"],
  ["JP", "Япония", "Japan"],
  ["CN", "Китай", "China"],
  ["TW", "Тайвань", "Taiwan"],
  ["HK", "Гонконг", "Hong Kong"],
  ["SG", "Сингапур", "Singapore"],
  ["MY", "Малайзия", "Malaysia"],
  ["ID", "Индонезия", "Indonesia"],
  ["PH", "Филиппины", "Philippines"],
  ["TH", "Таиланд", "Thailand"],
  ["VN", "Вьетнам", "Vietnam"],
  ["IN", "Индия", "India"],
  ["PL", "Польша", "Poland"],
  ["DE", "Германия", "Germany"],
  ["FR", "Франция", "France"],
  ["IT", "Италия", "Italy"],
  ["ES", "Испания", "Spain"],
  ["PT", "Португалия", "Portugal"],
  ["NL", "Нидерланды", "Netherlands"],
  ["BE", "Бельгия", "Belgium"],
  ["SE", "Швеция", "Sweden"],
  ["NO", "Норвегия", "Norway"],
  ["FI", "Финляндия", "Finland"],
  ["DK", "Дания", "Denmark"],
  ["CZ", "Чехия", "Czechia"],
  ["SK", "Словакия", "Slovakia"],
  ["RO", "Румыния", "Romania"],
  ["HU", "Венгрия", "Hungary"],
  ["BG", "Болгария", "Bulgaria"],
  ["RS", "Сербия", "Serbia"],
  ["HR", "Хорватия", "Croatia"],
  ["LT", "Литва", "Lithuania"],
  ["LV", "Латвия", "Latvia"],
  ["EE", "Эстония", "Estonia"],
  ["TR", "Турция", "Türkiye"],
  ["IL", "Израиль", "Israel"],
  ["BR", "Бразилия", "Brazil"],
  ["AR", "Аргентина", "Argentina"],
  ["CL", "Чили", "Chile"],
  ["MX", "Мексика", "Mexico"],
  ["NZ", "Новая Зеландия", "New Zealand"],
  ["ZA", "ЮАР", "South Africa"],
];

const RU = {
  anyStatus: "Любой статус",
  anyGenre: "Любой жанр",
  anyLanguage: "Любой язык",
  wholeWorld: "Весь мир",
  sortNew: "Новые",
  sortOld: "Старые",
  sortFav: "Популярные",
  sortPlays: "Играемые",
  sortTitle: "По названию",
  errCf: "osu! API сейчас недоступен: Cloudflare блокирует запрос (403). Попробуй позже или смени сеть/VPN.",
  errSession: "Сессия osu! истекла — войди через браузер ещё раз.",
  errKeys: "osu! не принял ключи (invalid_client). Проверь в приложении OAuth: Callback URL = http://127.0.0.1:17372/callback, Client ID и Client Secret.",
  errGrant: "Код авторизации устарел — нажми «Открыть ссылку ещё раз» и войди заново.",
  errNotFound: "Не найдено (404). Проверь ник или ID игрока.",
  errUnknown: "Неизвестная ошибка",
  mapsTab: "Карты",
  usersTab: "Игроки",
  myProfileTab: "Мой профиль",
  profileWord: "профиль",
  logout: "Выйти",
  chatBtn: "Чат",
  analyzerBtn: "Анализатор",
  analyzerTitle: "Открыть анализатор ошибок по нотам",
  chatTitle: "Чат osu! - твои сообщения с сайта",
  tabSearch: "Поиск",
  tabPerf: "Performance",
  tabScore: "Score",
  subSearch: "Ник или ID игрока",
  subPerf: "Рейтинг по PP",
  subScore: "Рейтинг по очкам",
  countryAria: "Страна",
  mapsSearchPh: "Название, артист, маппер…",
  statusAria: "Статус карт",
  sortAria: "Сортировка",
  filters: "Фильтры",
  filtersTitle: "Жанр, язык, видео и сториборд",
  video: "Видео",
  storyboard: "Сториборд",
  resetFilters: "Сбросить",
  mapsLoading: "Ищем карты на osu!…",
  mapsFailed: "Не удалось загрузить карты",
  retry: "Повторить",
  mapsEmptyTitle: "Ничего не найдено",
  mapsEmptySub: "Попробуй изменить запрос, статус, жанр или сортировку.",
  mappedBy: "mapped by",
  inFavourites: "В избранном",
  playsTitle: "Сыграно раз",
  onlyOtherModes: "только другие режимы",
  openMapPage: "Открыть страницу карты и лидерборд",
  openOsu: "Открыть на osu.ppy.sh",
  download: "Скачать",
  downloadError: "Ошибка загрузки",
  downloadHint: "Скачать .osz и открыть в osu!",
  importing: "Импорт…",
  inOsu: "В osu!",
  loadMore: "Показать ещё",
  loadingMore: "Загружаем…",
  allMapsShown: "Это все найденные карты",
  rankLoading: "Загружаем лидерборд…",
  rankFailed: "Не удалось загрузить лидерборд",
  rankEmptyTitle: "Лидерборд пуст",
  rankEmptySub: "Попробуй выбрать другую страну или тип рейтинга.",
  rankEnd: "Конец лидерборда",
  games: (n: string) => `${n} игр`,
  userSearchPh: "Ник игрока или ID…",
  openProfileBtn: "Открыть профиль",
  openProfileTitle: "Открыть профиль по введённому нику или ID",
  userSearchTitle: "Поиск игроков osu!",
  userSearchSub: "Введи ник или ID — покажем найденных игроков. Enter откроет профиль первого результата или точный ник.",
  userSearching: "Ищем игроков…",
  usersFailed: "Не удалось найти игроков",
  openProfileOf: (n: string) => `Открыть профиль «${n}»`,
  usersEmptyTitle: "Игроки не найдены",
  usersEmptySub: "Проверь ник или попробуй открыть профиль напрямую по нику/ID.",
  supporterTag: "supporter",
  offlineTag: "не в сети",
  profileGo: "Профиль →",
  clear: "Очистить",
  back: "Назад",
  crumb: "Страница карты · описание и лидерборд",
  statusErrTitle: "Не удалось получить статус входа",
  reload: "Перезагрузить",
  checkingApi: "Проверяем подключение к osu! API…",
  keysTitle: "Ключи OAuth-приложения osu!",
  loginTitle: "Вход в osu! через браузер",
  keysPre: "Создай приложение на",
  keysLink: "osu.ppy.sh → Account → OAuth Applications",
  keysMid: ". Redirect URI:",
  keysTail: "После сохранения ключей Aura сама откроет страницу авторизации в твоём браузере.",
  errNeedCid: "Укажи Client ID (число из OAuth-приложения osu!).",
  errNeedSecret: "Укажи Client Secret.",
  cidPh: "например 12345",
  secretSavedPh: "уже сохранён — оставь пустым",
  secretPh: "40 символов",
  saveAndLogin: "Сохранить и войти через браузер",
  saving: "Сохраняем…",
  waitingLogin: "Ожидаем вход в браузере…",
  openLinkAgain: "Открыть ссылку ещё раз",
  cancel: "Отмена",
  loginBrowser: "Войти через браузер",
  loginSubPre: "Вход откроется в твоём основном браузере. Если ты уже залогинен на osu.ppy.sh, останется только нажать",
  loginSubPost: ". После этого вкладка сама сообщит об успехе.",
  waitingBrowser: "Ожидаем подтверждение в браузере…",
  editKeys: "Изменить ключи",
  previewNote: "Превью-режим: поиск работает на мок-данных",
  ariaSearch: "Поиск по osu!",
  rankRowSupporter: "supporter",
};
const EN: typeof RU = {
  anyStatus: "Any status",
  anyGenre: "Any genre",
  anyLanguage: "Any language",
  wholeWorld: "Whole world",
  sortNew: "Newest",
  sortOld: "Oldest",
  sortFav: "Most favourited",
  sortPlays: "Most played",
  sortTitle: "By title",
  errCf: "osu! API is unavailable: Cloudflare blocks the request (403). Try again later or switch network/VPN.",
  errSession: "osu! session expired — sign in via browser again.",
  errKeys: "osu! rejected the keys (invalid_client). Check the OAuth app: Callback URL = http://127.0.0.1:17372/callback, Client ID and Client Secret.",
  errGrant: "Authorization code expired — press “Open link again” and sign in once more.",
  errNotFound: "Not found (404). Check the player nickname or ID.",
  errUnknown: "Unknown error",
  mapsTab: "Beatmaps",
  usersTab: "Players",
  myProfileTab: "My profile",
  profileWord: "profile",
  logout: "Log out",
  chatBtn: "Chat",
  analyzerBtn: "Analyzer",
  analyzerTitle: "Open the per-note error analyzer",
  chatTitle: "osu! chat - your messages from the website",
  tabSearch: "Search",
  tabPerf: "Performance",
  tabScore: "Score",
  subSearch: "Player nickname or ID",
  subPerf: "PP ranking",
  subScore: "Score ranking",
  countryAria: "Country",
  mapsSearchPh: "Title, artist, mapper…",
  statusAria: "Beatmap status",
  sortAria: "Sort order",
  filters: "Filters",
  filtersTitle: "Genre, language, video & storyboard",
  video: "Video",
  storyboard: "Storyboard",
  resetFilters: "Reset",
  mapsLoading: "Searching osu! beatmaps…",
  mapsFailed: "Failed to load beatmaps",
  retry: "Retry",
  mapsEmptyTitle: "Nothing found",
  mapsEmptySub: "Try changing the query, status, genre or sort order.",
  mappedBy: "mapped by",
  inFavourites: "Favourites",
  playsTitle: "Plays",
  onlyOtherModes: "other modes only",
  openMapPage: "Open beatmap page and leaderboard",
  openOsu: "Open on osu.ppy.sh",
  download: "Download",
  downloadError: "Download error",
  downloadHint: "Download .osz and open it in osu!",
  importing: "Importing…",
  inOsu: "In osu!",
  loadMore: "Load more",
  loadingMore: "Loading…",
  allMapsShown: "Those are all found beatmaps",
  rankLoading: "Loading leaderboard…",
  rankFailed: "Failed to load leaderboard",
  rankEmptyTitle: "Leaderboard is empty",
  rankEmptySub: "Try another country or ranking type.",
  rankEnd: "End of leaderboard",
  games: (n: string) => `${n} plays`,
  userSearchPh: "Player nickname or ID…",
  openProfileBtn: "Open profile",
  openProfileTitle: "Open the profile of the entered nickname or ID",
  userSearchTitle: "osu! player search",
  userSearchSub: "Type a nickname or ID to find players. Enter opens the first result or the exact nickname.",
  userSearching: "Searching players…",
  usersFailed: "Failed to find players",
  openProfileOf: (n: string) => `Open profile “${n}”`,
  usersEmptyTitle: "No players found",
  usersEmptySub: "Check the nickname or open the profile directly by nickname/ID.",
  supporterTag: "supporter",
  offlineTag: "offline",
  profileGo: "Profile →",
  clear: "Clear",
  back: "Back",
  crumb: "Beatmap page · description & leaderboard",
  statusErrTitle: "Failed to get sign-in status",
  reload: "Reload",
  checkingApi: "Checking osu! API connection…",
  keysTitle: "osu! OAuth application keys",
  loginTitle: "Sign in to osu! via browser",
  keysPre: "Create an application at",
  keysLink: "osu.ppy.sh → Account → OAuth Applications",
  keysMid: ". Redirect URI:",
  keysTail: "After saving the keys Aura will open the authorization page in your browser.",
  errNeedCid: "Enter the Client ID (number from the osu! OAuth application).",
  errNeedSecret: "Enter the Client Secret.",
  cidPh: "e.g. 12345",
  secretSavedPh: "already saved — leave empty",
  secretPh: "40 characters",
  saveAndLogin: "Save and sign in via browser",
  saving: "Saving…",
  waitingLogin: "Waiting for browser sign-in…",
  openLinkAgain: "Open link again",
  cancel: "Cancel",
  loginBrowser: "Sign in via browser",
  loginSubPre: "Sign-in opens in your default browser. If you are already logged in to osu.ppy.sh, just press",
  loginSubPost: ". The tab will confirm when the authorization is done.",
  waitingBrowser: "Waiting for browser confirmation…",
  editKeys: "Edit keys",
  previewNote: "Preview mode: search runs on mock data",
  ariaSearch: "osu! search",
  rankRowSupporter: "supporter",
};

function fmtCompact(n: number): string {
  if (!Number.isFinite(n)) return "—";
  const abs = Math.abs(n);
  if (abs >= 1e12) return `${(n / 1e12).toFixed(2)}T`;
  if (abs >= 1e9) return `${(n / 1e9).toFixed(2)}B`;
  if (abs >= 1e6) return `${(n / 1e6).toFixed(1)}M`;
  if (abs >= 1e3) return `${(n / 1e3).toFixed(1)}K`;
  return fmtInt(n);
}

const STATUS_LABEL: Record<string, string> = {
  ranked: "Ranked",
  approved: "Approved",
  qualified: "Qualified",
  loved: "Loved",
  pending: "Pending",
  wip: "WIP",
  graveyard: "Graveyard",
  mine: "Mine",
};

function humanizeError(raw: string, T: typeof RU): string {
  let msg = raw;
  if (msg.includes("Cloudflare")) {
    return T.errCf;
  }
  if (msg === "UNAUTHORIZED" || msg.includes("Требуется вход")) {
    return T.errSession;
  }
  if (msg.includes("Client authentication failed") || msg.includes("invalid_client")) {
    return T.errKeys;
  }
  if (msg.includes("invalid_grant")) {
    return T.errGrant;
  }
  if (/not found|404/i.test(msg)) {
    return T.errNotFound;
  }
  msg = msg.replace(/^Error:\s*/i, "");
  return msg || T.errUnknown;
}

function fmtSize(bytes: number): string {
  if (bytes <= 0) return "";
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function fmtLength(seconds?: number): string | null {
  if (!seconds || seconds <= 0) return null;
  const m = Math.floor(seconds / 60);
  const s = Math.round(seconds % 60);
  return `${m}:${s.toString().padStart(2, "0")}`;
}

function flag(code?: string | null): string {
  if (!code || code.length !== 2) return "";
  const up = code.toUpperCase();
  return String.fromCodePoint(
    0x1f1e6 + up.charCodeAt(0) - 65,
    0x1f1e6 + up.charCodeAt(1) - 65,
  );
}

function OsuIcon({
  name,
  size = 16,
}: {
  name:
    | "search"
    | "close"
    | "download"
    | "external"
    | "check"
    | "user"
    | "spinner"
    | "lock"
    | "filter"
    | "back";
  size?: number;
}) {
  const common = {
    width: size,
    height: size,
    viewBox: "0 0 24 24",
    fill: "none",
    stroke: "currentColor",
    strokeWidth: 2,
    strokeLinecap: "round" as const,
    strokeLinejoin: "round" as const,
    "aria-hidden": true,
  };
  switch (name) {
    case "search":
      return (
        <svg {...common}>
          <circle cx="11" cy="11" r="7" />
          <path d="m20 20-3.5-3.5" />
        </svg>
      );
    case "close":
      return (
        <svg {...common}>
          <path d="M6 6l12 12M18 6 6 18" />
        </svg>
      );
    case "download":
      return (
        <svg {...common}>
          <path d="M12 3v12m0 0 4.5-4.5M12 15l-4.5-4.5M4 20h16" />
        </svg>
      );
    case "external":
      return (
        <svg {...common}>
          <path d="M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5" />
        </svg>
      );
    case "check":
      return (
        <svg {...common}>
          <path d="m4.5 12.5 5 5 10-11" />
        </svg>
      );
    case "user":
      return (
        <svg {...common}>
          <circle cx="12" cy="8" r="4" />
          <path d="M4 21c1.2-4 4-6 8-6s6.8 2 8 6" />
        </svg>
      );
    case "lock":
      return (
        <svg {...common}>
          <rect x="4" y="10" width="16" height="11" rx="2.5" />
          <path d="M8 10V7a4 4 0 0 1 8 0v3" />
        </svg>
      );
    case "filter":
      return (
        <svg {...common}>
          <path d="M3 5h18l-7 8v6l-4 2v-8L3 5z" />
        </svg>
      );
    case "back":
      return (
        <svg {...common}>
          <path d="M15 5l-7 7 7 7" />
        </svg>
      );
    case "spinner":
      return (
        <svg {...common} className="imaps__spin">
          <path d="M12 3a9 9 0 1 0 9 9" />
        </svg>
      );
  }
}

type Tab = "maps" | "users" | "profile";
type UsersView = { kind: "search" } | { kind: "profile"; user: string; fromChat?: boolean };

export function MapSearch({
  onClose,
  onOpenAnalyzer,
}: {
  onClose: () => void;
  onOpenAnalyzer?: () => void;
}) {
  const lang = useLang();
  const T = dict(lang, RU, EN);
  const statusOptions: DropdownOption[] = [
    ...STATUS_FILTERS,
    { value: "", label: T.anyStatus },
  ];
  const sortOptions: DropdownOption[] = [
    { value: "ranked_descending", label: T.sortNew },
    { value: "ranked_ascending", label: T.sortOld },
    { value: "favourites_descending", label: T.sortFav },
    { value: "plays_descending", label: T.sortPlays },
    { value: "title_ascending", label: T.sortTitle },
  ];
  const genreOptions: DropdownOption[] = [{ value: "0", label: T.anyGenre }, ...GENRES];
  const languageOptions: DropdownOption[] = [{ value: "0", label: T.anyLanguage }, ...LANGUAGES];
  const countryOptions: DropdownOption[] = [
    { value: "", label: T.wholeWorld },
    ...COUNTRY_LIST.map(([code, ru, en]) => ({
      value: code,
      label: `${flag(code)} ${lang === "en" ? en : ru}`,
    })),
  ];
  const [oauth, setOauth] = useState<OAuthStatus | null>(null);
  const [statusErr, setStatusErr] = useState<string | null>(null);
  const [authErr, setAuthErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [editCreds, setEditCreds] = useState(false);
  const [clientId, setClientId] = useState("");
  const [clientSecret, setClientSecret] = useState("");

  const [tab, setTab] = useState<Tab>("maps");
  const [chatOpen, setChatOpen] = useState(false);
  const [chatTarget, setChatTarget] = useState<ChatTarget | null>(null);

  // ---- beatmap search ----
  const [query, setQuery] = useState("");
  const [debounced, setDebounced] = useState("");
  const [filter, setFilter] = useState("ranked");
  const [sort, setSort] = useState("ranked_descending");
  const [genre, setGenre] = useState("0");
  const [language, setLanguage] = useState("0");
  const [video, setVideo] = useState(false);
  const [storyboard, setStoryboard] = useState(false);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [sets, setSets] = useState<OsuBeatmapset[]>([]);
  const [cursor, setCursor] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [downloads, setDownloads] = useState<Record<number, DownloadUpdate>>({});
  const seq = useRef(0);
  const inputRef = useRef<HTMLInputElement>(null);

  // ---- user search ----
  const [userQuery, setUserQuery] = useState("");
  const [userDebounced, setUserDebounced] = useState("");
  const [users, setUsers] = useState<OsuUser[]>([]);
  const [userLoading, setUserLoading] = useState(false);
  const [userError, setUserError] = useState<string | null>(null);
  const [userSearched, setUserSearched] = useState(false);
  const userSeq = useRef(0);
  const [usersView, setUsersView] = useState<UsersView>({ kind: "search" });

  // ---- profiles ----
  const [profileData, setProfileData] = useState<OsuUserProfileData | null>(null);
  const [profileKey, setProfileKey] = useState<string | null>(null);
  const [profileLoading, setProfileLoading] = useState(false);
  const [profileError, setProfileError] = useState<string | null>(null);
  const [profileNonce, setProfileNonce] = useState(0);
  const profileCache = useRef<Record<string, OsuUserProfileData>>({});

  // ---- rankings (players tab: Performance / Score leaderboards) ----
  const [usersPane, setUsersPane] = useState<"search" | "performance" | "score">("search");
  const [rankCountry, setRankCountry] = useState("");
  const [rankUsers, setRankUsers] = useState<OsuUser[]>([]);
  const [rankNext, setRankNext] = useState<number | null>(null);
  const [rankLoading, setRankLoading] = useState(false);
  const [rankLoadingMore, setRankLoadingMore] = useState(false);
  const [rankError, setRankError] = useState<string | null>(null);
  const [rankReload, setRankReload] = useState(0);
  const rankSeq = useRef(0);

  // ---- beatmap page (opened from map cards, profile scores, map leaderboard) ----
  const [mapView, setMapView] = useState<{
    setId: number;
    beatmapId?: number | null;
    fromChat?: boolean;
  } | null>(null);

  // Back from a map/profile opened from the chat returns to the chat.
  const closeMap = () => {
    const fromChat = mapView?.fromChat ?? false;
    setMapView(null);
    if (fromChat) setChatOpen(true);
  };

  const openChatLink = async (raw: string) => {
    const url = /^https?:\/\//i.test(raw) ? raw : `https://${raw}`;
    let u: URL | null = null;
    try {
      u = new URL(url);
    } catch {
      u = null;
    }
    if (u && /(^|\.)osu\.ppy\.sh$/i.test(u.hostname)) {
      const p = u.pathname;
      const hm = u.hash.match(/\/(\d+)\s*$/);
      const beatFromHash = hm ? Number(hm[1]) : null;
      let m = p.match(/^\/beatmapsets\/(\d+)/);
      if (m) {
        setChatOpen(false);
        setMapView({ setId: Number(m[1]), beatmapId: beatFromHash, fromChat: true });
        return;
      }
      m = p.match(/^\/s\/(\d+)/);
      if (m) {
        setChatOpen(false);
        setMapView({ setId: Number(m[1]), fromChat: true });
        return;
      }
      m = p.match(/^\/(?:b|beatmaps)\/(\d+)/);
      if (m) {
        const bid = Number(m[1]);
        try {
          const info = await api.osuBeatmapLookup(bid);
          setChatOpen(false);
          setMapView({ setId: info.setId, beatmapId: bid, fromChat: true });
          return;
        } catch {
          // fall back to the browser below
        }
      }
    }
    void api.openUrl(url);
  };

  const loggedIn = oauth?.loggedIn ?? false;
  const hasCreds = oauth?.hasCredentials ?? false;

  const extra = video && storyboard ? "video.storyboard" : video ? "video" : storyboard ? "storyboard" : "";
  const activeFilters = (genre !== "0" ? 1 : 0) + (language !== "0" ? 1 : 0) + (video ? 1 : 0) + (storyboard ? 1 : 0);

  const ownKey =
    (oauth?.username && oauth.username.trim()) ||
    (oauth?.userId != null ? String(oauth.userId) : "");
  const activeProfileKey =
    tab === "profile" ? ownKey || "me" : tab === "users" && usersView.kind === "profile" ? usersView.user : null;

  // Initial OAuth status + live events from the backend.
  useEffect(() => {
    let alive = true;
    const offs: Array<() => void> = [];
    const add = (p: Promise<() => void>) => {
      p.then((fn) => {
        if (alive) offs.push(fn);
        else fn();
      }).catch(() => {});
    };
    api
      .oauthStatus()
      .then((s) => {
        if (!alive) return;
        setOauth(s);
        if (s.clientId) setClientId(s.clientId);
      })
      .catch((e) => alive && setStatusErr(humanizeError(String(e), T)));
    add(api.onOauthChanged((s) => {
      setOauth(s);
      setBusy(false);
      if (s.clientId) setClientId((prev) => prev || s.clientId);
      if (s.loggedIn) {
        setAuthErr(null);
        setEditCreds(false);
        setClientSecret("");
      }
    }));
    add(api.onOauthError((msg) => {
      setAuthErr(humanizeError(msg, T));
      setBusy(false);
    }));
    add(api.onOsuDownload((u) => {
      setDownloads((prev) => ({ ...prev, [u.setId]: u }));
    }));
    return () => {
      alive = false;
      offs.forEach((fn) => fn());
    };
  }, []);

  // Esc closes the panel (or only an open dropdown if there is one).
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      if (document.querySelector(".idd.is-open")) return;
      e.stopPropagation();
      onClose();
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [onClose]);

  // Focus the search field once the panel becomes usable.
  useEffect(() => {
    if (!loggedIn || tab !== "maps") return;
    const t = window.setTimeout(() => inputRef.current?.focus(), 380);
    return () => window.clearTimeout(t);
  }, [loggedIn, tab]);

  // Debounce the beatmap query.
  useEffect(() => {
    const t = window.setTimeout(() => setDebounced(query.trim()), 380);
    return () => window.clearTimeout(t);
  }, [query]);

  const runSearch = useCallback(
    async (append: boolean, cur: string) => {
      const my = ++seq.current;
      if (append) {
        setLoadingMore(true);
      } else {
        setLoading(true);
        setError(null);
        setCursor(null);
      }
      try {
        const res = await api.osuSearch(debounced, filter, sort, cur, genre, language, extra);
        if (my !== seq.current) return;
        const list = res.beatmapsets ?? [];
        setSets((prev) => (append ? [...prev, ...list] : list));
        setCursor(res.cursor_string ?? null);
      } catch (e) {
        if (my !== seq.current) return;
        setError(humanizeError(String(e), T));
        if (!append) setSets([]);
      } finally {
        if (my === seq.current) {
          setLoading(false);
          setLoadingMore(false);
        }
      }
    },
    [debounced, filter, sort, genre, language, extra],
  );

  // Run a fresh beatmap search whenever the panel is logged in or filters change.
  useEffect(() => {
    if (!loggedIn) return;
    const t = window.setTimeout(() => void runSearch(false, ""), 40);
    return () => window.clearTimeout(t);
  }, [loggedIn, runSearch]);

  // Debounce the user query.
  useEffect(() => {
    const t = window.setTimeout(() => setUserDebounced(userQuery.trim()), 350);
    return () => window.clearTimeout(t);
  }, [userQuery]);

  // User search (only while the users tab shows the search view).
  useEffect(() => {
    if (!loggedIn || tab !== "users" || usersView.kind !== "search" || usersPane !== "search") return;
    if (!userDebounced) {
      userSeq.current++;
      setUsers([]);
      setUserError(null);
      setUserLoading(false);
      setUserSearched(false);
      return;
    }
    const my = ++userSeq.current;
    setUserLoading(true);
    setUserError(null);
    const t = window.setTimeout(() => {
      api
        .osuUserSearch(userDebounced)
        .then((res) => {
          if (my !== userSeq.current) return;
          setUsers(res.users ?? []);
          setUserLoading(false);
          setUserSearched(true);
        })
        .catch((e) => {
          if (my !== userSeq.current) return;
          setUsers([]);
          setUserError(humanizeError(String(e), T));
          setUserLoading(false);
          setUserSearched(true);
        });
    }, 20);
    return () => window.clearTimeout(t);
  }, [userDebounced, tab, usersView, usersPane, loggedIn]);

  // Load the active profile (own or another player's), caching per key.
  useEffect(() => {
    if (!loggedIn || !activeProfileKey) return;
    const cached = profileCache.current[activeProfileKey];
    if (cached) {
      setProfileKey(activeProfileKey);
      setProfileData(cached);
      setProfileLoading(false);
      setProfileError(null);
      return;
    }
    let alive = true;
    setProfileKey(activeProfileKey);
    setProfileData(null);
    setProfileLoading(true);
    setProfileError(null);
    api
      .osuUserProfile(activeProfileKey)
      .then((d) => {
        if (!alive) return;
        profileCache.current[activeProfileKey] = d;
        setProfileData(d);
        setProfileLoading(false);
      })
      .catch((e) => {
        if (!alive) return;
        setProfileError(humanizeError(String(e), T));
        setProfileLoading(false);
      });
    return () => {
      alive = false;
    };
  }, [activeProfileKey, loggedIn, profileNonce]);

  // Leadersboards for the Players tab (Performance / Score, optional country filter).
  const runRanking = useCallback(
    async (type: "performance" | "score", country: string, page: number, append: boolean) => {
      const my = ++rankSeq.current;
      if (append) {
        setRankLoadingMore(true);
      } else {
        setRankLoading(true);
        setRankError(null);
        setRankNext(null);
      }
      try {
        const res = await api.osuRankings(type, country, page);
        if (my !== rankSeq.current) return;
        const list = res.users ?? [];
        setRankUsers((prev) => (append ? [...prev, ...list] : list));
        setRankNext(res.nextPage ?? null);
      } catch (e) {
        if (my !== rankSeq.current) return;
        setRankError(humanizeError(String(e), T));
        if (!append) setRankUsers([]);
      } finally {
        if (my === rankSeq.current) {
          setRankLoading(false);
          setRankLoadingMore(false);
        }
      }
    },
    [],
  );

  useEffect(() => {
    if (!loggedIn || tab !== "users" || usersView.kind !== "search" || usersPane === "search") return;
    const t = window.setTimeout(() => void runRanking(usersPane, rankCountry, 1, false), 30);
    return () => window.clearTimeout(t);
  }, [loggedIn, tab, usersView, usersPane, rankCountry, rankReload, runRanking]);

  const saveCreds = async () => {
    const cid = clientId.trim();
    const csec = clientSecret.trim();
    if (!cid) {
      setAuthErr(T.errNeedCid);
      return;
    }
    if (!csec && !(oauth?.hasSecret ?? false)) {
      setAuthErr(T.errNeedSecret);
      return;
    }
    setAuthErr(null);
    setBusy(true);
    try {
      const s = await api.oauthSaveCredentials(cid, csec);
      setOauth(s);
      setEditCreds(false);
      setClientSecret("");
      await api.oauthLogin();
    } catch (e) {
      setAuthErr(humanizeError(String(e), T));
      setBusy(false);
    }
  };

  const login = async () => {
    setAuthErr(null);
    setBusy(true);
    try {
      await api.oauthLogin();
    } catch (e) {
      setAuthErr(humanizeError(String(e), T));
      setBusy(false);
    }
  };

  const logout = async () => {
    try {
      await api.oauthLogout();
    } catch {
      // ignored
    }
    setSets([]);
    setCursor(null);
    setError(null);
    setTab("maps");
    setMapView(null);
    setUsersPane("search");
    setUsersView({ kind: "search" });
    profileCache.current = {};
    seq.current++;
  };

  const download = async (setId: number) => {
    setDownloads((prev) => ({
      ...prev,
      [setId]: { setId, phase: "downloading", received: 0, total: 0, error: null },
    }));
    try {
      await api.osuDownload(setId);
    } catch (e) {
      setDownloads((prev) => ({
        ...prev,
        [setId]: {
          setId,
          phase: "error",
          received: 0,
          total: 0,
          error: humanizeError(String(e), T),
        },
      }));
    }
  };

  const openUser = (user: string) => {
    const u = user.trim();
    if (!u) return;
    setMapView(null);
    setTab("users");
    setUsersView({ kind: "profile", user: u });
  };

  const openExternal = (url: string) => {
    void api.openUrl(url);
  };

  const showCredForm = !hasCreds || editCreds || !loggedIn;

  // ------------------------------ render ------------------------------

  let body: ReactNode = null;

  if (statusErr) {
    body = (
      <div className="imaps__state">
        <div className="imaps__state-title">{T.statusErrTitle}</div>
        <div className="imaps__state-sub">{statusErr}</div>
        <button type="button" className="imaps__primary" onClick={() => window.location.reload()}>
          {T.reload}
        </button>
      </div>
    );
  } else if (!oauth) {
    body = (
      <div className="imaps__state">
        <OsuIcon name="spinner" size={26} />
        <div className="imaps__state-sub">{T.checkingApi}</div>
      </div>
    );
  } else if (!loggedIn) {
    body = (
      <div className="imaps__auth">
        <div className="imaps__auth-card">
          <div className="imaps__auth-icon">
            <OsuIcon name={showCredForm && !hasCreds ? "lock" : "user"} size={24} />
          </div>
          <div className="imaps__auth-title">
            {!hasCreds || editCreds ? T.keysTitle : T.loginTitle}
          </div>
          {!hasCreds || editCreds ? (
            <>
              <div className="imaps__auth-sub">
                {T.keysPre}{" "}
                <button
                  type="button"
                  className="imaps__link"
                  onClick={() => void api.openUrl("https://osu.ppy.sh/home/account/edit")}
                >
                  {T.keysLink}
                </button>
                {T.keysMid} <code>http://127.0.0.1:17372/callback</code>{T.keysTail}
              </div>
              <div className="imaps__form">
                <label className="imaps__field">
                  <span>Client ID</span>
                  <input
                    value={clientId}
                    onChange={(e) => setClientId(e.target.value.replace(/[^0-9]/g, ""))}
                    placeholder={T.cidPh}
                    inputMode="numeric"
                    spellCheck={false}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") void saveCreds();
                    }}
                  />
                </label>
                <label className="imaps__field">
                  <span>Client Secret</span>
                  <input
                    type="password"
                    value={clientSecret}
                    onChange={(e) => setClientSecret(e.target.value)}
                    placeholder={oauth.hasSecret ? T.secretSavedPh : T.secretPh}
                    spellCheck={false}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") void saveCreds();
                    }}
                  />
                </label>
              </div>
              <div className="imaps__auth-actions">
                <button
                  type="button"
                  className="imaps__primary"
                  disabled={busy}
                  onClick={() => void saveCreds()}
                >
                  {busy ? T.saving : oauth.authorizing && !editCreds ? T.waitingLogin : T.saveAndLogin}
                </button>
                {oauth.authorizing && (
                  <button type="button" className="imaps__ghost" onClick={() => void login()}>
                    {T.openLinkAgain}
                  </button>
                )}
                {hasCreds && editCreds && (
                  <button
                    type="button"
                    className="imaps__ghost"
                    onClick={() => {
                      setEditCreds(false);
                      setAuthErr(null);
                    }}
                  >
                    {T.cancel}
                  </button>
                )}
              </div>
            </>
          ) : (
            <>
              <div className="imaps__auth-sub">
                {T.loginSubPre} <b>Authorize</b>{T.loginSubPost}
              </div>
              <div className="imaps__auth-actions">
                {oauth.authorizing ? (
                  <>
                    <div className="imaps__waiting">
                      <OsuIcon name="spinner" size={18} />
                      {T.waitingBrowser}
                    </div>
                    <button type="button" className="imaps__ghost" onClick={() => void login()}>
                      {T.openLinkAgain}
                    </button>
                  </>
                ) : (
                  <button
                    type="button"
                    className="imaps__primary"
                    disabled={busy}
                    onClick={() => void login()}
                  >
                    {T.loginBrowser}
                  </button>
                )}
                <button
                  type="button"
                  className="imaps__ghost"
                  onClick={() => {
                    setAuthErr(null);
                    setEditCreds(true);
                  }}
                >
                  {T.editKeys}
                </button>
              </div>
            </>
          )}
          {authErr && <div className="imaps__auth-err">{authErr}</div>}
        </div>
      </div>
    );
  } else {
    // ------------------------------ signed in ------------------------------

    const downloadOf = (id: number) => downloads[id];

    const mapsFooter = cursor ? (
      <button
        type="button"
        className="imaps__more"
        disabled={loadingMore}
        onClick={() => void runSearch(true, cursor)}
      >
        {loadingMore ? T.loadingMore : T.loadMore}
      </button>
    ) : sets.length > 0 && !loading ? (
      <div className="imaps__end">{T.allMapsShown}</div>
    ) : null;

    const mapsBody = (
      <>
        <div className="imaps__bar">
          <div className="imaps__search">
            <OsuIcon name="search" size={15} />
            <input
              ref={inputRef}
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={T.mapsSearchPh}
              spellCheck={false}
              autoComplete="off"
            />
            {query && (
              <button
                type="button"
                className="imaps__clear"
                aria-label={T.clear}
                onClick={() => {
                  setQuery("");
                  inputRef.current?.focus();
                }}
              >
                <OsuIcon name="close" size={12} />
              </button>
            )}
          </div>
          <Dropdown
            className="idd--status"
            value={filter}
            options={statusOptions}
            onChange={setFilter}
            ariaLabel={T.statusAria}
          />
          <Dropdown
            className="idd--sort"
            value={sort}
            options={sortOptions}
            onChange={setSort}
            ariaLabel={T.sortAria}
            align="right"
          />
          <button
            type="button"
            className={`imaps__filterbtn ${filtersOpen ? "is-open" : ""} ${
              activeFilters > 0 ? "has-active" : ""
            }`}
            aria-expanded={filtersOpen}
            title={T.filtersTitle}
            onClick={() => setFiltersOpen((v) => !v)}
          >
            <OsuIcon name="filter" size={14} />
            <span>{T.filters}</span>
            {activeFilters > 0 && <i className="imaps__filtercount">{activeFilters}</i>}
          </button>
        </div>

        {filtersOpen && (
          <div className="imaps__filters">
            <Dropdown
              className="idd--filter"
              value={genre}
              options={genreOptions}
              onChange={setGenre}
              ariaLabel={T.anyGenre}
            />
            <Dropdown
              className="idd--filter"
              value={language}
              options={languageOptions}
              onChange={setLanguage}
              ariaLabel={T.anyLanguage}
              align="right"
            />
            <button
              type="button"
              className={`imaps__chip ${video ? "is-on" : ""}`}
              aria-pressed={video}
              onClick={() => setVideo((v) => !v)}
            >
              {T.video}
            </button>
            <button
              type="button"
              className={`imaps__chip ${storyboard ? "is-on" : ""}`}
              aria-pressed={storyboard}
              onClick={() => setStoryboard((v) => !v)}
            >
              {T.storyboard}
            </button>
            {(activeFilters > 0 || extra) && (
              <button
                type="button"
                className="imaps__resetfilters"
                onClick={() => {
                  setGenre("0");
                  setLanguage("0");
                  setVideo(false);
                  setStoryboard(false);
                }}
              >
                {T.resetFilters}
              </button>
            )}
          </div>
        )}

        <div className="imaps__list">
          {loading ? (
            <div className="imaps__state">
              <OsuIcon name="spinner" size={26} />
              <div className="imaps__state-sub">{T.mapsLoading}</div>
            </div>
          ) : error ? (
            <div className="imaps__state">
              <div className="imaps__state-title">{T.mapsFailed}</div>
              <div className="imaps__state-sub">{error}</div>
              <button
                type="button"
                className="imaps__primary"
                onClick={() => void runSearch(false, "")}
              >
                {T.retry}
              </button>
            </div>
          ) : sets.length === 0 ? (
            <div className="imaps__state">
              <div className="imaps__state-title">{T.mapsEmptyTitle}</div>
              <div className="imaps__state-sub">{T.mapsEmptySub}</div>
            </div>
          ) : (
            <>
              {sets.map((set) => {
                const cover = set.covers?.list || set.covers?.card || set.covers?.cover || null;
                const diffs: OsuBeatmap[] = (set.beatmaps ?? [])
                  .filter((b) => b.mode === "osu")
                  .slice()
                  .sort((a, b) => a.difficulty_rating - b.difficulty_rating);
                const dl = downloadOf(set.id);
                const pct =
                  dl && dl.phase === "downloading" && dl.total > 0
                    ? Math.min(100, Math.round((dl.received / dl.total) * 100))
                    : null;
                const statusText = STATUS_LABEL[set.status] ?? set.status;
                const year = set.ranked_date ? new Date(set.ranked_date).getFullYear() : null;
                return (
                  <div key={set.id} className="mset">
                    <div
                      className="mset__cover"
                      role="button"
                      tabIndex={0}
                      title={T.openMapPage}
                      onClick={() => setMapView({ setId: set.id })}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") setMapView({ setId: set.id });
                      }}
                    >
                      {cover ? (
                        <img src={cover} alt="" loading="lazy" draggable={false} />
                      ) : (
                        <span className="mset__cover-fallback">♪</span>
                      )}
                    </div>
                    <div
                      className="mset__main"
                      role="button"
                      tabIndex={0}
                      title={T.openMapPage}
                      onClick={() => setMapView({ setId: set.id })}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") setMapView({ setId: set.id });
                      }}
                    >
                      <div className="mset__title" title={`${set.artist} — ${set.title}`}>
                        <span className="mset__artist">{set.artist}</span> — {set.title}
                      </div>
                      <div className="mset__meta">
                        <span className={`mset__status is-${set.status}`}>{statusText}</span>
                        <span>{T.mappedBy} {set.creator}</span>
                        {typeof set.favourite_count === "number" && set.favourite_count > 0 && (
                          <span title={T.inFavourites}>♥ {fmtInt(set.favourite_count)}</span>
                        )}
                        {typeof set.play_count === "number" && set.play_count > 0 && (
                          <span title={T.playsTitle}>▶ {fmtInt(set.play_count)}</span>
                        )}
                        {typeof set.bpm === "number" && set.bpm > 0 && (
                          <span>{Math.round(set.bpm)} BPM</span>
                        )}
                        {year && Number.isFinite(year) && <span>{year}</span>}
                      </div>
                      <div className="mset__diffs">
                        {diffs.length === 0 && (
                          <span className="mdiff">
                            <span className="mdiff__name">{T.onlyOtherModes}</span>
                          </span>
                        )}
                        {diffs.map((b) => {
                          const len = fmtLength(b.total_length ?? b.hit_length);
                          return (
                            <span
                              key={b.id}
                              className="mdiff"
                              title={`AR ${b.ar ?? "?"} · CS ${b.cs ?? "?"} · OD ${b.drain ?? "?"}`}
                            >
                              <b>{b.difficulty_rating.toFixed(2)}★</b>
                              <span className="mdiff__name">{b.version}</span>
                              {len && <i>{len}</i>}
                            </span>
                          );
                        })}
                      </div>
                    </div>
                    <div className="mset__actions">
                      <button
                        type="button"
                        className="mset__iconbtn"
                        title={T.openOsu}
                        onClick={() =>
                          void api.openUrl(`https://osu.ppy.sh/beatmapsets/${set.id}`)
                        }
                      >
                        <OsuIcon name="external" size={15} />
                      </button>
                      <button
                        type="button"
                        className={`mset__dl ${dl ? `is-${dl.phase}` : ""}`}
                        disabled={dl?.phase === "downloading" || dl?.phase === "importing"}
                        onClick={() => void download(set.id)}
                        title={
                          dl?.phase === "error"
                            ? dl.error ?? T.downloadError
                            : T.downloadHint
                        }
                      >
                        {dl?.phase === "downloading" ? (
                          <>
                            <span
                              className="mset__dl-progress"
                              style={{ width: `${pct ?? 15}%` }}
                              aria-hidden="true"
                            />
                            <span className="mset__dl-label">
                              {pct != null ? `${pct}%` : fmtSize(dl.received) || "…"}
                            </span>
                          </>
                        ) : dl?.phase === "importing" ? (
                          <span className="mset__dl-label">{T.importing}</span>
                        ) : dl?.phase === "done" ? (
                          <span className="mset__dl-label">
                            <OsuIcon name="check" size={14} /> {T.inOsu}
                          </span>
                        ) : dl?.phase === "error" ? (
                          <span className="mset__dl-label">{T.retry}</span>
                        ) : (
                          <span className="mset__dl-label">
                            <OsuIcon name="download" size={14} /> {T.download}
                          </span>
                        )}
                      </button>
                    </div>
                  </div>
                );
              })}
              {mapsFooter}
            </>
          )}
        </div>
      </>
    );

    const usersSearchBody = (
      <>
        <div className="imaps__bar">
          <div className="imaps__search">
            <OsuIcon name="search" size={15} />
            <input
              value={userQuery}
              onChange={(e) => setUserQuery(e.target.value)}
              onKeyDown={(e) => {
                if (e.key !== "Enter") return;
                const q = userQuery.trim();
                if (!q) return;
                if (users.length > 0) openUser(String(users[0].id));
                else openUser(q);
              }}
              placeholder={T.userSearchPh}
              spellCheck={false}
              autoComplete="off"
            />
            {userQuery && (
              <button
                type="button"
                className="imaps__clear"
                aria-label={T.clear}
                onClick={() => setUserQuery("")}
              >
                <OsuIcon name="close" size={12} />
              </button>
            )}
          </div>
          <button
            type="button"
            className="imaps__primary imaps__primary--inline"
            disabled={!userQuery.trim()}
            title={T.openProfileTitle}
            onClick={() => openUser(userQuery)}
          >
            {T.openProfileBtn}
          </button>
        </div>

        <div className="imaps__list">
          {!userDebounced ? (
            <div className="imaps__state">
              <div className="imaps__state-title">{T.userSearchTitle}</div>
              <div className="imaps__state-sub">{T.userSearchSub}</div>
            </div>
          ) : userLoading ? (
            <div className="imaps__state">
              <OsuIcon name="spinner" size={26} />
              <div className="imaps__state-sub">{T.userSearching}</div>
            </div>
          ) : userError ? (
            <div className="imaps__state">
              <div className="imaps__state-title">{T.usersFailed}</div>
              <div className="imaps__state-sub">{userError}</div>
              <button
                type="button"
                className="imaps__primary"
                onClick={() => openUser(userDebounced)}
              >
                {T.openProfileOf(userDebounced)}
              </button>
            </div>
          ) : users.length === 0 && userSearched ? (
            <div className="imaps__state">
              <div className="imaps__state-title">{T.usersEmptyTitle}</div>
              <div className="imaps__state-sub">{T.usersEmptySub}</div>
              <button
                type="button"
                className="imaps__primary"
                onClick={() => openUser(userDebounced)}
              >
                {T.openProfileOf(userDebounced)}
              </button>
            </div>
          ) : (
            users.map((u) => (
              <button
                type="button"
                key={u.id}
                className="urow"
                onClick={() => openUser(String(u.id))}
              >
                <div className="urow__avatar">
                  {u.avatarUrl ? (
                    <img src={u.avatarUrl} alt="" loading="lazy" draggable={false} />
                  ) : (
                    <span>{u.username.slice(0, 1).toUpperCase()}</span>
                  )}
                </div>
                <div className="urow__main">
                  <div className="urow__name">
                    <span className="urow__flag">{flag(u.countryCode)}</span>
                    {u.username}
                    {u.isSupporter && <i className="urow__sup">{T.supporterTag}</i>}
                    {!u.isActive && <i className="urow__off">{T.offlineTag}</i>}
                  </div>
                  <div className="urow__meta">
                    <span>id {u.id}</span>
                    {u.countryCode && <span>{u.countryCode}</span>}
                    {u.globalRank != null && <span>#{fmtInt(u.globalRank)} global</span>}
                    {u.pp != null && Number.isFinite(u.pp) && <span>{u.pp.toFixed(0)} pp</span>}
                  </div>
                </div>
                <div className="urow__side">
                  <span className="urow__pp">
                    {u.pp != null && Number.isFinite(u.pp) ? u.pp.toFixed(0) : "—"}
                    <i>pp</i>
                  </span>
                  <span className="urow__go">{T.profileGo}</span>
                </div>
              </button>
            ))
          )}
        </div>
      </>
    );

    const rankingBody = (
      <>
        <div className="imaps__subbar">
          <div className="imaps__subtabs" role="tablist" aria-label={T.usersTab}>
            <button
              type="button"
              role="tab"
              aria-selected={usersPane === "search"}
              className={`imaps__subtab ${usersPane === "search" ? "is-active" : ""}`}
              onClick={() => {
                setUsersPane("search");
                setUsersView({ kind: "search" });
              }}
            >
              {T.tabSearch}
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={usersPane === "performance"}
              className={`imaps__subtab ${usersPane === "performance" ? "is-active" : ""}`}
              onClick={() => {
                setUsersPane("performance");
                setUsersView({ kind: "search" });
              }}
            >
              Performance
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={usersPane === "score"}
              className={`imaps__subtab ${usersPane === "score" ? "is-active" : ""}`}
              onClick={() => {
                setUsersPane("score");
                setUsersView({ kind: "search" });
              }}
            >
              Score
            </button>
          </div>
          {usersPane === "search" ? (
            <span className="imaps__subbar-label">{T.subSearch}</span>
          ) : (
            <>
              <span className="imaps__subbar-label">
                {usersPane === "performance" ? T.subPerf : T.subScore}
              </span>
              <Dropdown
                className="idd--country"
                value={rankCountry}
                options={countryOptions}
                onChange={setRankCountry}
                ariaLabel={T.countryAria}
                align="right"
              />
            </>
          )}
        </div>

        {usersPane === "search" ? (
          usersSearchBody
        ) : (
          <div className="imaps__list">
            {rankLoading ? (
              <div className="imaps__state">
                <OsuIcon name="spinner" size={26} />
                <div className="imaps__state-sub">{T.rankLoading}</div>
              </div>
            ) : rankError ? (
              <div className="imaps__state">
                <div className="imaps__state-title">{T.rankFailed}</div>
                <div className="imaps__state-sub">{rankError}</div>
                <button
                  type="button"
                  className="imaps__primary"
                  onClick={() => setRankReload((n) => n + 1)}
                >
                  {T.retry}
                </button>
              </div>
            ) : rankUsers.length === 0 ? (
              <div className="imaps__state">
                <div className="imaps__state-title">{T.rankEmptyTitle}</div>
                <div className="imaps__state-sub">{T.rankEmptySub}</div>
              </div>
            ) : (
              <>
                {rankUsers.map((u, i) => {
                  const pos = rankCountry ? u.countryRank ?? i + 1 : u.globalRank ?? i + 1;
                  return (
                    <button
                      type="button"
                      key={`${u.id}-${i}`}
                      className="urow"
                      onClick={() => openUser(String(u.id))}
                    >
                      <span className={`urow__pos ${pos <= 3 ? "is-top" : ""}`}>#{pos}</span>
                      <div className="urow__avatar">
                        {u.avatarUrl ? (
                          <img src={u.avatarUrl} alt="" loading="lazy" draggable={false} />
                        ) : (
                          <span>{u.username.slice(0, 1).toUpperCase()}</span>
                        )}
                      </div>
                      <div className="urow__main">
                        <div className="urow__name">
                          <span className="urow__flag">{flag(u.countryCode)}</span>
                          {u.username}
                          {u.isSupporter && <i className="urow__sup">{T.supporterTag}</i>}
                          {!u.isActive && <i className="urow__off">{T.offlineTag}</i>}
                        </div>
                        <div className="urow__meta">
                          {u.countryCode && <span>{u.countryCode}</span>}
                          {u.globalRank != null && <span>#{fmtInt(u.globalRank)} global</span>}
                          {u.countryRank != null && (
                            <span>
                              #{fmtInt(u.countryRank)} {u.countryCode ?? T.countryAria.toLowerCase()}
                            </span>
                          )}
                          {u.accuracy != null && Number.isFinite(u.accuracy) && (
                            <span>{u.accuracy.toFixed(2)}% acc</span>
                          )}
                          {u.playCount != null && <span>{T.games(fmtInt(u.playCount))}</span>}
                        </div>
                      </div>
                      <div className="urow__side">
                        {usersPane === "score" ? (
                          <>
                            <span className="urow__pp urow__pp--score">
                              {u.rankedScore != null ? fmtCompact(u.rankedScore) : "—"}
                            </span>
                            {u.pp != null && Number.isFinite(u.pp) && (
                              <span className="urow__score-sub">{u.pp.toFixed(0)} pp</span>
                            )}
                          </>
                        ) : (
                          <span className="urow__pp">
                            {u.pp != null && Number.isFinite(u.pp) ? u.pp.toFixed(0) : "—"}
                            <i>pp</i>
                          </span>
                        )}
                        <span className="urow__go">{T.profileGo}</span>
                      </div>
                    </button>
                  );
                })}
                {rankNext != null ? (
                  <button
                    type="button"
                    className="imaps__more"
                    disabled={rankLoadingMore}
                    onClick={() => void runRanking(usersPane, rankCountry, rankNext, true)}
                  >
                    {rankLoadingMore ? T.loadingMore : T.loadMore}
                  </button>
                ) : (
                  <div className="imaps__end">{T.rankEnd}</div>
                )}
              </>
            )}
          </div>
        )}
      </>
    );

    if (mapView) {
      body = (
        <>
          <div className="imaps__top">
            <button type="button" className="imaps__backbtn" onClick={closeMap}>
              <OsuIcon name="back" size={14} /> {T.back}
            </button>
            <div className="imaps__crumb">{T.crumb}</div>
          </div>
          <MapPage
            key={`${mapView.setId}-${mapView.beatmapId ?? 0}`}
            setId={mapView.setId}
            initialBeatmapId={mapView.beatmapId ?? null}
            onBack={closeMap}
            onOpenUrl={openExternal}
            onOpenUser={(user) => {
              setMapView(null);
              setTab("users");
              setUsersPane("search");
              setUsersView({ kind: "profile", user });
            }}
            download={downloads[mapView.setId] ?? null}
            onDownload={(id) => void download(id)}
          />
        </>
      );
    } else {
      body = (
        <>
          <div className="imaps__top">
            <div className="imaps__tabs" role="tablist" aria-label={T.ariaSearch}>
              <button
                type="button"
                role="tab"
                aria-selected={tab === "maps"}
                className={`imaps__tab ${tab === "maps" ? "is-active" : ""}`}
                onClick={() => {
                  setChatOpen(false);
                  setTab("maps");
                  setMapView(null);
                }}
              >
                {T.mapsTab}
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={tab === "users"}
                className={`imaps__tab ${tab === "users" ? "is-active" : ""}`}
                onClick={() => {
                  setChatOpen(false);
                  setTab("users");
                  setMapView(null);
                }}
              >
                {T.usersTab}
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={tab === "profile"}
                className={`imaps__tab ${tab === "profile" ? "is-active" : ""}`}
                onClick={() => {
                  setChatOpen(false);
                  setTab("profile");
                  setMapView(null);
                }}
              >
                {T.myProfileTab}
              </button>
            </div>
            <button
              type="button"
              className="imaps__chat imaps__analyzer"
              title={T.analyzerTitle}
              onClick={() => {
                if (onOpenAnalyzer) {
                  onOpenAnalyzer();
                } else {
                  void api.openAnalyzer();
                  onClose();
                }
              }}
            >
              <svg viewBox="0 0 24 24" width="14" height="14" aria-hidden="true">
                <circle cx="12" cy="12" r="7.2" fill="none" stroke="currentColor" strokeWidth="1.9" />
                <circle cx="12" cy="12" r="2.4" fill="currentColor" />
                <path
                  d="M12 2.2v2.6M12 19.2v2.6M2.2 12h2.6M19.2 12h2.6"
                  stroke="currentColor"
                  strokeWidth="1.9"
                  strokeLinecap="round"
                />
              </svg>
              <span>{T.analyzerBtn}</span>
            </button>
            <button
              type="button"
              className={`imaps__chat ${chatOpen ? "is-active" : ""}`}
              title={T.chatTitle}
              onClick={() => {
                setMapView(null);
                setChatTarget(null);
                setChatOpen((v) => !v);
              }}
            >
              <svg viewBox="0 0 24 24" width="14" height="14" aria-hidden="true">
                <path
                  d="M4 5.5h16a1.5 1.5 0 0 1 1.5 1.5v9a1.5 1.5 0 0 1-1.5 1.5h-8.2L7 21v-3.5H4A1.5 1.5 0 0 1 2.5 16V7A1.5 1.5 0 0 1 4 5.5Z"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.8"
                  strokeLinejoin="round"
                />
                <path d="M7.2 10.4h9.6M7.2 13.6h6" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
              </svg>
              <span>{T.chatBtn}</span>
            </button>
            <button
              type="button"
              className="imaps__user imaps__user--btn"
              title={T.myProfileTab}
              onClick={() => {
                setChatOpen(false);
                setTab("profile");
                setMapView(null);
              }}
            >
              <span className="imaps__user-dot" />
              <span className="imaps__user-name">{oauth.username ?? "osu!"}</span>
              <span className="imaps__user-open">{T.profileWord}</span>
            </button>
            <button
              type="button"
              className="imaps__logout"
              onClick={() => {
                setChatOpen(false);
                void logout();
              }}
            >
              {T.logout}
            </button>
          </div>

          {chatOpen ? (
            <OsuChat
              myId={oauth?.userId ?? null}
              chatTarget={chatTarget}
              onTargetHandled={() => setChatTarget(null)}
              onOpenUser={(user) => {
                setMapView(null);
                setChatOpen(false);
                setTab("users");
                setUsersPane("search");
                setUsersView({ kind: "profile", user, fromChat: true });
              }}
              onOpenLink={(url) => void openChatLink(url)}
            />
          ) : (
            <>
              {tab === "maps" && mapsBody}
          {tab === "users" &&
            (usersView.kind === "profile" ? (
              <UserProfile
                data={profileKey === usersView.user ? profileData : null}
                loading={
                  (profileLoading || profileKey !== usersView.user) &&
                  !(profileKey === usersView.user && profileData)
                }
                error={profileKey === usersView.user ? profileError : null}
                onRetry={() => {
                  if (usersView.kind === "profile") {
                    delete profileCache.current[usersView.user];
                  }
                  setProfileNonce((n) => n + 1);
                }}
                onBack={() => {
                  const fromChat = usersView.kind === "profile" && usersView.fromChat === true;
                  setUsersView({ kind: "search" });
                  if (fromChat) setChatOpen(true);
                }}
                isOwn={
                  (oauth?.userId != null && profileData?.profile.id === oauth.userId) ||
                  (!!oauth?.username &&
                    !!profileData &&
                    profileData.profile.username.toLowerCase() === oauth.username.toLowerCase())
                }
                onWriteMessage={(u) => {
                  setMapView(null);
                  setChatTarget({ id: u.id, username: u.username, nonce: Date.now() });
                  setChatOpen(true);
                }}
                onOpenUrl={openExternal}
                onOpenScore={(s) => {
                  if (s.beatmapsetId != null) {
                    setMapView({ setId: s.beatmapsetId, beatmapId: s.beatmapId });
                  }
                }}
              />
            ) : (
              rankingBody
            ))}
          {tab === "profile" && (
            <UserProfile
              data={profileKey === (ownKey || "me") ? profileData : null}
              loading={
                (profileLoading || profileKey !== (ownKey || "me")) &&
                !(profileKey === (ownKey || "me") && profileData)
              }
              error={profileKey === (ownKey || "me") ? profileError : null}
              onRetry={() => {
                delete profileCache.current[ownKey || "me"];
                setProfileNonce((n) => n + 1);
              }}
              onOpenUrl={openExternal}
              onOpenScore={(s) => {
                if (s.beatmapsetId != null) {
                  setMapView({ setId: s.beatmapsetId, beatmapId: s.beatmapId });
                }
              }}
              isOwn
            />
          )}
            </>
          )}
        </>
      );
    }
  }

  return (
    <div
      className="imaps"
      role="dialog"
      aria-label={T.ariaSearch}
      onPointerDown={(e) => e.stopPropagation()}
    >
      {body}
      {!IS_TAURI && (
        <div className="imaps__preview-note">{T.previewNote}</div>
      )}
    </div>
  );
}
