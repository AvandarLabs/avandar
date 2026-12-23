import { capitalize } from "@avandar/utils";
import { getValueAtPath } from "../../../videoTheme/getValueAtPath";
import { VIDEO_FONT_REGISTRY } from "../../../videoTheme/videoFontRegistry/VideoFonts";
import { CustomScaleKeys } from "../../CustomScaleKeys/CustomScaleKeys";
import { ThemeDrafts } from "../../ThemeDrafts/ThemeDrafts";
import { ReplacementFonts } from "../ReplacementFonts/ReplacementFonts";
import { makeFontSizeCandidatesFromContext } from "./makeFontSizeCandidatesFromContext";
import {
  findLinkedAtomicFontPaths,
  getResolvedRoleStyle,
  listSortedLineHeightEntries,
  setCompositeFieldOnRolesInDraft,
} from "./proposedFitFixDraftHelpers";
import type { VideoFontId } from "../../../videoTheme/videoFontRegistry/VideoFonts";
import type {
  ProposedFixBuildContext,
  ProposedFixCandidate,
} from "./proposedFitFixes.types";

type FontSwitchCandidateOptions = {
  context: Readonly<ProposedFixBuildContext>;
  tokenPaths: readonly string[];
  slotLabel: string;
  fontId: VideoFontId;
  descriptionForFont: (label: string) => string;
};

function _formatFontSlotName(atomicPath: string): string {
  const key = atomicPath.split(".").at(-1) ?? "";
  return capitalize(CustomScaleKeys.humanizeScaleKey(key));
}

function _buildFontSwitchCandidate(
  options: Readonly<FontSwitchCandidateOptions>,
): ProposedFixCandidate {
  const { context, tokenPaths, slotLabel, fontId, descriptionForFont } =
    options;
  const { label } = VIDEO_FONT_REGISTRY[fontId];
  const draft = tokenPaths.reduce((currentDraft, tokenPath) => {
    return ThemeDrafts.setTokenInDraft({
      draft: currentDraft,
      scope: context.scope,
      tokenPath,
      value: fontId,
    });
  }, context.draft);
  return {
    id: `font-${fontId}`,
    title: `Switch ${slotLabel} to ${label}`,
    description: descriptionForFont(label),
    draft,
  };
}

function _buildFontSwitchCandidates({
  context,
  candidateFonts,
  descriptionForFont,
}: Readonly<{
  context: Readonly<ProposedFixBuildContext>;
  candidateFonts: readonly VideoFontId[];
  descriptionForFont: (label: string) => string;
}>): ProposedFixCandidate[] {
  const { merged, rolePaths, issues } = context;
  const activeFonts = new Set(
    issues.map((issue) => {
      return issue.fontId;
    }),
  );
  const tokenPaths = findLinkedAtomicFontPaths({ merged, rolePaths });
  if (tokenPaths.length === 0) {
    return [];
  }
  const slotLabel =
    tokenPaths.length === 1
      ? `${_formatFontSlotName(tokenPaths[0])} font`
      : "affected fonts";
  return candidateFonts.flatMap((fontId) => {
    return activeFonts.has(fontId)
      ? []
      : [
          _buildFontSwitchCandidate({
            context,
            tokenPaths,
            slotLabel,
            fontId,
            descriptionForFont,
          }),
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

function _buildCompactFontCandidates({
  context,
  description,
}: Readonly<{
  context: Readonly<ProposedFixBuildContext>;
  description: string;
}>): ProposedFixCandidate[] {
  return _buildFontSwitchCandidates({
    context,
    candidateFonts: ReplacementFonts.compact,
    descriptionForFont: () => {
      return description;
    },
  });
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
    ..._buildCompactFontCandidates({
      context,
      description: "More compact font that fits the current line spacing.",
    }),
    ...makeFontSizeCandidatesFromContext(context),
  ];
}

function _buildOverflowCandidates(
  context: Readonly<ProposedFixBuildContext>,
): ProposedFixCandidate[] {
  return [
    ...makeFontSizeCandidatesFromContext(context),
    ..._buildCompactFontCandidates({
      context,
      description: "Narrower font that gives text more room to fit.",
    }),
    ..._buildTightLetterSpacingCandidate(context),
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
    return _buildOverflowCandidates(context);
  }
  if (reason === "missing-glyph" || reason === "unsupported-sequence") {
    return _buildFontSwitchCandidates({
      context,
      candidateFonts: ReplacementFonts.broadCoverage,
      descriptionForFont: (label) => {
        return `Tries ${label} for broader character support.`;
      },
    });
  }
  if (reason === "unsupported-geometry") {
    return _buildCompactFontCandidates({
      context,
      description:
        "Switches to a measured Studio font so spacing can be verified.",
    });
  }
  return [
    ...makeFontSizeCandidatesFromContext(context),
    ..._buildCompactFontCandidates({
      context,
      description: "Switches to a compact measured Studio font.",
    }),
  ];
}
