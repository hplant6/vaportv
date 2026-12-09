import { useState } from "react";
import type { ThemeId } from "../../../shared/types";
import { THEMES, chooseTheme, currentTheme } from "../theme";

/** Settings → Theme: the app's look (colours, panels and type; tokens.css and theme.ts). */
export function ThemeSettings() {
  const [theme, setTheme] = useState(currentTheme);
  const pick = (id: ThemeId): void => {
    if (id === theme) return;
    setTheme(id);
    void chooseTheme(id);
  };

  return (
    <div className="settings-group">
      <h3 className="settings-heading display">Theme</h3>
      <div className="setting-list" data-focus-memory="settings-theme">
        {THEMES.map((t) => (
          <button
            key={t.id}
            className={`setting-row${theme === t.id ? " on" : ""}`}
            tabIndex={-1}
            role="radio"
            aria-checked={theme === t.id}
            data-focusable=""
            data-select-sound="move"
            onClick={() => pick(t.id)}
          >
            <span className="radio" aria-hidden="true" />
            <span className="setting-name display">{t.name}</span>
            <span className="setting-detail">{t.detail}</span>
          </button>
        ))}
      </div>
    </div>
  );
}
