import { createVideoMotionScalesFromTokens } from "../../../videoTheme/makeVideoMotionFromTokens/createVideoMotionScalesFromTokens";
import { makeVideoShapeScalesFromSemanticTokens } from "../../../videoTheme/makeVideoShapeScalesFromSemanticTokens/makeVideoShapeScalesFromSemanticTokens";
import {
  getStockTextPaint,
  STOCK_TEXT_CANVAS,
  withStockTextClearance,
} from "../../primitives/stockTextSlots";
import { getChartMotionProgressBounds } from "../legacy/getChartCounterRange";
import {
  DECISION_GEOMETRY,
  DECISION_TIMING,
  getDecisionBranchX,
} from "./decisionGeometry";
import { getDecisionEntranceRange } from "./getDecisionEntranceRange";
import { getDecisionTextGeometrySupport } from "./getDecisionTextGeometrySupport";
import type {
  SingleLineTextSlot,
  TextSlot,
  WrappedTextSlot,
} from "../../contracts/stockTextLayout/stockTextLayout.types";
import type { StockTextSlotContext } from "../../contracts/stockTextLayout/StockTextLayoutContract.types";
import type { Input } from "./DecisionFork.schema";

type Context = StockTextSlotContext<Input>;
function _getLabel(
  context: Context,
  fieldPath: ReadonlyArray<string | number>,
  text: string,
  x: number,
  y: number,
  width: number,
  roleName: "choice" | "question",
): WrappedTextSlot {
  const role = context.theme.semantic.text.graphic[roleName];
  return {
    item: "decision-fork",
    slotId: fieldPath.join("."),
    fieldPath,
    tokenPath: `text.graphic.${roleName}`,
    text,
    role,
    fontSize: role.fontSize,
    x,
    y,
    width,
    maxLines: 256,
    anchor: "middle",
    preserveTokens: { lineGap: context.theme.components.DecisionFork.lineGap },
    availableBounds: STOCK_TEXT_CANVAS,
    unsupportedGeometry: getDecisionTextGeometrySupport(role),
  };
}
function _getSecondaryBounds(
  { theme }: Context,
  field: "scenarioLabel" | "selectionLabel",
) {
  const scales = makeVideoShapeScalesFromSemanticTokens(theme.semantic);
  const rise = getDecisionEntranceRange(theme);
  const stemTop =
    DECISION_GEOMETRY.stem.top -
    scales.stroke(theme.components.Edge.strokeWidth) / 2;
  const cardBottom =
    DECISION_GEOMETRY.outcome.top +
    DECISION_GEOMETRY.outcome.height +
    scales.stroke(theme.components.DecisionFork.outcomeStrokeWidth) / 2;
  return field === "scenarioLabel"
    ? { x: 0, y: 0, width: 960, height: stemTop - rise.maximum }
    : { x: 0, y: cardBottom, width: 960, height: 600 - cardBottom };
}
function _getSecondary(
  context: Context,
  field: "scenarioLabel" | "selectionLabel",
): SingleLineTextSlot {
  const { input, theme } = context;
  const role = theme.semantic.text.graphic.secondary;
  const point =
    field === "scenarioLabel"
      ? DECISION_GEOMETRY.scenario
      : DECISION_GEOMETRY.selection;
  return {
    item: "decision-fork",
    slotId: field,
    fieldPath: [field],
    tokenPath: "text.graphic.secondary",
    text: input[field],
    role,
    fontSize: role.fontSize,
    ...point,
    width: 960,
    policy: "single-line",
    anchor: "middle",
    classicValidation: { policy: "unbounded", allowParagraphs: true },
    availableBounds: _getSecondaryBounds(context, field),
    unsupportedGeometry:
      getDecisionTextGeometrySupport(role) ??
      (field !== "scenarioLabel"
        ? undefined
        : theme.semantic.motion.entranceStyle === "scale"
          ? "scale-arrive"
          : theme.components.Edge.sketch.roughness
            ? "rough-edge"
            : undefined),
  };
}
function _getCardBounds(
  { input, theme }: Context,
  index: number,
  kind: "condition" | "outcome",
) {
  const selected = input.branches[index].id === input.selectedBranchId;
  const x = getDecisionBranchX(index, input.branches.length);
  const style = theme.components.DecisionFork;
  const scales = makeVideoShapeScalesFromSemanticTokens(theme.semantic);
  const shape = DECISION_GEOMETRY[kind];
  const strokeWidth =
    kind === "condition"
      ? selected
        ? style.conditionStrokeWidth
        : 0
      : style.outcomeStrokeWidth;
  const stroke = scales.stroke(strokeWidth) / 2;
  const radius = Math.min(
    scales.corner(
      kind === "condition" ? style.conditionRadius : style.outcomeRadius,
    ),
    shape.width / 2,
  );
  return {
    x: x - shape.halfWidth + radius + stroke,
    y: shape.top + stroke,
    width: shape.width - 2 * (radius + stroke),
    height: shape.height - 2 * stroke,
  };
}
function _getBranchSlot(
  context: Context,
  index: number,
  kind: "condition" | "outcome",
): WrappedTextSlot {
  const { input, theme } = context;
  const branch = input.branches[index];
  const x = getDecisionBranchX(index, input.branches.length);
  const shape = DECISION_GEOMETRY[kind];
  return {
    ..._getLabel(
      context,
      ["branches", index, kind],
      branch[kind],
      x,
      shape.baseline,
      shape.wrapWidth,
      "choice",
    ),
    availableBounds: _getCardBounds(context, index, kind),
    unsupportedGeometry:
      getDecisionTextGeometrySupport(theme.semantic.text.graphic.choice) ??
      (theme.semantic.sketch.box.roughness ? "rough-box" : undefined),
  };
}
function _getBranchSlots(context: Context): TextSlot[] {
  return context.input.branches.flatMap((branch, index) => {
    return [
      _getBranchSlot(context, index, "condition"),
      ...(branch.id === context.input.selectedBranchId ||
      context.input.showUnchosenOutcomes
        ? [_getBranchSlot(context, index, "outcome")]
        : []),
    ];
  });
}
function _getGateBounds({ input, theme }: Context) {
  const style = theme.components.DecisionFork;
  const scales = makeVideoShapeScalesFromSemanticTokens(theme.semantic);
  const reveal = getChartMotionProgressBounds(theme, "reveal");
  const spread =
    style.gateSpread *
    Math.max(Math.abs(reveal.minimum), Math.abs(reveal.maximum));
  const stroke = scales.stroke(style.gateWidth) / 2;
  return input.branches.flatMap((branch, index) => {
    if (branch.id === input.selectedBranchId) {
      return [];
    }
    const x = getDecisionBranchX(index, input.branches.length);
    return [
      {
        xMin: x - spread - stroke,
        xMax: x + spread + stroke,
        yMin: DECISION_GEOMETRY.gate.top - stroke,
        yMax: DECISION_GEOMETRY.gate.bottom + stroke,
      },
    ];
  });
}
function _getGateClearedSlot(
  slot: TextSlot,
  neighbors: ReturnType<typeof _getGateBounds>,
  context: Context,
): TextSlot {
  const region = slot.availableBounds;
  if (!region || !neighbors.length) {
    return slot;
  }
  if (slot.fieldPath[2] === "outcome") {
    const y = Math.max(
      region.y,
      ...neighbors.map((gate) => {
        return gate.yMax;
      }),
    );
    return {
      ...slot,
      availableBounds: { ...region, y, height: region.y + region.height - y },
    };
  }
  const motion = context.theme.semantic.motion;
  const { scale, scaleStagger } = createVideoMotionScalesFromTokens(motion);
  const rise = getDecisionEntranceRange(context.theme);
  const index = Number(slot.fieldPath[1]);
  const isCoexisting =
    DECISION_TIMING.conditionArrival +
      index * scaleStagger(motion.stagger.list) +
      scale(motion.entrance.duration ?? motion.panel) >
    DECISION_TIMING.gateClose;
  const bottom = Math.min(
    region.y + region.height,
    ...neighbors.map((gate) => {
      return gate.yMin - (isCoexisting ? rise.maximum : 0);
    }),
  );
  return {
    ...slot,
    availableBounds: { ...region, height: bottom - region.y },
    unsupportedGeometry:
      isCoexisting && motion.entranceStyle === "scale"
        ? "scale-arrive"
        : slot.unsupportedGeometry,
  };
}
function _withGateClearance(
  slots: readonly TextSlot[],
  context: Context,
): readonly TextSlot[] {
  const gates = _getGateBounds(context);
  return slots.map((slot) => {
    if (slot.fieldPath[0] !== "branches") {
      return slot;
    }
    const paint = getStockTextPaint(slot);
    if (!paint) {
      return slot;
    }
    return _getGateClearedSlot(
      slot,
      gates.filter((gate) => {
        return paint.xMax >= gate.xMin && paint.xMin <= gate.xMax;
      }),
      context,
    );
  });
}
/**
 * Supplies every painted DecisionFork field before frame-local reveal poses.
 */
export function getDecisionTextSlots(context: Context): readonly TextSlot[] {
  const prompt = _getLabel(
    context,
    ["prompt"],
    context.input.prompt,
    DECISION_GEOMETRY.prompt.x,
    DECISION_GEOMETRY.prompt.y,
    DECISION_GEOMETRY.prompt.width,
    "question",
  );
  const rise = getDecisionEntranceRange(context.theme);
  const slots: TextSlot[] = [
    {
      ...prompt,
      availableBounds: {
        ...STOCK_TEXT_CANVAS,
        y: -rise.minimum,
        height: 600 + rise.minimum,
      },
    },
    _getSecondary(context, "scenarioLabel"),
    ..._getBranchSlots(context),
    _getSecondary(context, "selectionLabel"),
  ];
  return _withGateClearance(
    withStockTextClearance(slots, [
      { slotId: "prompt", below: ["scenarioLabel"] },
      { slotId: "scenarioLabel", above: ["prompt"] },
    ]),
    context,
  );
}
