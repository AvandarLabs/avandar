import { useCallback, useEffect, useRef, useState } from "react";
import { ATLAS_THEME_CHANGE } from "../../gallery/atlasThemeHref";
import {
  ATLAS_PRESET_THEME_IDS,
  BUILT_IN_VIDEO_THEMES,
} from "../../videoTheme/makeVideoThemeLibraryFromDocuments/makeVideoThemeLibraryFromDocuments";
import { ThemeDraftStorage } from "../ThemeDraftStorage/ThemeDraftStorage";
import type { VideoThemeLibrary } from "../../videoTheme/videoTheme.types";
import type { BrowserStorage } from "./getBrowserStorage";

function _getRememberableKey(library: VideoThemeLibrary): string {
  return [...library.keys()]
    .filter((id) => {
      return (
        !BUILT_IN_VIDEO_THEMES.has(id) ||
        (ATLAS_PRESET_THEME_IDS as readonly string[]).includes(id)
      );
    })
    .join(",");
}

function _writePickedTheme(id: string): void {
  const url = new URL(location.href);
  url.searchParams.set("theme", id);
  try {
    history.replaceState(history.state, "", url);
    window.dispatchEvent(new window.Event(ATLAS_THEME_CHANGE));
  } catch {
    // A sandboxed frame can refuse URL changes. The choice still applies.
  }
}

function useChosenTheme() {
  const chosen = useRef<string | undefined>(undefined);
  useEffect(function restorePickOnBack() {
    const restorePick = () => {
      if (chosen.current !== undefined) {
        _writePickedTheme(chosen.current);
      }
    };
    window.addEventListener("popstate", restorePick);
    return () => {
      return window.removeEventListener("popstate", restorePick);
    };
  }, []);
  return chosen;
}

/**
 * The theme being edited and a way to switch it. Reads `?theme=` and the
 * viewer's last choice; a URL theme that loads after the built-ins is
 * adopted until the viewer picks one. Switching rewrites `?theme=` so a
 * shared link opens the same theme.
 */
export function useActiveThemeId(
  options: Readonly<{ library: VideoThemeLibrary; storage: BrowserStorage }>,
): readonly [string, (themeId: string) => void] {
  const { library, storage } = options;
  const availableKey = [...library.keys()].join(",");
  const rememberableKey = _getRememberableKey(library);
  const chosen = useChosenTheme();
  const [themeId, setThemeId] = useState(() => {
    return ThemeDraftStorage.getActiveThemeIdFromLocation({
      search: location.search,
      storage,
      available: availableKey.split(","),
      fallbackId: ATLAS_PRESET_THEME_IDS[0],
      rememberable: rememberableKey.split(","),
    });
  });
  useEffect(
    function restoreActiveTheme() {
      if (chosen.current === undefined) {
        setThemeId(
          ThemeDraftStorage.getActiveThemeIdFromLocation({
            search: location.search,
            storage,
            available: availableKey.split(","),
            fallbackId: ATLAS_PRESET_THEME_IDS[0],
            rememberable: rememberableKey.split(","),
          }),
        );
      }
    },
    [availableKey, chosen, rememberableKey, storage],
  );
  const selectTheme = useCallback(
    (id: string) => {
      chosen.current = id;
      setThemeId(id);
      ThemeDraftStorage.rememberActiveThemeId({ storage, themeId: id });
      _writePickedTheme(id);
    },
    [chosen, storage],
  );
  return [themeId, selectTheme] as const;
}
