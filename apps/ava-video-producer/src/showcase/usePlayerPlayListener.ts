import { useEffect, useRef, type RefObject } from "react";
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
  const onPlayRef = useRef(onPlay);
  useEffect(() => {
    onPlayRef.current = onPlay;
  }, [onPlay]);
  const hasPlayHandler = Boolean(onPlay);
  useEffect(() => {
    const current = player.current;
    if (!current || !hasPlayHandler) {
      return undefined;
    }
    const handlePlay = (): void => {
      onPlayRef.current?.();
    };
    current.addEventListener("play", handlePlay);
    return () => {
      current.removeEventListener("play", handlePlay);
    };
  }, [player, hasPlayHandler]);
}
