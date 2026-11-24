import { getTextBoundsFromRun } from "../../../../textMetrics/getTextBoundsFromRun";
import { getStockTextLayoutFromSlot } from "../../../contracts/stockTextLayout/getStockTextLayoutFromSlot";
import { getRoundedRectInsetFromTextSlot } from "../../../primitives/getRoundedRectInsetFromTextSlot";
import {
  getStockLabelSlot,
  getStockRawSlot,
  getStockTextPaint,
} from "../../../primitives/stockTextSlots";
import { getVisibleReleaseIssueRowsFromInput } from "../getVisibleReleaseIssueRowsFromInput";
import {
  ARTIFACT_GUIDE_CORNER,
  ARTIFACT_HEIGHT,
  ARTIFACT_START_X,
  ARTIFACT_WIDTH,
  ARTIFACT_Y,
  BOX_HALF_STROKE,
  createReleaseNeighbor,
  getReleaseSlotDiagnostic,
  getReleaseStrokeHalf,
  isReleaseInputHeld,
  MARK_HALF_HEIGHT,
  NOTCH_TIP_X,
  RELEASE_REPAIR_ITEM,
  RESOLVED_CHECK_BOTTOM_OFFSET_Y,
  RESOLVED_CHECK_OFFSET_X,
  RESOLVED_CHECK_TOP_OFFSET_Y,
  TAB_CORNER,
  TAB_OFFSET_X,
  TAB_WIDTH,
} from "../ReleaseRepairTextGeometry";
import type { ResolvedVideoTheme } from "../../../../videoTheme/videoTheme.types";
import type {
  SingleLineTextSlot,
  StockTextRectangle,
  TextSlot,
  WrappedTextSlot,
} from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "../ReleaseRepairObligations.schema";

type ArtifactSlotsOptions = {
  input: Input;
  theme: ResolvedVideoTheme;
};

type VisibleIssueRow = ReturnType<
  typeof getVisibleReleaseIssueRowsFromInput
>[number];

function _getArtifactSurfaceBounds({
  slot,
  input,
  theme,
  minLeftX,
  maxRightX,
}: Readonly<{
  slot: WrappedTextSlot;
  input: Readonly<Input>;
  theme: ResolvedVideoTheme;
  minLeftX: number;
  maxRightX: number;
}>): StockTextRectangle {
  const strokeHalf = getReleaseStrokeHalf(theme, "default");
  const baseRadius =
    input.artifact.kind === "guide"
      ? ARTIFACT_GUIDE_CORNER
      : theme.semantic.corner.panel;
  const inset = getRoundedRectInsetFromTextSlot({
    slot,
    width: ARTIFACT_WIDTH,
    height: ARTIFACT_HEIGHT,
    radius: baseRadius * theme.semantic.corner.scale,
    stroke: strokeHalf,
    top: ARTIFACT_Y,
  });
  const left = Math.max(
    ARTIFACT_START_X + strokeHalf,
    ARTIFACT_START_X + inset,
    minLeftX,
  );
  const right = Math.min(
    ARTIFACT_START_X + ARTIFACT_WIDTH - strokeHalf,
    ARTIFACT_START_X + ARTIFACT_WIDTH - inset,
    maxRightX,
  );
  return {
    x: left,
    y: ARTIFACT_Y + strokeHalf,
    width: Math.max(0.01, right - left),
    height: Math.max(0.01, ARTIFACT_HEIGHT - strokeHalf * 2),
  };
}

function _buildArtifactHeaderSlots(
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
  isHeld: boolean,
): WrappedTextSlot[] {
  const diagnostic = getReleaseSlotDiagnostic({
    theme,
    neighbor: createReleaseNeighbor("artifact.frame", "sketch.box"),
    includeBox: true,
    includeReveal: true,
    includeTravel: !isHeld,
  });
  const specs = [
    [["artifact", "label"], input.artifact.label, 116],
    [["labels", "limitations"], input.labels.limitations, 164],
  ] as const;
  return specs.map(([fieldPath, text, y]) => {
    const base: WrappedTextSlot = {
      ...getStockLabelSlot(
        theme,
        RELEASE_REPAIR_ITEM,
        fieldPath,
        text,
        ARTIFACT_START_X + 20,
        y,
        260,
        12,
        3,
      ),
      ...diagnostic,
    };
    return {
      ...base,
      availableBounds: _getArtifactSurfaceBounds({
        slot: base,
        input,
        theme,
        minLeftX: 0,
        maxRightX: ARTIFACT_START_X + ARTIFACT_WIDTH,
      }),
    };
  });
}

function _getOrdinalBounds(
  slot: SingleLineTextSlot,
  rowY: number,
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
): StockTextRectangle {
  if (input.issueMarks === "tabs") {
    const inset = getRoundedRectInsetFromTextSlot({
      slot,
      width: TAB_WIDTH,
      height: MARK_HALF_HEIGHT * 2,
      radius: TAB_CORNER * theme.semantic.corner.scale,
      stroke: BOX_HALF_STROKE,
      top: rowY - MARK_HALF_HEIGHT,
    });
    const edgeInset = Math.max(BOX_HALF_STROKE, inset);
    return {
      x: ARTIFACT_START_X + TAB_OFFSET_X + edgeInset,
      y: rowY - MARK_HALF_HEIGHT + BOX_HALF_STROKE,
      width: Math.max(0.01, TAB_WIDTH - edgeInset * 2),
      height: MARK_HALF_HEIGHT * 2 - BOX_HALF_STROKE * 2,
    };
  }
  const strokeHalf = getReleaseStrokeHalf(theme, "default");
  const paint = getStockTextPaint(slot);
  const topY = paint ? paint.yMin : rowY - MARK_HALF_HEIGHT;
  const bottomY = paint ? paint.yMax : rowY + MARK_HALF_HEIGHT;
  const xLimitTop =
    ARTIFACT_START_X + NOTCH_TIP_X - (strokeHalf - (topY - rowY) * 0.8) / 0.6;
  const xLimitBottom =
    ARTIFACT_START_X +
    NOTCH_TIP_X -
    (strokeHalf + (bottomY - rowY) * 0.8) / 0.6;
  const left = ARTIFACT_START_X + strokeHalf;
  const right = Math.min(xLimitTop, xLimitBottom);
  return {
    x: left,
    y: rowY - MARK_HALF_HEIGHT,
    width: Math.max(0.01, right - left),
    height: MARK_HALF_HEIGHT * 2,
  };
}

function _overlapsResolvedCheckmark(
  slot: WrappedTextSlot,
  rowY: number,
  strokeHalf: number,
): boolean {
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
    return false;
  }
  const firstBaseline = measured.value.layout.lines[0].baseline;
  const textStroke = (slot.role.strokeWidth ?? 0) / 2;
  const checkTop = rowY + RESOLVED_CHECK_TOP_OFFSET_Y - strokeHalf;
  const checkBottom = rowY + RESOLVED_CHECK_BOTTOM_OFFSET_Y + strokeHalf;
  return measured.value.layout.lines.some((line) => {
    if (line.run.graphemes.length === 0) {
      return false;
    }
    const bounds = getTextBoundsFromRun({
      run: line.run,
      anchor: "start",
      baseline: slot.y + line.baseline - firstBaseline,
    });
    return (
      bounds.yMax + textStroke > checkTop &&
      bounds.yMin - textStroke < checkBottom
    );
  });
}

function _buildIssueOrdinalSlot(
  row: VisibleIssueRow,
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
  isHeld: boolean,
): SingleLineTextSlot {
  const issueIndex = row.ordinal - 1;
  const isNotch = input.issueMarks === "margin-notches";
  const base: SingleLineTextSlot = {
    ...getStockRawSlot(theme, {
      item: RELEASE_REPAIR_ITEM,
      slotId: `artifact.issues.${issueIndex}.ordinal`,
      fieldPath: ["issues", issueIndex, "id"],
      text: String(row.ordinal),
      x: ARTIFACT_START_X + 5,
      y: row.y + 4,
      width: isNotch ? NOTCH_TIP_X : TAB_WIDTH,
      anchor: "middle",
    }),
    ...getReleaseSlotDiagnostic({
      theme,
      neighbor: createReleaseNeighbor(
        `artifact.issues.${issueIndex}.${isNotch ? "notch" : "tab"}`,
        isNotch ? "sketch.shape" : "sketch.box",
      ),
      includeBox: true,
      includeShape: isNotch,
      includeReveal: true,
      includeTravel: !isHeld,
    }),
  };
  return {
    ...base,
    availableBounds: _getOrdinalBounds(base, row.y, input, theme),
  };
}

function _getIssueLabelHorizontalLimits(
  slot: WrappedTextSlot,
  row: VisibleIssueRow,
  input: Readonly<Input>,
  strokeHalf: number,
) {
  const isNotch = input.issueMarks === "margin-notches";
  const isResolved = row.issue.state === "resolved";
  return {
    minLeftX: isNotch
      ? ARTIFACT_START_X + NOTCH_TIP_X + strokeHalf * (5 / 3)
      : ARTIFACT_START_X + TAB_OFFSET_X + TAB_WIDTH + BOX_HALF_STROKE,
    maxRightX:
      isResolved && _overlapsResolvedCheckmark(slot, row.y, strokeHalf)
        ? ARTIFACT_START_X + RESOLVED_CHECK_OFFSET_X - strokeHalf
        : ARTIFACT_START_X + ARTIFACT_WIDTH,
  };
}

function _buildIssueLabelSlot(
  row: VisibleIssueRow,
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
  isHeld: boolean,
): WrappedTextSlot {
  const issueIndex = row.ordinal - 1;
  const hasShape =
    row.issue.state === "resolved" || input.issueMarks === "margin-notches";
  const base: WrappedTextSlot = {
    ...getStockLabelSlot(
      theme,
      RELEASE_REPAIR_ITEM,
      ["issues", issueIndex, "label"],
      row.issue.label,
      ARTIFACT_START_X + 32,
      row.y,
      248,
      12,
      3,
    ),
    slotId: `artifact.issues.${issueIndex}.label`,
    ...getReleaseSlotDiagnostic({
      theme,
      neighbor: createReleaseNeighbor(
        hasShape ? `artifact.issues.${issueIndex}.mark` : "artifact.frame",
        hasShape ? "sketch.shape" : "sketch.box",
      ),
      includeBox: true,
      includeShape: hasShape,
      includeReveal: true,
      includeTravel: !isHeld,
    }),
  };
  const strokeHalf = getReleaseStrokeHalf(theme, "default");
  return {
    ...base,
    availableBounds: _getArtifactSurfaceBounds({
      slot: base,
      input,
      theme,
      ..._getIssueLabelHorizontalLimits(base, row, input, strokeHalf),
    }),
  };
}

/**
 * Declares `artifact.label`, `labels.limitations`, and every visible attached
 * issue ordinal and label for `getReleaseRepairTextSlots`.
 */
export function getReleaseArtifactSlots({
  input,
  theme,
}: Readonly<ArtifactSlotsOptions>): TextSlot[] {
  const isHeld = isReleaseInputHeld(input);
  const visibleRows = getVisibleReleaseIssueRowsFromInput(input);
  return [
    ..._buildArtifactHeaderSlots(input, theme, isHeld),
    ...visibleRows.flatMap((row) => {
      return [
        _buildIssueOrdinalSlot(row, input, theme, isHeld),
        _buildIssueLabelSlot(row, input, theme, isHeld),
      ];
    }),
  ];
}
