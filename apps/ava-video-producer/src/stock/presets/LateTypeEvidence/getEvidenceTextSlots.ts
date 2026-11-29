import {
  getStockLabelSlot,
  getStockRawSlot,
  withStockTextClearance,
} from "../../primitives/stockTextSlots";
import {
  getEvidenceCellSlots,
  getEvidencePaintRange,
} from "./getEvidenceCellSlots";
import type {
  TextSlot,
  WrappedTextSlot,
  SingleLineTextSlot,
} from "../../contracts/stockTextLayout/stockTextLayout.types";
import type { StockTextSlotContext } from "../../contracts/stockTextLayout/StockTextLayoutContract.types";
import type { FitTextSize } from "../../primitives/FitText/wrapTextToLines";
import type { Input } from "./LateTypeEvidence.schema";

type Context = StockTextSlotContext<Input>;
type Definition = readonly [
  ReadonlyArray<string | number>,
  string,
  number,
  number,
  number,
  FitTextSize,
  number,
];
function _getCountSlot(context: Context): SingleLineTextSlot {
  const { input, theme } = context;
  const paint = getEvidencePaintRange(context);
  const body = theme.semantic.text.graphic.body;
  const effect =
    (body.textShadow?.alpha ?? 0) > 0 || (body.glow?.opacity ?? 0) > 0;
  return getStockRawSlot(theme, {
    item: "late-type-evidence",
    slotId: "values.count",
    fieldPath: ["values"],
    roleName: "body",
    text: String(input.values.length),
    x: 900,
    y: 558,
    width: 900,
    anchor: "end",
    availableBounds: {
      x: 0,
      y: paint.bottom,
      width: 960,
      height: 600 - paint.bottom,
    },
    unsupportedGeometry: effect ? "text-effect" : undefined,
    unsupportedGeometryField: "text.graphic.body",
  });
}
function _getRelations(input: Input) {
  return [
    { slotId: "copy.context", below: ["labels.column"] },
    {
      slotId: "labels.column",
      above: ["copy.context"],
      below: ["copy.source", "copy.result"],
    },
    {
      slotId: "copy.source",
      above: ["labels.column"],
      below: ["labels.provisional"],
      right: ["copy.result"],
    },
    {
      slotId: "copy.result",
      above: ["labels.column"],
      below: [
        input.policy === "widen-to-text" ? "labels.text" : "labels.review",
      ],
      left: ["copy.source"],
    },
    { slotId: "labels.provisional", above: ["copy.source"] },
    {
      slotId:
        input.policy === "widen-to-text" ? "labels.text" : "labels.review",
      above: ["copy.result"],
    },
    { slotId: "labels.rows", right: ["values.count"] },
    { slotId: "values.count", left: ["labels.rows"] },
  ];
}
function _getLabels(context: Context): WrappedTextSlot[] {
  const { input, theme } = context;
  const { copy, labels } = input;
  const policy = input.policy === "widen-to-text" ? "text" : "review";
  const definitions: readonly Definition[] = [
    [["copy", "context"], copy.context, 40, 30, 880, 16, 2],
    [["labels", "column"], labels.column, 40, 82, 880, 20, 2],
    [["copy", "source"], copy.source, 64, 140, 330, 12, 3],
    [["copy", "result"], copy.result, 540, 140, 330, 12, 3],
    [["labels", "provisional"], labels.provisional, 64, 195, 400, 12, 2],
    [["labels", "rows"], labels.rows, 40, 558, 800, 14, 2],
    [["labels", policy], labels[policy], 540, 195, 400, 12, 2],
  ];
  const paint = getEvidencePaintRange(context);
  return definitions.map((definition) => {
    const slot = getStockLabelSlot(theme, "late-type-evidence", ...definition);
    const footer = slot.slotId === "labels.rows";
    return {
      ...slot,
      availableBounds: footer
        ? { x: 0, y: paint.bottom, width: 960, height: 600 - paint.bottom }
        : { x: 0, y: 0, width: 960, height: paint.top },
      unsupportedGeometry: theme.semantic.sketch.box.roughness
        ? "rough-box"
        : footer && theme.semantic.sketch.shape.roughness
          ? "rough-shape"
          : undefined,
      unsupportedNeighbors:
        theme.semantic.sketch.box.roughness ||
        (footer && theme.semantic.sketch.shape.roughness)
          ? [
              {
                item: slot.item,
                slotId: footer ? "cells.bottom" : "cells.top",
                fieldPath: ["values"],
                tokenPath: theme.semantic.sketch.box.roughness
                  ? "sketch.box"
                  : "sketch.shape",
              },
            ]
          : undefined,
    };
  });
}

/** Complete evidence strings, including delayed policy copy and body count. */
export function getEvidenceTextSlots(context: Context): readonly TextSlot[] {
  return withStockTextClearance(
    [
      ..._getLabels(context),
      _getCountSlot(context),
      ...getEvidenceCellSlots(context),
    ],
    _getRelations(context.input),
  );
}
