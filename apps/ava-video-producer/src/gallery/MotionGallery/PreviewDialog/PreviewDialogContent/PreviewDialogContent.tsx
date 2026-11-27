import { clsx } from "clsx";
import { useEffect, useMemo, useState } from "react";
import { useObservedTokenUsage } from "../../../../videoThemeEditor/createObservedTokenUsage/useObservedTokenUsage";
import { AtlasPanelTabs } from "../../../AtlasLayout/AtlasPanelTabs/AtlasPanelTabs";
import { useRememberedPanelTab } from "../../../AtlasLayout/AtlasPanelTabs/useRememberedPanelTab";
import { VideoThemePanel } from "../../../VideoThemePanel/VideoThemePanel";
import { useFrames } from "../../galleryClockHelpers";
import { isReducedMotionPreferred } from "../../isReducedMotionPreferred";
import { PreviewDetails } from "../PreviewDetails/PreviewDetails";
import { PreviewMotionCanvas } from "../PreviewMotionCanvas/PreviewMotionCanvas";
import { PreviewPlaybackControls } from "../PreviewPlaybackControls/PreviewPlaybackControls";
import { useStockPreviewFitState } from "../useStockPreviewFitState";
import css from "./PreviewDialogContent.module.css";
import type { StockRequest } from "../../../../stock/contracts/StockContract.types";
import type { StockPresetId } from "../../../../stock/stockEntry";
import type { ContentDraft } from "../../ContentControls/ContentDraftModule/ContentDraftModule";
import type { Preset } from "../../Preset.types";
import type { ReactNode } from "react";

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

function usePlayingUnlessReducedMotion(initialPlaying: boolean) {
  const [playing, setPlaying] = useState(
    initialPlaying && !isReducedMotionPreferred(),
  );
  useEffect(function pauseOnReducedMotionPreference() {
    const preference = window.matchMedia("(prefers-reduced-motion: reduce)");
    const pauseForPreference = () => {
      if (preference.matches) {
        setPlaying(false);
      }
    };
    preference.addEventListener("change", pauseForPreference);
    return () => {
      return preference.removeEventListener("change", pauseForPreference);
    };
  }, []);
  return [playing, setPlaying] as const;
}

function useStockPreviewModal(
  options: Readonly<{
    preset: Preset;
    contentState: ContentDraft;
    initialPlaying: boolean;
  }>,
) {
  const { preset, contentState, initialPlaying } = options;
  const [playing, setPlaying] = usePlayingUnlessReducedMotion(initialPlaying);
  const [frame, setFrame] = useFrames({
    active: playing,
    length: preset.loopFrames,
  });
  const [tab, setTab] = useRememberedPanelTab(preset.id);
  const usage = useObservedTokenUsage();
  const request = useMemo(() => {
    return {
      preset: preset.id,
      schemaVersion: 1,
      input: contentState.resolvedInput,
    } as StockRequest;
  }, [preset.id, contentState.resolvedInput]);
  const fitState = useStockPreviewFitState({ presetId: preset.id, request });
  return {
    playing,
    setPlaying,
    frame,
    setFrame,
    tab,
    setTab,
    usage,
    request,
    fitState,
  };
}

function _renderMotionTabs(
  options: Readonly<{
    detailsProps: Omit<Props, "initialPlaying">;
    modal: ReturnType<typeof useStockPreviewModal>;
  }>,
): ReactNode {
  const { detailsProps, modal } = options;
  return (
    <AtlasPanelTabs
      tab={modal.tab}
      onTabChange={modal.setTab}
      details={
        <PreviewDetails {...detailsProps} isFitReady={modal.fitState.isReady} />
      }
      tokens={
        <VideoThemePanel
          item={{
            id: detailsProps.preset.id,
            scopeLabel: "This motion only",
            name: "This motion",
          }}
          usedTokens={modal.usage.paths}
          currentFitIssues={modal.fitState.fitReport.issues}
        />
      }
    />
  );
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
  const modal = useStockPreviewModal({ preset, contentState, initialPlaying });
  const { fitState } = modal;
  return (
    <div
      className={clsx(
        "dialog-layout",
        modal.tab === "tokens" && "is-token-panel",
      )}
      data-acknowledged-theme-hash={fitState.isReady ? fitState.themeHash : ""}
      data-acknowledged-font-signature={
        fitState.isReady ? fitState.filmFontSignature : ""
      }
      data-acknowledged-request-key={
        fitState.isReady ? fitState.requestKey : ""
      }
      data-preview-stale={!fitState.isReady ? "true" : "false"}
    >
      <div className={css.previewDialogContentDialogPlayer}>
        <PreviewMotionCanvas
          preset={preset}
          request={modal.request}
          fitState={fitState}
          frame={modal.frame}
          usage={modal.usage}
        />
        <PreviewPlaybackControls
          playing={modal.playing}
          setPlaying={modal.setPlaying}
          frame={modal.frame}
          setFrame={modal.setFrame}
          loopFrames={preset.loopFrames}
        />
      </div>
      {_renderMotionTabs({ detailsProps, modal })}
    </div>
  );
}
