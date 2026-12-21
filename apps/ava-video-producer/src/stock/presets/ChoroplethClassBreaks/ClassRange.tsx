import { LabelSlots } from "../../primitives/LabelSlots/LabelSlots";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { TextFitContainer } from "../../textFit/textFit.types";
import type { ReactNode } from "react";

type Props = {
  index: number;
  container: TextFitContainer;
  lower: number;
  upper: number;
  y: number;
  color: string;
  isFinal: boolean;
};
/** A colored range has an explicit final-inclusive endpoint. */
export function ClassRange({
  index,
  container,
  lower,
  upper,
  y,
  color,
  isFinal,
}: Readonly<Props>): ReactNode {
  const { sketch } = GraphicThemeHooks.useGraphicTokens();
  return (
    <g>
      <rect x={554} y={y - 10} width={10} height={10} fill={color} />
      <LabelSlots
        fits={[
          {
            slotId: `schemes.${index}.${isFinal ? "upper" : "lower"}`,
            fieldPath: ["schemes", index, "breaks"],
            container,
            unsupportedGeometry: sketch.box.roughness ? "rough-box" : undefined,
          },
        ]}
        labels={[
          [`[${lower}, ${upper}${isFinal ? "]" : ")"}`, 574, y, 326, 12, 2],
        ]}
      />
    </g>
  );
}
