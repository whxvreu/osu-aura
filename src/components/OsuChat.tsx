import { useCallback, useEffect, useRef, useState } from "react";
import { api } from "../api";
import { dict, useLang } from "../i18n";
import type { ChatChannel, ChatMessage } from "../types";

const RU = {
  chats: "Чаты",
  refresh: "Обновить",
  noChannels: "Пока нет чатов",
  pick: "Выбери чат слева",
  noMessages: "Сообщений пока нет",
  privateMsg: "личные сообщения",
  publicChan: "публичный канал",
  loadingChat: "Загружаем чат…",
  retry: "Повторить",
  loginTitle: "Вход в чат osu!",
  loginText:
    "Чат открывается с сайта osu!. Один раз войди в свой аккаунт в отдельном окне — сессия сохранится в Aura, и твои сообщения из чата сайта появятся прямо в острове.",
  loginBtn: "Войти в osu!",
  loginNote: "Окно входа открывается автоматически поверх игры и закрывается само после входа.",
  errPrefix: "Не удалось загрузить чат",
  errNet: "Не удалось связаться с osu! Проверь интернет и попробуй ещё раз.",
  msgErr: "Не удалось загрузить сообщения",
};

const EN = {
  chats: "Chats",
  refresh: "Refresh",
  noChannels: "No conversations yet",
  pick: "Pick a chat on the left",
  noMessages: "No messages yet",
  privateMsg: "private messages",
  publicChan: "public channel",
  loadingChat: "Loading chat…",
  retry: "Retry",
  loginTitle: "Sign in to osu! chat",
  loginText:
    "The chat comes from the osu! website. Sign in to your account once in the window that opens — the session stays in Aura and your site chat messages appear right in the island.",
  loginBtn: "Sign in to osu!",
  loginNote: "The sign-in window opens automatically above the game and closes itself once you are signed in.",
  errPrefix: "Could not load chat",
  errNet: "Could not reach osu!. Check your connection and try again.",
  msgErr: "Could not load messages",
};

function fmtTime(iso: string): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const h = String(d.getHours()).padStart(2, "0");
  const m = String(d.getMinutes()).padStart(2, "0");
  return `${h}:${m}`;
}

function initial(name: string): string {
  const s = (name || "?").replace(/^#/, "").trim();
  return s ? s.slice(0, 1).toUpperCase() : "?";
}

function channelLabel(c: ChatChannel): string {
  if (c.type === "public" && c.name && !c.name.startsWith("#")) return `#${c.name}`;
  return c.name || "osu!";
}

function rawErr(e: unknown): string {
  return String(e ?? "").replace(/^Error:\s*/i, "");
}

function errorText(raw: string, T: typeof RU): string {
  if (!raw || /network|fetch|timeout|timed out|таймаут/i.test(raw)) return T.errNet;
  if (/^(сеть|сеть:)/i.test(raw) || /bridge|мост/i.test(raw)) return T.errNet;
  return raw;
}

export function OsuChat({ myId }: { myId: number | null }) {
  const lang = useLang();
  const T = dict(lang, RU, EN);

  const [channels, setChannels] = useState<ChatChannel[]>([]);
  const [chLoading, setChLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [loginNeeded, setLoginNeeded] = useState(false);
  const [active, setActive] = useState<number | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [msgLoading, setMsgLoading] = useState(false);
  const [msgError, setMsgError] = useState<string | null>(null);
  const [nonce, setNonce] = useState(0);

  const chSeq = useRef(0);
  const msgSeq = useRef(0);
  const loginWinRef = useRef(false);
  const listRef = useRef<HTMLDivElement>(null);

  const reloadChannels = useCallback(async (silent: boolean) => {
    const my = ++chSeq.current;
    if (!silent) {
      setChLoading(true);
      setError(null);
    }
    try {
      const list = await api.osuChatChannels();
      if (my !== chSeq.current) return;
      setChannels(list);
      setLoginNeeded(false);
      setError(null);
      setChLoading(false);
      if (loginWinRef.current) {
        loginWinRef.current = false;
        void api.chatLoginClose();
      }
      setActive((cur) => {
        if (cur != null && list.some((c) => c.channelId === cur)) return cur;
        return list[0]?.channelId ?? null;
      });
    } catch (e) {
      if (my !== chSeq.current) return;
      const raw = rawErr(e);
      if (raw.includes("CHAT_LOGIN")) {
        setLoginNeeded(true);
        setChLoading(false);
        setError(null);
        return;
      }
      if (!silent) {
        setError(raw);
        setChLoading(false);
      }
    }
  }, []);

  const reloadMessages = useCallback(async (channelId: number, silent: boolean) => {
    const my = ++msgSeq.current;
    if (!silent) {
      setMsgLoading(true);
      setMsgError(null);
    }
    try {
      const list = await api.osuChatMessages(channelId);
      if (my !== msgSeq.current) return;
      setMessages(list);
      setMsgLoading(false);
      setMsgError(null);
    } catch (e) {
      if (my !== msgSeq.current) return;
      if (!silent) {
        setMsgError(rawErr(e));
        setMsgLoading(false);
      }
    }
  }, []);

  // Initial load (+ manual refresh).
  useEffect(() => {
    loginWinRef.current = false;
    void reloadChannels(false);
  }, [nonce, reloadChannels]);

  // Active channel -> load its messages.
  useEffect(() => {
    if (active == null) {
      setMessages([]);
      return;
    }
    setMessages([]);
    setMsgError(null);
    void reloadMessages(active, false);
  }, [active, reloadMessages]);

  // Polling: fast while waiting for the website sign-in, slow otherwise.
  useEffect(() => {
    const delay = loginNeeded ? 2500 : 12000;
    const id = window.setInterval(() => {
      void reloadChannels(true);
      if (!loginNeeded && active != null) void reloadMessages(active, true);
    }, delay);
    return () => window.clearInterval(id);
  }, [loginNeeded, active, reloadChannels, reloadMessages]);

  // Keep the newest message in view.
  useEffect(() => {
    const el = listRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [messages, active]);

  const openLogin = useCallback(async () => {
    loginWinRef.current = true;
    try {
      await api.chatLoginOpen();
    } catch (e) {
      loginWinRef.current = false;
      setLoginNeeded(false);
      setError(rawErr(e));
    }
  }, []);

  // First time the chat is opened without an osu! website session, pop the
  // sign-in window automatically; it closes itself once the login succeeds.
  const autoOpenedRef = useRef(false);
  useEffect(() => {
    if (loginNeeded && !autoOpenedRef.current) {
      autoOpenedRef.current = true;
      void openLogin();
    }
  }, [loginNeeded, openLogin]);

  const activeChannel = channels.find((c) => c.channelId === active) ?? null;

  if (loginNeeded) {
    return (
      <div className="ichat ichat--gate">
        <div className="ichat__gate">
          <div className="ichat__gate-ico" aria-hidden="true">
            <svg viewBox="0 0 24 24" width="26" height="26">
              <path
                d="M4 5.5h16a1.5 1.5 0 0 1 1.5 1.5v9a1.5 1.5 0 0 1-1.5 1.5h-8.2L7 21v-3.5H4A1.5 1.5 0 0 1 2.5 16V7A1.5 1.5 0 0 1 4 5.5Z"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.7"
                strokeLinejoin="round"
              />
              <path d="M7.2 10.4h9.6M7.2 13.6h6" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" />
            </svg>
          </div>
          <h4>{T.loginTitle}</h4>
          <p>{T.loginText}</p>
          <button type="button" className="ichat__login" onClick={() => void openLogin()}>
            {T.loginBtn}
          </button>
          <div className="ichat__gate-note">{T.loginNote}</div>
        </div>
      </div>
    );
  }

  if (chLoading && channels.length === 0) {
    return (
      <div className="ichat ichat--gate">
        <div className="imaps__state">
          <svg className="imaps__spin" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
            <path d="M12 3a9 9 0 1 0 9 9" />
          </svg>
          <div className="imaps__state-sub">{T.loadingChat}</div>
        </div>
      </div>
    );
  }

  if (error && channels.length === 0) {
    return (
      <div className="ichat ichat--gate">
        <div className="imaps__state">
          <div className="imaps__state-title">{T.errPrefix}</div>
          <div className="imaps__state-sub">{errorText(error, T)}</div>
          <button type="button" className="imaps__primary" onClick={() => setNonce((n) => n + 1)}>
            {T.retry}
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="ichat">
      <div className="ichat__side">
        <div className="ichat__side-head">
          <span>{T.chats}</span>
          <button
            type="button"
            className="ichat__refresh"
            title={T.refresh}
            onClick={() => {
              void reloadChannels(true);
              if (active != null) void reloadMessages(active, false);
            }}
          >
            <svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M20 11a8 8 0 0 0-14.6-4.4M4 4v4h4M4 13a8 8 0 0 0 14.6 4.4M20 20v-4h-4" />
            </svg>
          </button>
        </div>
        <div className="ichat__channels">
          {channels.length === 0 && <div className="ichat__empty">{T.noChannels}</div>}
          {channels.map((c) => (
            <button
              key={c.channelId}
              type="button"
              className={`ichat__chan ${c.channelId === active ? "is-active" : ""}`}
              onClick={() => setActive(c.channelId)}
            >
              <span className="ichat__ava">
                {c.icon ? (
                  <img src={c.icon} alt="" draggable={false} />
                ) : (
                  <span className="ichat__ava-fallback">{c.type === "PM" ? initial(c.name) : "#"}</span>
                )}
              </span>
              <span className="ichat__chan-body">
                <span className="ichat__chan-name">{channelLabel(c)}</span>
                <span className="ichat__chan-sub">
                  {c.type === "PM" ? T.privateMsg : c.type === "public" ? T.publicChan : c.type}
                </span>
              </span>
              {c.unread && c.channelId !== active && <span className="ichat__unread" />}
            </button>
          ))}
        </div>
      </div>
      <div className="ichat__main">
        {activeChannel ? (
          <>
            <div className="ichat__head">
              <span className="ichat__ava ichat__ava--sm">
                {activeChannel.icon ? (
                  <img src={activeChannel.icon} alt="" draggable={false} />
                ) : (
                  <span className="ichat__ava-fallback">
                    {activeChannel.type === "PM" ? initial(activeChannel.name) : "#"}
                  </span>
                )}
              </span>
              <span className="ichat__head-text">
                <span className="ichat__head-name">{channelLabel(activeChannel)}</span>
                <span className="ichat__head-sub">
                  {activeChannel.description ||
                    (activeChannel.type === "PM"
                      ? T.privateMsg
                      : activeChannel.type === "public"
                        ? T.publicChan
                        : activeChannel.type)}
                </span>
              </span>
            </div>
            <div className="ichat__messages" ref={listRef}>
              {msgLoading && messages.length === 0 && (
                <div className="ichat__empty">
                  <svg className="imaps__spin" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
                    <path d="M12 3a9 9 0 1 0 9 9" />
                  </svg>
                </div>
              )}
              {msgError && messages.length === 0 && !msgLoading && (
                <div className="ichat__empty">
                  <div>{T.msgErr}</div>
                  <button
                    type="button"
                    className="imaps__primary"
                    onClick={() => active != null && void reloadMessages(active, false)}
                  >
                    {T.retry}
                  </button>
                </div>
              )}
              {!msgLoading && !msgError && messages.length === 0 && <div className="ichat__empty">{T.noMessages}</div>}
              {messages.map((m) => (
                <div
                  key={m.id}
                  className={`ichat__msg ${m.action ? "is-action" : ""} ${myId != null && m.senderId === myId ? "is-me" : ""}`}
                >
                  <span className="ichat__msg-ava">
                    {m.avatarUrl ? (
                      <img src={m.avatarUrl} alt="" draggable={false} />
                    ) : (
                      <span className="ichat__ava-fallback">{initial(m.senderName)}</span>
                    )}
                  </span>
                  <div className="ichat__msg-body">
                    <div className="ichat__msg-top">
                      <span className="ichat__msg-name" style={m.colour ? { color: m.colour } : undefined}>
                        {m.senderName}
                      </span>
                      <span className="ichat__msg-time">{fmtTime(m.timestamp)}</span>
                    </div>
                    <div className="ichat__msg-text">{m.action ? `* ${m.content}` : m.content}</div>
                  </div>
                </div>
              ))}
            </div>
          </>
        ) : (
          <div className="ichat__empty">{T.pick}</div>
        )}
      </div>
    </div>
  );
}
