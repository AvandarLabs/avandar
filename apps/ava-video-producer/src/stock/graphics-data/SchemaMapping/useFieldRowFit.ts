import { match } from "ts-pattern";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import {
  FIELD_INSET,
  ROW_HALF_HEIGHT,
  ROW_HEIGHT,
  ROW_INSET,
  ROW_WIDTH,
  TARGET_NAME_SLOT_WIDTH,
  TYPE_INSET,
  TYPE_SLOT_WIDTH,
} from "./SchemaMapping.constants";
import type { TextFitHint } from "../../textFit/textFit.types";

const CLASSIC_REFERENCE = {
  source: { fontId: "courier", fontSize: 17, width: 240 },
  target: { fontId: "courier", fontSize: 17, width: TARGET_NAME_SLOT_WIDTH },
  type: { fontId: "courier", fontSize: 12, width: TYPE_SLOT_WIDTH },
} as const;

function _getBoundsFromField({
  x,
  y,
  field,
}: Readonly<{
  x: number;
  y: number;
  field: keyof typeof CLASSIC_REFERENCE;
}>): TextFitHint["bounds"] {
  return match(field)
    .with("target", () => {
      return {
        x: x + ROW_INSET + FIELD_INSET,
        y: y - ROW_HALF_HEIGHT,
        width: TARGET_NAME_SLOT_WIDTH,
        height: ROW_HEIGHT,
      };
    })
    .with("type", () => {
      return {
        x: x + ROW_INSET + ROW_WIDTH - TYPE_INSET - TYPE_SLOT_WIDTH,
        y: y - ROW_HALF_HEIGHT,
        width: TYPE_SLOT_WIDTH,
        height: ROW_HEIGHT,
      };
    })
    .with("source", () => {
      return undefined;
    })
    .exhaustive();
}

/**
 * Gives each field name and type its measured slot inside the painted
 * field row, for the text-fit collector to check at any frame.
 */
export function useFieldRowFit({
  x,
  y,
  index,
  field,
}: Readonly<{
  x: number;
  y: number;
  index: number;
  field: keyof typeof CLASSIC_REFERENCE;
}>): TextFitHint {
  const style = GraphicThemeHooks.useGraphicProps({
    name: "SchemaMapping",
    props: {},
  });
  const shapes = GraphicThemeHooks.useGraphicShapeScales();
  const { sketch } = GraphicThemeHooks.useGraphicTokens();
  return {
    slotId: `mappings.${index}.${field}`,
    fieldPath: ["mappings", index, field],
    classicReference: CLASSIC_REFERENCE[field],
    bounds: _getBoundsFromField({ x, y, field }),
    container: {
      left: x + ROW_INSET,
      top: y - ROW_HALF_HEIGHT,
      width: ROW_WIDTH,
      height: ROW_HEIGHT,
      radius: shapes.corner(style.fieldRadius),
      stroke: 0,
    },
    unsupportedGeometry: sketch.box.roughness ? "rough-pill" : undefined,
  };
}
