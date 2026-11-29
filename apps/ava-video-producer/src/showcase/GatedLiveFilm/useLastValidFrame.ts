import { useState } from "react";
import type { Film } from "../showcase.types";

/** Last fully ready live-film snapshot retained during stale draft states. */
export type ValidFrameSnapshot = {
  key: string;
  film: Film;
  previewFrames: number;
  captions: boolean;
};

type LastValidFrameOptions = {
  isReady: boolean;
  key: string;
  film: Film;
  previewFrames: number;
  captions: boolean;
};

/**
 * Retains the most recent ready film snapshot so a failing draft keeps the last
 * valid frame visible behind the stale-preview banner.
 */
export function useLastValidFrame(
  options: Readonly<LastValidFrameOptions>,
): ValidFrameSnapshot | undefined {
  const [lastValid, setLastValid] = useState<ValidFrameSnapshot | undefined>();
  if (options.isReady && lastValid?.key !== options.key) {
    setLastValid({
      key: options.key,
      film: options.film,
      previewFrames: options.previewFrames,
      captions: options.captions,
    });
  }
  return options.isReady
    ? {
        key: options.key,
        film: options.film,
        previewFrames: options.previewFrames,
        captions: options.captions,
      }
    : lastValid;
}
