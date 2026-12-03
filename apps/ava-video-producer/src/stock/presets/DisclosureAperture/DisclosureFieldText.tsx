import { SketchedShape } from "../../primitives/SketchedShape";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { DisclosureCheckedLabel } from "./DisclosureCheckedLabel";
import type { Input } from "./DisclosureAperture.schema";
import type { ReactNode } from "react";

type Props = {
  input: Input;
  fieldIndex: number;
  isCopy: boolean;
};
/**
 * Value visibility follows the authored toggle without changing source or
 * disclosure quantities.
 */
export function DisclosureFieldText({
  input,
  fieldIndex,
  isCopy,
}: Readonly<Props>): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  const prefix = isCopy ? "copies" : "fields";
  return input.showLabels ? (
    <g>
      <DisclosureCheckedLabel
        slotId={`${prefix}.${fieldIndex}.label`}
        localX={34}
        localY={16}
        color={tokens.color.text}
      />
      {input.showValues ? (
        <DisclosureCheckedLabel
          slotId={`${prefix}.${fieldIndex}.value`}
          localX={34}
          localY={46}
          color={tokens.color.textMuted}
        />
      ) : undefined}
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
