import { useEffect, useState } from "react";
import { FontFitStatus } from "../../../../videoThemeEditor/FontFitStatus/FontFitStatus";
import { receiveCompositionPlayerReply } from "./receiveCompositionPlayerReply";
import type { DraftRevisionIdentity } from "../../../../videoThemeEditor/FontFitStatus/FontFitStatus.types";
import type { Player, PlayerReplies } from "./useCompositionTheme.types";

type UsePlayerRepliesOptions = {
  id: string;
  player: Player;
  currentRevision: DraftRevisionIdentity;
  onOptions: () => void;
};

function _makeEmptyReplies(
  options: Readonly<{ id: string; revision: Readonly<DraftRevisionIdentity> }>,
): PlayerReplies {
  return {
    id: options.id,
    previewState: FontFitStatus.createDraftPreviewState(options.revision),
    paths: [],
  };
}

function _syncRepliesWithRevision(
  options: Readonly<{
    replies: Readonly<PlayerReplies>;
    id: string;
    revision: Readonly<DraftRevisionIdentity>;
  }>,
): PlayerReplies {
  const { replies, id, revision } = options;
  if (replies.id !== id) {
    return _makeEmptyReplies({ id, revision });
  }
  const current = replies.previewState.currentRevision;
  const sameRevision =
    current.requestKey === revision.requestKey &&
    current.themeHash === revision.themeHash &&
    current.filmFontSignature === revision.filmFontSignature;
  if (sameRevision) {
    return { ...replies };
  }
  return {
    ...replies,
    previewState: FontFitStatus.advanceDraftRevision({
      state: replies.previewState,
      revision,
    }),
    currentAcknowledgement: undefined,
  };
}

/**
 * Tracks the live player's revision-matched acknowledgements through
 * `FontFitStatus` (never reusing stale replies) and collects read tokens for
 * film `id`. Resets cleanly whenever `id` changes.
 */
export function usePlayerReplies(
  options: Readonly<UsePlayerRepliesOptions>,
): PlayerReplies {
  const { id, player, currentRevision, onOptions } = options;
  const [replies, setReplies] = useState<PlayerReplies>(() => {
    return _makeEmptyReplies({ id, revision: currentRevision });
  });
  const synced = _syncRepliesWithRevision({
    replies,
    id,
    revision: currentRevision,
  });
  const hasRevisionDrift =
    replies.id !== id ||
    replies.previewState.currentRevision.requestKey !==
      currentRevision.requestKey ||
    replies.previewState.currentRevision.themeHash !==
      currentRevision.themeHash ||
    replies.previewState.currentRevision.filmFontSignature !==
      currentRevision.filmFontSignature;
  if (hasRevisionDrift) {
    setReplies(synced);
  }
  useEffect(
    function receivePlayerReplies() {
      const receive = (event: MessageEvent<unknown>) => {
        if (
          event.origin !== location.origin ||
          event.source !== player.current?.contentWindow
        ) {
          return;
        }
        receiveCompositionPlayerReply({ event, id, onOptions, setReplies });
      };
      window.addEventListener("message", receive);
      return () => {
        return window.removeEventListener("message", receive);
      };
    },
    [id, player, onOptions],
  );
  return hasRevisionDrift ? synced : replies;
}
