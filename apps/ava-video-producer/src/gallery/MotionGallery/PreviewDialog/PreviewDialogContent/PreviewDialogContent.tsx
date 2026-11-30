import { clsx } from "clsx";
import { useCallback, useMemo, type ReactNode } from "react";
import { getStockRequestTextFitReport } from "../../../../showcase/textFit/getStockRequestTextFitReport";
import { useObservedTokenUsage } from "../../../../videoThemeEditor/createObservedTokenUsage/useObservedTokenUsage";
import { useProposedFitFixes } from "../../../../videoThemeEditor/FontFitStatus/proposedFitFixes/useProposedFitFixes";
import {
  ThemeDrafts,
  type ThemeDraft,
  type ThemeEditScope,
} from "../../../../videoThemeEditor/ThemeDrafts/ThemeDrafts";
import { useRememberedPanelTab } from "../../../AtlasLayout/AtlasPanelTabs/useRememberedPanelTab";
import { useGalleryVideoTheme } from "../../../GalleryVideoTheme/useGalleryVideoTheme";
import {
  useStockPreviewFitState,
  type StockPreviewFitState,
} from "../useStockPreviewFitState";
import { MotionPreviewTabs } from "./MotionPreviewTabs";
import css from "./PreviewDialogContent.module.css";
import { PreviewMotionStage } from "./PreviewMotionStage";
import type { FilmTextFitIssue } from "../../../../showcase/textFit/filmTextFit.types";
import type { StockRequest } from "../../../../stock/contracts/StockContract.types";
import type { StockPresetId } from "../../../../stock/stockEntry";
import type { ProposedFitFix } from "../../../../videoThemeEditor/FontFitStatus/proposedFitFixes/proposedFitFixes.types";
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

const WHOLE_THEME_SCOPE: ThemeEditScope = { kind: "theme" };

function useStockProposedFixes(
  options: Readonly<{
    presetId: StockPresetId;
    request: StockRequest;
    issues: readonly FilmTextFitIssue[];
  }>,
) {
  const { presetId, request, issues } = options;
  const gallery = useGalleryVideoTheme();
  const evaluateDraft = useCallback(
    (candidateDraft: ThemeDraft) => {
      const snapshot = ThemeDrafts.toSnapshot({
        library: gallery.library,
        themeId: gallery.themeId,
        draft: candidateDraft,
        itemId: presetId,
      });
      const report = getStockRequestTextFitReport({
        request,
        theme: snapshot,
        revision: "proposed-fix-check",
        item: presetId,
        overrideIds: [presetId],
      });
      return { ok: report.ok, issueCount: report.issues.length };
    },
    [gallery.library, gallery.themeId, presetId, request],
  );
  const proposedFixes = useProposedFitFixes({
    library: gallery.library,
    themeId: gallery.themeId,
    draft: gallery.draft,
    scope: WHOLE_THEME_SCOPE,
    issues,
    evaluateDraft,
  });
  const applyFix = useCallback(
    (fix: ProposedFitFix) => {
      gallery.setDraft(fix.draft);
    },
    [gallery],
  );
  return { evaluateDraft, proposedFixes, applyFix };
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
  const { evaluateDraft, proposedFixes, applyFix } = useStockProposedFixes({
    presetId: preset.id,
    request,
    issues: fitState.fitReport.issues,
  });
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
          proposedFixes={proposedFixes}
          onApplyFix={applyFix}
        />
      </div>
      <MotionPreviewTabs
        detailsProps={detailsProps}
        tab={tab}
        onTabChange={setTab}
        isFitReady={fitState.isReady}
        usedTokens={usage.paths}
        currentFitIssues={fitState.fitReport.issues}
        evaluateDraft={evaluateDraft}
      />
    </div>
  );
}
