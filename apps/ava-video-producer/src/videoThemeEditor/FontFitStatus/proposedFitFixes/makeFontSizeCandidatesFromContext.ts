import {
  formatRoleLabelFromTokenPath,
  getResolvedRoleStyle,
  listSortedFontSizeEntries,
  setCompositeFieldOnRolesInDraft,
} from "./proposedFitFixDraftHelpers";
import type { ThemeDraft } from "../../ThemeDrafts/ThemeDrafts";
import type { FontSizeScaleEntry } from "./proposedFitFixDraftHelpers";
import type {
  ProposedFixBuildContext,
  ProposedFixCandidate,
} from "./proposedFitFixes.types";

const MIN_SUGGESTED_SIZE_PX = 10;

type SizeCandidateEntryOptions = {
  context: Readonly<ProposedFixBuildContext>;
  entries: readonly FontSizeScaleEntry[];
  primaryRolePath: string;
  primaryFontSize: number;
  roleLabel: string;
  entry: FontSizeScaleEntry;
};

function _pickSteppedSmallerEntries(
  options: Readonly<{
    entries: readonly FontSizeScaleEntry[];
    currentPx: number;
    targetPx: number;
  }>,
): FontSizeScaleEntry[] {
  const { entries, currentPx, targetPx } = options;
  const smaller = entries.filter((entry) => {
    return entry.px < currentPx && entry.px >= MIN_SUGGESTED_SIZE_PX;
  });
  if (smaller.length === 0) {
    return [];
  }
  const desiredSteps = [
    targetPx,
    Math.max(MIN_SUGGESTED_SIZE_PX, targetPx - 2),
    Math.max(MIN_SUGGESTED_SIZE_PX, targetPx - 4),
    Math.max(MIN_SUGGESTED_SIZE_PX, Math.round(currentPx * 0.7)),
    Math.max(MIN_SUGGESTED_SIZE_PX, Math.round(currentPx * 0.6)),
  ];
  const chosen: FontSizeScaleEntry[] = [];
  const seenPx = new Set<number>();
  desiredSteps.forEach((goal) => {
    const nearest = [...smaller].reverse().find((entry) => {
      return entry.px <= goal && !seenPx.has(entry.px);
    });
    const fallback = [...smaller].reverse().find((entry) => {
      return !seenPx.has(entry.px);
    });
    const picked = nearest ?? fallback;
    if (picked && chosen.length < 5) {
      seenPx.add(picked.px);
      chosen.push(picked);
    }
  });
  return chosen;
}

function _pickSizeEntryAtScaleRatio({
  entries,
  currentPx,
  ratio,
}: Readonly<{
  entries: readonly FontSizeScaleEntry[];
  currentPx: number;
  ratio: number;
}>): FontSizeScaleEntry | undefined {
  const goal = Math.max(MIN_SUGGESTED_SIZE_PX, Math.floor(currentPx * ratio));
  return [...entries].reverse().find((entry) => {
    return entry.px <= goal && entry.px < currentPx;
  });
}

function _estimateTargetFontSizePx({
  context,
  currentPx,
}: Readonly<{
  context: Readonly<ProposedFixBuildContext>;
  currentPx: number;
}>): number {
  const primaryIssue = context.issues[0];
  const ratioFromBounds =
    primaryIssue?.required !== undefined &&
    primaryIssue?.available !== undefined &&
    primaryIssue.required > primaryIssue.available &&
    primaryIssue.available > 0
      ? primaryIssue.available / primaryIssue.required
      : 0.85;
  return Math.min(
    currentPx - 1,
    Math.max(MIN_SUGGESTED_SIZE_PX, Math.floor(currentPx * ratioFromBounds)),
  );
}

/**
 * The draft that sets the primary role to the entry's size and every other
 * role to the size at the same scale ratio, or `undefined` when no draft can
 * take those sizes.
 */
function _setSizesForEntry(
  options: Readonly<SizeCandidateEntryOptions>,
): ThemeDraft | undefined {
  const { context, entries, primaryRolePath, primaryFontSize, entry } = options;
  const scaleRatio = entry.px / primaryFontSize;
  return setCompositeFieldOnRolesInDraft({
    draft: context.draft,
    scope: context.scope,
    merged: context.merged,
    rolePaths: context.rolePaths,
    fieldName: "size",
    getFieldValue: (rolePath) => {
      if (rolePath === primaryRolePath) {
        return entry.reference;
      }
      const roleStyle = getResolvedRoleStyle(context.theme, rolePath);
      return roleStyle
        ? _pickSizeEntryAtScaleRatio({
            entries,
            currentPx: roleStyle.fontSize,
            ratio: scaleRatio,
          })?.reference
        : entry.reference;
    },
  });
}

function _buildSizeCandidateForEntry(
  options: Readonly<SizeCandidateEntryOptions>,
): ProposedFixCandidate | undefined {
  const { primaryFontSize, roleLabel, entry } = options;
  const updatedDraft = _setSizesForEntry(options);
  if (!updatedDraft) {
    return undefined;
  }
  return {
    id: `font-size-${entry.px}`,
    title: `Reduce ${roleLabel} size to ${entry.px} px`,
    description: `Lowers ${roleLabel} from ${primaryFontSize} px to ${entry.px} px so it fits the available space.`,
    draft: updatedDraft,
  };
}

/**
 * Builds candidate token fixes that step affected text role sizes down to fit
 * the available space. Called by `buildCandidateFixesForReason`.
 */
export function makeFontSizeCandidatesFromContext(
  context: Readonly<ProposedFixBuildContext>,
): ProposedFixCandidate[] {
  const primaryRolePath = context.rolePaths[0];
  if (!primaryRolePath) {
    return [];
  }
  const primaryStyle = getResolvedRoleStyle(context.theme, primaryRolePath);
  if (!primaryStyle) {
    return [];
  }
  const entries = listSortedFontSizeEntries(context.merged);
  const picked = _pickSteppedSmallerEntries({
    entries,
    currentPx: primaryStyle.fontSize,
    targetPx: _estimateTargetFontSizePx({
      context,
      currentPx: primaryStyle.fontSize,
    }),
  });
  const roleLabel =
    context.rolePaths.length === 1
      ? `${formatRoleLabelFromTokenPath(primaryRolePath)} text`
      : "text";
  return picked.flatMap((entry) => {
    const candidate = _buildSizeCandidateForEntry({
      context,
      entries,
      primaryRolePath,
      primaryFontSize: primaryStyle.fontSize,
      roleLabel,
      entry,
    });
    return candidate ? [candidate] : [];
  });
}
