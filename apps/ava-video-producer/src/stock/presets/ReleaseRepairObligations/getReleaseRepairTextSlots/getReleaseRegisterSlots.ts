import {
  getStockLabelSlot,
  getStockRawSlot,
  STOCK_TEXT_CANVAS,
} from "../../../primitives/stockTextSlots";
import {
  BOX_HALF_STROKE,
  CONNECTOR_LANE_STEP_Y,
  CONNECTOR_TOP_LANE_Y,
  createReleaseNeighbor,
  getReleaseFollowUpRows,
  getReleaseSlotDiagnostic,
  getReleaseStrokeHalf,
  REGISTER_PORT_RADIUS,
  REGISTER_PORT_Y,
  RELEASE_REPAIR_ITEM,
  type ReleaseRepairDiagnostic,
} from "../ReleaseRepairTextGeometry";
import type { ResolvedVideoTheme } from "../../../../videoTheme/videoTheme.types";
import type {
  SingleLineTextSlot,
  TextSlot,
  WrappedTextSlot,
} from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "../ReleaseRepairObligations.schema";

type RegisterSlotsOptions = {
  input: Input;
  theme: ResolvedVideoTheme;
};

type FollowUpRow = ReturnType<typeof getReleaseFollowUpRows>[number];

function _getRegisterTopBounds(
  followUpIndex: number,
  followUpCount: number,
  theme: ResolvedVideoTheme,
) {
  const outlineHalf = getReleaseStrokeHalf(theme, "outline");
  const ownLaneY =
    CONNECTOR_TOP_LANE_Y +
    (followUpCount - 1 - followUpIndex) * CONNECTOR_LANE_STEP_Y;
  const passingLaneY =
    followUpIndex < followUpCount - 1
      ? CONNECTOR_TOP_LANE_Y +
        (followUpCount - 2 - followUpIndex) * CONNECTOR_LANE_STEP_Y +
        outlineHalf
      : 0;
  return {
    ordinalTopY: Math.max(
      REGISTER_PORT_Y + REGISTER_PORT_RADIUS + BOX_HALF_STROKE,
      ownLaneY + outlineHalf,
    ),
    labelTopY: Math.max(REGISTER_PORT_Y + BOX_HALF_STROKE, passingLaneY),
  };
}

function _buildRegisterOrdinalSlot(
  row: FollowUpRow,
  entryX: number,
  topY: number,
  shapeDiagnostic: ReleaseRepairDiagnostic | undefined,
  theme: ResolvedVideoTheme,
): SingleLineTextSlot {
  const issueIndex = row.ordinal - 1;
  return {
    ...getStockRawSlot(theme, {
      item: RELEASE_REPAIR_ITEM,
      slotId: `register.${issueIndex}.ordinal`,
      fieldPath: ["issues", issueIndex, "id"],
      text: String(row.ordinal),
      x: entryX - 12,
      y: 452,
      width: 12,
      anchor: "start",
    }),
    availableBounds: {
      x: 0,
      y: topY,
      width: STOCK_TEXT_CANVAS.width,
      height: Math.max(0.01, STOCK_TEXT_CANVAS.height - topY),
    },
    ...shapeDiagnostic,
  };
}

function _buildRegisterLabelSlot(
  row: FollowUpRow,
  entryX: number,
  topY: number,
  shapeDiagnostic: ReleaseRepairDiagnostic | undefined,
  theme: ResolvedVideoTheme,
): WrappedTextSlot {
  const issueIndex = row.ordinal - 1;
  return {
    ...getStockLabelSlot(
      theme,
      RELEASE_REPAIR_ITEM,
      ["issues", issueIndex, "label"],
      row.issue.label,
      entryX,
      452,
      200,
      12,
      3,
    ),
    slotId: `register.${issueIndex}.label`,
    availableBounds: {
      x: 0,
      y: topY,
      width: STOCK_TEXT_CANVAS.width,
      height: Math.max(0.01, STOCK_TEXT_CANVAS.height - topY),
    },
    ...shapeDiagnostic,
  };
}

function _buildRegisterHeaderPair(
  row: FollowUpRow,
  entryX: number,
  tops: Readonly<{ ordinalTopY: number; labelTopY: number }>,
  shapeDiagnostic: ReleaseRepairDiagnostic | undefined,
  theme: ResolvedVideoTheme,
): [SingleLineTextSlot, WrappedTextSlot] {
  return [
    _buildRegisterOrdinalSlot(
      row,
      entryX,
      tops.ordinalTopY,
      shapeDiagnostic,
      theme,
    ),
    _buildRegisterLabelSlot(
      row,
      entryX,
      tops.labelTopY,
      shapeDiagnostic,
      theme,
    ),
  ];
}

function _buildRegisterMetadataPair(
  row: FollowUpRow,
  entryX: number,
  revealDiagnostic: ReleaseRepairDiagnostic | undefined,
  theme: ResolvedVideoTheme,
): WrappedTextSlot[] {
  const issueIndex = row.ordinal - 1;
  const specs = [
    ["owner", row.issue.owner, 500],
    ["dueLabel", row.issue.dueLabel, 548],
  ] as const;
  return specs.map(([key, text, y]) => {
    return {
      ...getStockLabelSlot(
        theme,
        RELEASE_REPAIR_ITEM,
        ["issues", issueIndex, key],
        text,
        entryX,
        y,
        200,
        12,
        3,
      ),
      slotId: `register.${issueIndex}.${key}`,
      ...revealDiagnostic,
    };
  });
}

function _buildRegisterEntrySlots(
  row: FollowUpRow,
  followUpIndex: number,
  followUpCount: number,
  theme: ResolvedVideoTheme,
): TextSlot[] {
  const issueIndex = row.ordinal - 1;
  const entryX = 60 + followUpIndex * 220;
  const tops = _getRegisterTopBounds(followUpIndex, followUpCount, theme);
  const shapeDiagnostic = getReleaseSlotDiagnostic({
    theme,
    neighbor: createReleaseNeighbor(
      `register.${issueIndex}.divider`,
      "sketch.shape",
    ),
    includeShape: true,
    includeReveal: true,
    includeConnectorTempo: true,
  });
  const revealDiagnostic = getReleaseSlotDiagnostic({
    theme,
    neighbor: createReleaseNeighbor(
      `register.${issueIndex}.entry`,
      "motion.reveal",
    ),
    includeReveal: true,
  });
  return [
    ..._buildRegisterHeaderPair(row, entryX, tops, shapeDiagnostic, theme),
    ..._buildRegisterMetadataPair(row, entryX, revealDiagnostic, theme),
  ];
}

/**
 * Declares every open follow-up register ordinal, label, owner, and due-label
 * slot with port, divider, and connector clearance for
 * `getReleaseRepairTextSlots`.
 */
export function getReleaseRegisterSlots({
  input,
  theme,
}: Readonly<RegisterSlotsOptions>): TextSlot[] {
  const followUps = getReleaseFollowUpRows(input);
  return followUps.flatMap((row, index) => {
    return _buildRegisterEntrySlots(row, index, followUps.length, theme);
  });
}
