import { FitReportPanel } from "../../videoThemeEditor/FitReportPanel/FitReportPanel";
import { useProposedCapabilityFixes } from "../../videoThemeEditor/FontFitStatus/capabilityIssues/useProposedCapabilityFixes";
import { FontFitStatus } from "../../videoThemeEditor/FontFitStatus/FontFitStatus";
import { useProposedFitFixes } from "../../videoThemeEditor/FontFitStatus/proposedFitFixes/useProposedFitFixes";
import type { FilmTextFitIssue } from "../../showcase/textFit/filmTextFit.types";
import type { VideoThemeIssue } from "../../videoTheme/videoTheme.types";
import type { ProposedFitFixEvaluation } from "../../videoThemeEditor/FontFitStatus/proposedFitFixes/proposedFitFixes.types";
import type {
  ThemeDraft,
  ThemeEditScope,
} from "../../videoThemeEditor/ThemeDrafts/ThemeDrafts";
import type { useGalleryVideoTheme } from "../GalleryVideoTheme/useGalleryVideoTheme";
import type { ReactNode } from "react";

const EMPTY_CAPABILITY_ISSUES: readonly VideoThemeIssue[] = [];

type FitReportProps = Readonly<{
  gallery: ReturnType<typeof useGalleryVideoTheme>;
  scope: ThemeEditScope;
  currentFitIssues: readonly FilmTextFitIssue[];
  evaluateDraft?: (candidateDraft: ThemeDraft) => ProposedFitFixEvaluation;
}>;

/**
 * The open preview's text-fit diagnostics and save warning, below the
 * sticky theme header.
 */
export function ThemePanelFitReport({
  gallery,
  scope,
  currentFitIssues,
  evaluateDraft,
}: FitReportProps): ReactNode {
  const savePolicy = FontFitStatus.getThemeSavePolicy({
    hasCapabilityIssues: gallery.hasIssues,
    currentItemFitIssues: currentFitIssues,
  });
  const capabilityIssues = gallery.draftIssues ?? EMPTY_CAPABILITY_ISSUES;
  const capabilityScope = gallery.draftIssueScope ?? scope;
  const capabilityFixes = useProposedCapabilityFixes({
    library: gallery.library,
    themeId: gallery.themeId,
    draft: gallery.draft,
    scope: capabilityScope,
    issues: capabilityIssues,
  });
  const proposedFixes = useProposedFitFixes({
    library: gallery.library,
    themeId: gallery.themeId,
    draft: gallery.draft,
    scope,
    issues: currentFitIssues,
    evaluateDraft,
  });
  return (
    <FitReportPanel
      currentFitIssues={currentFitIssues}
      capabilityIssues={capabilityIssues}
      savePolicy={savePolicy}
      proposedFixes={proposedFixes}
      capabilityFixes={capabilityFixes}
      onApplyFix={(fix) => {
        gallery.setDraft(fix.draft);
      }}
    />
  );
}
