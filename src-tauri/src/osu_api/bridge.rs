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
