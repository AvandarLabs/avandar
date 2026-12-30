import { useMemo } from "react";
import { createProposedCapabilityFixesFromIssues } from "./capabilityIssueGuidance";
import type {
  VideoThemeIssue,
  VideoThemeLibrary,
} from "../../../videoTheme/videoTheme.types";
import type { ThemeDraft, ThemeEditScope } from "../../ThemeDrafts/ThemeDrafts";
import type { ProposedFitFix } from "../proposedFitFixes/proposedFitFixes.types";

type UseProposedCapabilityFixesOptions = {
  library: VideoThemeLibrary;
  themeId: string;
  draft: ThemeDraft;
  scope: ThemeEditScope;
  issues: readonly VideoThemeIssue[];
};

/** Memoizes one-click fixes for active theme capability errors. */
export function useProposedCapabilityFixes(
  options: Readonly<UseProposedCapabilityFixesOptions>,
): ProposedFitFix[] {
  const { library, themeId, draft, scope, issues } = options;
  return useMemo(() => {
    return createProposedCapabilityFixesFromIssues({
      library,
      themeId,
      draft,
      scope,
      issues,
    });
  }, [library, themeId, draft, scope, issues]);
}
