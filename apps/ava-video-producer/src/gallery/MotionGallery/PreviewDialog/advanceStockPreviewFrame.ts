import type { StockRequest } from "../../../stock/contracts/StockContract.types";
import type { VideoThemeSource } from "../../../videoTheme/videoTheme.types";

/** Snapshotted valid stock request and resolved theme source for one frame. */
export type StockPreviewFrame = {
  key: string;
  request: StockRequest;
  themeSource: VideoThemeSource;
};

type AdvanceStockPreviewFrameOptions = {
  lastValid: StockPreviewFrame | undefined;
  candidate: StockPreviewFrame;
  isReady: boolean;
};

type StockPreviewFrameResult = {
  nextLastValid: StockPreviewFrame | undefined;
  renderedFrame: StockPreviewFrame | undefined;
  isPreviewStale: boolean;
};

/**
 * Advances the last valid stock frame only when both fit and fonts are ready,
 * keeping the prior valid theme and content intact when showing a stale frame.
 */
export function advanceStockPreviewFrame(
  options: Readonly<AdvanceStockPreviewFrameOptions>,
): StockPreviewFrameResult {
  const { lastValid, candidate, isReady } = options;
  if (isReady) {
    const updatedLastValid =
      lastValid?.key === candidate.key ? lastValid : candidate;
    return {
      nextLastValid: updatedLastValid,
      renderedFrame: candidate,
      isPreviewStale: false,
    };
  }
  return {
    nextLastValid: lastValid,
    renderedFrame: lastValid,
    isPreviewStale: lastValid !== undefined,
  };
}
