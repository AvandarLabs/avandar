import {
  AtlasPanelTabs,
  type AtlasPanelTab,
} from "../../../AtlasLayout/AtlasPanelTabs/AtlasPanelTabs";
import { useGalleryVideoTheme } from "../../../GalleryVideoTheme/useGalleryVideoTheme";
import { VideoThemePanel } from "../../../VideoThemePanel/VideoThemePanel";
import { PreviewDetails } from "../PreviewDetails/PreviewDetails";
import type { FilmTextFitIssue } from "../../../../showcase/textFit/filmTextFit.types";
import type { ProposedFitFixEvaluation } from "../../../../videoThemeEditor/FontFitStatus/proposedFitFixes/proposedFitFixes.types";
import type { ThemeDraft } from "../../../../videoThemeEditor/ThemeDrafts/ThemeDrafts";
import type { Props as PreviewDialogContentProps } from "./PreviewDialogContent";
import type { ReactNode } from "react";

type Props = {
  detailsProps: Omit<PreviewDialogContentProps, "initialPlaying">;
  tab: AtlasPanelTab;
  onTabChange: (tab: AtlasPanelTab) => void;
  isFitReady: boolean;
  usedTokens: readonly string[];
  currentFitIssues: FilmTextFitIssue[];
  evaluateDraft?: (candidateDraft: ThemeDraft) => ProposedFitFixEvaluation;
};

/**
 * Tabbed details and design-tokens sidebar for a stock motion preview dialog.
 */
export function MotionPreviewTabs({
  detailsProps,
  tab,
  onTabChange,
  isFitReady,
  usedTokens,
  currentFitIssues,
  evaluateDraft,
}: Readonly<Props>): ReactNode {
  const { hasIssues, draftIssueCount } = useGalleryVideoTheme();
  const capabilityCount = draftIssueCount ?? (hasIssues ? 1 : 0);
  const tokenIssueCount = currentFitIssues.length + capabilityCount;
  return (
    <AtlasPanelTabs
      tab={tab}
      onTabChange={onTabChange}
      tokenIssueCount={tokenIssueCount}
      details={<PreviewDetails {...detailsProps} isFitReady={isFitReady} />}
      tokens={
        <VideoThemePanel
          item={{
            id: detailsProps.preset.id,
            scopeLabel: "This motion only",
            name: "This motion",
            surface: "graphic",
          }}
          usedTokens={usedTokens}
          currentFitIssues={currentFitIssues}
          evaluateDraft={evaluateDraft}
          onOpenExample={detailsProps.onOpenExample}
        />
      }
    />
  );
}
