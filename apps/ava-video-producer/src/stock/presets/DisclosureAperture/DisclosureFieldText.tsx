import { FitText } from "../../primitives/FitText/FitText";
import { getIntersectedStockBounds } from "../../primitives/getIntersectedStockBounds";
import { SketchedShape } from "../../primitives/SketchedShape";
import { STOCK_TEXT_CANVAS } from "../../primitives/stockTextSlots";
import { getWrappedSlotFromHint } from "../../textFit/textFitSlotHelpers";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { DisclosureFieldShared } from "./DisclosureField/DisclosureFieldShared";
import type { ResolvedTypeStyle } from "../../../videoTheme/videoTheme.types";
import type {
  TextFitContainer,
  TextFitHint,
} from "../../textFit/textFit.types";
import type { Input } from "./DisclosureAperture.schema";
import type { ReactNode } from "react";

type Props = {
  field: Input["fields"][number];
  index: number;
  input: Input;
  isCopy: boolean;
  offset: { x: number; y: number };
};

const FIELD_TEXT = {
  x: 34,
  width: 304,
  fontSize: 12,
  maxLines: 2,
  normalizeWhitespace: true,
  breakLongWords: true,
} as const;

type FieldFit = TextFitHint & { container: TextFitContainer };
type VisibleFitOptions = {
  fit: FieldFit;
  offset: Props["offset"];
  label: { text: string; y: number };
  role: ResolvedTypeStyle;
};
/**
 * Value visibility follows the authored toggle without changing source or
 * disclosure quantities.
 */
export function DisclosureFieldText(options: Readonly<Props>): ReactNode {
  const { field, index, input, isCopy, offset } = options;
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  const container = _getFieldBox(
    scales.corner(DisclosureFieldShared.FIELD_CORNER),
  );
  const labels = _getLabels(field, input.showValues, tokens.color);
  return input.showLabels ? (
    <g>
      {labels.map(({ name, ...label }) => {
        const fit: FieldFit = {
          slotId: `${isCopy ? "copies" : "fields"}.${index}.${name}`,
          fieldPath: ["fields", index, name],
          container,
          unsupportedGeometry: tokens.sketch.box.roughness
            ? "rough-box"
            : undefined,
        };
        return (
          <FitText
            key={name}
            fit={_getVisibleFit({
              fit,
              offset,
              label,
              role: tokens.text.graphic.data,
            })}
            {...label}
            {...FIELD_TEXT}
          />
        );
      })}
    </g>
  ) : (
    <SketchedShape
      shape={{ kind: "path", d: "M34 18 h284 M34 42 h236" }}
      profile={tokens.sketch.shape}
      stroke={tokens.color.inactive}
      strokeWidth={scales.stroke(tokens.stroke.default)}
    />
  );
}

// The outline and its text share this local box during travel.
function _getFieldBox(radius: number) {
  return { left: 10, top: 0, width: 340, height: 64, radius, stroke: 0.5 };
}

function _getVisibleFit({
  fit,
  offset,
  label,
  role,
}: Readonly<VisibleFitOptions>): TextFitHint {
  const { container, ...identity } = fit;
  const canvas = { ...STOCK_TEXT_CANVAS, x: -offset.x, y: -offset.y };
  const { left, top, width, height } = container;
  if (
    left >= canvas.x &&
    top >= canvas.y &&
    left + width <= canvas.x + canvas.width &&
    top + height <= canvas.y + canvas.height
  ) {
    return fit;
  }
  // An overshooting travel curve can clip the row at the canvas edge.
  const slot = getWrappedSlotFromHint({
    ...FIELD_TEXT,
    ...label,
    role,
    item: "disclosure-aperture",
    tokenPath: "text.graphic.data",
    hint: fit,
  });
  return {
    ...identity,
    bounds: getIntersectedStockBounds(slot.availableBounds ?? canvas, canvas),
  };
}

function _getLabels(
  field: Props["field"],
  showValues: boolean,
  color: ReturnType<typeof GraphicThemeHooks.useGraphicTokens>["color"],
) {
  return [
    { name: "label", text: field.label, y: 16, color: color.text },
    ...(showValues
      ? [{ name: "value", text: field.value, y: 46, color: color.textMuted }]
      : []),
  ];
}
