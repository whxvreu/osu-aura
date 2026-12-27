import "./fonts.css";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import App from "./App";
import { AnalyzerWindow } from "./components/AnalyzerWindow";
import { Launcher } from "./components/Launcher";
import "./styles.css";
import "./launcher.css";

const view = new URLSearchParams(window.location.search).get("view");

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    {view === "launcher" ? <Launcher /> : view === "analyzer" ? <AnalyzerWindow /> : <App />}
  </StrictMode>,
);
