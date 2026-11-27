import { useMemo, type ReactNode } from "react";
import { StockGraphic } from "../../../../stock/StockGraphic/StockGraphic";
import { VideoTokenUsageContext } from "../../../../videoTheme/TokenUsage/TokenUsage";
import { useObservedTokenUsage } from "../../../../videoThemeEditor/createObservedTokenUsage/useObservedTokenUsage";
import { GalleryItemTheme } from "../../../GalleryVideoTheme/GalleryItemTheme";
import { StockFontReadinessGate } from "../../StockFontReadinessGate";
import css from "./PreviewMotionCanvas.module.css";
import type { StockRequest } from "../../../../stock/contracts/StockContract.types";
import type { ContentDraft } from "../../ContentControls/ContentDraftModule/ContentDraftModule";
import type { Preset } from "../../Preset.types";

type Props = {
  preset: Preset;
  contentState: ContentDraft;
  frame: number;
  usage: ReturnType<typeof useObservedTokenUsage>;
};
/**
 * Draws the selected motion and reports token usage for PreviewDialogContent.
 */
export function PreviewMotionCanvas({
  preset,
  contentState,
  frame,
  usage,
}: Readonly<Props>): ReactNode {
  const request = useMemo(() => {
    return {
      preset: preset.id,
      input: contentState.resolvedInput,
    } as StockRequest;
  }, [preset.id, contentState.resolvedInput]);
  return (
    <div className={css.previewMotionCanvasDialogStage}>
      <div className={css.previewMotionCanvasDialogCanvas}>
        <GalleryItemTheme itemId={preset.id}>
          <StockFontReadinessGate request={request}>
            <VideoTokenUsageContext.Provider value={usage.report}>
              <StockGraphic {...request} frame={frame} />
            </VideoTokenUsageContext.Provider>
          </StockFontReadinessGate>
        </GalleryItemTheme>
      </div>
    </div>
  );
}
