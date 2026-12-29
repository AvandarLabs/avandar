import { DraftThemeResolution } from "../../DraftThemeResolution/DraftThemeResolution";
import { buildCandidateFixesForReason } from "./buildCandidateFixesByReason";
import type {
  CreateProposedFitFixesOptions,
  ProposedFitFix,
  ProposedFitFixEvaluation,
  ProposedFixCandidate,
} from "./proposedFitFixes.types";
import { prop } from "@avandar/utils";

const DEFAULT_MAX_FIXES = 3;

function _collectAffectedRolePaths(
  options: Readonly<CreateProposedFitFixesOptions>,
): string[] {
  const unique = new Set<string>();
  options.issues.forEach((issue) => {
    if (issue.tokenPath.startsWith("text.")) {
      unique.add(issue.tokenPath);
    }
    if (issue.reason === "caption-fit") {
      unique.add("text.stage.caption");
    }
  });
  return [...unique];
}

function _rankCandidateFix(
  options: Readonly<{
    candidate: ProposedFixCandidate;
    initialIssueCount: number;
    evaluation?: ProposedFitFixEvaluation;
    isCatalog?: boolean;
  }>,
): { fix: ProposedFitFix; priority: number } | undefined {
  const { candidate, initialIssueCount, evaluation, isCatalog } = options;
  if (!evaluation) {
    return {
      priority: 1,
      fix: { ...candidate, isVerifiedFix: false },
    };
  }
  if (evaluation.ok) {
    const areaWord = initialIssueCount === 1 ? "text area" : "text areas";
    const resolvedNote = isCatalog
      ? `Fixes all ${initialIssueCount} failing ${initialIssueCount === 1 ? "example" : "examples"}.`
      : initialIssueCount > 1
        ? `Fixes all ${initialIssueCount} ${areaWord} in this preview.`
        : "Fixes this preview cleanly.";
    return {
      priority: 0,
      fix: {
        ...candidate,
        description: `${candidate.description} ${resolvedNote}`,
        isVerifiedFix: true,
      },
    };
  }
  if (evaluation.issueCount < initialIssueCount) {
    return {
      priority: 2,
      fix: {
        ...candidate,
        description: isCatalog
          ? `${candidate.description} Fixes ${initialIssueCount - evaluation.issueCount} of ${initialIssueCount} failing examples.`
          : `${candidate.description} Reduces issues from ${initialIssueCount} to ${evaluation.issueCount}.`,
        isVerifiedFix: false,
      },
    };
  }
  return undefined;
}

/**
 * Resolves one candidate against the request's theme, then ranks it. Returns
 * `undefined` when the candidate does not resolve or does not reduce the
 * issues.
 */
function _rankRequestCandidate(
  options: Readonly<{
    candidate: ProposedFixCandidate;
    request: Readonly<CreateProposedFitFixesOptions>;
  }>,
): { fix: ProposedFitFix; priority: number } | undefined {
  const { candidate, request } = options;
  const { library, themeId, scope, issues, evaluateDraft } = request;
  const resolved = DraftThemeResolution.makeDraftThemeResultFromDraft({
    library,
    themeId,
    draft: candidate.draft,
    scope,
  });
  if (!resolved.ok) {
    return undefined;
  }
  return _rankCandidateFix({
    candidate,
    initialIssueCount: request.evaluationExampleCount ?? issues.length,
    isCatalog: request.evaluationExampleCount !== undefined,
    evaluation: evaluateDraft?.(candidate.draft),
  });
}

function _filterAndRankCandidates(
  options: Readonly<{
    candidates: readonly ProposedFixCandidate[];
    request: Readonly<CreateProposedFitFixesOptions>;
  }>,
): ProposedFitFix[] {
  const { candidates, request } = options;
  const { draft, maxFixes = DEFAULT_MAX_FIXES } = request;
  const seenDraftKeys = new Set<string>([JSON.stringify(draft)]);
  const ranked = candidates.flatMap((candidate) => {
    const draftKey = JSON.stringify(candidate.draft);
    if (seenDraftKeys.has(draftKey)) {
      return [];
    }
    seenDraftKeys.add(draftKey);
    const outcome = _rankRequestCandidate({ candidate, request });
    return outcome ? [outcome] : [];
  });
  return ranked
    .sort((first, second) => {
      return first.priority - second.priority;
    })
    .slice(0, maxFixes)
    .map(prop("fix"));
}

/**
 * Generates up to 3 actionable, schema-valid one-click token fixes tailored to
 * the active text-fit issues. When `evaluateDraft` is supplied, every candidate
 * is checked live so verified fixes rank first and no-op changes are dropped.
 */
export function createProposedFitFixesFromIssues(
  options: Readonly<CreateProposedFitFixesOptions>,
): ProposedFitFix[] {
  const {
    library,
    themeId,
    draft,
    scope,
    issues,
    maxFixes = DEFAULT_MAX_FIXES,
  } = options;
  if (issues.length === 0 || maxFixes <= 0) {
    return [];
  }
  const current = DraftThemeResolution.makeDraftThemeResultFromDraft({
    library,
    themeId,
    draft,
    scope,
  });
  if (!current.ok) {
    return [];
  }
  const candidates = buildCandidateFixesForReason({
    draft,
    scope,
    merged: current.merged,
    theme: current.theme,
    issues,
    rolePaths: _collectAffectedRolePaths(options),
  });
  return _filterAndRankCandidates({ candidates, request: options });
}
