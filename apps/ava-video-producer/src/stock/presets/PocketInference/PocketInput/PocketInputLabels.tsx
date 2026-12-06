import { FitText } from "../../../primitives/FitText/FitText";
import type { TextFitContainer } from "../../../textFit/textFit.types";
import type { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { Input } from "../PocketInference.schema";
import type { ReactNode } from "react";

/** The input's label over its supplied text, inside the writing area. */
function _createInputLabels({
  input,
  y,
  color,
}: Readonly<{
  input: Input;
  y: number;
  color: ReturnType<typeof GraphicThemeHooks.useGraphicTokens>["color"];
}>) {
  return [
    {
      field: "label",
      text: input.input.label,
      y: y + 16,
      maxLines: 1,
      color: color.textMuted,
    },
    {
      field: "text",
      text: input.input.text,
      y: y + 38,
      maxLines: 4,
      color: color.text,
    },
  ];
}

/** Paints the supplied copy inside the travelling input card. */
export function PocketInputLabels({
  input,
  y,
  color,
  container,
}: Readonly<{
  input: Input;
  y: number;
  color: ReturnType<typeof GraphicThemeHooks.useGraphicTokens>["color"];
  container: TextFitContainer;
}>): ReactNode {
  const labels = _createInputLabels({ input, y, color });
  return (
    <>
      {labels.map(({ field, ...label }) => {
        return (
          <FitText
            key={label.y}
            {...label}
            fit={{
              slotId: `input.${field}`,
              fieldPath: ["input", field],
              container,
            }}
            x={214}
            width={532}
            fontSize={12}
            normalizeWhitespace
            breakLongWords
          />
        );
      })}
    </>
  );
}
