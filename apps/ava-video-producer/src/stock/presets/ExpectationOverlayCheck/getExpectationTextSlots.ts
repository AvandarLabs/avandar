import { makeVideoShapeScalesFromSemanticTokens } from "../../../videoTheme/makeVideoShapeScalesFromSemanticTokens/makeVideoShapeScalesFromSemanticTokens";
import {
  getStockLabelSlot,
  getStockTextPaint,
  withStockTextClearance,
} from "../../primitives/stockTextSlots";
import {
  ExpectationGeometry as geometry,
  getExpectationState,
  getExpectationSheetMinimumY,
} from "./ExpectationGeometry";
import { getExpectationLiteralSlots } from "./getExpectationLiteralSlots";
import type {
  TextSlot,
  WrappedTextSlot,
} from "../../contracts/stockTextLayout/stockTextLayout.types";
import type { StockTextSlotContext } from "../../contracts/stockTextLayout/StockTextLayoutContract.types";
import type { Input } from "./ExpectationOverlayCheck.schema";

type Context = StockTextSlotContext<Input>;
function _getHeading(context: Context): WrappedTextSlot {
  const { input, theme } = context;
  const slot = getStockLabelSlot(
    theme,
    "expectation-overlay-check",
    ["exampleLabel"],
    input.exampleLabel,
    45,
    50,
    870,
    16,
    2,
  );
  const { bottom, kind, rough } = _getHeadingLimit(context, slot);
  return {
    ...slot,
    availableBounds: { x: 0, y: 0, width: 960, height: bottom },
    unsupportedGeometry: rough
      ? kind === "box"
        ? "rough-box"
        : "rough-shape"
      : undefined,
    unsupportedNeighbors: rough
      ? [
          {
            item: slot.item,
            slotId: `tests.0.${kind === "box" ? "sheet" : "sheetLinks"}`,
            fieldPath: ["tests", 0],
            tokenPath: `sketch.${kind}`,
          },
        ]
      : undefined,
  };
}
function _getHeadingLimit({ input, theme }: Context, slot: WrappedTextSlot) {
  const paint = getStockTextPaint(slot);
  const scales = makeVideoShapeScalesFromSemanticTokens(theme.semantic);
  const stroke = scales.stroke(theme.semantic.stroke.default) / 2;
  const sheetNeighbor =
    paint &&
    paint.xMax >= geometry.sheet.x - stroke &&
    paint.xMin <= 900 + stroke;
  const connectorNeighbor =
    paint &&
    paint.xMax >= geometry.linkX - 0.5 &&
    paint.xMin <= geometry.sheet.x + 0.5;
  const sheetEdges = input.tests.map((_, index) => {
    return getExpectationSheetMinimumY(input, theme, index);
  });
  const connectorEdges = sheetEdges.map((edge, index) => {
    return Math.min(geometry.stationY(index) - 20, edge + 6) - 0.5;
  });
  const bottom = Math.min(
    600,
    ...(sheetNeighbor
      ? sheetEdges.map((edge) => {
          return edge - stroke;
        })
      : []),
    ...(connectorNeighbor ? connectorEdges : []),
  );
  const kind =
    sheetNeighbor && theme.semantic.sketch.box.roughness ? "box" : "shape";
  const rough =
    (sheetNeighbor && theme.semantic.sketch.box.roughness) ||
    (connectorNeighbor && theme.semantic.sketch.shape.roughness);
  return { bottom, kind, rough };
}
function _getStation(context: Context, index: number): readonly TextSlot[] {
  return [
    ..._getCaseLabels(context, index),
    ..._getValueLabels(context, index),
    ...getExpectationLiteralSlots(context, index),
    _getVerdict(context, index),
  ];
}
function _getCaseLabels(
  { input, theme }: Context,
  index: number,
): WrappedTextSlot[] {
  const item = input.tests[index];
  const y = geometry.stationY(index);
  const label = getStockLabelSlot.bind(
    null,
    theme,
    "expectation-overlay-check",
  );
  return [
    label(["tests", index, "label"], item.label, 45, y, 220, 12, 3),
    ...(input.showInputs
      ? [
          label(
            ["tests", index, "inputLabel"],
            item.inputLabel,
            45,
            y + 48,
            220,
            12,
            3,
          ),
        ]
      : []),
  ];
}
function _getValueLabels(
  { input, theme }: Context,
  index: number,
): WrappedTextSlot[] {
  const y = geometry.stationY(index);
  return (["expected", "observed"] as const).map((name) => {
    const slot = getStockLabelSlot(
      theme,
      "expectation-overlay-check",
      ["labels", name],
      input.labels[name],
      300,
      y + (name === "expected" ? -15 : 69),
      190,
      12,
      3,
    );
    return {
      ...slot,
      slotId: `tests.${index}.labels.${name}`,
      availableBounds: { x: 0, y: 0, width: geometry.linkX - 0.5, height: 600 },
      unsupportedGeometry: theme.semantic.sketch.shape.roughness
        ? "rough-shape"
        : undefined,
      unsupportedNeighbors: theme.semantic.sketch.shape.roughness
        ? [
            {
              item: slot.item,
              slotId: `tests.${index}.sheetLinks`,
              fieldPath: ["tests", index],
              tokenPath: "sketch.shape",
            },
          ]
        : undefined,
    };
  });
}
function _getVerdict(
  { input, theme }: Context,
  index: number,
): WrappedTextSlot {
  const state = getExpectationState(input.tests[index]);
  const field =
    state === "unobserved"
      ? "untested"
      : state === "match"
        ? "match"
        : "mismatch";
  return {
    ...getStockLabelSlot(
      theme,
      "expectation-overlay-check",
      ["labels", field],
      input.labels[field],
      45,
      geometry.stationY(index) + 96,
      220,
      12,
      3,
    ),
    slotId: `tests.${index}.verdict`,
  };
}
function _getRelations(input: Input, index: number) {
  const prefix = `tests.${index}`;
  const after =
    index + 1 < input.tests.length ? [`tests.${index + 1}.label`] : [];
  return [
    {
      slotId: `${prefix}.label`,
      below: [`${prefix}.${input.showInputs ? "inputLabel" : "verdict"}`],
    },
    ...(input.showInputs
      ? [
          {
            slotId: `${prefix}.inputLabel`,
            above: [`${prefix}.label`],
            below: [`${prefix}.verdict`],
          },
        ]
      : []),
    {
      slotId: `${prefix}.verdict`,
      above: [`${prefix}.${input.showInputs ? "inputLabel" : "label"}`],
      below: after,
    },
    {
      slotId: `${prefix}.labels.expected`,
      below: [`${prefix}.labels.observed`],
    },
    {
      slotId: `${prefix}.labels.observed`,
      above: [`${prefix}.labels.expected`],
    },
  ];
}

/**
 * Complete copy for expectationOverlayCheckContract and
 * ExpectationOverlayCheck, including delayed verdicts and local sheet values.
 */
export function getExpectationTextSlots(context: Context): readonly TextSlot[] {
  const slots = [
    _getHeading(context),
    ...context.input.tests.flatMap((_, index) => {
      return _getStation(context, index);
    }),
  ];
  return withStockTextClearance(slots, [
    {
      slotId: "exampleLabel",
      below: ["tests.0.label", "tests.0.labels.expected"],
    },
    ...context.input.tests.flatMap((_, index) => {
      return _getRelations(context.input, index);
    }),
  ]);
}
