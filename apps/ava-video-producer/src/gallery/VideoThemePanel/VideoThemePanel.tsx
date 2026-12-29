import { useRef, useState } from "react";
import { reloadThenFocus } from "../../videoThemeEditor/ThemeBar/themeBarHelpers/themeBarHelpers";
import { VideoThemeEditor } from "../../videoThemeEditor/VideoThemeEditor/VideoThemeEditor";
import { useGalleryVideoTheme } from "../GalleryVideoTheme/useGalleryVideoTheme";
import { ThemePanelFitReport } from "./ThemePanelFitReport";
import { ThemePanelHeader } from "./ThemePanelHeader";
import css from "./VideoThemePanel.module.css";
import type { FilmTextFitIssue } from "../../showcase/textFit/filmTextFit.types";
import type { ProposedFitFixEvaluation } from "../../videoThemeEditor/FontFitStatus/proposedFitFixes/proposedFitFixes.types";
import type {
  ThemeDraft,
  ThemeEditScope,
} from "../../videoThemeEditor/ThemeDrafts/ThemeDrafts";
import type { EditorItem } from "../../videoThemeEditor/VideoThemeEditor/EditorToolbar/EditorToolbar";
import type { ReactNode, RefObject } from "react";

const EMPTY_FIT_ISSUES: readonly FilmTextFitIssue[] = [];

type Props = Readonly<{
  item: EditorItem;
  usedTokens: readonly string[];
  currentFitIssues?: readonly FilmTextFitIssue[];
  evaluateDraft?: (candidateDraft: ThemeDraft) => ProposedFitFixEvaluation;
}>;

/**
 * Reloads the saved theme, then moves focus to the theme bar once the reload
 * succeeds.
 */
function _reloadThemeThenFocus(
  options: Readonly<{
    reload: () => Promise<boolean>;
    barRef: RefObject<HTMLDivElement | null>;
  }>,
): void {
  return void reloadThenFocus({
    reload: options.reload,
    focus: () => {
      return options.barRef.current?.focus();
    },
  });
}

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
}: Props): ReactNode {
  const gallery = useGalleryVideoTheme();
  const [scope, setScope] = useState<ThemeEditScope>({ kind: "theme" });
  const barRef = useRef<HTMLDivElement>(null);
  const reloadTheme = () => {
    return _reloadThemeThenFocus({ reload: gallery.reloadTheme, barRef });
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
        currentFitIssues={currentFitIssues}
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
