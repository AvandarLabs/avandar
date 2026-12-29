import { StockGraphic } from "../../../../stock/StockGraphic/StockGraphic";
import { VideoTokenUsageContext } from "../../../../videoTheme/TokenUsage/TokenUsage";
import { VideoThemeProvider } from "../../../../videoTheme/VideoThemeProvider/VideoThemeProvider";
import css from "./PreviewMotionCanvas.module.css";
import { StockPreviewStatus } from "./StockPreviewStatus/StockPreviewStatus";
import type { VideoThemeIssue } from "../../../../videoTheme/videoTheme.types";
import type { useObservedTokenUsage } from "../../../../videoThemeEditor/createObservedTokenUsage/useObservedTokenUsage";
import type { ProposedFitFix } from "../../../../videoThemeEditor/FontFitStatus/proposedFitFixes/proposedFitFixes.types";
import type { StockPreviewFitState } from "../useStockPreviewFitState";
import type { ReactNode } from "react";

type Props = {
  fitState: StockPreviewFitState;
  frame: number;
  usage: ReturnType<typeof useObservedTokenUsage>;
  capabilityIssues?: readonly VideoThemeIssue[];
  capabilityFixes?: readonly ProposedFitFix[];
  proposedFixes?: readonly ProposedFitFix[];
  onApplyFix?: (fix: ProposedFitFix) => void;
};

/**
 * Draws the selected motion with its last valid resolved theme and content,
 * surfacing current-item fit diagnostics first and labeling stale frames.
 */
export function PreviewMotionCanvas({
  fitState,
  frame,
  usage,
  capabilityIssues,
  capabilityFixes,
  proposedFixes,
  onApplyFix,
}: Readonly<Props>): ReactNode {
  const { renderedFrame, isPreviewStale } = fitState;
  return (
    <div className={css.previewMotionCanvasDialogStage}>
      <div className={css.previewMotionCanvasDialogCanvas}>
        <StockPreviewStatus
          fitState={fitState}
          capabilityIssues={capabilityIssues}
          capabilityFixes={capabilityFixes}
          proposedFixes={proposedFixes}
          onApplyFix={onApplyFix}
        />
        {isPreviewStale ? (
          <p
            className={css.previewMotionCanvasStale}
            role="status"
            data-stale-preview="true"
          >
            Showing the last working preview until the issue above is fixed or
            fonts finish loading.
          </p>
        ) : null}
        {renderedFrame ? (
          <VideoThemeProvider source={renderedFrame.themeSource} element="none">
            <VideoTokenUsageContext.Provider value={usage.report}>
              <StockGraphic {...renderedFrame.request} frame={frame} />
            </VideoTokenUsageContext.Provider>
          </VideoThemeProvider>
        ) : null}
      </div>
    </div>
  );
}
