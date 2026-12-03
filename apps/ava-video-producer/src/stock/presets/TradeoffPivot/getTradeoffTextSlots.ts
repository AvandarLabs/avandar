import { makeVideoShapeScalesFromSemanticTokens } from "../../../videoTheme/makeVideoShapeScalesFromSemanticTokens/makeVideoShapeScalesFromSemanticTokens";
import {
  getStockLabelSlot,
  withStockTextClearance,
} from "../../primitives/stockTextSlots";
import { getChartMotionProgressBounds } from "../legacy/getChartCounterRange";
import { TradeoffGeometry } from "./TradeoffGeometry";
import type {
  TextSlot,
  WrappedTextSlot,
} from "../../contracts/stockTextLayout/stockTextLayout.types";
import type { StockTextSlotContext } from "../../contracts/stockTextLayout/StockTextLayoutContract.types";
import type { Input } from "./TradeoffPivot.schema";

function _withUncertifiedTravel(
  slot: TextSlot,
  context: StockTextSlotContext<Input>,
): TextSlot {
  const profile = context.theme.semantic.motion.easingProfile;
  return {
    ...slot,
    unsupportedGeometry: "scale-arrive",
    unsupportedGeometryField:
      profile === "authored"
        ? "motion.travel.easing"
        : `motion.easingProfiles.${profile}`,
    unsupportedNeighbors: (["gains", "concessions"] as const).map((field) => {
      return {
        item: "tradeoff-pivot",
        slotId: `${field}.panel`,
        fieldPath: [field],
        tokenPath: "sketch.box",
      };
    }),
  };
}

function _getCopySlots({
  input,
  theme,
}: StockTextSlotContext<Input>): WrappedTextSlot[] {
  const label = getStockLabelSlot.bind(null, theme, "tradeoff-pivot");
  const scales = makeVideoShapeScalesFromSemanticTokens(theme.semantic);
  const stroke = scales.stroke(theme.components.Edge.strokeWidth) / 2;
  return [
    {
      ...label(["approach"], input.approach, 480, 60, 840, 24, 2),
      anchor: "middle",
      availableBounds: {
        x: 0,
        y: 0,
        width: 960,
        height: 152 - scales.stroke(3) / 2,
      },
      unsupportedGeometry: theme.components.Edge.sketch.roughness
        ? "rough-edge"
        : undefined,
    },
    {
      ...label(
        ["priorityStatement"],
        input.priorityStatement,
        480,
        548,
        840,
        18,
        2,
      ),
      anchor: "middle",
      availableBounds: {
        x: 0,
        y: 520 + stroke,
        width: 960,
        height: 80 - stroke,
      },
      unsupportedGeometry: theme.components.Edge.sketch.roughness
        ? "rough-edge"
        : undefined,
    },
  ];
}
function _getLeafSlots(
  context: StockTextSlotContext<Input>,
  side: "gain" | "concession",
): WrappedTextSlot[] {
  const { input, theme } = context;
  const panel = TradeoffGeometry.panel(side);
  const scales = makeVideoShapeScalesFromSemanticTokens(theme.semantic);
  const radius = Math.min(scales.corner(16), panel.width / 2, panel.height / 2);
  const field = side === "gain" ? "gains" : "concessions";
  const slots = [
    {
      ...getStockLabelSlot(
        theme,
        "tradeoff-pivot",
        ["sideLabels", side],
        input.sideLabels[side],
        panel.x + 204,
        206,
        344,
        18,
        2,
      ),
      anchor: "middle" as const,
    },
    ...input[field].map((_, index) => {
      return _getPointSlot(context, field, panel.x, index);
    }),
  ];
  return slots.map((slot) => {
    return _withLeafRegion(
      slot,
      panel,
      radius,
      theme.semantic.sketch.box.roughness,
    );
  });
}
function _withLeafRegion(
  slot: WrappedTextSlot,
  panel: ReturnType<typeof TradeoffGeometry.panel>,
  radius: number,
  roughness: number,
): WrappedTextSlot {
  const x =
    panel.x +
    Math.max(radius + 0.5, slot.slotId.startsWith("sideLabels.") ? 0 : 28);
  return {
    ...slot,
    availableBounds: {
      x,
      y: panel.y + 0.5,
      width: panel.x + panel.width - radius - 0.5 - x,
      height: panel.height - 1,
    },
    unsupportedGeometry: roughness ? "rough-box" : undefined,
  };
}

function _getPointSlot(
  { input, theme }: StockTextSlotContext<Input>,
  field: "gains" | "concessions",
  x: number,
  index: number,
): WrappedTextSlot {
  const geometry = TradeoffGeometry.point(x, index);
  return getStockLabelSlot(
    theme,
    "tradeoff-pivot",
    [field, index, "label"],
    input[field][index].label,
    geometry.x,
    geometry.y,
    geometry.width,
    geometry.fontSize,
    geometry.maxLines,
  );
}

/**
 * Shares intrinsic fixed-size labels between tradeoffPivotContract and
 * TradeoffPivot, before their co-moving leaf transforms.
 */
export function getTradeoffTextSlots(
  context: StockTextSlotContext<Input>,
): readonly TextSlot[] {
  const slots = [
    ..._getCopySlots(context),
    ..._getLeafSlots(context, "gain"),
    ..._getLeafSlots(context, "concession"),
  ];
  const travel = getChartMotionProgressBounds(context.theme, "travel");
  const cleared = withStockTextClearance(
    slots,
    (["gain", "concession"] as const).flatMap((side) => {
      const field = side === "gain" ? "gains" : "concessions";
      const ids = [
        `sideLabels.${side}`,
        ...context.input[field].map((_, index) => {
          return `${field}.${index}.label`;
        }),
      ];
      return ids.map((slotId, index) => {
        return {
          slotId,
          above: ids.slice(0, index),
          below: ids.slice(index + 1),
        };
      });
    }),
  );
  return travel.minimum < 0 || travel.maximum > 1
    ? cleared.map((slot) => {
        return _withUncertifiedTravel(slot, context);
      })
    : cleared;
}
