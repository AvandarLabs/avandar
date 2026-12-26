import { INSTRUCTION_CARD } from "../pocketCards";
import { usePocketDeviceContainer } from "../pocketEnclosureHelpers";
import { PocketFitText } from "../PocketFitText";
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
      bottom: y + 24,
      color: color.textMuted,
    },
    {
      field: "text",
      text: input.input.text,
      y: y + 38,
      maxLines: 4,
      bottom: y + INSTRUCTION_CARD.height - 5,
      color: color.text,
    },
  ];
}

/** Paints the supplied copy inside the instruction's card. */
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
  const device = usePocketDeviceContainer(input.deviceShape);
  const containers = [container, device];
  const labels = _createInputLabels({ input, y, color });
  return (
    <>
      {labels.map(({ field, ...label }) => {
        return (
          <PocketFitText
            key={label.y}
            {...label}
            fieldPath={["input", field]}
            containers={containers}
            x={214}
            width={532}
          />
        );
      })}
    </>
  );
}
