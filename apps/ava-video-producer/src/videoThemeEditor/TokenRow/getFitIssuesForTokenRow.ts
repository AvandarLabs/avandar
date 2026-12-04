import { propEq } from "@avandar/utils";
import { STOCK_CATALOG } from "../../stock/stockEntry";
import { FontFitStatus } from "../FontFitStatus/FontFitStatus";
import { isRecord } from "../isRecord";
import type { FilmTextFitIssue } from "../../showcase/textFit/filmTextFit.types";
import type { TokenRow } from "../TokenRows/TokenRows.types";

/** Actionable text-fit guidance surfaced directly on an offending token row. */
export type TokenRowFitGuidance = Readonly<{
  issueCount: number;
  summary: string;
  howToFix: string;
}>;

function _findMatchingFitIssues(
  options: Readonly<{
    row: Readonly<TokenRow>;
    rows: readonly TokenRow[];
    fitIssues: readonly FilmTextFitIssue[];
  }>,
): readonly FilmTextFitIssue[] {
  const { row, rows, fitIssues } = options;
  if (fitIssues.length === 0) {
    return [];
  }
  if (!row.path.startsWith("atomic.fontFamily.")) {
    return fitIssues.filter((issue) => {
      return issue.tokenPath === row.path;
    });
  }
  const reference = `$${row.path}`;
  const linkedPaths = new Set(
    rows
      .filter((candidate) => {
        return (
          candidate.definition.kind === "typeStyle" &&
          isRecord(candidate.value) &&
          candidate.value.family === reference
        );
      })
      .map((candidate) => {
        return candidate.path;
      }),
  );
  return fitIssues.filter((issue) => {
    return linkedPaths.has(issue.tokenPath);
  });
}

function _buildRowFixHint(
  options: Readonly<{
    isFontFamilyRow: boolean;
    reason: FilmTextFitIssue["reason"];
  }>,
): string {
  const { isFontFamilyRow, reason } = options;
  if (isFontFamilyRow) {
    if (reason === "line-overlap") {
      return "Pick a more compact font (like Figtree Studio or Inter) here, or increase line height on the highlighted text styles under Styles.";
    }
    if (reason === "missing-glyph") {
      return "Choose a different font here, or remove the missing character from the text in Details.";
    }
    return "Choose a narrower font here, or lower the text size under Styles or shorten the copy in Details.";
  }
  if (reason === "line-overlap") {
    return "Increase line height or lower font size here, or switch to a more compact font in Look and feel.";
  }
  if (reason === "missing-glyph") {
    return "Switch to another font here, or remove the missing character from the text in Details.";
  }
  return "Lower the font size or tighten letter spacing here, or shorten the text in Details.";
}

/** The catalog name of an animation, or its id when it is not listed. */
function _getAnimationName(itemId: string): string {
  return (
    STOCK_CATALOG.find(propEq<{ id: string }, "id", string>("id", itemId))
      ?.name ?? itemId
  );
}

/**
 * Returns plain-English text-fit error guidance when `row` is directly cited
 * by `fitIssues` or supplies the font family used by an offending text style.
 */
export function getFitIssuesForTokenRow(
  options: Readonly<{
    row: Readonly<TokenRow>;
    rows: readonly TokenRow[];
    fitIssues: readonly FilmTextFitIssue[];
    currentItemId?: string;
  }>,
): TokenRowFitGuidance | undefined {
  const matching = _findMatchingFitIssues(options);
  if (matching.length === 0) {
    return undefined;
  }
  const firstIssue = matching[0];
  const formatted = FontFitStatus.formatFitDiagnostic(firstIssue);
  const isFontFamilyRow = options.row.path.startsWith("atomic.fontFamily.");
  const isOtherAnimation =
    Boolean(options.currentItemId) && firstIssue.item !== options.currentItemId;
  return {
    issueCount: matching.length,
    summary: isOtherAnimation
      ? `${_getAnimationName(firstIssue.item)}: ${formatted.why.replace(/this animation/gi, "the animation")}`
      : formatted.why,
    howToFix: _buildRowFixHint({
      isFontFamilyRow,
      reason: firstIssue.reason,
    }),
  };
}
