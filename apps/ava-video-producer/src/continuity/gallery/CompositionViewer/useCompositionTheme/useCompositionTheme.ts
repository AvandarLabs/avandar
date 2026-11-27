import { useCallback, useEffect, useMemo, useState } from "react";
import { FilmThemeMessages } from "../../../../showcase/FilmThemeMessages/FilmThemeMessages";
import {
  type VideoThemeSnapshot,
  VideoThemeSnapshots,
} from "../../../../videoTheme/VideoThemeSnapshots/VideoThemeSnapshots";
import {
  type ReceivedThemeAcknowledgement,
  type ThemeExportState,
  ThemeExportState as ThemeExportStateModule,
} from "../ThemeExportState/ThemeExportState";
import { usePlayerReplies } from "./usePlayerReplies";
import type { FilmTextFitIssue } from "../../../../showcase/textFit/filmTextFit.types";
import type { Player } from "./useCompositionTheme.types";

type Options = {
  id: string;
  player: Player;
  snapshot: VideoThemeSnapshot | undefined;
  isScene: boolean;
  hasDraftIssues: boolean;
};

/** Identity acknowledged by the live player when fit and fonts are ready. */
export type AcknowledgedCompositionTheme = {
  hash: string;
  filmFontSignature?: string;
  requestKey?: string;
};

/**
 * The live player's theme export state, diagnostics, read tokens, and retry.
 */
export type CompositionThemeState = {
  exportState: ThemeExportState;
  usedTokens: readonly string[];
  fitIssues: readonly FilmTextFitIssue[];
  isPreviewStale: boolean;
  acknowledgedIdentity?: AcknowledgedCompositionTheme;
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

function _buildAcknowledgedIdentity(
  options: Readonly<{
    exportState: Readonly<ThemeExportState>;
    acknowledgement: Readonly<ReceivedThemeAcknowledgement> | undefined;
  }>,
): AcknowledgedCompositionTheme | undefined {
  const { exportState, acknowledgement } = options;
  if (exportState.kind !== "ready" || !acknowledgement?.hash) {
    return undefined;
  }
  return {
    hash: acknowledgement.hash,
    filmFontSignature: acknowledgement.filmFontSignature,
    requestKey: acknowledgement.requestKey,
  };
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
  const requestKey = snapshotKey
    ? `${id}:${expected?.hash}:${attempt}`
    : undefined;
  return { snapshotKey, expected, requestKey, setAttempt };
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
  options: Readonly<{
    isScene: boolean;
    hasDraftIssues: boolean;
    expectedHash: string | undefined;
    requestKey: string | undefined;
    isTimedOut: boolean;
    replies: ReturnType<typeof usePlayerReplies>;
    retry: () => void;
  }>,
): CompositionThemeState {
  const { replies, requestKey } = options;
  const currentReply =
    (requestKey ? replies.byRequestKey[requestKey] : undefined) ??
    replies.acknowledgement;
  const acknowledgement = ThemeExportStateModule.getCurrentAcknowledgement({
    acknowledgement: currentReply,
    requestKey,
  });
  const exportState = ThemeExportStateModule.getThemeExportState({
    isScene: options.isScene,
    hasDraftIssues: options.hasDraftIssues,
    expectedHash: options.expectedHash,
    expectedRequestKey: requestKey,
    requireStrictReadiness: true,
    acknowledgement,
    isTimedOut: options.isTimedOut,
  });
  const acknowledgedIdentity = _buildAcknowledgedIdentity({
    exportState,
    acknowledgement,
  });
  return {
    exportState,
    usedTokens: replies.paths,
    fitIssues: acknowledgement?.fitIssues ?? [],
    isPreviewStale: Boolean(
      replies.lastValidAcknowledgement && exportState.kind !== "ready",
    ),
    ...(acknowledgedIdentity ? { acknowledgedIdentity } : {}),
    retry: options.retry,
  };
}

/**
 * Keeps the live player on the draft's theme: sends the item's snapshot,
 * tracks revision-matched acknowledgements, exposes fit diagnostics and
 * stale-preview state, and collects read tokens.
 */
export function useCompositionTheme(
  options: Readonly<Options>,
): CompositionThemeState {
  const { id, player, snapshot, isScene, hasDraftIssues } = options;
  const { snapshotKey, expected, requestKey, setAttempt } = useThemeRequest({
    snapshot,
    id,
  });
  const send = useThemeSender({
    request: { id, key: requestKey },
    player,
    snapshotKey,
  });
  const replies = usePlayerReplies({
    id,
    player,
    currentRequestKey: requestKey,
    onOptions: send,
  });
  const isTimedOut = useRequestTimeout(requestKey);
  return _buildCompositionThemeResult({
    isScene,
    hasDraftIssues,
    expectedHash: expected?.hash,
    requestKey,
    isTimedOut,
    replies,
    retry: () => {
      return setAttempt((current) => {
        return current + 1;
      });
    },
  });
}
