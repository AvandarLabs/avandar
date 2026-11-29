import { clsx } from "clsx";
import { useMemo, type ReactNode } from "react";
import { useObservedTokenUsage } from "../../../../videoThemeEditor/createObservedTokenUsage/useObservedTokenUsage";
import { useRememberedPanelTab } from "../../../AtlasLayout/AtlasPanelTabs/useRememberedPanelTab";
import {
  useStockPreviewFitState,
  type StockPreviewFitState,
} from "../useStockPreviewFitState";
import { MotionPreviewTabs } from "./MotionPreviewTabs";
import css from "./PreviewDialogContent.module.css";
import { PreviewMotionStage } from "./PreviewMotionStage";
import type { StockRequest } from "../../../../stock/contracts/StockContract.types";
import type { StockPresetId } from "../../../../stock/stockEntry";
import type { ContentDraft } from "../../ContentControls/ContentDraftModule/ContentDraftModule";
import type { Preset } from "../../Preset.types";

/** Per-motion player, content editor, theme editor, and export controls. */
export type Props = {
  preset: Preset;
  contentState: ContentDraft;
  onContentChange: (state: ContentDraft) => void;
  saved: boolean;
  initialPlaying: boolean;
  onSave: (id: StockPresetId) => void;
  onCopy: (text: string, label: string) => void;
  notice: string;
  /**
   * The theme's resolved accent and ground, quoted in briefs and configured
   * JSON.
   */
  accent: string;
  background: string;
};

function _makeDialogDataAttributes(
  fitState: Readonly<StockPreviewFitState>,
): Record<string, string> {
  return {
    "data-acknowledged-theme-hash": fitState.isReady ? fitState.themeHash : "",
    "data-acknowledged-font-signature": fitState.isReady
      ? fitState.filmFontSignature
      : "",
    "data-acknowledged-request-key": fitState.isReady
      ? fitState.requestKey
      : "",
    "data-preview-stale": fitState.isPreviewStale ? "true" : "false",
  };
}

/**
 * Remounts for each motion to isolate playback, pending exports, fit status,
 * and the editor's scope.
 */
export function PreviewDialogContent({
  initialPlaying,
  ...detailsProps
}: Readonly<Props>): ReactNode {
  const { preset, contentState } = detailsProps;
  const [tab, setTab] = useRememberedPanelTab(preset.id);
  const usage = useObservedTokenUsage();
  const request = useMemo(() => {
    // TypeScript cannot correlate `preset.id` and `resolvedInput` into one
    // `StockRequest` union member. `ContentDraftModule` validates the pair.
    return {
      preset: preset.id,
      schemaVersion: 1,
      input: contentState.resolvedInput,
    } as StockRequest;
  }, [preset.id, contentState.resolvedInput]);
  const fitState = useStockPreviewFitState({ presetId: preset.id, request });
  return (
    <div
      className={clsx("dialog-layout", tab === "tokens" && "is-token-panel")}
      {..._makeDialogDataAttributes(fitState)}
    >
      <div className={css.previewDialogContentDialogPlayer}>
        <PreviewMotionStage
          fitState={fitState}
          initialPlaying={initialPlaying}
          loopFrames={preset.loopFrames}
          usage={usage}
        />
      </div>
      <MotionPreviewTabs
        detailsProps={detailsProps}
        tab={tab}
        onTabChange={setTab}
        isFitReady={fitState.isReady}
        usedTokens={usage.paths}
        currentFitIssues={fitState.fitReport.issues}
      />
    </div>
  );
}
