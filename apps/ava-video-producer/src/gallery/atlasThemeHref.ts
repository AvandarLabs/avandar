import { useSyncExternalStore } from "react";

/** Signals an explicit pick after the current history entry changes. */
export const ATLAS_THEME_CHANGE = "atlas-theme-change";

function readTheme(): string | null {
  return new URLSearchParams(globalThis.location?.search).get("theme");
}

function subscribe(listener: () => void): () => void {
  window.addEventListener(ATLAS_THEME_CHANGE, listener);
  return () => {
    window.removeEventListener(ATLAS_THEME_CHANGE, listener);
  };
}

/** Carries only the explicit theme to the destination's own selectors. */
export function atlasThemeHref(target: string, theme = readTheme()): string {
  if (theme === null) {
    return target;
  }
  return (
    target + (target.includes("?") ? "&" : "?") + new URLSearchParams({ theme })
  );
}

/** Updates real anchors even when a pick matches the displayed fallback. */
export function useAtlasTheme(): string | null {
  return useSyncExternalStore(subscribe, readTheme, readTheme);
}
