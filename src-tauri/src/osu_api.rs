use crate::hub::AppState;
use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::fs;
use std::io::{Read, Write};
use std::net::TcpListener;
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicBool, Ordering};
use std::time::{Duration, Instant, SystemTime, UNIX_EPOCH};
use tauri::{AppHandle, Emitter, Manager};

const REDIRECT_URI: &str = "http://127.0.0.1:17372/callback";
const AUTHORIZE_URL: &str = "https://osu.ppy.sh/oauth/authorize";
const TOKEN_URL: &str = "https://osu.ppy.sh/oauth/token";
const API_BASE: &str = "https://osu.ppy.sh/api/v2";
const OAUTH_SCOPE: &str = "public identify";
const USER_AGENT: &str = "osu-aura/0.1 (+https://github.com/whxvreu/osu-aura)";
const BROWSER_UA: &str = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/159.0.0.0 Safari/537.36";

static AUTH_RUNNING: AtomicBool = AtomicBool::new(false);
/// Generation of the active callback listener; every new login or credential
/// change bumps it, which makes any older listener thread exit and free the port.
static AUTH_GEN: std::sync::atomic::AtomicU64 = std::sync::atomic::AtomicU64::new(1);
static AUTH_URL: std::sync::Mutex<Option<String>> = std::sync::Mutex::new(None);

fn invalidate_auth_attempt() {
    AUTH_GEN.fetch_add(1, Ordering::SeqCst);
    AUTH_RUNNING.store(false, Ordering::SeqCst);
    if let Ok(mut guard) = AUTH_URL.lock() {
        *guard = None;
    }
}

fn auth_gen_is(gen: u64) -> bool {
    AUTH_GEN.load(Ordering::SeqCst) == gen
}
/// Set once Cloudflare blocks a direct HTTP call; all further API calls then go
/// through a hidden WebView2 window (real Chromium) instead.
static USE_BRIDGE: AtomicBool = AtomicBool::new(false);

#[derive(Clone, Serialize, Deserialize, Default, Debug)]
pub struct OAuthData {
    #[serde(default)]
    pub client_id: String,
    #[serde(default)]
    pub client_secret: String,
    #[serde(default)]
    pub access_token: Option<String>,
    #[serde(default)]
    pub refresh_token: Option<String>,
    #[serde(default)]
    pub expires_at: Option<u64>,
    #[serde(default)]
    pub username: Option<String>,
    #[serde(default)]
    pub user_id: Option<u64>,
}

#[derive(Clone, Serialize, Default, Debug)]
#[serde(rename_all = "camelCase")]
pub struct OAuthStatus {
    pub has_credentials: bool,
    pub logged_in: bool,
    pub username: Option<String>,
    pub user_id: Option<u64>,
    pub authorizing: bool,
    pub client_id: String,
    pub has_secret: bool,
}

#[derive(Clone, Serialize)]
#[serde(rename_all = "camelCase")]
struct DownloadUpdate {
    set_id: u64,
    phase: &'static str,
    received: u64,
    total: u64,
    error: Option<String>,
}

pub fn load_oauth(path: &Path) -> OAuthData {
    fs::read_to_string(path)
        .ok()
        .and_then(|s| serde_json::from_str::<OAuthData>(&s).ok())
        .unwrap_or_default()
}

fn save_oauth(state: &AppState) {
    let data = state.oauth.lock().map(|d| d.clone()).unwrap_or_default();
    if let Ok(s) = serde_json::to_string_pretty(&data) {
        if let Some(parent) = state.oauth_path.parent() {
            let _ = fs::create_dir_all(parent);
        }
        let _ = fs::write(&state.oauth_path, s);
    }
}

fn now_secs() -> u64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_secs())
        .unwrap_or(0)
}

fn status_of(state: &AppState) -> OAuthStatus {
    let d = state.oauth.lock().map(|d| d.clone()).unwrap_or_default();
    OAuthStatus {
        has_credentials: !d.client_id.trim().is_empty() && !d.client_secret.trim().is_empty(),
        logged_in: d.access_token.is_some() || d.refresh_token.is_some(),
        username: d.username.clone(),
        user_id: d.user_id,
        authorizing: AUTH_RUNNING.load(Ordering::SeqCst),
        client_id: d.client_id.clone(),
        has_secret: !d.client_secret.trim().is_empty(),
    }
}

fn agent() -> ureq::Agent {
    let connector = ureq::native_tls::TlsConnector::new().ok();
    let mut builder = ureq::builder()
        .timeout(Duration::from_secs(25))
        .user_agent(USER_AGENT);
    if let Some(c) = connector {
        builder = builder.tls_connector(std::sync::Arc::new(c));
    }
    builder.build()
}

fn url_encode(s: &str) -> String {
    let mut out = String::new();
    for b in s.bytes() {
        if b.is_ascii_alphanumeric() || matches!(b, b'-' | b'_' | b'.' | b'~') {
            out.push(b as char);
        } else {
            out.push_str(&format!("%{b:02X}"));
        }
    }
    out
}

fn url_decode(s: &str) -> String {
    let bytes = s.as_bytes();
    let mut out: Vec<u8> = Vec::with_capacity(bytes.len());
    let mut i = 0;
    while i < bytes.len() {
        if bytes[i] == b'%' && i + 2 < bytes.len() {
            if let Ok(v) = u8::from_str_radix(&s[i + 1..i + 3], 16) {
                out.push(v);
                i += 3;
                continue;
            }
        }
        if bytes[i] == b'+' {
            out.push(b' ');
        } else {
            out.push(bytes[i]);
        }
        i += 1;
    }
    String::from_utf8_lossy(&out).to_string()
}

pub fn open_in_default_browser(url: &str) {
    #[cfg(windows)]
    {
        shell_open(url);
    }
    #[cfg(not(windows))]
    {
        let _ = std::process::Command::new("xdg-open").arg(url).spawn();
    }
}

/// Opens a URL or file with the system default handler (no cmd.exe quoting pitfalls).
#[cfg(windows)]
pub fn shell_open(target: &str) {
    use windows_sys::Win32::UI::Shell::ShellExecuteW;
    let op: Vec<u16> = "open\0".encode_utf16().collect();
    let file: Vec<u16> = target.encode_utf16().chain(std::iter::once(0)).collect();
    unsafe {
        ShellExecuteW(
            std::ptr::null_mut(),
            op.as_ptr(),
            file.as_ptr(),
            std::ptr::null(),
            std::ptr::null(),
            1,
        );
    }
}

fn is_cloudflare_page(body: &str) -> bool {
    is_cloudflare_text(body)
}

fn is_cloudflare_text(body: &str) -> bool {
    let head = &body[..body.len().min(4096)];
    head.contains("Just a moment")
        || head.contains("Attention Required")
        || head.contains("cf-chl")
        || head.contains("challenge-platform")
        || head.contains("You have been blocked")
}

fn read_body(resp: ureq::Response) -> Result<(u16, String, String), String> {
    let status = resp.status();
    let ctype = resp.content_type().to_ascii_lowercase();
    let mut s = String::new();
    let mut reader = resp.into_reader();
    reader
        .by_ref()
        .take(16 * 1024 * 1024)
        .read_to_string(&mut s)
        .map_err(|e| format!("Чтение ответа: {e}"))?;
    Ok((status, ctype, s))
}

fn oauth_error_message(v: &serde_json::Value) -> String {
    let code = v.get("error").and_then(|x| x.as_str()).unwrap_or("");
    let desc = v
        .get("error_description")
        .or_else(|| v.get("hint"))
        .or_else(|| v.get("message"))
        .and_then(|x| x.as_str())
        .unwrap_or("");
    match code {
        "invalid_client" => {
            "osu! не принял ключи (invalid_client). Проверь в приложении OAuth: Callback URL = http://127.0.0.1:17372/callback, а также Client ID и Client Secret.".to_string()
        }
        "invalid_grant" => {
            "код авторизации устарел или уже использован — нажми «Открыть ссылку ещё раз» и войди заново".to_string()
        }
        _ if !desc.is_empty() => desc.to_string(),
        _ if !code.is_empty() => code.to_string(),
        _ => "нет access_token".to_string(),
    }
}

fn parse_oauth_token(status: u16, body: &str) -> Result<serde_json::Value, String> {
    let v: serde_json::Value = serde_json::from_str(body)
        .map_err(|e| format!("Разбор ответа OAuth (HTTP {status}): {e}"))?;
    if v.get("access_token").is_none() {
        return Err(format!("OAuth: {}", oauth_error_message(&v)));
    }
    Ok(v)
}

fn token_request(app: &AppHandle, form: &[(&str, &str)]) -> Result<serde_json::Value, String> {
    if !USE_BRIDGE.load(Ordering::Relaxed) {
        match agent()
            .post(TOKEN_URL)
            .set("Accept", "application/json")
            .send_form(form)
        {
            Ok(resp) => {
                let (status, _ctype, body) = read_body(resp)?;
                if !is_cloudflare_page(&body) {
                    return parse_oauth_token(status, &body);
                }
            }
            Err(ureq::Error::Status(code, r)) => {
                let (_, _, body) = read_body(r).unwrap_or((code, String::new(), String::new()));
                if !is_cloudflare_page(&body) {
                    let msg = serde_json::from_str::<serde_json::Value>(&body)
                        .map(|v| oauth_error_message(&v))
                        .unwrap_or_else(|_| format!("HTTP {code}"));
                    return Err(format!("OAuth: {msg}"));
                }
            }
            Err(e) => return Err(format!("Запрос токена: {e}")),
        }
        // Cloudflare blocked the plain HTTP client — switch to the Chromium bridge.
        USE_BRIDGE.store(true, Ordering::Relaxed);
    }
    let body = form
        .iter()
        .map(|(k, v)| format!("{}={}", url_encode(k), url_encode(v)))
        .collect::<Vec<_>>()
        .join("&");
    let headers = vec![
        ("Accept".to_string(), "application/json".to_string()),
        (
            "Content-Type".to_string(),
            "application/x-www-form-urlencoded".to_string(),
        ),
    ];
    let (status, text) = bridge::request(app, TOKEN_URL, "POST", headers, Some(body))?;
    if is_cloudflare_page(&text) {
        return Err(
            "osu! OAuth: Cloudflare не пропустил запрос даже через браузерный движок. Попробуй позже или смени сеть/VPN."
                .into(),
        );
    }
    parse_oauth_token(status, &text)
}

fn fetch_me(app: &AppHandle, token: &str) -> (Option<String>, Option<u64>) {
    let url = format!("{API_BASE}/me");
    let headers = vec![
        ("Authorization".to_string(), format!("Bearer {token}")),
        ("Accept".to_string(), "application/json".to_string()),
    ];
    let mut text: Option<String> = None;
    if !USE_BRIDGE.load(Ordering::Relaxed) {
        let req = agent()
            .get(&url)
            .set("Authorization", &format!("Bearer {token}"))
            .set("Accept", "application/json");
        match req.call() {
            Ok(resp) => {
                if let Ok((_, _, body)) = read_body(resp) {
                    if !is_cloudflare_page(&body) {
                        text = Some(body);
                    }
                }
            }
            Err(ureq::Error::Status(_, r)) => {
                if let Ok((_, _, body)) = read_body(r) {
                    if !is_cloudflare_page(&body) {
                        text = Some(body);
                    }
                }
            }
            Err(_) => {}
        }
    }
    if text.is_none() {
        text = bridge::request(app, &url, "GET", headers, None)
            .ok()
            .map(|(_, t)| t);
    }
    let Some(body) = text else {
        return (None, None);
    };
    match serde_json::from_str::<serde_json::Value>(&body) {
        Ok(v) => (
            v.get("username")
                .and_then(|x| x.as_str())
                .map(|s| s.to_string()),
            v.get("id").and_then(|x| x.as_u64()),
        ),
        Err(_) => (None, None),
    }
}

fn apply_token_response(data: &mut OAuthData, v: &serde_json::Value) {
    if let Some(tok) = v.get("access_token").and_then(|x| x.as_str()) {
        data.access_token = Some(tok.to_string());
    }
    if let Some(rt) = v.get("refresh_token").and_then(|x| x.as_str()) {
        data.refresh_token = Some(rt.to_string());
    }
    let expires_in = v.get("expires_in").and_then(|x| x.as_u64()).unwrap_or(3600);
    data.expires_at = Some(now_secs() + expires_in);
}

/// Returns a valid access token, refreshing it if needed.
fn ensure_token(app: &AppHandle, state: &AppState, force_refresh: bool) -> Result<String, String> {
    let data = state.oauth.lock().map(|d| d.clone()).unwrap_or_default();
    if data.client_id.trim().is_empty() || data.client_secret.trim().is_empty() {
        return Err("OAuth не настроен: нужны Client ID и Client Secret".into());
    }
    if !force_refresh {
        if let Some(tok) = &data.access_token {
            let fresh = data.expires_at.map(|e| e > now_secs() + 60).unwrap_or(true);
            if fresh {
                return Ok(tok.clone());
            }
        }
    }
    let Some(refresh) = data.refresh_token.clone() else {
        return Err("Требуется вход через браузер".into());
    };
    let v = token_request(app, &[
        ("client_id", data.client_id.trim()),
        ("client_secret", data.client_secret.trim()),
        ("grant_type", "refresh_token"),
        ("refresh_token", refresh.as_str()),
        ("scope", OAUTH_SCOPE),
    ])?;
    let mut updated = data.clone();
    apply_token_response(&mut updated, &v);
    if updated.username.is_none() {
        if let Some(tok) = &updated.access_token {
            let (name, id) = fetch_me(app, tok);
            updated.username = name;
            updated.user_id = id;
        }
    }
    if let Ok(mut guard) = state.oauth.lock() {
        *guard = updated.clone();
    }
    save_oauth(state);
    updated.access_token.ok_or_else(|| "OAuth: нет токена".into())
}

fn emit_auth_changed(app: &AppHandle) {
    let state = app.state::<AppState>();
    let _ = app.emit("oauth-changed", status_of(&state));
}

fn exchange_code(app: AppHandle, code: String, gen: u64) {
    let state = app.state::<AppState>();
    let data = state.oauth.lock().map(|d| d.clone()).unwrap_or_default();
    let v = match token_request(&app, &[
        ("client_id", data.client_id.trim()),
        ("client_secret", data.client_secret.trim()),
        ("grant_type", "authorization_code"),
        ("code", code.as_str()),
        ("redirect_uri", REDIRECT_URI),
        ("scope", OAUTH_SCOPE),
    ]) {
        Ok(v) => v,
        Err(e) => {
            if auth_gen_is(gen) {
                AUTH_RUNNING.store(false, Ordering::SeqCst);
                let _ = app.emit("oauth-error", e);
                emit_auth_changed(&app);
            }
            return;
        }
    };
    if !auth_gen_is(gen) {
        return;
    }
    let mut updated = data.clone();
    apply_token_response(&mut updated, &v);
    if let Some(tok) = &updated.access_token {
        let (name, id) = fetch_me(&app, tok);
        updated.username = name;
        updated.user_id = id;
    }
    if !auth_gen_is(gen) {
        return;
    }
    if let Ok(mut guard) = state.oauth.lock() {
        *guard = updated;
    }
    save_oauth(&state);
    finish_auth_attempt(&app, gen, true);
}

fn respond(stream: &mut std::net::TcpStream, status: &str, html: &str) {
    let body = format!(
        "<!doctype html><html><head><meta charset=\"utf-8\"><title>Aura</title></head><body style=\"margin:0;background:#0b0b0f;color:#fff;font-family:system-ui,sans-serif;display:flex;align-items:center;justify-content:center;height:100vh;text-align:center\"><div><h2 style=\"margin:0 0 8px\">osu! Aura</h2><p style=\"margin:0 0 18px;color:rgba(255,255,255,.65)\">{html}</p><button onclick=\"window.close()\" style=\"padding:9px 18px;border-radius:10px;border:0;background:#0a84ff;color:#fff;font-weight:600;cursor:pointer\">Закрыть вкладку</button></div></body></html>"
    );
    let head = format!(
        "HTTP/1.1 {status}\r\nContent-Type: text/html; charset=utf-8\r\nContent-Length: {}\r\nConnection: close\r\n\r\n",
        body.len()
    );
    let _ = stream.write_all(head.as_bytes());
    let _ = stream.write_all(body.as_bytes());
    let _ = stream.flush();
}

/// Binds the OAuth callback port, retrying briefly while a previous listener
/// (cancelled during re-login) is still releasing it.
fn bind_callback_listener() -> std::io::Result<TcpListener> {
    let mut last: Option<std::io::Error> = None;
    for _ in 0..30 {
        match TcpListener::bind(("127.0.0.1", 17372)) {
            Ok(l) => return Ok(l),
            Err(e) => {
                let in_use = e.kind() == std::io::ErrorKind::AddrInUse;
                last = Some(e);
                if !in_use {
                    break;
                }
                std::thread::sleep(Duration::from_millis(60));
            }
        }
    }
    Err(last.unwrap_or_else(|| std::io::Error::other("bind failed")))
}

fn finish_auth_attempt(app: &AppHandle, gen: u64, reset_url: bool) {
    if auth_gen_is(gen) {
        AUTH_RUNNING.store(false, Ordering::SeqCst);
        if reset_url {
            if let Ok(mut guard) = AUTH_URL.lock() {
                *guard = None;
            }
        }
        emit_auth_changed(app);
    }
}

fn spawn_callback_listener(app: AppHandle, expected_state: String, gen: u64) {
    let listener = match bind_callback_listener() {
        Ok(l) => l,
        Err(e) => {
            if auth_gen_is(gen) {
                AUTH_RUNNING.store(false, Ordering::SeqCst);
                if let Ok(mut guard) = AUTH_URL.lock() {
                    *guard = None;
                }
                let _ = app.emit("oauth-error", format!("Не удалось открыть порт 17372: {e}"));
                emit_auth_changed(&app);
            }
            return;
        }
    };
    let _ = listener.set_nonblocking(true);
    std::thread::spawn(move || {
        let started = Instant::now();
        loop {
            if !auth_gen_is(gen) {
                // Superseded by a newer login attempt or credentials were re-saved.
                return;
            }
            if started.elapsed() > Duration::from_secs(300) {
                if auth_gen_is(gen) {
                    AUTH_RUNNING.store(false, Ordering::SeqCst);
                    if let Ok(mut guard) = AUTH_URL.lock() {
                        *guard = None;
                    }
                    let _ = app.emit("oauth-error", "Время ожидания входа истекло".to_string());
                    emit_auth_changed(&app);
                }
                return;
            }
            match listener.accept() {
                Ok((mut stream, _addr)) => {
                    let mut buf = [0u8; 8192];
                    let n = stream.read(&mut buf).unwrap_or(0);
                    let req = String::from_utf8_lossy(&buf[..n]).to_string();
                    let first = req.lines().next().unwrap_or("");
                    let path = first.split_whitespace().nth(1).unwrap_or("");
                    if !path.starts_with("/callback") {
                        respond(&mut stream, "404 Not Found", "Неизвестный путь.");
                        continue;
                    }
                    let query = path.split_once('?').map(|(_, q)| q).unwrap_or("");
                    let mut code: Option<String> = None;
                    let mut state: Option<String> = None;
                    let mut error: Option<String> = None;
                    for pair in query.split('&') {
                        if let Some((k, v)) = pair.split_once('=') {
                            let v = url_decode(v);
                            match k {
                                "code" => code = Some(v),
                                "state" => state = Some(v),
                                "error" => error = Some(v),
                                "error_description" => error = Some(v),
                                _ => {}
                            }
                        }
                    }
                    if let Some(e) = error {
                        respond(
                            &mut stream,
                            "200 OK",
                            "Вход отменён или отклонён. Вкладку можно закрыть.",
                        );
                        if auth_gen_is(gen) {
                            AUTH_RUNNING.store(false, Ordering::SeqCst);
                            let _ = app.emit("oauth-error", format!("osu! отклонил вход: {e}"));
                            emit_auth_changed(&app);
                        }
                        return;
                    }
                    if state.as_deref() != Some(expected_state.as_str()) {
                        respond(
                            &mut stream,
                            "400 Bad Request",
                            "Ссылка устарела или открыта вручную. Вернись в Aura и нажми «Открыть ссылку ещё раз».",
                        );
                        continue;
                    }
                    if let Some(code) = code {
                        respond(
                            &mut stream,
                            "200 OK",
                            "Авторизация завершена — можно закрыть вкладку и вернуться в osu!.",
                        );
                        exchange_code(app.clone(), code, gen);
                        return;
                    }
                    respond(&mut stream, "400 Bad Request", "В ответе нет кода авторизации.");
                }
                Err(ref e) if e.kind() == std::io::ErrorKind::WouldBlock => {
                    std::thread::sleep(Duration::from_millis(60));
                }
                Err(_) => std::thread::sleep(Duration::from_millis(120)),
            }
        }
    });
}

#[tauri::command]
pub fn oauth_status(state: tauri::State<'_, AppState>) -> OAuthStatus {
    status_of(&state)
}

#[tauri::command]
pub fn oauth_save_credentials(
    app: AppHandle,
    state: tauri::State<'_, AppState>,
    client_id: String,
    client_secret: String,
) -> OAuthStatus {
    let cid = client_id.trim().to_string();
    let mut csec = client_secret.trim().to_string();
    {
        let mut data = state.oauth.lock().unwrap();
        // An empty secret means "keep the already saved one".
        if csec.is_empty() && !data.client_secret.trim().is_empty() {
            csec = data.client_secret.clone();
        }
        if data.client_id != cid || data.client_secret != csec {
            *data = OAuthData {
                client_id: cid,
                client_secret: csec,
                ..Default::default()
            };
        }
    }
    // Any in-flight attempt uses the old credentials: invalidate it so the port is freed.
    invalidate_auth_attempt();
    save_oauth(&state);
    let st = status_of(&state);
    let _ = app.emit("oauth-changed", st.clone());
    st
}

#[tauri::command]
pub fn oauth_login(app: AppHandle, state: tauri::State<'_, AppState>) -> Result<(), String> {
    let data = state.oauth.lock().map(|d| d.clone()).unwrap_or_default();
    if data.client_id.trim().is_empty() || data.client_secret.trim().is_empty() {
        return Err("Сначала сохраните Client ID и Client Secret".into());
    }
    if AUTH_RUNNING.load(Ordering::SeqCst) {
        // A login attempt is already waiting: just re-open the same page.
        if let Ok(guard) = AUTH_URL.lock() {
            if let Some(url) = guard.as_deref() {
                open_in_default_browser(url);
                return Ok(());
            }
        }
        return Err("Уже ожидаем вход в браузере — заверши его в открытой вкладке.".into());
    }
    // New generation: any previous listener (even one that has not yet noticed
    // it was superseded) exits on its next tick and releases the port.
    let gen = AUTH_GEN.fetch_add(1, Ordering::SeqCst) + 1;
    let nonce = format!("{:x}{:x}{:x}", now_secs(), std::process::id(), gen);
    let url = format!(
        "{AUTHORIZE_URL}?client_id={}&redirect_uri={}&response_type=code&scope={}&state={}",
        url_encode(data.client_id.trim()),
        url_encode(REDIRECT_URI),
        url_encode(OAUTH_SCOPE),
        url_encode(&nonce)
    );
    if let Ok(mut guard) = AUTH_URL.lock() {
        *guard = Some(url.clone());
    }
    AUTH_RUNNING.store(true, Ordering::SeqCst);
    spawn_callback_listener(app.clone(), nonce, gen);
    open_in_default_browser(&url);
    let _ = app.emit("oauth-changed", status_of(&state));
    Ok(())
}

#[tauri::command]
pub fn oauth_logout(app: AppHandle, state: tauri::State<'_, AppState>) {
    {
        let mut data = state.oauth.lock().unwrap();
        data.access_token = None;
        data.refresh_token = None;
        data.expires_at = None;
        data.username = None;
        data.user_id = None;
    }
    save_oauth(&state);
    emit_auth_changed(&app);
}

#[tauri::command]
pub fn open_url(url: String) -> Result<(), String> {
    let u = url.trim();
    if !(u.starts_with("https://") || u.starts_with("http://")) {
        return Err("Разрешены только http/https ссылки".into());
    }
    open_in_default_browser(u);
    Ok(())
}

fn parse_api_response(status: u16, body: &str) -> Result<serde_json::Value, String> {
    if is_cloudflare_page(body) {
        return Err("CLOUDFLARE".into());
    }
    let v: serde_json::Value = serde_json::from_str(body)
        .map_err(|e| format!("Разбор JSON (HTTP {status}): {e}"))?;
    if status == 401 {
        return Err("UNAUTHORIZED".into());
    }
    if status >= 400 {
        let msg = v
            .get("error")
            .or_else(|| v.get("message"))
            .and_then(|x| x.as_str())
            .map(|s| s.to_string())
            .unwrap_or_else(|| format!("HTTP {status}"));
        return Err(format!("osu! API: {msg}"));
    }
    Ok(v)
}

/// Authenticated GET against the osu! API: direct HTTP first, then the hidden
/// Chromium bridge when Cloudflare blocks plain clients; refreshes the token once.
fn api_get(app: &AppHandle, state: &AppState, url: &str, force_refresh: bool) -> Result<serde_json::Value, String> {
    let token = ensure_token(app, state, force_refresh)?;
    let headers = vec![
        ("Authorization".to_string(), format!("Bearer {token}")),
        ("Accept".to_string(), "application/json".to_string()),
    ];
    if !USE_BRIDGE.load(Ordering::Relaxed) {
        match agent()
            .get(url)
            .set("Authorization", &format!("Bearer {token}"))
            .set("Accept", "application/json")
            .call()
        {
            Ok(r) => {
                let (st, _, body) = read_body(r)?;
                match parse_api_response(st, &body) {
                    Err(e) if e == "CLOUDFLARE" => {
                        USE_BRIDGE.store(true, Ordering::Relaxed);
                    }
                    other => return other,
                }
            }
            Err(ureq::Error::Status(code, r)) => {
                let (_, _, body) = read_body(r).unwrap_or((code, String::new(), String::new()));
                match parse_api_response(code, &body) {
                    Err(e) if e == "CLOUDFLARE" => {
                        USE_BRIDGE.store(true, Ordering::Relaxed);
                    }
                    other => return other,
                }
            }
            Err(e) => return Err(format!("Сеть: {e}")),
        }
    }
    let (st, text) = bridge::request(app, url, "GET", headers, None)?;
    if is_cloudflare_page(&text) {
        return Err(
            "osu! API: Cloudflare не пропустил запрос даже через браузерный движок. Попробуй позже или смени сеть/VPN."
                .into(),
        );
    }
    parse_api_response(st, &text)
}

fn api_get_authed(app: &AppHandle, url: &str) -> Result<serde_json::Value, String> {
    let state = app.state::<AppState>();
    match api_get(app, &state, url, false) {
        Err(e) if e == "UNAUTHORIZED" => api_get(app, &state, url, true),
        other => other,
    }
}

fn search_request(
    app: &AppHandle,
    state: &AppState,
    query: &str,
    status: &str,
    sort: &str,
    cursor: &str,
    genre: &str,
    language: &str,
    extra: &str,
    force_refresh: bool,
) -> Result<serde_json::Value, String> {
    let mut url = format!("{API_BASE}/beatmapsets/search?m=0&nsfw=false");
    if !query.trim().is_empty() {
        url.push_str("&q=");
        url.push_str(&url_encode(query.trim()));
    }
    if !status.is_empty() {
        url.push_str("&s=");
        url.push_str(&url_encode(status));
    }
    if !sort.is_empty() {
        url.push_str("&sort=");
        url.push_str(&url_encode(sort));
    }
    if !cursor.is_empty() {
        url.push_str("&cursor_string=");
        url.push_str(&url_encode(cursor));
    }
    if !genre.is_empty() && genre != "0" {
        url.push_str("&genre=");
        url.push_str(&url_encode(genre));
    }
    if !language.is_empty() && language != "0" {
        url.push_str("&language=");
        url.push_str(&url_encode(language));
    }
    if !extra.is_empty() {
        url.push_str("&e=");
        url.push_str(&url_encode(extra));
    }
    api_get(app, state, &url, force_refresh)
}

#[tauri::command]
pub async fn osu_search(
    app: AppHandle,
    query: String,
    status: String,
    sort: String,
    cursor: String,
    genre: String,
    language: String,
    extra: String,
) -> Result<serde_json::Value, String> {
    tauri::async_runtime::spawn_blocking(move || {
        let state = app.state::<AppState>();
        let args = (&query, &status, &sort, &cursor, &genre, &language, &extra);
        match search_request(&app, &state, args.0, args.1, args.2, args.3, args.4, args.5, args.6, false) {
            Err(e) if e == "UNAUTHORIZED" => {
                search_request(&app, &state, args.0, args.1, args.2, args.3, args.4, args.5, args.6, true)
            }
            other => other,
        }
    })
    .await
    .map_err(|e| format!("search task: {e}"))?
}

fn norm_user(u: &serde_json::Value) -> serde_json::Value {
    let stats = u.get("statistics");
    let sv = |key: &str| stats.and_then(|s| s.get(key)).cloned().unwrap_or(serde_json::Value::Null);
    serde_json::json!({
        "id": u.get("id").cloned().unwrap_or(serde_json::Value::Null),
        "username": u.get("username").cloned().unwrap_or(serde_json::Value::Null),
        "avatarUrl": u.get("avatar_url").cloned().unwrap_or(serde_json::Value::Null),
        "countryCode": u.get("country_code").cloned().unwrap_or(serde_json::Value::Null),
        "isActive": u.get("is_active").and_then(|v| v.as_bool()).unwrap_or(true),
        "isSupporter": u.get("is_supporter").and_then(|v| v.as_bool()).unwrap_or(false),
        "joinDate": u.get("join_date").cloned().unwrap_or(serde_json::Value::Null),
        "pp": sv("pp"),
        "globalRank": sv("global_rank"),
        "countryRank": sv("country_rank"),
        "accuracy": sv("hit_accuracy"),
        "playCount": sv("play_count"),
        "level": stats.and_then(|s| s.get("level")).and_then(|l| l.get("current")).cloned().unwrap_or(serde_json::Value::Null),
        "levelProgress": stats.and_then(|s| s.get("level")).and_then(|l| l.get("progress")).cloned().unwrap_or(serde_json::Value::Null),
        "playTime": sv("play_time"),
        "totalHits": sv("total_hits"),
        "maximumCombo": sv("maximum_combo"),
        "rankedScore": sv("ranked_score"),
        "totalScore": sv("total_score"),
        "replaysWatched": sv("replays_watched_by_others"),
        "gradeCounts": sv("grade_counts"),
    })
}

fn extract_users(v: &serde_json::Value) -> Vec<serde_json::Value> {
    fn pick(x: &serde_json::Value) -> Vec<serde_json::Value> {
        if let Some(arr) = x.as_array() {
            return arr.clone();
        }
        if let Some(arr) = x.get("data").and_then(|d| d.as_array()) {
            return arr.clone();
        }
        if let Some(arr) = x.get("users").and_then(|d| d.get("data")).and_then(|d| d.as_array()) {
            return arr.clone();
        }
        Vec::new()
    }
    let mut list = Vec::new();
    if let Some(u) = v.get("user") {
        list = pick(u);
    }
    if list.is_empty() {
        if let Some(u) = v.get("users") {
            list = pick(u);
        }
    }
    if list.is_empty() {
        list = pick(v);
    }
    if list.is_empty() {
        if let Some(d) = v.get("data") {
            list = pick(d);
        }
    }
    list.into_iter()
        .filter(|u| u.get("username").is_some())
        .collect()
}

#[tauri::command]
pub async fn osu_user_search(app: AppHandle, query: String) -> Result<serde_json::Value, String> {
    tauri::async_runtime::spawn_blocking(move || {
        let q = query.trim().to_string();
        if q.is_empty() {
            return Ok(serde_json::json!({ "users": [] }));
        }
        let url = format!("{API_BASE}/search?mode=user&query={}&page=1", url_encode(&q));
        let mut first_err: Option<String> = None;
        match api_get_authed(&app, &url) {
            Ok(v) => {
                let list = extract_users(&v);
                if !list.is_empty() {
                    let users: Vec<serde_json::Value> = list.iter().map(norm_user).collect();
                    return Ok(serde_json::json!({ "users": users }));
                }
            }
            Err(e) => first_err = Some(e),
        }
        // Fallback: the query itself may be an exact username or user id.
        let url = format!("{API_BASE}/users/{}/osu", url_encode(&q));
        match api_get_authed(&app, &url) {
            Ok(u) if u.get("username").is_some() => {
                Ok(serde_json::json!({ "users": [norm_user(&u)] }))
            }
            Ok(_) => Ok(serde_json::json!({ "users": [] })),
            Err(e) => Err(first_err.unwrap_or(e)),
        }
    })
    .await
    .map_err(|e| format!("user search task: {e}"))?
}

#[tauri::command]
pub async fn osu_user_profile(app: AppHandle, user: String) -> Result<serde_json::Value, String> {
    tauri::async_runtime::spawn_blocking(move || {
        let u = user.trim().to_string();
        if u.is_empty() {
            return Err("Не указан игрок".into());
        }
        let enc = url_encode(&u);
        let profile_raw = api_get_authed(&app, &format!("{API_BASE}/users/{enc}/osu"))?;
        let profile = norm_user(&profile_raw);
        // The scores route only resolves numeric ids (a username returns 404 there).
        let scores_user = profile
            .get("id")
            .and_then(|v| v.as_u64())
            .map(|id| id.to_string())
            .unwrap_or_else(|| u.clone());
        let scores_url = format!(
            "{API_BASE}/users/{}/scores/best?mode=osu&limit=5&offset=0",
            url_encode(&scores_user)
        );
        let mut scores_error: Option<String> = None;
        let scores_raw = match api_get_authed(&app, &scores_url) {
            Ok(v) => v,
            Err(e) => {
                scores_error = Some(e);
                serde_json::Value::Array(vec![])
            }
        };
        let mut scores = Vec::new();
        if let Some(arr) = scores_raw.as_array() {
            for s in arr.iter().take(5) {
                let mods: Vec<String> = s
                    .get("mods")
                    .and_then(|m| m.as_array())
                    .map(|a| {
                        a.iter()
                            .filter_map(|m| {
                                m.as_str().map(|x| x.to_string()).or_else(|| {
                                    m.get("acronym")
                                        .and_then(|x| x.as_str())
                                        .map(|x| x.to_string())
                                })
                            })
                            .collect()
                    })
                    .unwrap_or_default();
                let bs = s.get("beatmapset");
                let bm = s.get("beatmap");
                scores.push(serde_json::json!({
                    "rank": s.get("rank").cloned().unwrap_or(serde_json::Value::Null),
                    "pp": s.get("pp").cloned().unwrap_or(serde_json::Value::Null),
                    "accuracy": s.get("accuracy").cloned().unwrap_or(serde_json::Value::Null),
                    "score": s.get("score").cloned().unwrap_or(serde_json::Value::Null),
                    "combo": s.get("max_combo").cloned().unwrap_or(serde_json::Value::Null),
                    "mods": mods.join(""),
                    "createdAt": s.get("created_at").cloned().unwrap_or(serde_json::Value::Null),
                    "weightPct": s.get("weight").and_then(|w| w.get("percentage")).cloned().unwrap_or(serde_json::Value::Null),
                    "beatmapsetId": bs.and_then(|b| b.get("id")).cloned().unwrap_or(serde_json::Value::Null),
                    "artist": bs.and_then(|b| b.get("artist")).cloned().unwrap_or(serde_json::Value::Null),
                    "title": bs.and_then(|b| b.get("title")).cloned().unwrap_or(serde_json::Value::Null),
                    "cover": bs.and_then(|b| b.get("covers")).and_then(|c| c.get("list")).cloned().unwrap_or(serde_json::Value::Null),
                    "version": bm.and_then(|b| b.get("version")).cloned().unwrap_or(serde_json::Value::Null),
                    "difficultyRating": bm.and_then(|b| b.get("difficulty_rating")).cloned().unwrap_or(serde_json::Value::Null),
                    "beatmapId": bm.and_then(|b| b.get("id")).cloned().unwrap_or(serde_json::Value::Null),
                }));
            }
        } else if scores_error.is_none() {
            let raw = scores_raw.to_string();
            scores_error = Some(format!(
                "osu! API вернул не список скоров: {}",
                &raw[..raw.len().min(240)]
            ));
        }
        Ok(serde_json::json!({ "profile": profile, "topScores": scores, "scoresError": scores_error }))
    })
    .await
    .map_err(|e| format!("profile task: {e}"))?
}

#[tauri::command]
pub async fn osu_rankings(
    app: AppHandle,
    ranking_type: String,
    country: String,
    page: u32,
) -> Result<serde_json::Value, String> {
    tauri::async_runtime::spawn_blocking(move || {
        let rt = if ranking_type == "score" { "score" } else { "performance" };
        let page = page.max(1);
        let mut url = format!("{API_BASE}/rankings/osu/{rt}?page={page}");
        let c = country.trim();
        if !c.is_empty() {
            url.push_str("&country=");
            url.push_str(&url_encode(c));
        }
        let raw = api_get_authed(&app, &url)?;
        let mut users = Vec::new();
        if let Some(arr) = raw.get("ranking").and_then(|r| r.as_array()) {
            for entry in arr {
                let user = entry.get("user");
                let stats = serde_json::json!({
                    "pp": entry.get("pp"),
                    "global_rank": entry.get("global_rank"),
                    "country_rank": entry.get("country_rank"),
                    "hit_accuracy": entry.get("hit_accuracy"),
                    "play_count": entry.get("play_count"),
                    "level": entry.get("level"),
                    "grade_counts": entry.get("grade_counts"),
                    "play_time": entry.get("play_time"),
                    "total_hits": entry.get("total_hits"),
                    "maximum_combo": entry.get("maximum_combo"),
                    "ranked_score": entry.get("ranked_score"),
                    "total_score": entry.get("total_score"),
                    "replays_watched_by_others": entry.get("replays_watched_by_others"),
                });
                let synth = serde_json::json!({
                    "id": user.and_then(|u| u.get("id")),
                    "username": user.and_then(|u| u.get("username")),
                    "avatar_url": user.and_then(|u| u.get("avatar_url")),
                    "country_code": user.and_then(|u| u.get("country_code")),
                    "is_active": user.and_then(|u| u.get("is_active")),
                    "is_supporter": user.and_then(|u| u.get("is_supporter")),
                    "statistics": stats,
                });
                users.push(norm_user(&synth));
            }
        }
        let next_page = raw
            .get("cursor")
            .and_then(|c| c.get("page"))
            .and_then(|p| p.as_u64());
        Ok(serde_json::json!({ "users": users, "nextPage": next_page, "page": page }))
    })
    .await
    .map_err(|e| format!("rankings task: {e}"))?
}

#[tauri::command]
pub async fn osu_beatmapset(app: AppHandle, set_id: u64) -> Result<serde_json::Value, String> {
    tauri::async_runtime::spawn_blocking(move || {
        let raw = api_get_authed(&app, &format!("{API_BASE}/beatmapsets/{set_id}"))?;
        let diffs: Vec<serde_json::Value> = raw
            .get("beatmaps")
            .and_then(|b| b.as_array())
            .map(|arr| {
                arr.iter()
                    .map(|b| {
                        serde_json::json!({
                            "id": b.get("id"),
                            "version": b.get("version"),
                            "difficultyRating": b.get("difficulty_rating"),
                            "mode": b.get("mode"),
                            "ar": b.get("ar"),
                            "cs": b.get("cs"),
                            "hp": b.get("drain"),
                            "od": b.get("accuracy"),
                            "totalLength": b.get("total_length"),
                            "hitLength": b.get("hit_length"),
                            "bpm": b.get("bpm"),
                            "maxCombo": b.get("max_combo"),
                            "playcount": b.get("playcount"),
                            "circles": b.get("count_circles"),
                            "sliders": b.get("count_sliders"),
                            "spinners": b.get("count_spinners"),
                            "difficultyName": b.get("difficulty_name"),
                        })
                    })
                    .collect()
            })
            .unwrap_or_default();
        let desc = raw.get("description").and_then(|d| d.as_str()).unwrap_or("");
        let desc_short: String = desc.chars().take(700).collect();
        Ok(serde_json::json!({
            "id": raw.get("id"),
            "artist": raw.get("artist"),
            "title": raw.get("title"),
            "creator": raw.get("creator"),
            "status": raw.get("status"),
            "bpm": raw.get("bpm"),
            "favouriteCount": raw.get("favourite_count"),
            "playCount": raw.get("play_count"),
            "rankedDate": raw.get("ranked_date"),
            "tags": raw.get("tags"),
            "description": desc_short,
            "covers": raw.get("covers"),
            "video": raw.get("video").and_then(|v| v.as_bool()).unwrap_or(false),
            "storyboard": raw.get("storyboard").and_then(|v| v.as_bool()).unwrap_or(false),
            "beatmaps": diffs,
        }))
    })
    .await
    .map_err(|e| format!("beatmapset task: {e}"))?
}

#[tauri::command]
pub async fn osu_beatmap_scores(
    app: AppHandle,
    beatmap_id: u64,
    leaderboard_type: String,
    mods: String,
) -> Result<serde_json::Value, String> {
    tauri::async_runtime::spawn_blocking(move || {
        let mut url = format!("{API_BASE}/beatmaps/{beatmap_id}/scores?mode=osu&limit=25&legacy_only=1");
        let lt = leaderboard_type.trim();
        if !lt.is_empty() {
            url.push_str("&type=");
            url.push_str(&url_encode(lt));
        }
        let m = mods.trim();
        if !m.is_empty() {
            url.push_str("&mods=");
            url.push_str(&url_encode(m));
        }
        let raw = api_get_authed(&app, &url)?;
        let total = raw.get("score_count").and_then(|v| v.as_u64());
        let mut out = Vec::new();
        if let Some(arr) = raw.get("scores").and_then(|s| s.as_array()) {
            for (i, s) in arr.iter().take(25).enumerate() {
                let u = s.get("user");
                let mods: Vec<String> = s
                    .get("mods")
                    .and_then(|m| m.as_array())
                    .map(|a| {
                        a.iter()
                            .filter_map(|m| {
                                m.as_str().map(|x| x.to_string()).or_else(|| {
                                    m.get("acronym")
                                        .and_then(|x| x.as_str())
                                        .map(|x| x.to_string())
                                })
                            })
                            .collect()
                    })
                    .unwrap_or_default();
                out.push(serde_json::json!({
                    "position": i + 1,
                    "rank": s.get("rank"),
                    "pp": s.get("pp"),
                    "score": s.get("score"),
                    "accuracy": s.get("accuracy"),
                    "combo": s.get("max_combo"),
                    "mods": mods.join(""),
                    "createdAt": s.get("created_at"),
                    "user": {
                        "id": u.and_then(|x| x.get("id")),
                        "username": u.and_then(|x| x.get("username")),
                        "avatarUrl": u.and_then(|x| x.get("avatar_url")),
                        "countryCode": u.and_then(|x| x.get("country_code")),
                    }
                }));
            }
        }
        Ok(serde_json::json!({ "total": total, "scores": out }))
    })
    .await
    .map_err(|e| format!("beatmap scores task: {e}"))?
}

// ------------------------------------------------------------------ osu! website chat
//
// The OAuth API does not expose the user's own conversations to third-party
// tokens, so the chat is read from the osu! website with the `osu_session`
// cookie of the user's browser. The user copies that cookie once from
// DevTools (they are already signed in there); it is stored locally and sent
// to the website's `/community/chat/*` endpoints.

fn chat_cookie_for(state: &AppState) -> Option<String> {
    state
        .chat_cookie
        .lock()
        .ok()
        .and_then(|g| g.clone())
        .map(|s| s.trim().to_string())
        .filter(|s| !s.is_empty())
}

/// Accepts the bare cookie value as well as `osu_session=...`, quoted strings
/// or a full `Cookie:` header line copied from DevTools.
pub fn normalize_chat_cookie(raw: &str) -> String {
    let mut s = raw.trim().trim_matches('"').trim().to_string();
    if let Some(rest) = s.strip_prefix("Cookie:") {
        s = rest.trim().to_string();
    }
    if let Some(rest) = s.strip_prefix("osu_session=") {
        s = rest.trim().to_string();
    }
    if let Some((head, _)) = s.split_once("; ") {
        s = head.trim().to_string();
    }
    s.trim_matches('"').trim().to_string()
}

fn web_chat_get(cookie: &str, path: &str) -> Result<serde_json::Value, String> {
    let url = format!("https://osu.ppy.sh{path}");
    let resp = agent()
        .get(&url)
        .set("User-Agent", BROWSER_UA)
        .set("Accept", "application/json")
        .set("Accept-Language", "ru,en;q=0.9")
        .set("X-Requested-With", "XMLHttpRequest")
        .set("Referer", "https://osu.ppy.sh/community/chat")
        .set("Cookie", &format!("osu_session={cookie}"))
        .call();
    let (status, text) = match resp {
        Ok(r) => {
            let (st, _, body) = read_body(r)?;
            (st, body)
        }
        Err(ureq::Error::Status(code, r)) => {
            let (_, _, body) = read_body(r).unwrap_or((code, String::new(), String::new()));
            (code, body)
        }
        Err(e) => return Err(format!("Сеть: {e}")),
    };
    if status == 401 || status == 403 || status == 419 {
        return Err("CHAT_LOGIN".into());
    }
    if is_cloudflare_page(&text) {
        return Err(
            "osu! чат: Cloudflare не пропустил запрос. Попробуй позже или смени сеть/VPN.".into(),
        );
    }
    if status >= 400 {
        let msg = serde_json::from_str::<serde_json::Value>(&text)
            .ok()
            .and_then(|v| {
                v.get("error")
                    .or_else(|| v.get("message"))
                    .and_then(|x| x.as_str())
                    .map(|s| s.to_string())
            })
            .unwrap_or_else(|| format!("HTTP {status}"));
        let low = msg.to_ascii_lowercase();
        if low.contains("auth") || low.contains("unauthenticated") {
            return Err("CHAT_LOGIN".into());
        }
        return Err(format!("osu! чат: {msg}"));
    }
    if text.trim_start().starts_with('<') {
        return Err("CHAT_LOGIN".into());
    }
    serde_json::from_str::<serde_json::Value>(&text)
        .map_err(|e| format!("Чат osu!: разбор ответа ({e})"))
}

/// Reads the CSRF token of the current website session from the chat page.
fn chat_csrf_token(cookie: &str) -> Result<String, String> {
    let resp = agent()
        .get("https://osu.ppy.sh/community/chat")
        .set("User-Agent", BROWSER_UA)
        .set("Accept", "text/html,application/xhtml+xml")
        .set("Accept-Language", "ru,en;q=0.9")
        .set("Cookie", &format!("osu_session={cookie}"))
        .call();
    let (status, body) = match resp {
        Ok(r) => {
            let (st, _, b) = read_body(r)?;
            (st, b)
        }
        Err(ureq::Error::Status(code, r)) => {
            let (_, _, body) = read_body(r).unwrap_or((code, String::new(), String::new()));
            (code, body)
        }
        Err(e) => return Err(format!("Сеть: {e}")),
    };
    if status == 401 || status == 403 {
        return Err("CHAT_LOGIN".into());
    }
    if is_cloudflare_page(&body) {
        return Err(
            "osu! чат: Cloudflare не пропустил запрос. Попробуй позже или смени сеть/VPN.".into(),
        );
    }
    let marker = "\"csrf-token\"";
    let token = (|| {
        let pos = body.find(marker)?;
        let tail = &body[pos + marker.len()..];
        let c0 = tail.find("content=\"")?;
        let rest = &tail[c0 + 9..];
        let c1 = rest.find('"')?;
        Some(rest[..c1].trim().to_string())
    })();
    match token {
        Some(t) if !t.is_empty() => Ok(t),
        _ => Err("osu! чат: не нашёл CSRF-токен на странице. Открой чат на сайте и попробуй снова.".into()),
    }
}

fn web_chat_post(
    cookie: &str,
    path: &str,
    form: &str,
    retry: bool,
) -> Result<(u16, String), String> {
    let csrf = chat_csrf_token(cookie)?;
    let url = format!("https://osu.ppy.sh{path}");
    let resp = agent()
        .post(&url)
        .set("User-Agent", BROWSER_UA)
        .set("Accept", "application/json")
        .set("Accept-Language", "ru,en;q=0.9")
        .set("X-Requested-With", "XMLHttpRequest")
        .set("X-CSRF-TOKEN", &csrf)
        .set("Origin", "https://osu.ppy.sh")
        .set("Referer", "https://osu.ppy.sh/community/chat")
        .set("Cookie", &format!("osu_session={cookie}"))
        .set("Content-Type", "application/x-www-form-urlencoded")
        .send_string(form);
    let (status, body) = match resp {
        Ok(r) => {
            let (st, _, b) = read_body(r)?;
            (st, b)
        }
        Err(ureq::Error::Status(code, r)) => {
            let (_, _, body) = read_body(r).unwrap_or((code, String::new(), String::new()));
            (code, body)
        }
        Err(e) => return Err(format!("Сеть: {e}")),
    };
    if status == 419 && retry {
        return web_chat_post(cookie, path, form, false);
    }
    Ok((status, body))
}

fn abs_osu_url(u: Option<&str>) -> Option<String> {
    u.filter(|s| !s.is_empty()).map(|s| {
        if s.starts_with('/') {
            format!("https://osu.ppy.sh{s}")
        } else {
            s.to_string()
        }
    })
}

fn normalize_web_channel(v: &serde_json::Value) -> serde_json::Value {
    let attrs = v.get("current_user_attributes");
    let last_msg = v.get("last_message_id").and_then(|x| x.as_i64()).unwrap_or(0);
    let last_read = attrs
        .and_then(|a| a.get("last_read_id"))
        .and_then(|x| x.as_i64())
        .or_else(|| v.get("last_read_id").and_then(|x| x.as_i64()))
        .unwrap_or(0);
    let icon = abs_osu_url(v.get("icon").and_then(|x| x.as_str()));
    serde_json::json!({
        "channelId": v.get("channel_id").and_then(|x| x.as_i64()).unwrap_or(0),
        "name": v.get("name").and_then(|x| x.as_str()).unwrap_or(""),
        "description": v.get("description").and_then(|x| x.as_str()).unwrap_or(""),
        "icon": icon,
        "type": v.get("type").and_then(|x| x.as_str()).unwrap_or(""),
        "lastMessageId": last_msg,
        "lastReadId": last_read,
        "unread": last_msg > last_read,
        "canMessage": attrs
            .and_then(|a| a.get("can_message"))
            .and_then(|x| x.as_bool())
            .unwrap_or(false),
        "users": v.get("users").cloned().unwrap_or(serde_json::Value::Array(Vec::new())),
    })
}

fn normalize_web_messages(v: &serde_json::Value) -> Vec<serde_json::Value> {
    let mut users: HashMap<i64, &serde_json::Value> = HashMap::new();
    if let Some(arr) = v.get("users").and_then(|u| u.as_array()) {
        for u in arr {
            if let Some(id) = u.get("id").and_then(|x| x.as_i64()) {
                users.insert(id, u);
            }
        }
    }
    let mut out = Vec::new();
    if let Some(arr) = v.get("messages").and_then(|m| m.as_array()) {
        for m in arr {
            let sid = m.get("sender_id").and_then(|x| x.as_i64()).unwrap_or(0);
            let u = users
                .get(&sid)
                .copied()
                .or_else(|| m.get("sender"));
            let username = u
                .and_then(|x| x.get("username"))
                .and_then(|x| x.as_str())
                .unwrap_or("osu!");
            let avatar = abs_osu_url(u.and_then(|x| x.get("avatar_url")).and_then(|x| x.as_str()));
            let colour = u
                .and_then(|x| x.get("profile_colour"))
                .and_then(|x| x.as_str());
            let action = m
                .get("is_action")
                .map(|x| {
                    x.as_bool()
                        .unwrap_or_else(|| x.as_i64().map(|n| n != 0).unwrap_or(false))
                })
                .unwrap_or(false);
            out.push(serde_json::json!({
                "id": m.get("message_id").and_then(|x| x.as_i64()).unwrap_or(0),
                "senderId": sid,
                "senderName": username,
                "avatarUrl": avatar,
                "colour": colour,
                "content": m.get("content").and_then(|x| x.as_str()).unwrap_or(""),
                "timestamp": m.get("timestamp").and_then(|x| x.as_str()).unwrap_or(""),
                "action": action,
            }));
        }
    }
    out
}

#[tauri::command]
pub async fn osu_chat_channels(app: AppHandle) -> Result<serde_json::Value, String> {
    let cookie = {
        let state = app.state::<AppState>();
        chat_cookie_for(&state).ok_or_else(|| "CHAT_LOGIN".to_string())?
    };
    tauri::async_runtime::spawn_blocking(move || {
        let raw = web_chat_get(
            &cookie,
            "/community/chat/updates?since=0&includes%5B%5D=presence",
        )?;
        let mut list: Vec<serde_json::Value> = raw
            .get("presence")
            .and_then(|p| p.as_array())
            .map(|arr| arr.iter().map(normalize_web_channel).collect())
            .unwrap_or_default();
        list.sort_by(|a, b| {
            let am = a.get("lastMessageId").and_then(|x| x.as_i64()).unwrap_or(0);
            let bm = b.get("lastMessageId").and_then(|x| x.as_i64()).unwrap_or(0);
            bm.cmp(&am)
        });
        Ok(serde_json::Value::Array(list))
    })
    .await
    .map_err(|e| format!("chat task: {e}"))?
}

#[tauri::command]
pub async fn osu_chat_messages(app: AppHandle, channel_id: u64) -> Result<serde_json::Value, String> {
    let cookie = {
        let state = app.state::<AppState>();
        chat_cookie_for(&state).ok_or_else(|| "CHAT_LOGIN".to_string())?
    };
    tauri::async_runtime::spawn_blocking(move || {
        let raw = web_chat_get(
            &cookie,
            &format!("/community/chat/channels/{channel_id}/messages?limit=50&return_object=1"),
        )?;
        Ok(serde_json::Value::Array(normalize_web_messages(&raw)))
    })
    .await
    .map_err(|e| format!("chat messages task: {e}"))?
}

/// Sends a message to the given channel via the website chat (same request as
/// osu! web's own composer). A leading `/me ` is sent as an action message.
#[tauri::command]
pub async fn osu_chat_send(
    state: tauri::State<'_, AppState>,
    channel_id: u64,
    message: String,
) -> Result<serde_json::Value, String> {
    let cookie = chat_cookie_for(&state).ok_or_else(|| "CHAT_LOGIN".to_string())?;
    let text = message.trim().to_string();
    if text.is_empty() {
        return Err("Пустое сообщение".into());
    }
    let (content, action) = if let Some(rest) = text.strip_prefix("/me ") {
        (rest.trim().to_string(), true)
    } else {
        (text, false)
    };
    if content.is_empty() {
        return Err("Пустое сообщение".into());
    }
    tauri::async_runtime::spawn_blocking(move || {
        let uuid = format!(
            "aura-{}",
            SystemTime::now()
                .duration_since(UNIX_EPOCH)
                .map(|d| d.as_nanos())
                .unwrap_or(0)
        );
        let form = format!(
            "message={}&is_action={}&uuid={}",
            url_encode(&content),
            if action { "true" } else { "false" },
            url_encode(&uuid)
        );
        let (status, body) = web_chat_post(
            &cookie,
            &format!("/community/chat/channels/{channel_id}/messages"),
            &form,
            true,
        )?;
        if status == 401 || status == 403 || status == 419 {
            return Err("CHAT_LOGIN".into());
        }
        if is_cloudflare_page(&body) {
            return Err(
                "osu! чат: Cloudflare не пропустил запрос. Попробуй позже или смени сеть/VPN.".into(),
            );
        }
        let parsed: serde_json::Value =
            serde_json::from_str(&body).unwrap_or(serde_json::Value::Null);
        if status >= 400 {
            if status == 429 {
                return Err("Слишком часто — подожди пару секунд и попробуй снова".into());
            }
            if status == 422 {
                let msg = parsed
                    .get("errors")
                    .and_then(|e| e.as_object())
                    .and_then(|o| o.values().next())
                    .and_then(|v| v.as_array())
                    .and_then(|a| a.first())
                    .and_then(|x| x.as_str())
                    .map(|s| s.to_string())
                    .or_else(|| {
                        parsed
                            .get("message")
                            .and_then(|x| x.as_str())
                            .map(|s| s.to_string())
                    })
                    .or_else(|| {
                        parsed
                            .get("error")
                            .and_then(|x| x.as_str())
                            .map(|s| s.to_string())
                    })
                    .unwrap_or_else(|| "Сообщение не прошло проверку osu!".into());
                return Err(msg);
            }
            let msg = parsed
                .get("error")
                .or_else(|| parsed.get("message"))
                .and_then(|x| x.as_str())
                .map(|s| s.to_string())
                .unwrap_or_else(|| format!("HTTP {status}"));
            if msg.to_ascii_lowercase().contains("auth") {
                return Err("CHAT_LOGIN".into());
            }
            return Err(format!("osu! чат: {msg}"));
        }
        let wrapped = serde_json::json!({ "messages": [parsed], "users": [] });
        normalize_web_messages(&wrapped)
            .into_iter()
            .next()
            .ok_or_else(|| "osu! чат: пустой ответ на отправку".to_string())
    })
    .await
    .map_err(|e| format!("chat send task: {e}"))?
}

/// Starts (or reopens) a PM conversation with a player and sends the first
/// message through the website chat.
#[tauri::command]
pub async fn osu_chat_new(
    state: tauri::State<'_, AppState>,
    target_id: u64,
    message: String,
) -> Result<serde_json::Value, String> {
    let cookie = chat_cookie_for(&state).ok_or_else(|| "CHAT_LOGIN".to_string())?;
    let text = message.trim().to_string();
    if text.is_empty() {
        return Err("Пустое сообщение".into());
    }
    let (content, action) = if let Some(rest) = text.strip_prefix("/me ") {
        (rest.trim().to_string(), true)
    } else {
        (text, false)
    };
    if content.is_empty() {
        return Err("Пустое сообщение".into());
    }
    tauri::async_runtime::spawn_blocking(move || {
        let uuid = format!(
            "aura-{}",
            SystemTime::now()
                .duration_since(UNIX_EPOCH)
                .map(|d| d.as_nanos())
                .unwrap_or(0)
        );
        let form = format!(
            "target_id={}&message={}&is_action={}&uuid={}",
            target_id,
            url_encode(&content),
            if action { "true" } else { "false" },
            url_encode(&uuid)
        );
        let (status, body) = web_chat_post(&cookie, "/community/chat/new", &form, true)?;
        if status == 401 || status == 403 || status == 419 {
            return Err("CHAT_LOGIN".into());
        }
        if is_cloudflare_page(&body) {
            return Err(
                "osu! чат: Cloudflare не пропустил запрос. Попробуй позже или смени сеть/VPN.".into(),
            );
        }
        let parsed: serde_json::Value =
            serde_json::from_str(&body).unwrap_or(serde_json::Value::Null);
        if status >= 400 {
            let msg = parsed
                .get("error")
                .or_else(|| parsed.get("message"))
                .and_then(|x| x.as_str())
                .map(|s| s.to_string())
                .unwrap_or_else(|| format!("HTTP {status}"));
            if msg.to_ascii_lowercase().contains("auth") {
                return Err("CHAT_LOGIN".into());
            }
            return Err(format!("osu! чат: {msg}"));
        }
        let channel_id = parsed
            .get("channel")
            .and_then(|c| c.get("channel_id"))
            .and_then(|x| x.as_i64())
            .or_else(|| parsed.get("new_channel_id").and_then(|x| x.as_i64()))
            .unwrap_or(0);
        let msg_val = parsed.get("message").cloned().unwrap_or(serde_json::Value::Null);
        let wrapped = serde_json::json!({ "messages": [msg_val], "users": [] });
        let normalized = normalize_web_messages(&wrapped)
            .into_iter()
            .next()
            .unwrap_or(serde_json::Value::Null);
        Ok(serde_json::json!({ "channelId": channel_id, "message": normalized }))
    })
    .await
    .map_err(|e| format!("chat new task: {e}"))?
}

/// Resolves a beatmap id (from `/b/{id}` links) to its beatmapset id.
#[tauri::command]
pub async fn osu_beatmap_lookup(
    app: AppHandle,
    beatmap_id: u64,
) -> Result<serde_json::Value, String> {
    tauri::async_runtime::spawn_blocking(move || {
        let raw = api_get_authed(&app, &format!("{API_BASE}/beatmaps/{beatmap_id}"))?;
        let set_id = raw
            .get("beatmapset_id")
            .and_then(|x| x.as_u64())
            .ok_or_else(|| "Не удалось определить карту по ссылке".to_string())?;
        Ok(serde_json::json!({ "setId": set_id, "beatmapId": beatmap_id }))
    })
    .await
    .map_err(|e| format!("beatmap lookup task: {e}"))?
}

/// Saves the browser's `osu_session` cookie for the website chat.
#[tauri::command]
pub fn osu_chat_set_cookie(
    state: tauri::State<'_, AppState>,
    cookie: String,
) -> Result<(), String> {
    let normalized = normalize_chat_cookie(&cookie);
    if normalized.is_empty() {
        return Err("Пустой cookie".into());
    }
    {
        let mut guard = state
            .chat_cookie
            .lock()
            .map_err(|_| "chat cookie lock".to_string())?;
        *guard = Some(normalized.clone());
    }
    fs::write(&state.chat_cookie_path, normalized)
        .map_err(|e| format!("Сохранение сессии чата: {e}"))?;
    Ok(())
}

#[tauri::command]
pub fn osu_chat_logout(state: tauri::State<'_, AppState>) -> Result<(), String> {
    if let Ok(mut guard) = state.chat_cookie.lock() {
        *guard = None;
    }
    let _ = fs::remove_file(&state.chat_cookie_path);
    Ok(())
}

fn emit_download(app: &AppHandle, update: DownloadUpdate) {
    let _ = app.emit("osu-download", update);
}

fn download_impl(app: AppHandle, set_id: u64) -> Result<(), String> {
    let state = app.state::<AppState>();
    let token = ensure_token(&app, &state, false).ok();
    let dir = std::env::var_os("USERPROFILE")
        .map(PathBuf::from)
        .unwrap_or_else(|| PathBuf::from("."))
        .join("Downloads")
        .join("Aura");
    fs::create_dir_all(&dir).map_err(|e| format!("Папка загрузок: {e}"))?;
    let path = dir.join(format!("{set_id}.osz"));

    // Direct mirrors that serve the .osz without a web session; the official
    // endpoint is tried first when an OAuth token is available.
    let mut urls: Vec<String> = Vec::new();
    if let Some(tok) = &token {
        urls.push(format!(
            "https://osu.ppy.sh/beatmapsets/{set_id}/download?access_token={}",
            url_encode(tok)
        ));
    }
    urls.push(format!("https://osu.direct/api/d/{set_id}"));
    urls.push(format!("https://catboy.best/d/{set_id}"));

    let client = agent();
    let mut last_err = String::from("не удалось скачать карту");
    for url in &urls {
        let resp = match client
            .get(url)
            .set("Accept", "application/octet-stream, */*")
            .call()
        {
            Ok(r) => r,
            Err(ureq::Error::Status(code, _)) => {
                last_err = format!("HTTP {code}");
                continue;
            }
            Err(e) => {
                last_err = format!("{e}");
                continue;
            }
        };
        let ctype = resp.content_type().to_ascii_lowercase();
        if ctype.contains("text/html") || ctype.contains("application/json") {
            last_err = "сервер вернул страницу вместо .osz".into();
            continue;
        }
        let total = resp
            .header("Content-Length")
            .and_then(|s| s.parse::<u64>().ok())
            .unwrap_or(0);
        let mut reader = resp.into_reader();
        let mut buf = [0u8; 64 * 1024];
        let mut received = 0u64;
        let mut file: Option<fs::File> = None;
        let mut last_emit = Instant::now();
        let mut bad = false;
        loop {
            let n = match reader.read(&mut buf) {
                Ok(0) => break,
                Ok(n) => n,
                Err(e) => {
                    last_err = format!("Чтение: {e}");
                    bad = true;
                    break;
                }
            };
            if received == 0 && !(n >= 4 && &buf[..4] == b"PK\x03\x04") {
                last_err = "сервер вернул не .osz".into();
                bad = true;
                break;
            }
            if file.is_none() {
                match fs::File::create(&path) {
                    Ok(f) => file = Some(f),
                    Err(e) => return Err(format!("Файл: {e}")),
                }
            }
            if let Some(f) = file.as_mut() {
                if let Err(e) = f.write_all(&buf[..n]) {
                    return Err(format!("Запись: {e}"));
                }
            }
            received += n as u64;
            if last_emit.elapsed() >= Duration::from_millis(120) {
                emit_download(
                    &app,
                    DownloadUpdate {
                        set_id,
                        phase: "downloading",
                        received,
                        total,
                        error: None,
                    },
                );
                last_emit = Instant::now();
            }
        }
        if bad || received < 1000 {
            drop(file);
            let _ = fs::remove_file(&path);
            if !bad {
                last_err = "файл пустой".into();
            }
            continue;
        }
        drop(file);
        emit_download(
            &app,
            DownloadUpdate {
                set_id,
                phase: "importing",
                received,
                total: if total > 0 { total } else { received },
                error: None,
            },
        );
        let launched = crate::hub::discover_osu_dir()
            .map(|d| d.join("osu!.exe"))
            .filter(|exe| exe.is_file())
            .and_then(|exe| {
                std::process::Command::new(exe)
                    .arg(&path)
                    .spawn()
                    .ok()
            })
            .is_some();
        if !launched {
            #[cfg(windows)]
            shell_open(&path.to_string_lossy());
        }
        emit_download(
            &app,
            DownloadUpdate {
                set_id,
                phase: "done",
                received,
                total: if total > 0 { total } else { received },
                error: None,
            },
        );
        return Ok(());
    }
    Err(last_err)
}

#[tauri::command]
pub fn osu_download(
    app: AppHandle,
    state: tauri::State<'_, AppState>,
    set_id: u64,
) -> Result<(), String> {
    // Validate auth synchronously so the UI gets immediate feedback; when the
    // OAuth token is unavailable the public mirrors can still serve the file.
    let _ = ensure_token(&app, &state, false).ok();
    let app2 = app.clone();
    std::thread::spawn(move || {
        if let Err(e) = download_impl(app2.clone(), set_id) {
            emit_download(
                &app2,
                DownloadUpdate {
                    set_id,
                    phase: "error",
                    received: 0,
                    total: 0,
                    error: Some(e),
                },
            );
        }
    });
    Ok(())
}

/// Chromium transport for osu! API calls that Cloudflare blocks for plain HTTP
/// clients. A hidden WebView2 window loads `https://osu.ppy.sh/` (a real browser
/// origin with normal cookies/JS), executes the request via `fetch`, and returns
/// the body to a local callback listener by navigating to `127.0.0.1:17373/xport`.
mod bridge {
    use super::{is_cloudflare_page, url_decode};
    use base64::Engine;
    use std::collections::HashMap;
    use std::io::{Read, Write};
    use std::net::TcpListener;
    use std::sync::atomic::{AtomicU64, Ordering};
    use std::sync::mpsc::{self, Receiver, Sender};
    use std::sync::{Arc, Mutex, OnceLock};
    use std::time::Duration;
    use tauri::{AppHandle, Manager, WebviewUrl, WebviewWindow, WebviewWindowBuilder};

    type Pending = Arc<Mutex<HashMap<u64, Sender<Result<(u16, String), String>>>>>;

    struct Job {
        id: u64,
        url: String,
        method: String,
        headers: Vec<(String, String)>,
        body: Option<String>,
    }

    struct Bridge {
        jobs: Sender<Job>,
        pending: Pending,
        next_id: AtomicU64,
    }

    static BRIDGE: OnceLock<Bridge> = OnceLock::new();

    fn json(s: &str) -> String {
        serde_json::to_string(s).unwrap_or_else(|_| "\"\"".into())
    }

    fn build_js(job: &Job) -> String {
        let headers = job
            .headers
            .iter()
            .map(|(k, v)| format!("{}: {}", json(k), json(v)))
            .collect::<Vec<_>>()
            .join(", ");
        let body = match &job.body {
            Some(b) => json(b),
            None => "undefined".into(),
        };
        let opts = format!(
            "{{method:{},headers:{{{}}},body:{},credentials:'include'}}",
            json(&job.method),
            headers,
            body
        );
        format!(
            "(function(){{var id={id};var base='http://127.0.0.1:17373/xport?id='+id;fetch({url},{opts}).then(function(r){{return r.text().then(function(t){{return {{s:r.status,t:t}};}});}}).then(function(x){{location.href=base+'&status='+x.s+'&body='+encodeURIComponent(btoa(unescape(encodeURIComponent(x.t))));}}).catch(function(e){{location.href=base+'&err='+encodeURIComponent(String(e&&e.message||e));}});}})();",
            id = job.id,
            url = json(&job.url),
            opts = opts,
        )
    }

    fn spawn_listener(pending: Pending, done: Sender<u64>) {
        std::thread::spawn(move || {
            let listener = match TcpListener::bind(("127.0.0.1", 17373)) {
                Ok(l) => l,
                Err(_) => return,
            };
            let _ = listener.set_nonblocking(true);
            loop {
                match listener.accept() {
                    Ok((mut stream, _)) => {
                        let _ = stream.set_read_timeout(Some(Duration::from_secs(3)));
                        let mut data: Vec<u8> = Vec::new();
                        let mut buf = [0u8; 32768];
                        loop {
                            match stream.read(&mut buf) {
                                Ok(0) => break,
                                Ok(n) => {
                                    data.extend_from_slice(&buf[..n]);
                                    if data.windows(4).any(|w| w == b"\r\n\r\n") || data.len() > 12 * 1024 * 1024 {
                                        break;
                                    }
                                }
                                Err(_) => break,
                            }
                        }
                        let req = String::from_utf8_lossy(&data);
                        let first = req.lines().next().unwrap_or("");
                        let path = first.split_whitespace().nth(1).unwrap_or("");
                        if !path.starts_with("/xport") {
                            let _ = stream.write_all(b"HTTP/1.1 404 Not Found\r\nContent-Length: 0\r\nConnection: close\r\n\r\n");
                            continue;
                        }
                        let query = path.split_once('?').map(|(_, q)| q).unwrap_or("");
                        let mut id: u64 = 0;
                        let mut status: u16 = 0;
                        let mut body = String::new();
                        let mut err: Option<String> = None;
                        for pair in query.split('&') {
                            if let Some((k, v)) = pair.split_once('=') {
                                let v = url_decode(v);
                                match k {
                                    "id" => id = v.parse().unwrap_or(0),
                                    "status" => status = v.parse().unwrap_or(0),
                                    "body" => {
                                        if let Ok(bytes) = base64::engine::general_purpose::STANDARD.decode(v.as_bytes()) {
                                            body = String::from_utf8_lossy(&bytes).to_string();
                                        }
                                    }
                                    "err" => err = Some(v),
                                    _ => {}
                                }
                            }
                        }
                        if id != 0 {
                            let tx = pending.lock().ok().and_then(|mut p| p.remove(&id));
                            if let Some(tx) = tx {
                                let _ = tx.send(match err {
                                    Some(e) => Err(format!("Браузерный мост: {e}")),
                                    None => Ok((status, body)),
                                });
                            }
                            let _ = done.send(id);
                        }
                        let _ = stream.write_all(b"HTTP/1.1 204 No Content\r\nContent-Length: 0\r\nConnection: close\r\n\r\n");
                        let _ = stream.flush();
                    }
                    Err(ref e) if e.kind() == std::io::ErrorKind::WouldBlock => {
                        std::thread::sleep(Duration::from_millis(12));
                    }
                    Err(_) => std::thread::sleep(Duration::from_millis(80)),
                }
            }
        });
    }

    fn ensure_window(app: &AppHandle) -> Result<WebviewWindow, String> {
        if let Some(w) = app.get_webview_window("api-bridge") {
            return Ok(w);
        }
        let app2 = app.clone();
        let (tx, rx) = mpsc::channel::<Result<(), String>>();
        app.run_on_main_thread(move || {
            let res = if app2.get_webview_window("api-bridge").is_some() {
                Ok(())
            } else {
                "https://osu.ppy.sh/"
                    .parse()
                    .map_err(|e| format!("url: {e}"))
                    .and_then(|url| {
                        WebviewWindowBuilder::new(&app2, "api-bridge", WebviewUrl::External(url))
                            .title("Aura API bridge")
                            .visible(false)
                            .focused(false)
                            .decorations(false)
                            .skip_taskbar(true)
                            .shadow(false)
                            .build()
                            .map(|_| ())
                            .map_err(|e| format!("bridge window: {e}"))
                    })
            };
            let _ = tx.send(res);
        })
        .map_err(|e| format!("main thread: {e}"))?;
        rx.recv_timeout(Duration::from_secs(12))
            .map_err(|_| "bridge window timeout".to_string())??;
        for _ in 0..60 {
            if let Some(w) = app.get_webview_window("api-bridge") {
                return Ok(w);
            }
            std::thread::sleep(Duration::from_millis(100));
        }
        Err("bridge window not ready".into())
    }

    fn spawn_worker(app: AppHandle, rx: Receiver<Job>, done_rx: Receiver<u64>) {
        std::thread::spawn(move || {
            let mut first = true;
            while let Ok(job) = rx.recv() {
                let win = match ensure_window(&app) {
                    Ok(w) => w,
                    Err(e) => {
                        let tx = BRIDGE
                            .get()
                            .and_then(|b| b.pending.lock().ok().and_then(|mut p| p.remove(&job.id)));
                        if let Some(tx) = tx {
                            let _ = tx.send(Err(e));
                        }
                        let _ = done_rx.try_recv();
                        continue;
                    }
                };
                if let Ok(url) = "https://osu.ppy.sh/".parse() {
                    let _ = win.navigate(url);
                }
                std::thread::sleep(Duration::from_millis(if first { 1900 } else { 1300 }));
                first = false;
                while done_rx.try_recv().is_ok() {}
                let _ = win.eval(&build_js(&job));
                // Keep the page on the response until the callback has arrived.
                let _ = done_rx.recv_timeout(Duration::from_secs(16));
            }
        });
    }

    pub fn request(
        app: &AppHandle,
        url: &str,
        method: &str,
        headers: Vec<(String, String)>,
        body: Option<String>,
    ) -> Result<(u16, String), String> {
        let b = BRIDGE.get_or_init(|| {
            let pending: Pending = Arc::new(Mutex::new(HashMap::new()));
            let (jobs_tx, jobs_rx) = mpsc::channel::<Job>();
            let (done_tx, done_rx) = mpsc::channel::<u64>();
            spawn_listener(pending.clone(), done_tx);
            spawn_worker(app.clone(), jobs_rx, done_rx);
            Bridge {
                jobs: jobs_tx,
                pending,
                next_id: AtomicU64::new(1),
            }
        });
        let mut last = String::from("браузерный мост не ответил");
        for attempt in 0..3 {
            let id = b.next_id.fetch_add(1, Ordering::SeqCst);
            let (tx, rx) = mpsc::channel();
            b.pending
                .lock()
                .map_err(|_| "bridge lock".to_string())?
                .insert(id, tx);
            if b.jobs
                .send(Job {
                    id,
                    url: url.to_string(),
                    method: method.to_string(),
                    headers: headers.clone(),
                    body: body.clone(),
                })
                .is_err()
            {
                return Err("Очередь браузерного моста недоступна".into());
            }
            match rx.recv_timeout(Duration::from_secs(24)) {
                Ok(Ok((status, text))) => {
                    if is_cloudflare_page(&text) && attempt < 2 {
                        last = "Cloudflare challenge".into();
                        std::thread::sleep(Duration::from_millis(900));
                        continue;
                    }
                    return Ok((status, text));
                }
                Ok(Err(e)) => {
                    last = e;
                    if attempt < 2 {
                        std::thread::sleep(Duration::from_millis(500));
                        continue;
                    }
                }
                Err(_) => {
                    if let Ok(mut p) = b.pending.lock() {
                        p.remove(&id);
                    }
                    last = "таймаут браузерного моста".into();
                }
            }
        }
        Err(last)
    }
}
