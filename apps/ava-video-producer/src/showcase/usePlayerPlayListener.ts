import { useEffect, useRef, type RefObject } from "react";
import type { PlayerRef } from "@remotion/player";

/**
 * Registers a `"play"` listener on a mounted Remotion `Player` ref so gallery
 * playback notifications attach even when font loading defers player mounting.
 */
export function usePlayerPlayListener({
  player,
  onPlay,
}: Readonly<{
  player: RefObject<PlayerRef | null>;
  onPlay?: () => void;
}>): void {
  const onPlayRef = useRef(onPlay);
  useEffect(
    function syncOnPlay() {
      onPlayRef.current = onPlay;
    },
    [onPlay],
  );
  const hasPlayHandler = Boolean(onPlay);
  useEffect(
    function attachPlayerPlayListener() {
      const current = player.current;
      if (!current || !hasPlayHandler) {
        return undefined;
      }
      const onPlayerPlay = (): void => {
        onPlayRef.current?.();
      };
      current.addEventListener("play", onPlayerPlay);
      return () => {
        current.removeEventListener("play", onPlayerPlay);
      };
    },
    [player, hasPlayHandler],
  );
}
