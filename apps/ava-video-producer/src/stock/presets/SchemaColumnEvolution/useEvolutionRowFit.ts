import { measureSlotForPaint } from "../../textFit/measureSlotForPaint";
import { getWrappedSlotFromHint } from "../../textFit/textFitSlotHelpers";
import { useTextFitCollector } from "../../textFit/useTextFitCollector";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { LabelSlots } from "../../primitives/LabelSlots/LabelSlots";
import type { TextFitHint } from "../../textFit/textFit.types";

type Options = {
  labels: Parameters<typeof LabelSlots>[0]["labels"];
  fieldPrefix: Array<string | number>;
  isMissing: boolean;
  x: number;
  y: number;
  offsetY: number;
  expansion: number;
};

const ROW_FIELDS = ["label", "id", "recordedValue", "addedValue"] as const;

/** Checks the row at its current horizontal and vertical position. */
export function useEvolutionRowFit(
  options: Readonly<Options>,
): TextFitHint[] | undefined {
  const collector = useTextFitCollector();
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  const radius = scales.corner(tokens.corner.chip);
  const unsupportedGeometry = tokens.sketch.box.roughness
    ? "rough-pill"
    : undefined;
  const fits = options.labels.map<TextFitHint | undefined>(
    ([text, x, y, width, fontSize, maxLines], index) => {
      const field = ROW_FIELDS[index];
      const slotId = [...options.fieldPrefix, field].join(".");
      const fieldPath =
        field === "addedValue" && options.isMissing
          ? ["fields", "missingLabel"]
          : [...options.fieldPrefix, field];
      const slot = getWrappedSlotFromHint({
        text,
        x,
        y: y + options.offsetY,
        width,
        maxLines,
        item: "schema-column-evolution",
        tokenPath: "text.graphic.data",
        role: tokens.text.graphic.data,
        fontSize,
        normalizeWhitespace: true,
        breakLongWords: true,
        hint: {
          slotId,
          fieldPath,
          container: _getRowContainer(options, field === "addedValue", radius),
          unsupportedGeometry,
        },
      });
      const measured = measureSlotForPaint({ collector, slot });
      return measured ? { slotId, skip: true } : undefined;
    },
  );
  return fits.every(_isMeasuredFit) ? fits : undefined;
}

function _getRowContainer(
  options: Readonly<Options>,
  isAdded: boolean,
  radius: number,
) {
  return {
    left: options.x,
    top: options.y + options.offsetY,
    // Added text holds its position while its backdrop opens.
    width: isAdded ? 780 : 520 + 260 * options.expansion,
    height: 60,
    radius,
    stroke: 0.5,
  };
}

function _isMeasuredFit(fit: TextFitHint | undefined): fit is TextFitHint {
  return fit !== undefined;
}
