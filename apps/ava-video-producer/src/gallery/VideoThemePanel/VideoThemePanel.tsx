import { useMemo, useRef, useState } from "react";
import { useCatalogFitReport } from "../../videoThemeEditor/catalogFitReport/useCatalogFitReport";
import { reloadThenFocus } from "../../videoThemeEditor/ThemeBar/themeBarHelpers/themeBarHelpers";
import { VideoThemeEditor } from "../../videoThemeEditor/VideoThemeEditor/VideoThemeEditor";
import { useGalleryVideoTheme } from "../GalleryVideoTheme/useGalleryVideoTheme";
import { ThemePanelFitReport, ThemePanelHeader } from "./ThemePanelHeader";
import css from "./VideoThemePanel.module.css";
import type { FilmTextFitIssue } from "../../showcase/textFit/filmTextFit.types";
import type { ProposedFitFixEvaluation } from "../../videoThemeEditor/FontFitStatus/proposedFitFixes/proposedFitFixes.types";
import type {
  ThemeDraft,
  ThemeEditScope,
} from "../../videoThemeEditor/ThemeDrafts/ThemeDrafts";
import type { EditorItem } from "../../videoThemeEditor/VideoThemeEditor/EditorToolbar/EditorToolbar";
import type { ReactNode } from "react";

const EMPTY_FIT_ISSUES: readonly FilmTextFitIssue[] = [];

type Props = Readonly<{
  item: EditorItem;
  usedTokens: readonly string[];
  currentFitIssues?: readonly FilmTextFitIssue[];
  onOpenExample?: (presetId: string, fixtureId: string) => void;
  evaluateDraft?: (candidateDraft: ThemeDraft) => ProposedFitFixEvaluation;
}>;

/**
 * The Design tokens tab of an Atlas modal: the editor for the open item,
 * with the theme bar, fit diagnostics, and changed-on-disk banner pinned
 * above its toolbar. Key it by the item so its scope resets when changed.
 */
export function VideoThemePanel({
  item,
  usedTokens,
  currentFitIssues = EMPTY_FIT_ISSUES,
  evaluateDraft,
  onOpenExample,
}: Props): ReactNode {
  const gallery = useGalleryVideoTheme();
  const [scope, setScope] = useState<ThemeEditScope>({ kind: "theme" });
  const catalogReport = useCatalogFitReport({
    library: gallery.library,
    themeId: gallery.themeId,
    draft: gallery.validDraft,
    hasCapabilityIssues: gallery.hasIssues,
  });
  const fitIssues = useMemo(() => {
    const seen = new Set(
      currentFitIssues.map((issue) => {
        return issue.tokenPath;
      }),
    );
    const catalogIssues = catalogReport.failedExamples
      .flatMap((example) => {
        return example.issues;
      })
      .filter((issue) => {
        if (seen.has(issue.tokenPath)) {
          return false;
        }
        seen.add(issue.tokenPath);
        return true;
      });
    return [...currentFitIssues, ...catalogIssues];
  }, [currentFitIssues, catalogReport.failedExamples]);
  const barRef = useRef<HTMLDivElement>(null);
  const reloadTheme = () => {
    return void reloadThenFocus({
      reload: gallery.reloadTheme,
      focus: () => {
        return barRef.current?.focus();
      },
    });
  };
  return (
    <div className={css.videoThemePanel}>
      <VideoThemeEditor
        library={gallery.library}
        themeId={gallery.themeId}
        draft={gallery.draft}
        scope={scope}
        item={item}
        usedTokens={usedTokens}
        currentFitIssues={fitIssues}
        header={
          <ThemePanelHeader
            gallery={gallery}
            barRef={barRef}
            onReloadTheme={reloadTheme}
          />
        }
        fitReport={
          <ThemePanelFitReport
            gallery={gallery}
            catalogReport={catalogReport}
            onOpenExample={onOpenExample}
            scope={scope}
            currentFitIssues={currentFitIssues}
            evaluateDraft={evaluateDraft}
          />
        }
        onDraftChange={gallery.setDraft}
        onScopeChange={setScope}
      />
    </div>
  );
}
