import { useEffect, useState } from "react";
import { receiveCompositionPlayerReply } from "./receiveCompositionPlayerReply";
import type { Player, PlayerReplies } from "./useCompositionTheme.types";

function _makeEmptyReplies(id: string): PlayerReplies {
  return { id, byRequestKey: {}, paths: [] };
}

/**
 * The live player's theme acknowledgement, tagged with the request the player
 * echoed (never overwritten by late answers from superseded revisions), and
 * its token usage for film `id`. Both reset whenever `id` changes.
 */
export function usePlayerReplies({
  id,
  player,
  currentRequestKey,
  onOptions,
}: Readonly<{
  id: string;
  player: Player;
  currentRequestKey?: string;
  onOptions: () => void;
}>): PlayerReplies {
  const [replies, setReplies] = useState<PlayerReplies>(() => {
    return _makeEmptyReplies(id);
  });
  if (replies.id !== id) {
    setReplies(_makeEmptyReplies(id));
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
        receiveCompositionPlayerReply({
          event,
          id,
          currentRequestKey,
          onOptions,
          setReplies,
        });
      };
      window.addEventListener("message", receive);
      return () => {
        return window.removeEventListener("message", receive);
      };
    },
    [id, player, currentRequestKey, onOptions],
  );
  return replies.id === id ? replies : _makeEmptyReplies(id);
}
