import { FilmThemeMessages } from "../../../../showcase/FilmThemeMessages/FilmThemeMessages";
import {
  ThemeExportState,
  type ReceivedThemeAcknowledgement,
} from "../ThemeExportState/ThemeExportState";
import type { PlayerReplies } from "./useCompositionTheme.types";
import type { Dispatch, SetStateAction } from "react";

function _isOptionsFrom({
  data,
  id,
}: Readonly<{
  data: unknown;
  id: string;
}>): boolean {
  return (
    typeof data === "object" &&
    data !== null &&
    "type" in data &&
    data.type === "film-options" &&
    "id" in data &&
    data.id === id
  );
}

function _mergeAcknowledgement(
  options: Readonly<{
    current: Readonly<PlayerReplies>;
    acknowledgement: Readonly<ReceivedThemeAcknowledgement>;
    currentRequestKey: string | undefined;
  }>,
): PlayerReplies {
  const { current, acknowledgement, currentRequestKey } = options;
  const isValidFrame =
    acknowledgement.hash !== undefined &&
    acknowledgement.fitOk !== false &&
    acknowledgement.fontsReady !== false;
  const matchesCurrent =
    currentRequestKey === undefined ||
    acknowledgement.requestKey === currentRequestKey;
  return {
    ...current,
    byRequestKey:
      acknowledgement.requestKey === undefined
        ? current.byRequestKey
        : {
            ...current.byRequestKey,
            [acknowledgement.requestKey]: acknowledgement,
          },
    ...(matchesCurrent ? { acknowledgement } : {}),
    ...(isValidFrame ? { lastValidAcknowledgement: acknowledgement } : {}),
  };
}

/** Process theme acknowledgements and token usage for the active film only. */
export function receiveCompositionPlayerReply({
  event,
  id,
  currentRequestKey,
  onOptions,
  setReplies,
}: Readonly<{
  event: MessageEvent<unknown>;
  id: string;
  currentRequestKey?: string;
  onOptions: () => void;
  setReplies: Dispatch<SetStateAction<PlayerReplies>>;
}>): void {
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
        ? _mergeAcknowledgement({
            current,
            acknowledgement,
            currentRequestKey,
          })
        : current;
    });
  }
  const tokensMessage = { data, id };
  if (FilmThemeMessages.isFilmTokensUsedMessage(tokensMessage)) {
    const { data: tokensUsed } = tokensMessage;
    setReplies((current) => {
      return current.id === id
        ? { ...current, paths: tokensUsed.paths }
        : current;
    });
  }
}
