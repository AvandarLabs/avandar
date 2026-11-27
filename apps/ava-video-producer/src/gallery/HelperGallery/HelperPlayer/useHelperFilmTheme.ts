import { useEffect, useState } from "react";
import { FilmThemeMessages } from "../../../showcase/FilmThemeMessages/FilmThemeMessages";
import type { Film } from "../../../showcase/showcase.types";
import type { VideoThemeSnapshot } from "../../../videoTheme/VideoThemeSnapshots/VideoThemeSnapshots";

/**
 * Active helper film theme snapshot and its pending acknowledgement metadata.
 */
export type HelperFilmThemeState = {
  theme: VideoThemeSnapshot | undefined;
  themeHash?: string;
  requestKey?: string;
};

function _applyHelperThemeMessage(
  options: Readonly<{
    event: MessageEvent<unknown>;
    filmId: string;
    onAccepted: (nextState: HelperFilmThemeState) => void;
  }>,
): void {
  const { event, filmId, onAccepted } = options;
  if (event.origin !== location.origin || event.source !== window.parent) {
    return;
  }
  const control = FilmThemeMessages.parseFilmControlMessage({
    data: event.data,
    id: filmId,
  });
  if (control?.action !== "theme") {
    return;
  }
  const { snapshot, message } = FilmThemeMessages.makeAcknowledgementFromTheme({
    id: filmId,
    value: control.value,
    requestKey: control.requestKey,
  });
  if (snapshot && message.type === "film-theme") {
    onAccepted({
      theme: snapshot,
      themeHash: message.hash,
      requestKey: control.requestKey,
    });
    return;
  }
  window.parent.postMessage(message, location.origin);
}

/**
 * The theme a helper's live player draws in: the film's own, until the
 * embedding Atlas page posts a `theme` control with its draft. Invalid
 * snapshots are refused immediately; valid snapshots wait for font readiness
 * before `HelperPlayer` posts its ready acknowledgement.
 */
export function useHelperFilmTheme(
  film: Pick<Film, "id" | "theme">,
): HelperFilmThemeState {
  const [themeState, setThemeState] = useState<HelperFilmThemeState>(() => {
    return { theme: film.theme };
  });
  useEffect(
    function listenForThemeControls() {
      const receive = (event: MessageEvent<unknown>) => {
        _applyHelperThemeMessage({
          event,
          filmId: film.id,
          onAccepted: setThemeState,
        });
      };
      window.addEventListener("message", receive);
      return () => {
        return window.removeEventListener("message", receive);
      };
    },
    [film.id],
  );
  return themeState;
}
