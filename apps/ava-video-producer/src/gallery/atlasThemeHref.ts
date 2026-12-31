import { useSyncExternalStore } from "react";

/** Signals an explicit pick after the current history entry changes. */
export const ATLAS_THEME_CHANGE = "atlas-theme-change";

function _readTheme(): string | null {
  return new URLSearchParams(globalThis.location?.search).get("theme");
}

function _subscribe(listener: () => void): () => void {
  window.addEventListener(ATLAS_THEME_CHANGE, listener);
  return () => {
    window.removeEventListener(ATLAS_THEME_CHANGE, listener);
  };
}

/** Carries only the explicit theme to the destination's own selectors. */
export function atlasThemeHref(target: string, theme = _readTheme()): string {
  return theme === null
    ? target
    : `${target}${target.includes("?") ? "&" : "?"}${new URLSearchParams({ theme })}`;
}

/** Reads the explicit URL theme for anchors, including same-theme picks. */
export function useAtlasTheme(): string | null {
  return useSyncExternalStore(_subscribe, _readTheme, _readTheme);
}
