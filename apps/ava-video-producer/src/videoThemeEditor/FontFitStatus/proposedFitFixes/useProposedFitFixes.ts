import { useMemo } from "react";
import { createProposedFitFixesFromIssues } from "./createProposedFitFixesFromIssues";
import type {
  CreateProposedFitFixesOptions,
  ProposedFitFix,
} from "./proposedFitFixes.types";

/**
 * Memoizes auto-generated one-click text-fit fixes for the active draft,
 * scope, and current-item issues so animation frame ticks never recompute them.
 */
export function useProposedFitFixes(
  options: Readonly<CreateProposedFitFixesOptions>,
): ProposedFitFix[] {
  const { library, themeId, draft, scope, issues, evaluateDraft, maxFixes } =
    options;
  return useMemo(() => {
    return createProposedFitFixesFromIssues({
      library,
      themeId,
      draft,
      scope,
      issues,
      evaluateDraft,
      maxFixes,
    });
  }, [library, themeId, draft, scope, issues, evaluateDraft, maxFixes]);
}
