import { useCallback, useMemo } from "react";
import { selectChangedStockContracts } from "../../videoThemeEditor/catalogFitReport/catalogIncrementalHelpers";
import { makeCatalogFitFixturesFromContracts } from "../../videoThemeEditor/catalogFitReport/makeCatalogFitFixturesFromContracts";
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

const THEME_SCOPE: ThemeEditScope = { kind: "theme" };

const EMPTY_CAPABILITY_ISSUES: readonly VideoThemeIssue[] = [];

type HeaderProps = Readonly<{
  gallery: ReturnType<typeof useGalleryVideoTheme>;
  barRef: RefObject<HTMLDivElement | null>;
  onReloadTheme: () => void;
}>;

type FitReportProps = Readonly<{
  gallery: ReturnType<typeof useGalleryVideoTheme>;
  scope: ThemeEditScope;
  catalogReport: CatalogFitSnapshot;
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
  catalogReport,
  onOpenExample,
}: FitReportProps): ReactNode {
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
  const catalogIssues = useMemo(() => {
    return catalogReport.isComplete
      ? catalogReport.failedExamples.flatMap((example) => {
          return example.issues;
        })
      : [];
  }, [catalogReport]);
  const evaluateCatalogDraft = useCallback(
    (candidateDraft: ThemeDraft) => {
      const failedIds = new Set(catalogReport.failedIds);
      const contracts = selectChangedStockContracts([
        ...new Set(
          catalogReport.failedExamples.map((example) => {
            return example.presetId;
          }),
        ),
      ]);
      if (!contracts) {
        return { ok: false, issueCount: catalogReport.failed };
      }
      const fixtures = makeCatalogFitFixturesFromContracts({
        library: gallery.library,
        themeId: gallery.themeId,
        draft: candidateDraft,
        revision: "catalog-fix",
        contracts,
        excludeLegacyScriptStressFixtures: true,
      });
      const issueCount = fixtures.filter((fixture) => {
        return failedIds.has(fixture.id) && fixture.check().length > 0;
      }).length;
      return { ok: issueCount === 0, issueCount };
    },
    [catalogReport, gallery.library, gallery.themeId],
  );
  const catalogFixes = useProposedFitFixes({
    library: gallery.library,
    themeId: gallery.themeId,
    draft: gallery.draft,
    scope: THEME_SCOPE,
    issues: catalogIssues,
    evaluateDraft: evaluateCatalogDraft,
    evaluationExampleCount: catalogReport.failed,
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
