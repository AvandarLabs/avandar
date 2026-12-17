import { capitalize } from "@avandar/utils";
import { getValueAtPath } from "../../../videoTheme/getValueAtPath";
import { VIDEO_FONT_REGISTRY } from "../../../videoTheme/videoFontRegistry/VideoFonts";
import { CustomScaleKeys } from "../../CustomScaleKeys/CustomScaleKeys";
import { ThemeDrafts, type ThemeDraft } from "../../ThemeDrafts/ThemeDrafts";
import { ReplacementFonts } from "../ReplacementFonts/ReplacementFonts";
import {
  findLinkedAtomicFontPaths,
  formatRoleLabelFromTokenPath,
  getResolvedRoleStyle,
  listSortedFontSizeEntries,
  listSortedLineHeightEntries,
  setCompositeFieldOnRolesInDraft,
  type FontSizeScaleEntry,
} from "./proposedFitFixDraftHelpers";
import type { VideoFontId } from "../../../videoTheme/videoFontRegistry/VideoFonts";
import type {
  ProposedFixBuildContext,
  ProposedFixCandidate,
} from "./proposedFitFixes.types";

const MIN_SUGGESTED_SIZE_PX = 10;

function _formatFontSlotName(atomicPath: string): string {
  const key = atomicPath.split(".").at(-1) ?? "";
  return capitalize(CustomScaleKeys.humanizeScaleKey(key));
}

function _buildFontSwitchCandidates(
  context: Readonly<ProposedFixBuildContext>,
  candidateFonts: readonly VideoFontId[],
  descriptionForFont: (label: string) => string,
): ProposedFixCandidate[] {
  const { draft, scope, merged, rolePaths, issues } = context;
  const activeFonts = new Set(
    issues.map((issue) => {
      return issue.fontId;
    }),
  );
  const linkedAtomicPaths = findLinkedAtomicFontPaths({ merged, rolePaths });
  if (linkedAtomicPaths.length === 0) {
    return [];
  }
  const slotLabel =
    linkedAtomicPaths.length === 1
      ? `${_formatFontSlotName(linkedAtomicPaths[0])} font`
      : "affected fonts";
  return candidateFonts.flatMap((fontId) => {
    if (activeFonts.has(fontId)) {
      return [];
    }
    const label = VIDEO_FONT_REGISTRY[fontId].label;
    const updatedDraft = linkedAtomicPaths.reduce((currentDraft, tokenPath) => {
      return ThemeDrafts.setTokenInDraft({
        draft: currentDraft,
        scope,
        tokenPath,
        value: fontId,
      });
    }, draft);
    return [
      {
        id: `font-${fontId}`,
        title: `Switch ${slotLabel} to ${label}`,
        description: descriptionForFont(label),
        draft: updatedDraft,
      },
    ];
  });
}

function _estimateRequiredMultiplier(
  context: Readonly<ProposedFixBuildContext>,
): number {
  const { issues, theme } = context;
  return issues.reduce((highest, issue) => {
    if (
      issue.reason !== "line-overlap" ||
      issue.required === undefined ||
      issue.available === undefined ||
      issue.available <= 0
    ) {
      return highest;
    }
    const role = getResolvedRoleStyle(theme, issue.tokenPath);
    const currentLineHeight = role?.lineHeight ?? 1.3;
    const needed = currentLineHeight * (issue.required / issue.available);
    return Math.max(highest, needed);
  }, 1.32);
}

function _buildLineSpacingCandidates(
  context: Readonly<ProposedFixBuildContext>,
): ProposedFixCandidate[] {
  const { draft, scope, merged, rolePaths, issues } = context;
  if (rolePaths.length === 0) {
    return [];
  }
  const needed = _estimateRequiredMultiplier(context);
  const scaleEntries = listSortedLineHeightEntries(merged);
  const matching = scaleEntries.filter((entry) => {
    return entry.multiplier >= needed && entry.multiplier <= 1.6;
  });
  const activeFace = issues[0]?.fontId;
  const faceLabel =
    activeFace && activeFace in VIDEO_FONT_REGISTRY
      ? VIDEO_FONT_REGISTRY[activeFace as keyof typeof VIDEO_FONT_REGISTRY]
          .label
      : "your chosen font";
  return matching.slice(0, 2).flatMap((entry) => {
    const updatedDraft = setCompositeFieldOnRolesInDraft({
      draft,
      scope,
      merged,
      rolePaths,
      fieldName: "lineHeight",
      getFieldValue: () => {
        return entry.reference;
      },
    });
    if (!updatedDraft) {
      return [];
    }
    return [
      {
        id: `line-height-${entry.key}`,
        title: `Increase line spacing to ${entry.multiplier}`,
        description: `Keeps ${faceLabel} and adds vertical breathing room between lines.`,
        draft: updatedDraft,
      },
    ];
  });
}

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

function _pickSizeEntryAtScaleRatio(
  entries: readonly FontSizeScaleEntry[],
  currentPx: number,
  ratio: number,
): FontSizeScaleEntry | undefined {
  const goal = Math.max(MIN_SUGGESTED_SIZE_PX, Math.floor(currentPx * ratio));
  return [...entries].reverse().find((entry) => {
    return entry.px <= goal && entry.px < currentPx;
  });
}

function _estimateTargetFontSizePx(
  context: Readonly<ProposedFixBuildContext>,
  currentPx: number,
): number {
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

/** The inputs one font-size candidate is built from. */
type SizeCandidateEntryOptions = Readonly<{
  context: Readonly<ProposedFixBuildContext>;
  entries: readonly FontSizeScaleEntry[];
  primaryRolePath: string;
  primaryFontSize: number;
  roleLabel: string;
  entry: FontSizeScaleEntry;
}>;

/**
 * The draft that sets the primary role to the entry's size and every other
 * role to the size at the same scale ratio, or `undefined` when no draft can
 * take those sizes.
 */
function _setSizesForEntry(
  options: SizeCandidateEntryOptions,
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
        ? _pickSizeEntryAtScaleRatio(entries, roleStyle.fontSize, scaleRatio)
            ?.reference
        : entry.reference;
    },
  });
}

function _buildSizeCandidateForEntry(
  options: SizeCandidateEntryOptions,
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

function _buildFontSizeCandidates(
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
    targetPx: _estimateTargetFontSizePx(context, primaryStyle.fontSize),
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

function _buildTightLetterSpacingCandidate(
  context: Readonly<ProposedFixBuildContext>,
): ProposedFixCandidate[] {
  const { draft, scope, merged, rolePaths } = context;
  const tightSpacing = getValueAtPath({
    source: merged,
    path: ["other", "video", "atomic", "letterSpacing", "tight"],
  });
  if (tightSpacing === undefined) {
    return [];
  }
  const updatedDraft = setCompositeFieldOnRolesInDraft({
    draft,
    scope,
    merged,
    rolePaths,
    fieldName: "letterSpacing",
    getFieldValue: () => {
      return "$atomic.letterSpacing.tight";
    },
  });
  return updatedDraft
    ? [
        {
          id: "letter-spacing-tight",
          title: "Tighten letter spacing",
          description:
            "Brings characters slightly closer together without changing font or size.",
          draft: updatedDraft,
        },
      ]
    : [];
}

/**
 * Candidates for overlapping lines: more line spacing, a compact font, or a
 * smaller size.
 */
function _buildLineOverlapCandidates(
  context: Readonly<ProposedFixBuildContext>,
): ProposedFixCandidate[] {
  return [
    ..._buildLineSpacingCandidates(context),
    ..._buildFontSwitchCandidates(context, ReplacementFonts.compact, () => {
      return "More compact font that fits the current line spacing.";
    }),
    ..._buildFontSizeCandidates(context),
  ];
}

/**
 * Generates candidate token fixes tailored to the primary text-fit error type.
 */
export function buildCandidateFixesForReason(
  context: Readonly<ProposedFixBuildContext>,
): ProposedFixCandidate[] {
  const reason = context.issues[0]?.reason;
  if (reason === "line-overlap") {
    return _buildLineOverlapCandidates(context);
  }
  if (
    reason === "word-overflow" ||
    reason === "line-overflow" ||
    reason === "height-overflow" ||
    reason === "caption-fit"
  ) {
    return [
      ..._buildFontSizeCandidates(context),
      ..._buildFontSwitchCandidates(context, ReplacementFonts.compact, () => {
        return "Narrower font that gives text more room to fit.";
      }),
      ..._buildTightLetterSpacingCandidate(context),
    ];
  }
  if (reason === "missing-glyph" || reason === "unsupported-sequence") {
    return _buildFontSwitchCandidates(
      context,
      ReplacementFonts.broadCoverage,
      (label) => {
        return `Tries ${label} for broader character support.`;
      },
    );
  }
  if (reason === "unsupported-geometry") {
    return _buildFontSwitchCandidates(context, ReplacementFonts.compact, () => {
      return "Switches to a measured Studio font so spacing can be verified.";
    });
  }
  return [
    ..._buildFontSizeCandidates(context),
    ..._buildFontSwitchCandidates(context, ReplacementFonts.compact, () => {
      return "Switches to a compact measured Studio font.";
    }),
  ];
}
