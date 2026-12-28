import "./fonts.css";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import App from "./App";
import { loadLayout } from "./api";
import { AnalyzerWindow } from "./components/AnalyzerWindow";
import { Launcher } from "./components/Launcher";
import { exportLayoutNow, hydrateLayout } from "./store";
import "./styles.css";
import "./launcher.css";

const view = new URLSearchParams(window.location.search).get("view");

async function boot() {
  // Restore widget layout/profiles from the app config dir before first render
  // (WebView localStorage is wiped by NSIS updates; the config file is not).
  try {
    const raw = await loadLayout();
    if (raw) {
      if (!hydrateLayout(raw)) exportLayoutNow();
    } else {
      exportLayoutNow();
    }
  } catch {
    // fall back to localStorage/defaults
  }
  createRoot(document.getElementById("root")!).render(
    <StrictMode>
      {view === "launcher" ? <Launcher /> : view === "analyzer" ? <AnalyzerWindow /> : <App />}
    </StrictMode>,
  );
}

void boot();
