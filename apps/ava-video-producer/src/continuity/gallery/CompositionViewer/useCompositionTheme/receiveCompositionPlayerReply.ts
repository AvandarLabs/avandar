import { FilmThemeMessages } from "../../../../showcase/FilmThemeMessages/FilmThemeMessages";
import { FontFitStatus } from "../../../../videoThemeEditor/FontFitStatus/FontFitStatus";
import {
  ThemeExportState,
  type ReceivedThemeAcknowledgement,
} from "../ThemeExportState/ThemeExportState";
import type { DraftPreviewReply } from "../../../../videoThemeEditor/FontFitStatus/FontFitStatus.types";
import type { PlayerReplies } from "./useCompositionTheme.types";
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

function _toDraftPreviewReply(
  acknowledgement: Readonly<ReceivedThemeAcknowledgement>,
): DraftPreviewReply {
  const [firstIssue] = acknowledgement.issues;
  const errorCode =
    acknowledgement.hash === undefined && firstIssue?.path === ""
      ? firstIssue.message
      : undefined;
  return {
    requestKey: acknowledgement.requestKey,
    themeHash: acknowledgement.hash,
    filmFontSignature: acknowledgement.filmFontSignature,
    fitOk: acknowledgement.fitOk,
    fontsReady: acknowledgement.fontsReady,
    fitIssues: acknowledgement.fitIssues
      ? [...acknowledgement.fitIssues]
      : undefined,
    errorCode,
    errorMessage: firstIssue?.message,
  };
}

function _mergeAcknowledgement(
  options: Readonly<{
    current: Readonly<PlayerReplies>;
    acknowledgement: Readonly<ReceivedThemeAcknowledgement>;
  }>,
): PlayerReplies {
  const { current, acknowledgement } = options;
  const reply = _toDraftPreviewReply(acknowledgement);
  const updatedPreviewState = FontFitStatus.receiveDraftReply({
    state: current.previewState,
    reply,
  });
  const matchesCurrent =
    acknowledgement.requestKey !== undefined &&
    acknowledgement.requestKey ===
      current.previewState.currentRevision.requestKey;
  return {
    ...current,
    previewState: updatedPreviewState,
    ...(matchesCurrent ? { currentAcknowledgement: acknowledgement } : {}),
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
        ? _mergeAcknowledgement({ current, acknowledgement })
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
