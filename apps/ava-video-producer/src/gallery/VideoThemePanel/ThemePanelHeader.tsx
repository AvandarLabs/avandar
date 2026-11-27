import { useCatalogFitReport } from "../../videoThemeEditor/catalogFitReport/useCatalogFitReport";
import { FitReportPanel } from "../../videoThemeEditor/FitReportPanel/FitReportPanel";
import { FontFitStatus } from "../../videoThemeEditor/FontFitStatus/FontFitStatus";
import { ChangedOnDiskBanner } from "../../videoThemeEditor/ThemeBar/ChangedOnDiskBanner/ChangedOnDiskBanner";
import { ThemeBar } from "../../videoThemeEditor/ThemeBar/ThemeBar";
import type { FilmTextFitIssue } from "../../showcase/textFit/filmTextFit.types";
import type { useGalleryVideoTheme } from "../GalleryVideoTheme/useGalleryVideoTheme";
import type { ReactNode, RefObject } from "react";

type Props = Readonly<{
  gallery: ReturnType<typeof useGalleryVideoTheme>;
  barRef: RefObject<HTMLDivElement | null>;
  currentFitIssues: readonly FilmTextFitIssue[];
  onReloadTheme: () => void;
}>;

/**
 * The theme bar, changed-on-disk banner, current-item fit diagnostics, and
 * revision-keyed background catalog fit report above the editor rows.
 */
export function ThemePanelHeader(props: Props): ReactNode {
  const { gallery, barRef, currentFitIssues, onReloadTheme } = props;
  const catalogReport = useCatalogFitReport({
    library: gallery.library,
    themeId: gallery.themeId,
    draft: gallery.validDraft,
    hasCapabilityIssues: gallery.hasIssues,
  });
  const savePolicy = FontFitStatus.getThemeSavePolicy({
    hasCapabilityIssues: gallery.hasIssues,
    currentItemFitIssues: currentFitIssues,
    catalogFailedCount: catalogReport.failed,
  });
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
      <FitReportPanel
        currentFitIssues={currentFitIssues}
        catalogReport={catalogReport}
        savePolicy={savePolicy}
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
