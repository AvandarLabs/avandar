import { useCallback, useEffect, useMemo, useState } from "react";
import { FilmThemeMessages } from "../../../../showcase/FilmThemeMessages/FilmThemeMessages";
import {
  type VideoThemeSnapshot,
  VideoThemeSnapshots,
} from "../../../../videoTheme/VideoThemeSnapshots/VideoThemeSnapshots";
import { FontFitStatus } from "../../../../videoThemeEditor/FontFitStatus/FontFitStatus";
import {
  type ThemeExportState,
  ThemeExportState as ThemeExportStateModule,
} from "../ThemeExportState/ThemeExportState";
import { usePlayerReplies } from "./usePlayerReplies";
import type { FilmTextFitIssue } from "../../../../showcase/textFit/filmTextFit.types";
import type { DraftRevisionIdentity } from "../../../../videoThemeEditor/FontFitStatus/FontFitStatus.types";
import type { Player, PlayerReplies } from "./useCompositionTheme.types";

type Options = {
  id: string;
  player: Player;
  snapshot: VideoThemeSnapshot | undefined;
  isScene: boolean;
  hasDraftIssues: boolean;
};

type AcknowledgedCompositionTheme = {
  hash: string;
  filmFontSignature?: string;
  requestKey?: string;
};

type CompositionThemeState = {
  exportState: ThemeExportState;
  usedTokens: string[];
  fitIssues: FilmTextFitIssue[];
  isPreviewStale: boolean;
  acknowledgedIdentity?: AcknowledgedCompositionTheme;
  retry: () => void;
};

type BuildCompositionThemeResultOptions = {
  isScene: boolean;
  hasDraftIssues: boolean;
  expectedHash: string | undefined;
  expectedFilmFontSignature?: string;
  requestKey: string | undefined;
  isTimedOut: boolean;
  replies: PlayerReplies;
  retry: () => void;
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
}: Readonly<{ snapshotKey: string; id: string }>) {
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

function useThemeRequest({
  snapshot,
  id,
}: Readonly<Pick<Options, "snapshot" | "id">>) {
  const snapshotKey = snapshot ? JSON.stringify(snapshot) : "";
  const expected = useMemo(() => {
    return _expectedTheme({ snapshotKey, id });
  }, [snapshotKey, id]);
  const [attempt, setAttempt] = useState(0);
  const triggerKey = `${id}\0${snapshotKey}\0${attempt}`;
  const [revisionState, setRevisionState] = useState(() => {
    return { triggerKey, revision: 1 };
  });
  const currentRevisionNumber =
    revisionState.triggerKey === triggerKey
      ? revisionState.revision
      : revisionState.revision + 1;
  if (revisionState.triggerKey !== triggerKey) {
    setRevisionState({ triggerKey, revision: currentRevisionNumber });
  }
  const requestKey = snapshotKey
    ? `${id}:r${currentRevisionNumber}:${expected?.hash ?? "invalid"}:${attempt}`
    : undefined;
  return {
    snapshotKey,
    expected,
    expectedFilmFontSignature: snapshot?.expectedTypographySignature,
    requestKey,
    setAttempt,
  };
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
}>) {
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

function _buildCompositionThemeResult(
  options: Readonly<BuildCompositionThemeResultOptions>,
): CompositionThemeState {
  const { replies, requestKey } = options;
  const fitStatus = FontFitStatus.getDraftFitStatus(replies.previewState);
  const acknowledgement = ThemeExportStateModule.getCurrentAcknowledgement({
    acknowledgement: replies.currentAcknowledgement,
    requestKey,
  });
  const exportState = ThemeExportStateModule.getThemeExportState({
    isScene: options.isScene,
    hasDraftIssues: options.hasDraftIssues,
    expectedHash: options.expectedHash,
    expectedFilmFontSignature: options.expectedFilmFontSignature,
    expectedRequestKey: requestKey,
    requireStrictReadiness: true,
    acknowledgement,
    isTimedOut: options.isTimedOut,
  });
  const acknowledged =
    exportState.kind === "ready" ? fitStatus.acknowledgedRevision : undefined;
  return {
    exportState,
    usedTokens: replies.paths,
    fitIssues: replies.previewState.currentFitIssues,
    isPreviewStale: fitStatus.isPreviewStale,
    ...(acknowledged
      ? {
          acknowledgedIdentity: {
            hash: acknowledged.themeHash,
            filmFontSignature: acknowledged.filmFontSignature,
            requestKey: acknowledged.requestKey,
          },
        }
      : {}),
    retry: options.retry,
  };
}

/**
 * Keeps the live player on the draft's theme: sends monotonic revisions,
 * tracks strict acknowledgements through `FontFitStatus`, exposes fit
 * diagnostics and stale-preview state, and collects read tokens.
 */
export function useCompositionTheme(
  options: Readonly<Options>,
): CompositionThemeState {
  const { id, player, snapshot, isScene, hasDraftIssues } = options;
  const {
    snapshotKey,
    expected,
    expectedFilmFontSignature,
    requestKey,
    setAttempt,
  } = useThemeRequest({ snapshot, id });
  const currentRevision = useMemo<DraftRevisionIdentity>(() => {
    return {
      requestKey: requestKey ?? "",
      themeHash: expected?.hash ?? "",
      filmFontSignature: expectedFilmFontSignature,
    };
  }, [requestKey, expected?.hash, expectedFilmFontSignature]);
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
  return _buildCompositionThemeResult({
    isScene,
    hasDraftIssues,
    expectedHash: expected?.hash,
    expectedFilmFontSignature,
    requestKey,
    isTimedOut: useRequestTimeout(requestKey),
    replies,
    retry,
  });
}
