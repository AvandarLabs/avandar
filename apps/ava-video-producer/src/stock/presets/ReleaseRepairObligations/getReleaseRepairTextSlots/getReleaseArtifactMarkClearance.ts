import { getTextBoundsFromRun } from "../../../../textMetrics/getTextBoundsFromRun";
import { getStockTextLayoutFromSlot } from "../../../contracts/stockTextLayout/getStockTextLayoutFromSlot";
import { getStockTextPaint } from "../../../primitives/stockTextSlots";
import {
  ARTIFACT_START_X,
  ARTIFACT_WIDTH,
  BOX_HALF_STROKE,
  getReleaseStrokeHalf,
  MARK_HALF_HEIGHT,
  NOTCH_TIP_X,
  RESOLVED_CHECK_BOTTOM_OFFSET_Y,
  RESOLVED_CHECK_OFFSET_X,
  RESOLVED_CHECK_TOP_OFFSET_Y,
  TAB_OFFSET_X,
  TAB_WIDTH,
} from "../ReleaseRepairTextGeometry";
import type { ResolvedVideoTheme } from "../../../../videoTheme/videoTheme.types";
import type {
  SingleLineTextSlot,
  WrappedTextSlot,
} from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { getVisibleReleaseIssueRowsFromInput } from "../getVisibleReleaseIssueRowsFromInput";
import type { Input } from "../ReleaseRepairObligations.schema";

type VisibleIssueRow = ReturnType<
  typeof getVisibleReleaseIssueRowsFromInput
>[number];

type LineBox = Readonly<{
  xMin: number;
  xMax: number;
  yMin: number;
  yMax: number;
}>;

type MarkClearanceOptions = Readonly<{
  slot: WrappedTextSlot;
  visibleRows: readonly VisibleIssueRow[];
  ordinalSlots: readonly SingleLineTextSlot[];
  ownIssueIndex: number | undefined;
  input: Readonly<Input>;
  theme: ResolvedVideoTheme;
}>;

/** Horizontal mark limits and shape-overlap flag for an artifact text slot. */
export type ArtifactMarkClearance = Readonly<{
  minLeftX: number;
  maxRightX: number;
  overlapsShapeMark: boolean;
}>;

/** Conservative miter factor for the resolved checkmark bottom vertex. */
const RESOLVED_CHECK_MITER_MULTIPLIER = 1.5;

function _getArtifactLineBounds(slot: WrappedTextSlot): LineBox[] {
  const measured = getStockTextLayoutFromSlot({
    ...slot,
    availableBounds: undefined,
    unsupportedGeometry: undefined,
    unsupportedNeighbors: undefined,
  });
  if (
    !measured.ok ||
    measured.value.profile === "classic" ||
    measured.value.layout.lines.length === 0
  ) {
    return [];
  }
  const firstBaseline = measured.value.layout.lines[0].baseline;
  const textStroke = (slot.role.strokeWidth ?? 0) / 2;
  return measured.value.layout.lines
    .filter((line) => {
      return line.run.graphemes.length > 0;
    })
    .map((line) => {
      const bounds = getTextBoundsFromRun({
        run: line.run,
        anchor: "start",
        baseline: slot.y + line.baseline - firstBaseline,
      });
      return {
        xMin: slot.x + bounds.xMin - textStroke,
        xMax: slot.x + bounds.xMax + textStroke,
        yMin: bounds.yMin - textStroke,
        yMax: bounds.yMax + textStroke,
      };
    });
}

function _overlapsRange(line: LineBox, top: number, bottom: number): boolean {
  return line.yMax > top && line.yMin < bottom;
}

function _getLeftMarkInteraction(
  lines: readonly LineBox[],
  row: VisibleIssueRow,
  ordinalSlot: SingleLineTextSlot,
  ownIssueIndex: number | undefined,
  isNotch: boolean,
  strokeHalf: number,
) {
  const isOwnRow = ownIssueIndex === row.ordinal - 1;
  const markPad = isNotch ? strokeHalf : BOX_HALF_STROKE;
  const markTop = row.y - MARK_HALF_HEIGHT - markPad;
  const markBottom = row.y + MARK_HALF_HEIGHT + markPad;
  const markRight = isNotch
    ? ARTIFACT_START_X + NOTCH_TIP_X + strokeHalf * (5 / 3)
    : ARTIFACT_START_X + TAB_OFFSET_X + TAB_WIDTH + BOX_HALF_STROKE;
  const hitsLeftVertically = lines.some((line) => {
    return _overlapsRange(line, markTop, markBottom);
  });
  const hitsLeft =
    isOwnRow ||
    lines.some((line) => {
      return _overlapsRange(line, markTop, markBottom) && line.xMin < markRight;
    });
  const ordinalPaint = isOwnRow ? null : getStockTextPaint(ordinalSlot);
  const hitsOrdinal =
    ordinalPaint !== null &&
    lines.some((line) => {
      return (
        _overlapsRange(line, ordinalPaint.yMin, ordinalPaint.yMax) &&
        line.xMin < ordinalPaint.xMax
      );
    });
  return {
    minLeftX: Math.max(
      hitsLeft ? markRight : 0,
      hitsOrdinal && ordinalPaint ? ordinalPaint.xMax : 0,
    ),
    overlapsNotch: isNotch && hitsLeftVertically,
  };
}

function _getCheckmarkInteraction(
  lines: readonly LineBox[],
  row: VisibleIssueRow,
  strokeHalf: number,
) {
  if (row.issue.state !== "resolved") {
    return {
      maxRightX: ARTIFACT_START_X + ARTIFACT_WIDTH,
      overlapsCheck: false,
    };
  }
  const checkTop = row.y + RESOLVED_CHECK_TOP_OFFSET_Y - strokeHalf;
  const checkBottom =
    row.y +
    RESOLVED_CHECK_BOTTOM_OFFSET_Y +
    strokeHalf * RESOLVED_CHECK_MITER_MULTIPLIER;
  const checkLeft = ARTIFACT_START_X + RESOLVED_CHECK_OFFSET_X - strokeHalf;
  const overlapsCheck = lines.some((line) => {
    return _overlapsRange(line, checkTop, checkBottom);
  });
  const hitsCheck = lines.some((line) => {
    return _overlapsRange(line, checkTop, checkBottom) && line.xMax > checkLeft;
  });
  return {
    maxRightX: hitsCheck ? checkLeft : ARTIFACT_START_X + ARTIFACT_WIDTH,
    overlapsCheck,
  };
}

/**
 * Computes horizontal clearance limits and rough-shape overlap against every
 * visible issue tab, notch, ordinal, and resolved checkmark for
 * `getReleaseArtifactSlots`.
 */
export function getReleaseArtifactMarkClearance({
  slot,
  visibleRows,
  ordinalSlots,
  ownIssueIndex,
  input,
  theme,
}: MarkClearanceOptions): ArtifactMarkClearance {
  const lines = _getArtifactLineBounds(slot);
  const strokeHalf = getReleaseStrokeHalf(theme, "default");
  const isNotch = input.issueMarks === "margin-notches";
  return visibleRows.reduce<ArtifactMarkClearance>(
    (acc, row, index) => {
      const left = _getLeftMarkInteraction(
        lines,
        row,
        ordinalSlots[index],
        ownIssueIndex,
        isNotch,
        strokeHalf,
      );
      const right = _getCheckmarkInteraction(lines, row, strokeHalf);
      return {
        minLeftX: Math.max(acc.minLeftX, left.minLeftX),
        maxRightX: Math.min(acc.maxRightX, right.maxRightX),
        overlapsShapeMark:
          acc.overlapsShapeMark || left.overlapsNotch || right.overlapsCheck,
      };
    },
    {
      minLeftX: 0,
      maxRightX: ARTIFACT_START_X + ARTIFACT_WIDTH,
      overlapsShapeMark: false,
    },
  );
}
