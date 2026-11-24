import { makeVideoShapeScalesFromSemanticTokens } from "../../../videoTheme/makeVideoShapeScalesFromSemanticTokens/makeVideoShapeScalesFromSemanticTokens";
import { getLiteralDataTextSlot } from "../../primitives/LiteralDataText/getLiteralDataTextSlot";
import { getStockTextPaint } from "../../primitives/stockTextSlots";
import {
  ExpectationGeometry as geometry,
  getExpectationState,
  getExpectationGlyphGeometry,
} from "./ExpectationGeometry";
import type { ResolvedVideoTheme } from "../../../videoTheme/videoTheme.types";
import type {
  SingleLineTextSlot,
  StockTextRectangle,
} from "../../contracts/stockTextLayout/stockTextLayout.types";
import type { StockTextSlotContext } from "../../contracts/stockTextLayout/StockTextLayoutContract.types";
import type { Input } from "./ExpectationOverlayCheck.schema";

type Context = StockTextSlotContext<Input>;
/**
 * Exact strings for getExpectationTextSlots and the checked LiteralDataText
 * consumers in ExpectedSheet and StationSheets. Sheet bounds stay intrinsic.
 */
export function getExpectationLiteralSlots(
  context: Context,
  index: number,
): readonly SingleLineTextSlot[] {
  const item = context.input.tests[index];
  return [
    _getLiteral(context, index, false),
    ...(item.observed !== null ? [_getLiteral(context, index, true)] : []),
  ];
}
function _getLiteral(
  { input, theme }: Context,
  index: number,
  observed: boolean,
): SingleLineTextSlot {
  const item = input.tests[index];
  const y = geometry.stationY(index);
  const slot = getLiteralDataTextSlot({
    theme,
    item: "expectation-overlay-check",
    slotId: `tests.${index}.${observed ? "observed" : "expected"}`,
    fieldPath: ["tests", index, observed ? "observed" : "expected"],
    text: observed ? (item.observed ?? "") : item.expected,
    x: observed ? geometry.observed.textX : 15,
    y: observed ? y + geometry.observed.textY : 24,
    width: geometry.sheet.width - 15,
  });
  return {
    ...slot,
    availableBounds: _getRegion(
      { input, theme, canvas: { width: 960, height: 600 } },
      slot,
      index,
      observed,
    ),
    ..._getRoughRelation(
      { input, theme, canvas: { width: 960, height: 600 } },
      slot,
      index,
    ),
  };
}
function _getRegion(
  { input, theme }: Context,
  slot: SingleLineTextSlot,
  index: number,
  observed: boolean,
): StockTextRectangle {
  const y = geometry.stationY(index);
  const scales = makeVideoShapeScalesFromSemanticTokens(theme.semantic);
  const stroke = observed
    ? 0.5
    : scales.stroke(theme.semantic.stroke.default) / 2;
  const radius = observed ? 0 : scales.corner(geometry.sheet.corner);
  const inset = _getRoundedInset(
    slot,
    geometry.sheet.width,
    observed ? geometry.observed.height : geometry.sheet.height,
    radius,
    stroke,
    observed ? y + geometry.observed.offsetY : 0,
  );
  const left = (observed ? geometry.observed.x : 0) + stroke + inset;
  const right =
    (observed ? geometry.observed.x : 0) +
    geometry.sheet.width -
    stroke -
    inset;
  const glyphRight = _getGlyphRight(input, theme, index, observed);
  return {
    x: left,
    y: (observed ? y + geometry.observed.offsetY : 0) + stroke,
    width: Math.min(right, glyphRight) - left,
    height:
      (observed ? geometry.observed.height : geometry.sheet.height) -
      2 * stroke,
  };
}
function _getGlyphRight(
  input: Input,
  theme: ResolvedVideoTheme,
  index: number,
  observed: boolean,
): number {
  const glyph = getExpectationGlyphGeometry(
    getExpectationState(input.tests[index]),
    geometry.stationY(index),
  );
  const scales = makeVideoShapeScalesFromSemanticTokens(theme.semantic);
  // Native SVG's default miter limit bounds a join by four half-strokes.
  return input.showStateGlyphs
    ? glyph.left -
        (4 * scales.stroke(theme.semantic.stroke.default)) / 2 -
        (observed ? 0 : geometry.sheet.x)
    : Infinity;
}
function _getRoughRelation(
  { input, theme }: Context,
  slot: SingleLineTextSlot,
  index: number,
): Partial<SingleLineTextSlot> {
  const kind = theme.semantic.sketch.box.roughness ? "box" : "shape";
  const rough =
    theme.semantic.sketch.box.roughness ||
    (input.showStateGlyphs && theme.semantic.sketch.shape.roughness);
  return {
    unsupportedGeometry: rough
      ? kind === "box"
        ? "rough-box"
        : "rough-shape"
      : undefined,
    unsupportedGeometryField: `sketch.${kind}`,
    unsupportedNeighbors: rough
      ? [
          {
            item: slot.item,
            slotId: `tests.${index}.${kind === "box" ? "sheet" : "stateGlyph"}`,
            fieldPath: ["tests", index],
            tokenPath: `sketch.${kind}`,
          },
        ]
      : undefined,
  };
}
function _getRoundedInset(
  slot: SingleLineTextSlot,
  width: number,
  height: number,
  radius: number,
  stroke: number,
  top: number,
): number {
  const paint = getStockTextPaint(slot);
  const radiusX = Math.min(radius, width / 2);
  const radiusY = Math.min(radius, height / 2);
  const minimum = paint ? paint.yMin - top - stroke : 0;
  const maximum = paint ? paint.yMax - top + stroke : height;
  const distance =
    paint && minimum >= 0 && maximum <= height
      ? Math.min(
          radiusY,
          Math.max(0, radiusY - minimum, radiusY - (height - maximum)),
        )
      : 0;
  return radiusY
    ? Math.ceil(radiusX * (1 - Math.sqrt(1 - (distance / radiusY) ** 2)) * 64) /
        64
    : 0;
}
