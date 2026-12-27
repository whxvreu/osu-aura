import { api } from "../api";
import { dict, useLang } from "../i18n";
import { AnalyzerBody } from "./AnalyzerBody";

const RU = {
  title: "Анализатор",
  subtitle: "Ошибки по нотам и область планшета",
  minimize: "Свернуть",
  close: "Закрыть",
};

const EN: typeof RU = {
  title: "Analyzer",
  subtitle: "Per-note errors and tablet area",
  minimize: "Minimize",
  close: "Close",
};

export function AnalyzerWindow() {
  const lang = useLang();
  const T = dict(lang, RU, EN);
  return (
    <div className="anwin">
      <header className="anwin__head" data-tauri-drag-region>
        <div className="anwin__brand" data-tauri-drag-region>
          <span className="anwin__logo" aria-hidden="true">
            ⌖
          </span>
          <div className="anwin__titles" data-tauri-drag-region>
            <div className="anwin__title" data-tauri-drag-region>
              {T.title}
            </div>
            <div className="anwin__sub" data-tauri-drag-region>
              {T.subtitle}
            </div>
          </div>
        </div>
        <div className="anwin__winbtns">
          <button
            type="button"
            className="anwin__wbtn"
            title={T.minimize}
            aria-label={T.minimize}
            onClick={() => void api.minimizeAnalyzer()}
          >
            <svg viewBox="0 0 16 16" width="12" height="12" aria-hidden="true">
              <path d="M3 8h10" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
            </svg>
          </button>
          <button
            type="button"
            className="anwin__wbtn anwin__wbtn--close"
            title={T.close}
            aria-label={T.close}
            onClick={() => void api.hideAnalyzer()}
          >
            <svg viewBox="0 0 16 16" width="12" height="12" aria-hidden="true">
              <path d="m3.5 3.5 9 9M12.5 3.5l-9 9" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
            </svg>
          </button>
        </div>
      </header>
      <AnalyzerBody variant="window" />
    </div>
  );
}

export default AnalyzerWindow;
