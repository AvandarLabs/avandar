import {
  AtlasPanelTabs,
  type AtlasPanelTab,
} from "../../../AtlasLayout/AtlasPanelTabs/AtlasPanelTabs";
import { VideoThemePanel } from "../../../VideoThemePanel/VideoThemePanel";
import { PreviewDetails } from "../PreviewDetails/PreviewDetails";
import type { FilmTextFitIssue } from "../../../../showcase/textFit/filmTextFit.types";
import type { Props as PreviewDialogContentProps } from "./PreviewDialogContent";
import type { ReactNode } from "react";

type Props = {
  detailsProps: Omit<PreviewDialogContentProps, "initialPlaying">;
  tab: AtlasPanelTab;
  onTabChange: (tab: AtlasPanelTab) => void;
  isFitReady: boolean;
  usedTokens: readonly string[];
  currentFitIssues: FilmTextFitIssue[];
};

/**
 * Tabbed details and design-tokens sidebar for a stock motion preview dialog.
 */
export function MotionPreviewTabs(props: Readonly<Props>): ReactNode {
  const {
    detailsProps,
    tab,
    onTabChange,
    isFitReady,
    usedTokens,
    currentFitIssues,
  } = props;
  return (
    <AtlasPanelTabs
      tab={tab}
      onTabChange={onTabChange}
      details={<PreviewDetails {...detailsProps} isFitReady={isFitReady} />}
      tokens={
        <VideoThemePanel
          item={{
            id: detailsProps.preset.id,
            scopeLabel: "This motion only",
            name: "This motion",
          }}
          usedTokens={usedTokens}
          currentFitIssues={currentFitIssues}
        />
      }
    />
  );
}
