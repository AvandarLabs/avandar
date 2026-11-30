import { StockGraphic } from "../../../stock/StockGraphic/StockGraphic";
import { VideoThemeProvider } from "../../../videoTheme/VideoThemeProvider/VideoThemeProvider";
import { Icon } from "../Icon";
import { useStockPreviewFitState } from "../PreviewDialog/useStockPreviewFitState";
import type {
  StockPresetId,
  StockRequest,
} from "../../../stock/contracts/StockContract.types";
import type { ReactNode } from "react";

type CardGraphicClassNames = Readonly<{
  still: string;
  stale: string;
  fitBlocked: string;
}>;

type Props = Readonly<{
  presetId: StockPresetId;
  request: Readonly<StockRequest>;
  frame: number;
  classNames: CardGraphicClassNames;
}>;

/**
 * Renders a visible MotionCard SVG thumbnail through the same themed text-fit
 * and font-readiness gate as the preview modal, retaining the last valid frame
 * or a non-crashing placeholder whenever the active draft fails fit or fonts.
 */
export function LiveMotionCardGraphic({
  presetId,
  request,
  frame,
  classNames,
}: Props): ReactNode {
  const fitState = useStockPreviewFitState({
    presetId,
    request,
    isDeferred: true,
  });
  const { renderedFrame, isPreviewStale, fitReport, fontReadiness } = fitState;
  if (renderedFrame) {
    return (
      <>
        <VideoThemeProvider source={renderedFrame.themeSource} element="none">
          <StockGraphic {...renderedFrame.request} frame={frame} />
        </VideoThemeProvider>
        {isPreviewStale ? (
          <span className={classNames.stale} data-card-fit-stale="true">
            {"Stale preview"}
          </span>
        ) : null}
      </>
    );
  }
  if (!fitReport.ok || fontReadiness.status === "error") {
    return (
      <span
        className={classNames.fitBlocked}
        data-card-fit-error={!fitReport.ok ? "true" : undefined}
        data-card-font-error={
          fontReadiness.status === "error" ? "true" : undefined
        }
      >
        {!fitReport.ok
          ? "Preview paused: text doesn't fit"
          : "Preview paused: font unavailable"}
      </span>
    );
  }
  return (
    <span className={classNames.still} aria-hidden="true">
      <Icon name="pause" size={24} />
    </span>
  );
}
