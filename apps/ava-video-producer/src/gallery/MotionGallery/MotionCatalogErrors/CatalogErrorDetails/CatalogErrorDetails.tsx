import { useCatalogProposedFitFixes } from "../../../../videoThemeEditor/catalogFitReport/useCatalogProposedFitFixes/useCatalogProposedFitFixes";
import { ProposedFitFixesList } from "../../../../videoThemeEditor/FitReportPanel/ProposedFitFixesList/ProposedFitFixesList";
import { useGalleryVideoTheme } from "../../../GalleryVideoTheme/useGalleryVideoTheme";
import { CatalogFitExamples } from "../CatalogFitExamples/CatalogFitExamples";
import type { CatalogFitSnapshot } from "../../../../videoThemeEditor/catalogFitReport/catalogFitReport.types";
import type { ReactNode } from "react";

type Props = Readonly<{
  report: CatalogFitSnapshot;
  onOpenExample: (presetId: string, fixtureId: string) => void;
}>;

/** Offers verified theme fixes and links to affected examples. */
export function CatalogErrorDetails({
  report,
  onOpenExample,
}: Props): ReactNode {
  const { library, themeId, draft, setDraft } = useGalleryVideoTheme();
  const fixes = useCatalogProposedFitFixes({ library, themeId, draft, report });
  return (
    <>
      <ProposedFitFixesList
        fixes={fixes}
        onApplyFix={(fix) => {
          setDraft(fix.draft);
        }}
      />
      <CatalogFitExamples
        failures={report.failedExamples}
        onOpenExample={onOpenExample}
      />
    </>
  );
}
