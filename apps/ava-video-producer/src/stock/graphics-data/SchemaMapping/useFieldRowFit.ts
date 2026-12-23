import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import {
  ROW_HALF_HEIGHT,
  ROW_HEIGHT,
  ROW_INSET,
  ROW_WIDTH,
} from "./SchemaMapping.constants";
import type { TextFitHint } from "../../textFit/textFit.types";

const CLASSIC_REFERENCE = {
  source: { fontId: "courier", fontSize: 17, width: 240 },
  target: { fontId: "courier", fontSize: 17, width: 152 },
  type: { fontId: "courier", fontSize: 12, width: 60 },
} as const;

/** Gives field names and types the bounds of the same painted field row. */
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
