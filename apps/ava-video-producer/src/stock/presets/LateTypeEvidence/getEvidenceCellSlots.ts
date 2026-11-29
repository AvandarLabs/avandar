import { makeVideoShapeScalesFromSemanticTokens } from "../../../videoTheme/makeVideoShapeScalesFromSemanticTokens/makeVideoShapeScalesFromSemanticTokens";
import { getLiteralDataTextSlot } from "../../primitives/LiteralDataText/getLiteralDataTextSlot";
import { getChartMotionProgressBounds } from "../legacy/getChartCounterRange";
import {
  EvidenceGeometry as geometry,
  getEvidenceLateArrivalBounds,
  getEvidenceTransferLimitation,
} from "./EvidenceGeometry";
import type {
  SingleLineTextSlot,
  StockTextRectangle,
} from "../../contracts/stockTextLayout/stockTextLayout.types";
import type { StockTextSlotContext } from "../../contracts/stockTextLayout/StockTextLayoutContract.types";
import type { Input } from "./LateTypeEvidence.schema";

type Context = StockTextSlotContext<Input>;
/** Full intrinsic literal cells shared by evidence paint and preflight. */
export function getEvidenceCellSlots(
  context: Context,
): readonly SingleLineTextSlot[] {
  return [false, true].flatMap((output) => {
    return context.input.values.map((value, index) => {
      return _getCellSlot(context, value, index, output);
    });
  });
}
function _getCellSlot(
  context: Context,
  value: string,
  index: number,
  output: boolean,
): SingleLineTextSlot {
  const { theme } = context;
  const cell = geometry.cell(index, output);
  const slot = getLiteralDataTextSlot({
    theme,
    item: "late-type-evidence",
    slotId: `values.${index}.${output ? "output" : "source"}`,
    fieldPath: ["values", index],
    text: value,
    x: cell.textX,
    y: cell.textY,
    width: cell.width - 24,
    availableBounds: _getRegion(context, index, output),
  });
  return { ...slot, ..._getLimitations(context, slot, output) };
}
function _getLimitations(
  { input, theme }: Context,
  slot: SingleLineTextSlot,
  output: boolean,
): Partial<SingleLineTextSlot> {
  const limitation = output
    ? getEvidenceTransferLimitation(input, theme)
    : undefined;
  const kind = theme.semantic.sketch.box.roughness ? "box" : "shape";
  const rough =
    theme.semantic.sketch.box.roughness ||
    theme.semantic.sketch.shape.roughness;
  return {
    unsupportedGeometry: limitation
      ? "scale-arrive"
      : rough
        ? kind === "box"
          ? "rough-box"
          : "rough-shape"
        : undefined,
    unsupportedGeometryField: limitation ?? `sketch.${kind}`,
    unsupportedNeighbors:
      limitation || rough
        ? [
            {
              item: slot.item,
              slotId:
                kind === "box" && !limitation
                  ? `${slot.slotId}.cell`
                  : "review.bracket",
              fieldPath: ["values"],
              tokenPath: limitation ?? `sketch.${kind}`,
            },
          ]
        : undefined,
  };
}
function _getRegion(
  { input, theme }: Context,
  index: number,
  output: boolean,
): StockTextRectangle {
  const cell = geometry.cell(index, output);
  const lastIndex = input.values.length - 1;
  const arrival = getEvidenceLateArrivalBounds(theme);
  const baseTop = cell.y + 0.5;
  const top =
    !output && index === lastIndex
      ? Math.max(
          baseTop,
          geometry.cell(index - 1).y +
            geometry.cell(index - 1).height +
            0.5 -
            arrival.minimum,
        )
      : baseTop;
  const baseBottom = cell.y + cell.height - 0.5;
  const bottom =
    !output && index < lastIndex
      ? Math.min(baseBottom, geometry.cell(lastIndex).y + arrival.minimum - 0.5)
      : baseBottom;
  const stroke =
    makeVideoShapeScalesFromSemanticTokens(theme.semantic).stroke(
      theme.semantic.stroke.default,
    ) / 2;
  const left = output
    ? Math.max(cell.x + 0.5, geometry.bracketX + geometry.bracketWidth + stroke)
    : cell.x + 0.5;
  const right = output
    ? cell.x + cell.width - 0.5
    : Math.min(cell.x + cell.width - 0.5, geometry.bracketX - stroke);
  return {
    x: left,
    y: top,
    width: right - left,
    height: bottom - top,
  };
}
/** Cell and bracket paint hull for the neighboring evidence copy. */
export function getEvidencePaintRange({
  input,
  theme,
}: Context): Readonly<{ top: number; bottom: number }> {
  const last = geometry.cell(input.values.length - 1);
  const arrival = getEvidenceLateArrivalBounds(theme);
  const reveal = getChartMotionProgressBounds(theme, "reveal");
  const scales = makeVideoShapeScalesFromSemanticTokens(theme.semantic);
  const bracketHeight = input.values.length * 50 - 8;
  return {
    top: Math.min(
      225 - 0.5,
      225 - scales.stroke(theme.semantic.stroke.default) / 2,
      last.y + arrival.minimum - 0.5,
    ),
    bottom: Math.max(
      last.y + last.height + 0.5,
      last.y + arrival.maximum + last.height + 0.5,
      225 +
        bracketHeight * reveal.maximum +
        scales.stroke(theme.semantic.stroke.default) / 2,
    ),
  };
}
