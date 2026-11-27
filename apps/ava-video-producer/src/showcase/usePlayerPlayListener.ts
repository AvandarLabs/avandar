import { useEffect, type RefObject } from "react";
import type { PlayerRef } from "@remotion/player";

type UsePlayerPlayListenerOptions = {
  player: RefObject<PlayerRef | null>;
  onPlay?: () => void;
};

/**
 * Registers a `"play"` listener on a mounted Remotion `Player` ref so gallery
 * playback notifications attach even when font loading defers player mounting.
 */
export function usePlayerPlayListener({
  player,
  onPlay,
}: Readonly<UsePlayerPlayListenerOptions>): void {
  useEffect(() => {
    const current = player.current;
    if (!current || !onPlay) {
      return undefined;
    }
    current.addEventListener("play", onPlay);
    return () => {
      current.removeEventListener("play", onPlay);
    };
  }, [player, onPlay]);
}
