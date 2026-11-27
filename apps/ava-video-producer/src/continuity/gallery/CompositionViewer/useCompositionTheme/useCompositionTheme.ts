import { useCallback, useEffect, useMemo, useState } from "react";
import { FilmThemeMessages } from "../../../../showcase/FilmThemeMessages/FilmThemeMessages";
import {
  type VideoThemeSnapshot,
  VideoThemeSnapshots,
} from "../../../../videoTheme/VideoThemeSnapshots/VideoThemeSnapshots";
import { advanceCompositionRequestRevision } from "./advanceCompositionRequestRevision";
import {
  buildCompositionThemeState,
  type CompositionThemeState,
} from "./buildCompositionThemeState";
import { usePlayerReplies } from "./usePlayerReplies";
import type { ResolvedVideoTheme } from "../../../../videoTheme/videoTheme.types";
import type { DraftRevisionIdentity } from "../../../../videoThemeEditor/FontFitStatus/FontFitStatus.types";
import type { Player } from "./useCompositionTheme.types";

type Options = {
  id: string;
  player: Player;
  snapshot: VideoThemeSnapshot | undefined;
  appearanceKey?: string;
  expectedFilmFontSignature?: string;
  isScene: boolean;
  hasDraftIssues: boolean;
};

type ThemeRequestState = {
  snapshotKey: string;
  expectedHash: string | undefined;
  requestKey: string | undefined;
  setAttempt: (updater: (current: number) => number) => void;
};

/** About 100 ms, so dragging a slider does not flood the player. */
const THEME_SEND_DELAY_MS = 100;

/**
 * How long the player has to acknowledge a theme before the gallery offers a
 * retry.
 */
const ACKNOWLEDGEMENT_TIMEOUT_MS = 8000;

function _expectedTheme({
  snapshotKey,
  id,
}: Readonly<{
  snapshotKey: string;
  id: string;
}>): ResolvedVideoTheme | undefined {
  if (!snapshotKey) {
    return undefined;
  }
  try {
    return VideoThemeSnapshots.toResolvedTheme({
      snapshot: FilmThemeMessages.parseVideoThemeSnapshot(
        JSON.parse(snapshotKey),
      ),
      overrideIds: [id],
    });
  } catch {
    return undefined;
  }
}

function useThemeRequest(
  options: Readonly<Pick<Options, "snapshot" | "id" | "appearanceKey">>,
): ThemeRequestState {
  const { snapshot, id, appearanceKey = "" } = options;
  const snapshotKey = snapshot ? JSON.stringify(snapshot) : "";
  const expected = useMemo(() => {
    return _expectedTheme({ snapshotKey, id });
  }, [snapshotKey, id]);
  const [attempt, setAttempt] = useState(0);
  const triggerKey = JSON.stringify([id, snapshotKey, appearanceKey, attempt]);
  const [revisionState, setRevisionState] = useState(() => {
    return { triggerKey, revision: 1 };
  });
  const nextRevision = advanceCompositionRequestRevision({
    current: revisionState,
    triggerKey,
  });
  if (nextRevision.revision !== revisionState.revision) {
    setRevisionState(nextRevision);
  }
  const requestKey = snapshotKey
    ? `${id}:r${nextRevision.revision}:${expected?.hash ?? "invalid"}:${attempt}`
    : undefined;
  return { snapshotKey, expectedHash: expected?.hash, requestKey, setAttempt };
}

function useRequestTimeout(requestKey: string | undefined): boolean {
  const [timedOutKey, setTimedOutKey] = useState<string>();
  useEffect(
    function timeOutUnansweredRequest() {
      if (requestKey === undefined) {
        return;
      }
      const timer = setTimeout(() => {
        return setTimedOutKey(requestKey);
      }, ACKNOWLEDGEMENT_TIMEOUT_MS);
      return () => {
        clearTimeout(timer);
        setTimedOutKey(undefined);
      };
    },
    [requestKey],
  );
  return requestKey !== undefined && timedOutKey === requestKey;
}

function useThemeSender({
  request,
  player,
  snapshotKey,
}: Readonly<{
  request: Readonly<{ id: string; key: string | undefined }>;
  player: Player;
  snapshotKey: string;
}>): () => void {
  const { id, key: requestKey } = request;
  const send = useCallback(() => {
    if (snapshotKey) {
      player.current?.contentWindow?.postMessage(
        {
          type: "film-control",
          id,
          action: "theme",
          value: JSON.parse(snapshotKey),
          requestKey,
        },
        location.origin,
      );
    }
  }, [id, player, snapshotKey, requestKey]);
  useEffect(
    function sendThemeAfterDelay() {
      const timer = setTimeout(send, THEME_SEND_DELAY_MS);
      return () => {
        return clearTimeout(timer);
      };
    },
    [send],
  );
  return send;
}

/**
 * Keeps the live player on the draft's theme: sends monotonic revisions across
 * theme and appearance edits, tracks strict acknowledgements through
 * `FontFitStatus`, exposes fit diagnostics and stale-preview state, and
 * collects read tokens.
 */
export function useCompositionTheme(
  options: Readonly<Options>,
): CompositionThemeState {
  const { id, player, expectedFilmFontSignature, isScene, hasDraftIssues } =
    options;
  const { snapshotKey, expectedHash, requestKey, setAttempt } =
    useThemeRequest(options);
  const currentRevision = useMemo<DraftRevisionIdentity>(() => {
    return {
      requestKey: requestKey ?? "",
      themeHash: expectedHash ?? "",
      filmFontSignature: expectedFilmFontSignature,
    };
  }, [requestKey, expectedHash, expectedFilmFontSignature]);
  const send = useThemeSender({
    request: { id, key: requestKey },
    player,
    snapshotKey,
  });
  const replies = usePlayerReplies({
    id,
    player,
    currentRevision,
    onOptions: send,
  });
  const retry = useCallback(() => {
    setAttempt((current) => {
      return current + 1;
    });
  }, [setAttempt]);
  return buildCompositionThemeState({
    isScene,
    hasDraftIssues,
    expectedHash,
    expectedFilmFontSignature,
    requestKey,
    isTimedOut: useRequestTimeout(requestKey),
    replies,
    retry,
  });
}
