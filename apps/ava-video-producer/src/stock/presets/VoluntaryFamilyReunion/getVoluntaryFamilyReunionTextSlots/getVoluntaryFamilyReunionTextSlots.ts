import { getBoundsClearedOfObstacles } from "../../../primitives/getBoundsClearedOfObstacles";
import { getIntersectedStockBounds } from "../../../primitives/getIntersectedStockBounds";
import { getStockSlotLineBounds } from "../../../primitives/getStockSlotLineBounds";
import {
  STOCK_TEXT_CANVAS,
  getStockLabelSlot,
  withStockTextClearance,
} from "../../../primitives/stockTextSlots";
import {
  VOLUNTARY_REUNION_ITEM,
  createReunionNeighbor,
  getReunionSlotDiagnostic,
  getReunionThemeMetrics,
  getReunionTimelineFromTheme,
} from "../VoluntaryFamilyReunionTextGeometry";
import {
  getReunionInvitationSlots,
  getReunionMemberSlots,
} from "./getReunionCardAndMemberSlots";
import { getReunionClearanceRelations } from "./getReunionClearanceRelations";
import { getReunionOuterObstacles } from "./getReunionObstacles";
import type { ResolvedVideoTheme } from "../../../../videoTheme/videoTheme.types";
import type {
  TextSlot,
  WrappedTextSlot,
} from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { StockObstacleBox } from "../../../primitives/getBoundsClearedOfObstacles";
import type { Input } from "../VoluntaryFamilyReunion.schema";

const CANVAS_EDGES = {
  left: STOCK_TEXT_CANVAS.x,
  top: STOCK_TEXT_CANVAS.y,
  right: STOCK_TEXT_CANVAS.width,
  bottom: STOCK_TEXT_CANVAS.height,
} as const;

function _buildClearedOuterSlot(
  baseSlot: WrappedTextSlot,
  obstacles: readonly StockObstacleBox[],
): WrappedTextSlot {
  return {
    ...baseSlot,
    availableBounds: getBoundsClearedOfObstacles({
      bands: getStockSlotLineBounds(baseSlot),
      initial: CANVAS_EDGES,
      obstacles,
    }),
  };
}

function _buildGroupCaptionSlots(
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
  outerObstacles: readonly StockObstacleBox[],
): WrappedTextSlot[] {
  return input.groups.map((group, groupIndex) => {
    const slot = _buildClearedOuterSlot(
      getStockLabelSlot(
        theme,
        VOLUNTARY_REUNION_ITEM,
        ["groups", groupIndex, "label"],
        group.label,
        groupIndex === 0 ? 60 : 580,
        132,
        320,
        14,
        3,
      ),
      outerObstacles,
    );
    return {
      ...slot,
      ...getReunionSlotDiagnostic({
        theme,
        boxNeighbor: createReunionNeighbor(
          `invitations.${groupIndex}.card`,
          "sketch.box",
        ),
      }),
    };
  });
}

function _clampClearedSlot(slot: TextSlot): TextSlot {
  return slot.availableBounds
    ? {
        ...slot,
        availableBounds: getIntersectedStockBounds(
          slot.availableBounds,
          slot.availableBounds,
        ),
      }
    : slot;
}

/**
 * Declares meeting label, group captions, invitation card copy, optional
 * moving member labels, and scenario caption for `voluntary-family-reunion`.
 */
export function getVoluntaryFamilyReunionTextSlots({
  input,
  theme,
}: Readonly<{
  input: Input;
  theme: ResolvedVideoTheme;
}>): TextSlot[] {
  const timeline = getReunionTimelineFromTheme(input, theme);
  const metrics = getReunionThemeMetrics(theme);
  const numMembers = input.groups.reduce((sum, group) => {
    return sum + group.members.length;
  }, 0);
  const outerObstacles = getReunionOuterObstacles(numMembers, metrics);
  const meetingSlot = _buildClearedOuterSlot(
    {
      ...getStockLabelSlot(
        theme,
        VOLUNTARY_REUNION_ITEM,
        ["meetingLabel"],
        input.meetingLabel,
        480,
        62,
        820,
        16,
        2,
      ),
      anchor: "middle",
    },
    outerObstacles,
  );
  const scenarioSlot = _buildClearedOuterSlot(
    getStockLabelSlot(
      theme,
      VOLUNTARY_REUNION_ITEM,
      ["scenarioCaption"],
      input.scenarioCaption,
      50,
      570,
      860,
      12,
      2,
    ),
    outerObstacles,
  );
  const allSlots = [
    meetingSlot,
    ..._buildGroupCaptionSlots(input, theme, outerObstacles),
    ...getReunionInvitationSlots(input, theme, timeline, metrics),
    ...getReunionMemberSlots(input, theme, timeline, outerObstacles),
    scenarioSlot,
  ];
  return withStockTextClearance(
    allSlots,
    getReunionClearanceRelations(input),
  ).map(_clampClearedSlot);
}
