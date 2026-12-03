import {
  getStockLabelSlot,
  getStockRawSlot,
  STOCK_TEXT_CANVAS,
} from "../../../primitives/stockTextSlots";
import {
  COORDINATION_ITEM,
  COORDINATION_UNIT_HALF_STROKE,
  getCoordinationOpenPlaces,
} from "../CommunityCoordinationTableTextGeometry";
import {
  getCoordinationCircleInnerBounds,
  type CoordinationSlotContext,
} from "./getCoordinationPlaceSlots";
import type { ResolvedVideoTheme } from "../../../../videoTheme/videoTheme.types";
import type {
  SingleLineTextSlot,
  TextSlot,
  WrappedTextSlot,
} from "../../../contracts/stockTextLayout/stockTextLayout.types";

function _createPlanSlot(
  context: Readonly<CoordinationSlotContext>,
  phase: "initial" | "agreed",
): WrappedTextSlot {
  return {
    ...getStockLabelSlot(
      context.theme,
      COORDINATION_ITEM,
      ["planLabels", phase],
      context.input.planLabels[phase],
      50,
      60,
      860,
      16,
      2,
    ),
    availableBounds: STOCK_TEXT_CANVAS,
  };
}

function _createOpenKeySlot(
  theme: ResolvedVideoTheme,
  index: number,
  cx: number,
): SingleLineTextSlot {
  const base = getStockRawSlot(theme, {
    item: COORDINATION_ITEM,
    slotId: `openRequests.${index}.key`,
    fieldPath: ["places", index],
    text: String.fromCharCode(65 + index),
    x: cx,
    y: 86,
    width: 18,
    anchor: "middle",
    nativeAttributes: true,
  });
  const bounds = getCoordinationCircleInnerBounds(
    base,
    cx,
    82,
    9,
    COORDINATION_UNIT_HALF_STROKE,
  );
  return {
    ...base,
    width: bounds.width,
    availableBounds: bounds,
  };
}

function _createOpenLabelSlot(
  context: Readonly<CoordinationSlotContext>,
  index: number,
  cx: number,
): WrappedTextSlot {
  return {
    ...getStockLabelSlot(
      context.theme,
      COORDINATION_ITEM,
      ["planLabels", "unassigned"],
      context.input.planLabels.unassigned,
      cx + 20,
      86,
      405,
      12,
      2,
    ),
    slotId: `openRequests.${index}.label`,
    availableBounds: STOCK_TEXT_CANVAS,
  };
}

function _createCommunitySlot(
  context: Readonly<CoordinationSlotContext>,
): WrappedTextSlot {
  return {
    ...getStockLabelSlot(
      context.theme,
      COORDINATION_ITEM,
      ["communityLabel"],
      context.input.communityLabel,
      340,
      530,
      580,
      14,
      2,
    ),
    availableBounds: STOCK_TEXT_CANVAS,
  };
}

function _createScenarioCaptionSlot(
  context: Readonly<CoordinationSlotContext>,
): WrappedTextSlot {
  return {
    ...getStockLabelSlot(
      context.theme,
      COORDINATION_ITEM,
      ["scenarioCaption"],
      context.input.scenarioCaption,
      40,
      579,
      880,
      12,
      2,
    ),
    availableBounds: STOCK_TEXT_CANVAS,
  };
}

/** Declares plan-status, open-request, community, and caption slots. */
export function getCoordinationPlanAndContextSlots(
  context: Readonly<CoordinationSlotContext>,
): TextSlot[] {
  const { input, theme } = context;
  const openSlots = input.showUnassignedRequests
    ? getCoordinationOpenPlaces(input).flatMap(({ index }, ordinal) => {
        const cx = 25 + ordinal * 460;
        return [
          _createOpenKeySlot(theme, index, cx),
          _createOpenLabelSlot(context, index, cx),
        ];
      })
    : [];
  return [
    _createPlanSlot(context, "initial"),
    _createPlanSlot(context, "agreed"),
    ...openSlots,
    _createCommunitySlot(context),
    _createScenarioCaptionSlot(context),
  ];
}
