import { useEffect } from "react";
import { useCatalogFitReport } from "../../videoThemeEditor/catalogFitReport/useCatalogFitReport";
import { useCatalogProposedFitFixes } from "../../videoThemeEditor/catalogFitReport/useCatalogProposedFitFixes";
import { FitReportPanel } from "../../videoThemeEditor/FitReportPanel/FitReportPanel";
import { useProposedCapabilityFixes } from "../../videoThemeEditor/FontFitStatus/capabilityIssues/useProposedCapabilityFixes";
import { FontFitStatus } from "../../videoThemeEditor/FontFitStatus/FontFitStatus";
import { useProposedFitFixes } from "../../videoThemeEditor/FontFitStatus/proposedFitFixes/useProposedFitFixes";
import { ChangedOnDiskBanner } from "../../videoThemeEditor/ThemeBar/ChangedOnDiskBanner/ChangedOnDiskBanner";
import { ThemeBar } from "../../videoThemeEditor/ThemeBar/ThemeBar";
import type { FilmTextFitIssue } from "../../showcase/textFit/filmTextFit.types";
import type { VideoThemeIssue } from "../../videoTheme/videoTheme.types";
import type { CatalogFitSnapshot } from "../../videoThemeEditor/catalogFitReport/catalogFitReport.types";
import type { ProposedFitFixEvaluation } from "../../videoThemeEditor/FontFitStatus/proposedFitFixes/proposedFitFixes.types";
import type {
  ThemeDraft,
  ThemeEditScope,
} from "../../videoThemeEditor/ThemeDrafts/ThemeDrafts";
import type { useGalleryVideoTheme } from "../GalleryVideoTheme/useGalleryVideoTheme";
import type { ReactNode, RefObject } from "react";

const EMPTY_CAPABILITY_ISSUES: readonly VideoThemeIssue[] = [];

type HeaderProps = Readonly<{
  gallery: ReturnType<typeof useGalleryVideoTheme>;
  barRef: RefObject<HTMLDivElement | null>;
  onReloadTheme: () => void;
}>;

type FitReportProps = Readonly<{
  gallery: ReturnType<typeof useGalleryVideoTheme>;
  scope: ThemeEditScope;
  onCatalogComplete: (snapshot: CatalogFitSnapshot) => void;
  onOpenExample?: (presetId: string, fixtureId: string) => void;
  currentFitIssues: readonly FilmTextFitIssue[];
  evaluateDraft?: (candidateDraft: ThemeDraft) => ProposedFitFixEvaluation;
}>;

/** The theme bar and changed-on-disk banner pinned above the editor toolbar. */
export function ThemePanelHeader({
  gallery,
  barRef,
  onReloadTheme,
}: HeaderProps): ReactNode {
  return (
    <>
      <ThemeBar
        {...gallery}
        barRef={barRef}
        onSelectTheme={gallery.selectTheme}
        onSave={() => {
          return void gallery.save();
        }}
        onSaveAsNew={gallery.saveAsNew}
        onDiscard={gallery.discard}
        onReloadTheme={onReloadTheme}
        onCopyJson={() => {
          return void gallery.copyThemeJson();
        }}
      />
      {gallery.isChangedOnDisk ? (
        <ChangedOnDiskBanner
          onKeep={gallery.keepDraft}
          onDiscard={gallery.discard}
          onReload={onReloadTheme}
        />
      ) : null}
    </>
  );
}

/**
 * Current-item text-fit diagnostics, save warning, and background catalog
 * summary rendered unpinned below the sticky theme header so alerts never clip.
 */
export function ThemePanelFitReport({
  gallery,
  scope,
  currentFitIssues,
  evaluateDraft,
  onCatalogComplete,
  onOpenExample,
}: FitReportProps): ReactNode {
  const catalogReport = useCatalogFitReport({
    library: gallery.library,
    themeId: gallery.themeId,
    draft: gallery.validDraft,
    hasCapabilityIssues: gallery.hasIssues,
  });
  useEffect(() => {
    if (catalogReport.isComplete && catalogReport.revision) {
      onCatalogComplete(catalogReport);
    }
  }, [catalogReport, onCatalogComplete]);
  const savePolicy = FontFitStatus.getThemeSavePolicy({
    hasCapabilityIssues: gallery.hasIssues,
    currentItemFitIssues: currentFitIssues,
    catalogFailedCount: catalogReport.failed,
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
  const catalogFixes = useCatalogProposedFitFixes({
    library: gallery.library,
    themeId: gallery.themeId,
    draft: gallery.draft,
    report: catalogReport,
  });
  return (
    <FitReportPanel
      currentFitIssues={currentFitIssues}
      capabilityIssues={capabilityIssues}
      catalogReport={catalogReport}
      catalogFixes={catalogFixes}
      onOpenExample={onOpenExample}
      savePolicy={savePolicy}
      proposedFixes={proposedFixes}
      capabilityFixes={capabilityFixes}
      onApplyFix={(fix) => {
        gallery.setDraft(fix.draft);
      }}
    />
  );
}
