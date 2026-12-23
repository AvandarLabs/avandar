import type { FilmTextFitIssue } from "../../showcase/textFit/filmTextFit.types";

type FitGuidanceCopy = Readonly<{
  headline: string;
  why: string;
  howToFix: string;
}>;

function _formatBounds({
  issue,
  unitLabel,
}: Readonly<{ issue: Readonly<FilmTextFitIssue>; unitLabel: string }>): string {
  if (issue.required === undefined || issue.available === undefined) {
    return "";
  }
  const required = Number(issue.required.toFixed(1));
  const available = Number(issue.available.toFixed(1));
  return ` (needs ${required} px of ${unitLabel}, only ${available} px available)`;
}

function _formatCodePointText(codePoint: number): string {
  const hex = codePoint.toString(16).toUpperCase().padStart(4, "0");
  const glyph = String.fromCodePoint(codePoint);
  return `"${glyph}" (U+${hex})`;
}

function _formatSpacingOrOverflowCopy({
  issue,
  face,
}: Readonly<{ issue: Readonly<FilmTextFitIssue>; face: string }>):
  | FitGuidanceCopy
  | undefined {
  if (issue.reason === "line-overlap") {
    return {
      headline: `Text lines are too tight for ${face}`,
      why: `${face} needs taller line spacing than this style gives it${_formatBounds({ issue, unitLabel: "line height" })}.`,
      howToFix:
        "Open Design tokens and switch to a more compact font (such as Figtree Studio or Inter), or increase line height on the highlighted text style.",
    };
  }
  if (issue.reason === "word-overflow") {
    return {
      headline: `Text is too wide to fit with ${face}`,
      why: `A word or label in this animation is wider than its box with ${face}${_formatBounds({ issue, unitLabel: "width" })}.`,
      howToFix:
        "Open Design tokens and pick a narrower font or lower the text size, or shorten the text in Details.",
    };
  }
  if (issue.reason === "line-overflow" || issue.reason === "height-overflow") {
    return {
      headline: `Text is too tall to fit with ${face}`,
      why: `Text needs more vertical space than this area allows with ${face}${_formatBounds({ issue, unitLabel: "height" })}.`,
      howToFix:
        "Open Design tokens to lower the text size or pick a narrower font, or shorten the text in Details.",
    };
  }
  return undefined;
}

function _formatOtherFitCopy({
  issue,
  face,
}: Readonly<{
  issue: Readonly<FilmTextFitIssue>;
  face: string;
}>): FitGuidanceCopy {
  if (issue.reason === "missing-glyph") {
    const symbol =
      issue.codePoint === undefined
        ? "a character used in this text"
        : _formatCodePointText(issue.codePoint);
    return {
      headline: `${face} is missing a character used here`,
      why: `${face} does not include ${symbol}.`,
      howToFix:
        "Pick another font in Design tokens, or remove that character from the text in Details.",
    };
  }
  if (issue.reason === "caption-fit") {
    return {
      headline: `Captions don't fit cleanly with ${face}`,
      why: "The caption bar cannot hold this wording cleanly at the current caption font and size.",
      howToFix:
        "Open Design tokens to pick a more compact font or lower the caption text size, or shorten the caption copy.",
    };
  }
  if (issue.reason === "unsupported-geometry") {
    return {
      headline: "Spacing cannot be verified with this font and motion mix",
      why: "This animation combines classic and measured text styles or an overshooting motion curve whose spacing cannot be checked safely.",
      howToFix:
        "Use measured fonts for both graphic font settings in Design tokens, or switch to a built-in Studio theme.",
    };
  }
  return {
    headline: `Text cannot fit with ${face}`,
    why: `${face} cannot lay out this text cleanly inside the available space.`,
    howToFix:
      "Open Design tokens and pick another font or adjust text size and line height on the highlighted setting.",
  };
}

/**
 * Translates a low-level text-fit failure into plain non-technical copy
 * covering what went wrong, why it happened, and how to fix it.
 */
export function formatFitCopyFromIssue(
  options: Readonly<{ issue: Readonly<FilmTextFitIssue>; face: string }>,
): FitGuidanceCopy {
  const { issue, face } = options;
  return (
    _formatSpacingOrOverflowCopy({ issue, face }) ??
    _formatOtherFitCopy({ issue, face })
  );
}
