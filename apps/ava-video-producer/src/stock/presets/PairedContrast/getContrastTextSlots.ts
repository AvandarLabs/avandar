import { createVideoMotionScalesFromTokens } from "../../../videoTheme/makeVideoMotionFromTokens/createVideoMotionScalesFromTokens";
import { makeVideoShapeScalesFromSemanticTokens } from "../../../videoTheme/makeVideoShapeScalesFromSemanticTokens/makeVideoShapeScalesFromSemanticTokens";
import {
  getStockLabelSlot,
  getStockTextPaint,
  withStockTextClearance,
} from "../../primitives/stockTextSlots";
import { getChartMotionProgressBounds } from "../legacy/getChartCounterRange";
import { ContrastGeometry } from "./ContrastGeometry";
import type {
  TextSlot,
  WrappedTextSlot,
} from "../../contracts/stockTextLayout/stockTextLayout.types";
import type { StockTextSlotContext } from "../../contracts/stockTextLayout/StockTextLayoutContract.types";
import type { Input } from "./PairedContrast.schema";

type FocusClearanceContext = StockTextSlotContext<Input> &
  Readonly<{
    focused: number;
    stroke: number;
    line: ReturnType<typeof ContrastGeometry.underline>;
    captionRise: number;
  }>;
/**
 * Shares measured comparison regions between pairedContrastContract and
 * PairedContrast, including sibling ink and panel clearance.
 */
export function getContrastTextSlots(
  context: StockTextSlotContext<Input>,
): readonly TextSlot[] {
  const { input, theme } = context;
  const label = getStockLabelSlot.bind(null, theme, "paired-contrast");
  const slots: TextSlot[] = [
    {
      ...label(["question"], input.question, 480, 56, 840, 24, 3),
      anchor: "middle",
      availableBounds: { x: 0, y: 0, width: 960, height: 145.5 },
    },
    {
      ...label(
        ["comparisonLabel"],
        input.comparisonLabel,
        480,
        572,
        840,
        16,
        2,
      ),
      anchor: "middle",
      availableBounds: { x: 0, y: 554.5, width: 960, height: 45.5 },
    },
    ..._getAlternativeSlots(context),
    ...input.criteria.flatMap((row, index) => {
      return _getRowSlots(context, row, index);
    }),
  ];
  const cleared = withStockTextClearance(slots, [
    ..._getRowNeighbors(input),
    ...input.alternatives.map((_, index) => {
      return {
        slotId: `alternatives.${index}.label`,
        below: [`criteria.0.${index === 0 ? "leftText" : "rightText"}`],
      };
    }),
  ]);
  return _withFocusClearance(cleared, context);
}

function _getAlternativeSlots({
  input,
  theme,
}: StockTextSlotContext<Input>): WrappedTextSlot[] {
  const scales = makeVideoShapeScalesFromSemanticTokens(theme.semantic);
  return input.alternatives.map((alternative, index) => {
    const geometry = ContrastGeometry.alternative(index);
    const panel = ContrastGeometry.panel(index);
    const radius = Math.min(
      scales.corner(theme.semantic.corner.panel),
      panel.width / 2,
      panel.height / 2,
    );
    return {
      ...getStockLabelSlot(
        theme,
        "paired-contrast",
        ["alternatives", index, "label"],
        alternative.label,
        geometry.x,
        geometry.y,
        geometry.width,
        geometry.fontSize,
        geometry.maxLines,
      ),
      anchor: "middle",
      availableBounds: {
        x: panel.x + radius + 0.5,
        y: panel.y + 0.5,
        width: panel.width - radius * 2 - 1,
        height: panel.height - 1,
      },
      unsupportedGeometry: theme.semantic.sketch.box.roughness
        ? "rough-box"
        : undefined,
    };
  });
}
function _getRowSlots(
  context: StockTextSlotContext<Input>,
  row: Input["criteria"][number],
  index: number,
): WrappedTextSlot[] {
  const { input, theme } = context;
  const y = ContrastGeometry.row(index);
  const scales = makeVideoShapeScalesFromSemanticTokens(theme.semantic);
  const stroke = scales.stroke(theme.components.Edge.strokeWidth);
  const slots = [
    {
      ...getStockLabelSlot(
        theme,
        "paired-contrast",
        ["criteria", index, "label"],
        row.label,
        480,
        y - 3,
        144,
        14,
        4,
      ),
      availableBounds: {
        x: input.showPairBrackets ? 404 + stroke / 2 : 400.5,
        y: 0,
        width: input.showPairBrackets ? 152 - stroke : 159,
        height: 600,
      },
    },
    ...(["leftText", "rightText"] as const).map((field, side) => {
      return _getSideSlot(context, index, field, side);
    }),
  ];
  return slots.map((slot) => {
    return {
      ...slot,
      anchor: "middle",
      ..._getUnsupportedGeometry(context),
    };
  });
}
function _getSideSlot(
  { input, theme }: StockTextSlotContext<Input>,
  index: number,
  field: "leftText" | "rightText",
  side: number,
): WrappedTextSlot {
  const panel = ContrastGeometry.panel(side);
  const scales = makeVideoShapeScalesFromSemanticTokens(theme.semantic);
  const radius = Math.min(
    scales.corner(theme.semantic.corner.panel),
    panel.width / 2,
    panel.height / 2,
  );
  return {
    ...getStockLabelSlot(
      theme,
      "paired-contrast",
      ["criteria", index, field],
      input.criteria[index][field],
      224 + side * 512,
      ContrastGeometry.row(index) - 9,
      288,
      18,
      4,
    ),
    availableBounds: {
      x: panel.x + radius + 0.5,
      y: panel.y + 0.5,
      width: panel.width - radius * 2 - 1,
      height: panel.height - ContrastGeometry.rowRise - 1,
    },
  };
}
function _getUnsupportedGeometry({
  input,
  theme,
}: StockTextSlotContext<Input>): Pick<
  WrappedTextSlot,
  "unsupportedGeometry" | "unsupportedGeometryField" | "unsupportedNeighbors"
> {
  const travel = getChartMotionProgressBounds(theme, "travel");
  const arrival = getChartMotionProgressBounds(theme, "entrance");
  const motion = createVideoMotionScalesFromTokens(theme.semantic.motion);
  const curveKind =
    travel.minimum < 0 || travel.maximum > 1 ? "travel" : "entrance";
  const hasOvershoot =
    travel.minimum < 0 ||
    travel.maximum > 1 ||
    arrival.minimum < 0 ||
    arrival.maximum > 1;
  if (motion.scale(24) > 24 || hasOvershoot) {
    const profile = theme.semantic.motion.easingProfile;
    return {
      unsupportedGeometry: "scale-arrive",
      unsupportedGeometryField:
        motion.scale(24) > 24
          ? "motion.tempo"
          : profile === "authored"
            ? `motion.${curveKind}.easing`
            : `motion.easingProfiles.${profile}`,
      unsupportedNeighbors: input.alternatives.map((_, index) => {
        return {
          item: "paired-contrast",
          slotId: `alternatives.${index}.panel`,
          fieldPath: ["alternatives", index],
          tokenPath: "sketch.box",
        };
      }),
    };
  }
  return {
    unsupportedGeometry: theme.semantic.sketch.box.roughness
      ? "rough-box"
      : input.showPairBrackets && theme.components.Edge.sketch.roughness
        ? "rough-edge"
        : undefined,
  };
}

function _getRowNeighbors(input: Input) {
  return input.criteria.flatMap((_, index) => {
    return (["label", "leftText", "rightText"] as const).map((field) => {
      return {
        slotId: `criteria.${index}.${field}`,
        above: index
          ? [`criteria.${index - 1}.${field}`]
          : field === "label"
            ? ["question"]
            : [`alternatives.${field === "leftText" ? 0 : 1}.label`],
        below:
          index < input.criteria.length - 1
            ? [`criteria.${index + 1}.${field}`]
            : ["comparisonLabel"],
      };
    });
  });
}
function _getUnderlineNeighbors(
  context: FocusClearanceContext,
): WrappedTextSlot["unsupportedNeighbors"] {
  if (!context.theme.semantic.sketch.shape.roughness) {
    return undefined;
  }
  return [
    {
      item: "paired-contrast",
      slotId: `criteria.${context.focused}.underline`,
      fieldPath: ["focusCriterionId"],
      tokenPath: "sketch.shape",
    },
  ];
}
/**
 * Later rows retain at least the focused row's nonovershooting arrival offset.
 */
function _withFollowingUnderlineClearance({
  slot,
  context,
}: Readonly<{ slot: TextSlot; context: FocusClearanceContext }>): TextSlot {
  const rowIndex = slot.fieldPath[1];
  if (
    slot.fieldPath[0] !== "criteria" ||
    typeof rowIndex !== "number" ||
    rowIndex <= context.focused ||
    !slot.availableBounds
  ) {
    return slot;
  }
  const paint = getStockTextPaint(slot);
  if (
    !paint ||
    paint.xMax <= context.line.x1 - context.stroke / 2 ||
    paint.xMin >= context.line.x2 + context.stroke / 2
  ) {
    return slot;
  }
  const y = Math.max(
    slot.availableBounds.y,
    context.line.y1 + context.stroke / 2,
  );
  const rough = context.theme.semantic.sketch.shape.roughness > 0;
  return {
    ...slot,
    availableBounds: {
      ...slot.availableBounds,
      y,
      height: slot.availableBounds.y + slot.availableBounds.height - y,
    },
    unsupportedGeometry:
      slot.unsupportedGeometry ?? (rough ? "rough-shape" : undefined),
    unsupportedNeighbors:
      slot.unsupportedNeighbors ?? _getUnderlineNeighbors(context),
  };
}
function _withFocusedSlotClearance({
  slot,
  context,
}: Readonly<{ slot: TextSlot; context: FocusClearanceContext }>): TextSlot {
  const { stroke, line, focused } = context;
  if (stroke <= 0 || !slot.availableBounds) {
    return slot;
  }
  if (slot.slotId === "comparisonLabel") {
    const y = Math.max(
      slot.availableBounds.y,
      line.y1 + stroke / 2 + context.captionRise,
    );
    return {
      ...slot,
      availableBounds: { ...slot.availableBounds, y, height: 600 - y },
    };
  }
  if (!slot.slotId.startsWith(`criteria.${focused}.`)) {
    return _withFollowingUnderlineClearance({ slot, context });
  }
  const bottom = line.y1 - stroke / 2;
  return {
    ...slot,
    availableBounds: {
      ...slot.availableBounds,
      height:
        Math.min(slot.availableBounds.y + slot.availableBounds.height, bottom) -
        slot.availableBounds.y,
    },
    unsupportedGeometry:
      slot.unsupportedGeometry ??
      (context.theme.semantic.sketch.shape.roughness
        ? "rough-shape"
        : undefined),
  };
}
function _withFocusClearance(
  slots: readonly TextSlot[],
  context: StockTextSlotContext<Input>,
): readonly TextSlot[] {
  const scales = makeVideoShapeScalesFromSemanticTokens(context.theme.semantic);
  const focused = context.input.criteria.findIndex((row) => {
    return row.id === context.input.focusCriterionId;
  });
  const motion = createVideoMotionScalesFromTokens(
    context.theme.semantic.motion,
  );
  // An unfinished row arrival can move its underline toward the static caption.
  const arrivalEnd =
    ContrastGeometry.rowAt +
    focused * motion.scaleStagger(ContrastGeometry.rowStagger) +
    motion.scale(context.theme.semantic.motion.hero);
  const focus: FocusClearanceContext = {
    ...context,
    focused,
    stroke: scales.stroke(context.theme.semantic.stroke.default),
    line: ContrastGeometry.underline({ y: ContrastGeometry.row(focused) }),
    captionRise:
      arrivalEnd > ContrastGeometry.captionAt ? ContrastGeometry.rowRise : 0,
  };
  return slots.map((slot) => {
    return _withFocusedSlotClearance({ slot, context: focus });
  });
}
