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
    "Чат открывается с сайта osu! под твоей сессией из браузера — пароль вводить не нужно. Открой osu.ppy.sh в браузере (там ты уже вошёл), нажми F12 → Application → Cookies → https://osu.ppy.sh → скопируй значение cookie osu_session и вставь сюда.",
  cookieLabel: "Cookie osu_session",
  cookiePh: "Вставь значение osu_session…",
  loginBtn: "Войти в чат",
  saving: "Проверяем…",
  loginNote: "Cookie хранится локально в Aura и используется только для запросов к osu.ppy.sh.",
  cookieBad: "Сессия не подошла или истекла — скопируй значение osu_session из браузера ещё раз.",
  errPrefix: "Не удалось загрузить чат",
  errNet: "Не удалось связаться с osu! Проверь интернет и попробуй ещё раз.",
  msgErr: "Не удалось загрузить сообщения",
  sendPh: "Написать сообщение…",
  sendTitle: "Отправить (Enter)",
  cannotMessage: "В этот чат нельзя писать сообщения",
  openProfile: "Открыть профиль",
  sendErr: "Не удалось отправить",
  newMessage: "Новое сообщение",
  newMessageHint: "Напиши первое сообщение — диалог откроется после отправки",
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
    "The chat comes from the osu! website under your browser session — no password needed. Open osu.ppy.sh in your browser (you are already signed in there), press F12 → Application → Cookies → https://osu.ppy.sh → copy the osu_session cookie value and paste it here.",
  cookieLabel: "osu_session cookie",
  cookiePh: "Paste the osu_session value…",
  loginBtn: "Open chat",
  saving: "Checking…",
  loginNote: "The cookie is stored locally in Aura and only used for requests to osu.ppy.sh.",
  cookieBad: "The session was rejected or expired — copy the osu_session cookie from your browser again.",
  errPrefix: "Could not load chat",
  errNet: "Could not reach osu!. Check your connection and try again.",
  msgErr: "Could not load messages",
  sendPh: "Write a message…",
  sendTitle: "Send (Enter)",
  cannotMessage: "You cannot post messages in this chat",
  openProfile: "Open profile",
  sendErr: "Could not send",
  newMessage: "New message",
  newMessageHint: "Write the first message — the conversation opens once it is sent",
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

type TextPart = { text: string; link?: string };

function splitLinks(text: string): TextPart[] {
  const re = /(https?:\/\/[^\s<>"']+|(?:www\.)?osu\.ppy\.sh\/[^\s<>"']+)/gi;
  const out: TextPart[] = [];
  let last = 0;
  let m: RegExpExecArray | null;
  while ((m = re.exec(text))) {
    const rawLink = m[0];
    const trimmed = rawLink.replace(/[.,;:!?)\]]+$/, "");
    if (m.index > last) out.push({ text: text.slice(last, m.index) });
    if (trimmed) {
      out.push({
        text: trimmed,
        link: /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`,
      });
    }
    if (rawLink.length > trimmed.length) out.push({ text: rawLink.slice(trimmed.length) });
    last = m.index + rawLink.length;
  }
  if (last < text.length) out.push({ text: text.slice(last) });
  return out.filter((p) => p.text.length > 0);
}

export type ChatTarget = { id: number; username: string; nonce: number };

export function OsuChat({
  myId,
  onOpenUser,
  onOpenLink,
  chatTarget,
  onTargetHandled,
}: {
  myId: number | null;
  onOpenUser?: (username: string) => void;
  onOpenLink?: (url: string) => void;
  chatTarget?: ChatTarget | null;
  onTargetHandled?: () => void;
}) {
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
  const [cookieInput, setCookieInput] = useState("");
  const [gateError, setGateError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [draft, setDraft] = useState("");
  const [sending, setSending] = useState(false);
  const [sendError, setSendError] = useState<string | null>(null);
  const [newTarget, setNewTarget] = useState<{ id: number; username: string } | null>(null);

  const chSeq = useRef(0);
  const msgSeq = useRef(0);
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
      setGateError(null);
      setError(null);
      setChLoading(false);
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
    void reloadChannels(false);
  }, [nonce, reloadChannels]);

  // Active channel -> load its messages.
  useEffect(() => {
    setDraft("");
    setSendError(null);
    if (active == null) {
      setMessages([]);
      return;
    }
    setMessages([]);
    setMsgError(null);
    void reloadMessages(active, false);
  }, [active, reloadMessages]);

  // Polling while the session is present.
  useEffect(() => {
    if (loginNeeded) return;
    const id = window.setInterval(() => {
      void reloadChannels(true);
      if (active != null) void reloadMessages(active, true);
    }, 12000);
    return () => window.clearInterval(id);
  }, [loginNeeded, active, reloadChannels, reloadMessages]);

  // Opened from a profile's "Message" button: jump to the existing PM with the
  // player or start a new conversation.
  useEffect(() => {
    if (!chatTarget || chLoading) return;
    const found = channels.find(
      (c) => c.type === "PM" && Array.isArray(c.users) && c.users.includes(chatTarget.id),
    );
    if (found) {
      setNewTarget(null);
      setActive(found.channelId);
    } else {
      setNewTarget({ id: chatTarget.id, username: chatTarget.username });
      setActive(null);
    }
    onTargetHandled?.();
  }, [chatTarget, chLoading, channels, onTargetHandled]);

  // Keep the newest message in view.
  useEffect(() => {
    const el = listRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [messages, active]);

  const saveCookie = useCallback(async () => {
    const value = cookieInput.trim();
    if (!value) return;
    setSaving(true);
    setGateError(null);
    try {
      await api.osuChatSetCookie(value);
      const list = await api.osuChatChannels();
      setChannels(list);
      setActive((cur) => {
        if (cur != null && list.some((c) => c.channelId === cur)) return cur;
        return list[0]?.channelId ?? null;
      });
      setLoginNeeded(false);
      setCookieInput("");
      setError(null);
      setChLoading(false);
      setGateError(null);
    } catch (e) {
      const raw = rawErr(e);
      if (raw.includes("CHAT_LOGIN")) {
        setGateError(T.cookieBad);
      } else {
        setGateError(errorText(raw, T));
      }
    } finally {
      setSaving(false);
    }
  }, [cookieInput, T]);

  const sendMessage = useCallback(async () => {
    const text = draft.trim();
    if (!text || sending) return;
    if (active == null && !newTarget) return;
    setSending(true);
    setSendError(null);
    try {
      if (newTarget) {
        const res = await api.osuChatNew(newTarget.id, text);
        setDraft("");
        setNewTarget(null);
        if (res.channelId > 0) {
          setActive(res.channelId);
        } else if (res.message) {
          setMessages((prev) => [...prev, res.message]);
        }
        await reloadChannels(true);
        return;
      }
      const m = await api.osuChatSend(active!, text);
      setMessages((prev) => (prev.some((x) => x.id === m.id) ? prev : [...prev, m]));
      setDraft("");
      setChannels((prev) =>
        prev.map((c) =>
          c.channelId === active
            ? {
                ...c,
                lastMessageId: Math.max(c.lastMessageId, m.id),
                lastReadId: Math.max(c.lastReadId, m.id),
                unread: false,
              }
            : c,
        ),
      );
    } catch (e) {
      const raw = rawErr(e);
      if (raw.includes("CHAT_LOGIN")) {
        setLoginNeeded(true);
      } else {
        setSendError(`${T.sendErr}: ${errorText(raw, T)}`);
      }
    } finally {
      setSending(false);
    }
  }, [draft, active, sending, newTarget, reloadChannels, T]);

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
          <label className="ichat__cookie-label" htmlFor="ichat-cookie">
            {T.cookieLabel}
          </label>
          <textarea
            id="ichat-cookie"
            className="ichat__cookie-input"
            value={cookieInput}
            spellCheck={false}
            autoComplete="off"
            placeholder={T.cookiePh}
            onChange={(e) => setCookieInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) {
                e.preventDefault();
                void saveCookie();
              }
            }}
          />
          {gateError && <div className="ichat__gate-err">{gateError}</div>}
          <button
            type="button"
            className="ichat__login"
            disabled={saving || !cookieInput.trim()}
            onClick={() => void saveCookie()}
          >
            {saving ? T.saving : T.loginBtn}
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

  const canWrite = newTarget != null || (activeChannel?.canMessage ?? false);
  const composer = (
    <>
      {sendError && <div className="ichat__senderr">{sendError}</div>}
      {canWrite ? (
        <form
          className="ichat__composer"
          onSubmit={(e) => {
            e.preventDefault();
            void sendMessage();
          }}
        >
          <textarea
            className="ichat__input"
            value={draft}
            rows={1}
            maxLength={450}
            spellCheck={false}
            placeholder={T.sendPh}
            onChange={(e) => {
              setDraft(e.target.value);
              if (sendError) setSendError(null);
            }}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey) {
                e.preventDefault();
                void sendMessage();
              }
            }}
          />
          <button
            type="submit"
            className="ichat__send"
            disabled={sending || !draft.trim()}
            title={T.sendTitle}
            aria-label={T.sendTitle}
          >
            <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M21.5 2.5 11 13" />
              <path d="M21.5 2.5 15 21l-4-8-8-4 18.5-6.5Z" />
            </svg>
          </button>
        </form>
      ) : activeChannel ? (
        <div className="ichat__cannot">{T.cannotMessage}</div>
      ) : null}
    </>
  );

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
              onClick={() => {
                setNewTarget(null);
                setSendError(null);
                setActive(c.channelId);
              }}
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
        {newTarget ? (
          <>
            <div className="ichat__head">
              <span className="ichat__ava ichat__ava--sm">
                <span className="ichat__ava-fallback">{initial(newTarget.username)}</span>
              </span>
              <span className="ichat__head-text">
                <span className="ichat__head-name">{newTarget.username}</span>
                <span className="ichat__head-sub">{T.newMessage}</span>
              </span>
            </div>
            <div className="ichat__messages">
              <div className="ichat__empty">{T.newMessageHint}</div>
            </div>
            {composer}
          </>
        ) : activeChannel ? (
          <>
            <div className="ichat__head">
              {activeChannel.type === "PM" && onOpenUser ? (
                <button
                  type="button"
                  className="ichat__head-btn"
                  title={T.openProfile}
                  onClick={() => onOpenUser(activeChannel.name)}
                >
                  <span className="ichat__ava ichat__ava--sm">
                    {activeChannel.icon ? (
                      <img src={activeChannel.icon} alt="" draggable={false} />
                    ) : (
                      <span className="ichat__ava-fallback">{initial(activeChannel.name)}</span>
                    )}
                  </span>
                  <span className="ichat__head-text">
                    <span className="ichat__head-name">{channelLabel(activeChannel)}</span>
                    <span className="ichat__head-sub">
                      {activeChannel.description || T.privateMsg}
                    </span>
                  </span>
                </button>
              ) : (
                <>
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
                </>
              )}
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
                  {onOpenUser && m.senderName && m.senderName !== "osu!" ? (
                    <button
                      type="button"
                      className="ichat__msg-ava ichat__ava-link"
                      title={T.openProfile}
                      onClick={() => onOpenUser(m.senderName)}
                    >
                      {m.avatarUrl ? (
                        <img src={m.avatarUrl} alt="" draggable={false} />
                      ) : (
                        <span className="ichat__ava-fallback">{initial(m.senderName)}</span>
                      )}
                    </button>
                  ) : (
                    <span className="ichat__msg-ava">
                      {m.avatarUrl ? (
                        <img src={m.avatarUrl} alt="" draggable={false} />
                      ) : (
                        <span className="ichat__ava-fallback">{initial(m.senderName)}</span>
                      )}
                    </span>
                  )}
                  <div className="ichat__msg-body">
                    <div className="ichat__msg-top">
                      {onOpenUser && m.senderName && m.senderName !== "osu!" ? (
                        <button
                          type="button"
                          className="ichat__msg-name ichat__userlink"
                          style={m.colour ? { color: m.colour } : undefined}
                          title={T.openProfile}
                          onClick={() => onOpenUser(m.senderName)}
                        >
                          {m.senderName}
                        </button>
                      ) : (
                        <span className="ichat__msg-name" style={m.colour ? { color: m.colour } : undefined}>
                          {m.senderName}
                        </span>
                      )}
                      <span className="ichat__msg-time">{fmtTime(m.timestamp)}</span>
                    </div>
                    <div className="ichat__msg-text">
                      {m.action ? "* " : ""}
                      {splitLinks(m.content).map((p, i) =>
                        p.link && onOpenLink ? (
                          <a
                            key={i}
                            href={p.link}
                            className="ichat__link"
                            onClick={(e) => {
                              e.preventDefault();
                              onOpenLink(p.link!);
                            }}
                          >
                            {p.text}
                          </a>
                        ) : (
                          <span key={i}>{p.text}</span>
                        ),
                      )}
                    </div>
                  </div>
                </div>
              ))}
            </div>
            {composer}
          </>
        ) : (
          <div className="ichat__empty">{T.pick}</div>
        )}
      </div>
    </div>
  );
}
