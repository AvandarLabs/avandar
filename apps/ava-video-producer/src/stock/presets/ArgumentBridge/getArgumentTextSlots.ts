import { makeVideoShapeScalesFromSemanticTokens } from "../../../videoTheme/makeVideoShapeScalesFromSemanticTokens/makeVideoShapeScalesFromSemanticTokens";
import {
  getStockLabelSlot,
  getStockTextPaint,
  withStockTextClearance,
} from "../../primitives/stockTextSlots";
import { getChartMotionProgressBounds } from "../legacy/getChartCounterRange";
import { CONCLUSION_GEOMETRY } from "./argumentShape";
import { getArgumentGeometry } from "./getArgumentGeometry";
import type {
  TextSlot,
  WrappedTextSlot,
} from "../../contracts/stockTextLayout/stockTextLayout.types";
import type { StockTextSlotContext } from "../../contracts/stockTextLayout/StockTextLayoutContract.types";
import type { Input } from "./ArgumentBridge.schema";

function _getPremiseSlots({
  input,
  theme,
}: StockTextSlotContext<Input>): WrappedTextSlot[] {
  const label = getStockLabelSlot.bind(null, theme, "argument-bridge");
  const scales = makeVideoShapeScalesFromSemanticTokens(theme.semantic);
  return input.premises.map((premise, index) => {
    const { x, slotWidth, center } = getArgumentGeometry(
      index,
      input.premises.length,
    );
    const radius = Math.min(
      scales.corner(theme.semantic.corner.cell),
      (slotWidth - 8) / 2,
    );
    return {
      ...label(
        ["premises", index, "text"],
        premise.text,
        center,
        446,
        slotWidth - 16,
        14,
        4,
      ),
      anchor: "middle",
      availableBounds: {
        x: x + 4 + radius + 0.5,
        y: 410.5,
        width: slotWidth - 8 - 2 * radius - 1,
        height: 141,
      },
      unsupportedGeometry: theme.semantic.sketch.box.roughness
        ? "rough-shape"
        : undefined,
    };
  });
}
function _getConnectorSlot({
  input,
  theme,
}: StockTextSlotContext<Input>): WrappedTextSlot {
  const label = getStockLabelSlot.bind(null, theme, "argument-bridge");
  const scales = makeVideoShapeScalesFromSemanticTokens(theme.semantic);
  const travel = getChartMotionProgressBounds(theme, "travel");
  // The conclusion decoration coexists with the already revealed connector.
  // Its native SVG stroke is one pixel, independent of theme stroke tokens.
  const decorationBottom =
    CONCLUSION_GEOMETRY.bottom +
    CONCLUSION_GEOMETRY.rise * (1 - travel.minimum) +
    0.5;
  return {
    ...label(["connectorText"], input.connectorText, 480, 294, 800, 18, 2),
    anchor: "middle",
    availableBounds: {
      x: 0,
      y: decorationBottom,
      width: 960,
      height: 350 - scales.stroke(5) / 2 - decorationBottom,
    },
    unsupportedGeometry: theme.semantic.sketch.shape.roughness
      ? "rough-shape"
      : undefined,
  };
}
function _getConclusionSlot({
  input,
  theme,
}: StockTextSlotContext<Input>): WrappedTextSlot {
  const label = getStockLabelSlot.bind(null, theme, "argument-bridge");
  return {
    ...label(["conclusion"], input.conclusion, 480, 162, 800, 24, 4),
    anchor: "middle",
    availableBounds: {
      x: 0,
      y: 0,
      width: 960,
      height: CONCLUSION_GEOMETRY.top - 0.5,
    },
    unsupportedGeometry: theme.semantic.sketch.shape.roughness
      ? "rough-shape"
      : undefined,
  };
}
function _withHeadingClearance(
  slots: readonly TextSlot[],
  { theme }: StockTextSlotContext<Input>,
): readonly TextSlot[] {
  const cleared = withStockTextClearance(slots, [
    { slotId: "premiseHeading", below: ["conclusion"] },
    { slotId: "conclusion", above: ["premiseHeading"] },
  ]);
  const travel = getChartMotionProgressBounds(theme, "travel");
  const riseMinimum = CONCLUSION_GEOMETRY.rise * (1 - travel.maximum);
  return cleared.map((slot) => {
    if (!slot.availableBounds || !getStockTextPaint(slot)) {
      return slot;
    }
    const region = slot.availableBounds;
    if (slot.slotId === "premiseHeading") {
      return {
        ...slot,
        availableBounds: { ...region, height: region.height + riseMinimum },
      };
    }
    return slot.slotId === "conclusion"
      ? {
          ...slot,
          availableBounds: {
            ...region,
            y: region.y - riseMinimum,
            height: region.height + riseMinimum,
          },
        }
      : slot;
  });
}

/** Intrinsic fixed-size rhetorical labels for preflight and ArgumentBridge. */
export function getArgumentTextSlots(
  context: StockTextSlotContext<Input>,
): readonly TextSlot[] {
  const { input, theme } = context;
  const label = getStockLabelSlot.bind(null, theme, "argument-bridge");
  const slots: TextSlot[] = [
    {
      ...label(["premiseHeading"], input.premiseHeading, 480, 54, 840, 18, 3),
      anchor: "middle",
    },
    ..._getPremiseSlots(context),
    _getConnectorSlot(context),
    _getConclusionSlot(context),
  ];
  return _withHeadingClearance(slots, context);
}
