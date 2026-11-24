import { makeVideoShapeScalesFromSemanticTokens } from "../../../videoTheme/makeVideoShapeScalesFromSemanticTokens/makeVideoShapeScalesFromSemanticTokens";
import {
  getStockLabelSlot,
  withStockTextClearance,
} from "../../primitives/stockTextSlots";
import {
  QuarantineGeometry as geometry,
  getQuarantineVerdictBounds,
} from "./QuarantineGeometry";
import type {
  TextSlot,
  WrappedTextSlot,
  StockTextRectangle,
} from "../../contracts/stockTextLayout/stockTextLayout.types";
import type { StockTextSlotContext } from "../../contracts/stockTextLayout/StockTextLayoutContract.types";
import type { Input } from "./InvalidTableQuarantine.schema";

type Context = StockTextSlotContext<Input>;
type LabelName = keyof Input["labels"];
/** All mutually exclusive quarantine headings and optional reload copy. */
export function getQuarantineLabelSlots(context: Context): readonly TextSlot[] {
  const slots = [
    _getLabel(context, "readable", "side", "labels.readable.side"),
    _getLabel(context, "blocked", "side"),
    _getLabel(context, "readable", "heading", "labels.readable.heading"),
    _getLabel(context, "invalid", "heading"),
    ...(context.input.reload.performed
      ? [_getLabel(context, "reload", "reload")]
      : []),
  ];
  return withStockTextClearance(
    slots,
    context.input.reload.performed
      ? [
          { slotId: "labels.readable.side", below: ["labels.reload"] },
          { slotId: "labels.blocked", below: ["labels.reload"] },
          {
            slotId: "labels.reload",
            above: ["labels.readable.side", "labels.blocked"],
          },
        ]
      : [],
  );
}
function _getLabel(
  context: Context,
  name: LabelName,
  kind: "side" | "heading" | "reload",
  slotId = `labels.${name}`,
): WrappedTextSlot {
  const { input, theme } = context;
  const slot = geometry[kind];
  const profile =
    kind === "heading" || theme.semantic.sketch.box.roughness ? "box" : "shape";
  return {
    ...getStockLabelSlot(
      theme,
      "invalid-table-quarantine",
      ["labels", name],
      input.labels[name],
      slot.x,
      slot.y,
      slot.width,
      slot.fontSize,
      slot.maxLines,
    ),
    slotId,
    availableBounds: _getBounds(context, kind),
    unsupportedGeometry: theme.semantic.sketch[profile].roughness
      ? profile === "box"
        ? "rough-box"
        : "rough-shape"
      : undefined,
    unsupportedNeighbors: theme.semantic.sketch[profile].roughness
      ? [
          {
            item: "invalid-table-quarantine",
            slotId: profile === "box" ? "table.frame" : "table.readRoute",
            fieldPath: ["labels", name],
            tokenPath: `sketch.${profile}`,
          },
        ]
      : undefined,
  };
}
function _getBounds(
  { input, theme }: Context,
  kind: "side" | "heading" | "reload",
): StockTextRectangle {
  const scales = makeVideoShapeScalesFromSemanticTokens(theme.semantic);
  if (kind === "heading")
    return { x: 0, y: 0, width: 960, height: geometry.frame.y - 0.5 };
  const verdict = getQuarantineVerdictBounds(input);
  const halfVerdict = scales.stroke(theme.semantic.stroke.emphasis) / 2;
  const halfRoute = scales.stroke(theme.semantic.stroke.default) / 2;
  const x = geometry.frame.x + geometry.frame.width + 0.5;
  const y = kind === "reload" && verdict ? verdict.bottom + halfVerdict : 0;
  const bottom =
    kind === "side" && verdict
      ? verdict.top - halfVerdict
      : geometry.route.bottom - halfRoute;
  return {
    x,
    y,
    width: geometry.route.right - halfRoute - x,
    height: bottom - y,
  };
}
