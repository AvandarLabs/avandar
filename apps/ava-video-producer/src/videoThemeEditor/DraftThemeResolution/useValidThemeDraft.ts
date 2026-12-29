import { useMemo, useState } from "react";
import {
  EMPTY_THEME_DRAFT,
  type ThemeDraft,
  type ThemeEditScope,
} from "../ThemeDrafts/ThemeDrafts";
import {
  type LastValidDraft,
  DraftThemeResolution,
} from "./DraftThemeResolution";
import type {
  VideoThemeIssue,
  VideoThemeLibrary,
} from "../../videoTheme/videoTheme.types";

const EMPTY_ISSUES: readonly VideoThemeIssue[] = [];
const THEME_SCOPE: ThemeEditScope = { kind: "theme" };

/**
 * The draft previews and exports may use: the current draft when every part
 * resolves, otherwise the last one of this theme that did, plus the first
 * failing scope and its issues when invalid.
 */
export function useValidThemeDraft(
  options: Readonly<{
    library: VideoThemeLibrary;
    themeId: string;
    draft: ThemeDraft;
  }>,
): {
  draft: ThemeDraft;
  isValid: boolean;
  issues: readonly VideoThemeIssue[];
  issueScope: ThemeEditScope;
} {
  const { library, themeId, draft } = options;
  const failure = useMemo(() => {
    return DraftThemeResolution.findFirstDraftIssues({
      library,
      themeId,
      draft,
    });
  }, [library, themeId, draft]);
  const isValid = failure === undefined;
  const [lastValid, setLastValid] = useState<LastValidDraft>();
  const nextLastValid = DraftThemeResolution.nextLastValidDraft({
    current: lastValid,
    themeId,
    draft,
    isValid,
  });
  if (nextLastValid !== lastValid) {
    setLastValid(nextLastValid);
  }
  return isValid
    ? { draft, isValid, issues: EMPTY_ISSUES, issueScope: THEME_SCOPE }
    : {
        draft:
          lastValid?.themeId === themeId ? lastValid.draft : EMPTY_THEME_DRAFT,
        isValid,
        issues: failure.issues,
        issueScope: failure.scope,
      };
}
