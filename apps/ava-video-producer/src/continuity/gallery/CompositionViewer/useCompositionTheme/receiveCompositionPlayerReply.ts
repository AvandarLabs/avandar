import { FilmThemeMessages } from "../../../../showcase/FilmThemeMessages/FilmThemeMessages";
import {
  ThemeExportState,
  type ReceivedThemeAcknowledgement,
} from "../ThemeExportState/ThemeExportState";
import type {
  DraftRevisionIdentity,
  PlayerReplies,
} from "./useCompositionTheme.types";
import type { Dispatch, SetStateAction } from "react";

type ReceiveCompositionPlayerReplyOptions = {
  event: MessageEvent<unknown>;
  id: string;
  onOptions: () => void;
  setReplies: Dispatch<SetStateAction<PlayerReplies>>;
};

function _isOptionsFrom({
  data,
  id,
}: Readonly<{ data: unknown; id: string }>): boolean {
  return (
    typeof data === "object" &&
    data !== null &&
    "type" in data &&
    data.type === "film-options" &&
    "id" in data &&
    data.id === id
  );
}

function _isStrictReadyAcknowledgement(
  acknowledgement: Readonly<ReceivedThemeAcknowledgement>,
): boolean {
  return (
    typeof acknowledgement.requestKey === "string" &&
    acknowledgement.requestKey.length > 0 &&
    typeof acknowledgement.hash === "string" &&
    acknowledgement.hash.length > 0 &&
    typeof acknowledgement.filmFontSignature === "string" &&
    acknowledgement.filmFontSignature.length > 0 &&
    acknowledgement.fitOk === true &&
    acknowledgement.fontsReady === true &&
    acknowledgement.issues.length === 0 &&
    (acknowledgement.fitIssues === undefined ||
      acknowledgement.fitIssues.length === 0)
  );
}

function _makeRevisionFromAcknowledgement(
  acknowledgement: Readonly<ReceivedThemeAcknowledgement>,
): DraftRevisionIdentity {
  return {
    requestKey: acknowledgement.requestKey ?? "",
    themeHash: acknowledgement.hash ?? "",
    filmFontSignature: acknowledgement.filmFontSignature,
  };
}

/**
 * Merges one player acknowledgement into `PlayerReplies` without allowing
 * stale replies to overwrite current-revision state or hide fit failures.
 */
export function mergeCompositionAcknowledgement(
  options: Readonly<{
    current: Readonly<PlayerReplies>;
    acknowledgement: Readonly<ReceivedThemeAcknowledgement>;
  }>,
): PlayerReplies {
  const { current, acknowledgement } = options;
  const isStrictReady = _isStrictReadyAcknowledgement(acknowledgement);
  const matchesCurrent =
    acknowledgement.requestKey !== undefined &&
    acknowledgement.requestKey === current.currentRevision.requestKey;
  if (!matchesCurrent) {
    const lastValidRevision =
      !current.lastValidRevision && isStrictReady
        ? _makeRevisionFromAcknowledgement(acknowledgement)
        : current.lastValidRevision;
    return { ...current, lastValidRevision };
  }
  const matchesReadyRevision =
    isStrictReady &&
    acknowledgement.hash === current.currentRevision.themeHash &&
    (current.currentRevision.filmFontSignature === undefined ||
      acknowledgement.filmFontSignature ===
        current.currentRevision.filmFontSignature);
  return {
    ...current,
    currentAcknowledgement: acknowledgement,
    ...(matchesReadyRevision
      ? {
          lastValidRevision: {
            ...current.currentRevision,
            filmFontSignature: acknowledgement.filmFontSignature,
          },
        }
      : {}),
  };
}

/** Process theme acknowledgements and token usage for the active film only. */
export function receiveCompositionPlayerReply(
  options: Readonly<ReceiveCompositionPlayerReplyOptions>,
): void {
  const { event, id, onOptions, setReplies } = options;
  const { data } = event;
  if (_isOptionsFrom({ data, id })) {
    onOptions();
  }
  const acknowledgement = ThemeExportState.receiveThemeAcknowledgement({
    data,
    id,
  });
  if (acknowledgement) {
    setReplies((current) => {
      return current.id === id
        ? mergeCompositionAcknowledgement({ current, acknowledgement })
        : current;
    });
  }
  const tokensMessage = { data, id };
  if (FilmThemeMessages.isFilmTokensUsedMessage(tokensMessage)) {
    const { data: tokensUsed } = tokensMessage;
    setReplies((current) => {
      return current.id === id
        ? { ...current, paths: [...tokensUsed.paths] }
        : current;
    });
  }
}
