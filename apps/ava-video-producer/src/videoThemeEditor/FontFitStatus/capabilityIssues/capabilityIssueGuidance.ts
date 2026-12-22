import { matchLiteral } from "@avandar/utils";
import { match } from "ts-pattern";
import { VIDEO_FONT_REGISTRY } from "../../../videoTheme/videoFontRegistry/VideoFonts";
import { DraftThemeResolution } from "../../DraftThemeResolution/DraftThemeResolution";
import { isRecord } from "../../isRecord";
import {
  ThemeDrafts,
  type ThemeDraft,
  type ThemeEditScope,
} from "../../ThemeDrafts/ThemeDrafts";
import { TokenRows } from "../../TokenRows/TokenRows";
import {
  findLinkedAtomicFontPaths,
  setCompositeFieldOnRolesInDraft,
} from "../proposedFitFixes/proposedFitFixDraftHelpers";
import { ReplacementFonts } from "../ReplacementFonts/ReplacementFonts";
import type { VideoFontId } from "../../../videoTheme/videoFontRegistry/VideoFonts";
import type {
  VideoThemeIssue,
  VideoThemeLibrary,
} from "../../../videoTheme/videoTheme.types";
import type { TokenRow } from "../../TokenRows/TokenRows.types";
import type {
  ProposedFitFix,
  ProposedFixCandidate,
} from "../proposedFitFixes/proposedFitFixes.types";

/** Plain-language summary of a theme capability error. */
export type CapabilityDiagnostic = Readonly<{
  headline: string;
  why: string;
  howToFix: string;
}>;

const SUPPORTED_WEIGHT_REPLACEMENTS = [
  { key: "regular", label: "400 (Regular)", ref: "$atomic.fontWeight.regular" },
  {
    key: "semibold",
    label: "600 (Semibold)",
    ref: "$atomic.fontWeight.semibold",
  },
  { key: "bold", label: "700 (Bold)", ref: "$atomic.fontWeight.bold" },
] as const;

type CapabilityKind = "unmeasured-font" | "weight" | "other";

/**
 * Sorts an issue by its reason code, then by whether its token path names a
 * weight field, so rewording a resolver message never changes the guidance
 * or the one-click fixes.
 */
function _getCapabilityKind(issue: Readonly<VideoThemeIssue>): CapabilityKind {
  return match(issue.reason)
    .returnType<CapabilityKind>()
    .with("unmeasured-graphic-font", () => {
      return "unmeasured-font";
    })
    .with("unsupported-curated-style", () => {
      return "weight";
    })
    .with(undefined, () => {
      return issue.path.endsWith(".weight") ? "weight" : "other";
    })
    .exhaustive();
}

/**
 * Translates a theme capability error into plain what/why/how-to-fix copy,
 * chosen by the issue's reason code and token path.
 */
export function formatCapabilityDiagnostic(
  issue: Readonly<VideoThemeIssue>,
): CapabilityDiagnostic {
  return matchLiteral(_getCapabilityKind(issue), {
    "unmeasured-font": {
      headline: "This font cannot be used for motion graphics",
      why: "Stage-only fonts do not have measured character widths, so motion graphics cannot place text safely.",
      howToFix:
        "Switch to a measured font (such as Figtree Studio, Inter, or Arial) using one of the fixes below.",
    },
    weight: {
      headline: "This font does not support the chosen weight",
      why: issue.message,
      howToFix:
        "Switch to a supported weight (400, 500, 600, or 700) or pick another font below.",
    },
    other: {
      headline: "A font or theme setting cannot be used here",
      why: issue.message,
      howToFix:
        "Adjust the highlighted setting in Design tokens or apply a suggested fix below.",
    },
  });
}

/**
 * Finds either a direct resolver issue on a row or a capability issue on any
 * semantic text role linked to an `atomic.fontFamily.*` row.
 */
export function findLinkedCapabilityIssueForRow(
  options: Readonly<{
    row: Readonly<TokenRow>;
    rows: readonly TokenRow[];
    issues: readonly VideoThemeIssue[];
  }>,
): VideoThemeIssue | undefined {
  const { row, rows, issues } = options;
  const direct = TokenRows.findTokenRowIssue({ issues, tokenPath: row.path });
  if (direct || !row.path.startsWith("atomic.fontFamily.")) {
    return direct;
  }
  const reference = `$${row.path}`;
  const linkedRole = rows.find((candidate) => {
    return (
      candidate.definition.kind === "typeStyle" &&
      isRecord(candidate.value) &&
      candidate.value.family === reference &&
      TokenRows.findTokenRowIssue({ issues, tokenPath: candidate.path }) !==
        undefined
    );
  });
  return linkedRole
    ? TokenRows.findTokenRowIssue({ issues, tokenPath: linkedRole.path })
    : undefined;
}

type FontCandidateOptions = Readonly<{
  fontId: VideoFontId;
  draft: ThemeDraft;
  scope: ThemeEditScope;
  merged: Readonly<Record<string, unknown>>;
  rolePaths: readonly string[];
  linkedAtomic: readonly string[];
}>;

/**
 * Writes one measured font into the draft: onto every linked font token when
 * there are any, or onto the family of each affected role otherwise.
 */
function _setFontInDraft(
  options: FontCandidateOptions,
): ThemeDraft | undefined {
  const { fontId, draft, scope, merged, rolePaths, linkedAtomic } = options;
  if (linkedAtomic.length > 0) {
    return linkedAtomic.reduce((currentDraft, tokenPath) => {
      return ThemeDrafts.setTokenInDraft({
        draft: currentDraft,
        scope,
        tokenPath,
        value: fontId,
      });
    }, draft);
  }
  return setCompositeFieldOnRolesInDraft({
    draft,
    scope,
    merged,
    rolePaths,
    fieldName: "family",
    getFieldValue: () => {
      return fontId;
    },
  });
}

/**
 * The candidate that switches every linked font role to one measured font, or
 * no candidate when the draft cannot take that font.
 */
function _makeFontCandidate(
  options: FontCandidateOptions,
): ProposedFixCandidate[] {
  const { fontId } = options;
  const label = VIDEO_FONT_REGISTRY[fontId].label;
  const updated = _setFontInDraft(options);
  return updated
    ? [
        {
          id: `capability-font-${fontId}`,
          title: `Switch font to ${label}`,
          description: `Uses ${label}, which has measured glyph widths for motion graphics.`,
          draft: updated,
        },
      ]
    : [];
}

function _buildFontCapabilityCandidates(
  options: Readonly<{
    draft: ThemeDraft;
    scope: ThemeEditScope;
    merged: Readonly<Record<string, unknown>>;
    rolePaths: readonly string[];
  }>,
): ProposedFixCandidate[] {
  const { draft, scope, merged, rolePaths } = options;
  const linkedAtomic = findLinkedAtomicFontPaths({ merged, rolePaths });
  const isMono =
    linkedAtomic.some((path) => {
      return /mono|courier|code/i.test(path);
    }) ||
    rolePaths.some((path) => {
      return /mono|code/i.test(path);
    });
  const replacements = isMono
    ? ReplacementFonts.measuredMono
    : ReplacementFonts.measured;
  return replacements.flatMap((fontId) => {
    return _makeFontCandidate({
      fontId,
      draft,
      scope,
      merged,
      rolePaths,
      linkedAtomic,
    });
  });
}

function _buildWeightCapabilityCandidates(
  options: Readonly<{
    draft: ThemeDraft;
    scope: ThemeEditScope;
    merged: Readonly<Record<string, unknown>>;
    rolePaths: readonly string[];
  }>,
): ProposedFixCandidate[] {
  const { draft, scope, merged, rolePaths } = options;
  return SUPPORTED_WEIGHT_REPLACEMENTS.flatMap((entry) => {
    const updated = setCompositeFieldOnRolesInDraft({
      draft,
      scope,
      merged,
      rolePaths,
      fieldName: "weight",
      getFieldValue: () => {
        return entry.ref;
      },
    });
    return updated
      ? [
          {
            id: `capability-weight-${entry.key}`,
            title: `Use weight ${entry.label}`,
            description: `Switches affected text styles to a supported weight (${entry.label}).`,
            draft: updated,
          },
        ]
      : [];
  });
}

function _collectRolePathsFromIssues(
  issues: readonly VideoThemeIssue[],
): string[] {
  return [
    ...new Set(
      issues
        .map((issue) => {
          return issue.path.split(".").slice(0, 3).join(".");
        })
        .filter((path) => {
          return path.startsWith("text.");
        }),
    ),
  ];
}

type VerifyCapabilityCandidatesOptions = {
  library: VideoThemeLibrary;
  themeId: string;
  draft: ThemeDraft;
  candidates: readonly ProposedFixCandidate[];
  maxFixes: number;
};

function _verifyCapabilityCandidates(
  options: Readonly<VerifyCapabilityCandidatesOptions>,
): ProposedFitFix[] {
  const { library, themeId, draft, candidates, maxFixes } = options;
  const seen = new Set<string>([JSON.stringify(draft)]);
  return candidates
    .filter((candidate) => {
      const key = JSON.stringify(candidate.draft);
      if (seen.has(key)) {
        return false;
      }
      seen.add(key);
      return DraftThemeResolution.isThemeDraftValid({
        library,
        themeId,
        draft: candidate.draft,
      });
    })
    .slice(0, maxFixes)
    .map((candidate) => {
      return { ...candidate, isVerifiedFix: true };
    });
}

type CreateProposedCapabilityFixesFromIssuesOptions = {
  library: VideoThemeLibrary;
  themeId: string;
  draft: ThemeDraft;
  scope: ThemeEditScope;
  issues: readonly VideoThemeIssue[];
  maxFixes?: number;
};

/**
 * Generates up to 3 verified one-click fixes for active theme capability
 * errors (such as picking a stage-only font on a graphic role or an
 * unsupported curated weight).
 */
export function createProposedCapabilityFixesFromIssues(
  options: Readonly<CreateProposedCapabilityFixesFromIssuesOptions>,
): ProposedFitFix[] {
  const { library, themeId, draft, scope, issues, maxFixes = 3 } = options;
  if (issues.length === 0 || maxFixes <= 0) {
    return [];
  }
  const current = DraftThemeResolution.makeDraftThemeResultFromDraft({
    library,
    themeId,
    draft,
    scope,
  });
  if (current.ok) {
    return [];
  }
  const rolePaths = _collectRolePathsFromIssues(issues);
  const candidateInput = { draft, scope, merged: current.merged, rolePaths };
  const isWeightError = issues.some((issue) => {
    return _getCapabilityKind(issue) === "weight";
  });
  const candidates = isWeightError
    ? [
        ..._buildWeightCapabilityCandidates(candidateInput),
        ..._buildFontCapabilityCandidates(candidateInput),
      ]
    : _buildFontCapabilityCandidates(candidateInput);
  return _verifyCapabilityCandidates({
    library,
    themeId,
    draft,
    candidates,
    maxFixes,
  });
}
