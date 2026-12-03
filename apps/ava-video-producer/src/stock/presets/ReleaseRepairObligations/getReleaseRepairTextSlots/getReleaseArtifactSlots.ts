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
  TAB_CORNER,
  TAB_OFFSET_X,
  TAB_WIDTH,
} from "../ReleaseRepairTextGeometry";
import { getReleaseArtifactMarkClearance } from "./getReleaseArtifactMarkClearance";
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

type ArtifactBoundedLabelOptions = Readonly<{
  base: WrappedTextSlot;
  visibleRows: readonly VisibleIssueRow[];
  ordinalSlots: readonly SingleLineTextSlot[];
  ownIssueIndex: number | undefined;
  requireShape: boolean;
  shapeNeighborId: string;
  input: Readonly<Input>;
  theme: ResolvedVideoTheme;
  isHeld: boolean;
}>;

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
  const edgeInset = strokeHalf + inset;
  const left = Math.max(ARTIFACT_START_X + edgeInset, minLeftX);
  const right = Math.min(
    ARTIFACT_START_X + ARTIFACT_WIDTH - edgeInset,
    maxRightX,
  );
  return {
    x: left,
    y: ARTIFACT_Y + strokeHalf,
    width: Math.max(0.01, right - left),
    height: Math.max(0.01, ARTIFACT_HEIGHT - strokeHalf * 2),
  };
}

function _applyArtifactLabelBounds(
  options: ArtifactBoundedLabelOptions,
): WrappedTextSlot {
  const clearance = getReleaseArtifactMarkClearance({
    slot: options.base,
    visibleRows: options.visibleRows,
    ordinalSlots: options.ordinalSlots,
    ownIssueIndex: options.ownIssueIndex,
    input: options.input,
    theme: options.theme,
  });
  const hasShape = options.requireShape || clearance.overlapsShapeMark;
  return {
    ...options.base,
    ...getReleaseSlotDiagnostic({
      theme: options.theme,
      neighbor: createReleaseNeighbor(
        hasShape ? options.shapeNeighborId : "artifact.frame",
        hasShape ? "sketch.shape" : "sketch.box",
      ),
      includeBox: true,
      includeShape: hasShape,
      includeReveal: true,
      includeTravel: !options.isHeld,
    }),
    availableBounds: _getArtifactSurfaceBounds({
      slot: options.base,
      input: options.input,
      theme: options.theme,
      minLeftX: clearance.minLeftX,
      maxRightX: clearance.maxRightX,
    }),
  };
}

function _buildArtifactHeaderSlots(
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
  isHeld: boolean,
  visibleRows: readonly VisibleIssueRow[],
  ordinalSlots: readonly SingleLineTextSlot[],
): WrappedTextSlot[] {
  const specs = [
    [["artifact", "label"], input.artifact.label, 116],
    [["labels", "limitations"], input.labels.limitations, 164],
  ] as const;
  return specs.map(([fieldPath, text, y]) => {
    const base = getStockLabelSlot(
      theme,
      RELEASE_REPAIR_ITEM,
      fieldPath,
      text,
      ARTIFACT_START_X + 20,
      y,
      260,
      12,
      3,
    );
    return _applyArtifactLabelBounds({
      base,
      visibleRows,
      ordinalSlots,
      ownIssueIndex: undefined,
      requireShape: false,
      shapeNeighborId: "artifact.marks",
      input,
      theme,
      isHeld,
    });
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
    const edgeInset = BOX_HALF_STROKE + inset;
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

function _buildIssueLabelSlot(
  row: VisibleIssueRow,
  visibleRows: readonly VisibleIssueRow[],
  ordinalSlots: readonly SingleLineTextSlot[],
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
  isHeld: boolean,
): WrappedTextSlot {
  const issueIndex = row.ordinal - 1;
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
  };
  return _applyArtifactLabelBounds({
    base,
    visibleRows,
    ordinalSlots,
    ownIssueIndex: issueIndex,
    requireShape:
      row.issue.state === "resolved" || input.issueMarks === "margin-notches",
    shapeNeighborId: `artifact.issues.${issueIndex}.mark`,
    input,
    theme,
    isHeld,
  });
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
  const ordinalSlots = visibleRows.map((row) => {
    return _buildIssueOrdinalSlot(row, input, theme, isHeld);
  });
  return [
    ..._buildArtifactHeaderSlots(
      input,
      theme,
      isHeld,
      visibleRows,
      ordinalSlots,
    ),
    ...visibleRows.flatMap((row, index) => {
      return [
        ordinalSlots[index],
        _buildIssueLabelSlot(
          row,
          visibleRows,
          ordinalSlots,
          input,
          theme,
          isHeld,
        ),
      ];
    }),
  ];
}
