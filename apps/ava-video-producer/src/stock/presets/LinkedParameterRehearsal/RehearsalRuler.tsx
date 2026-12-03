import { SketchedShape } from "../../primitives/SketchedShape";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { RehearsalCheckedLabel } from "./RehearsalCheckedLabel";
import { RehearsalRulerMaximum } from "./RehearsalRulerMaximum/RehearsalRulerMaximum";
import { RehearsalRulerMinimum } from "./RehearsalRulerMinimum/RehearsalRulerMinimum";
import { RehearsalRulerTitle } from "./RehearsalRulerTitle/RehearsalRulerTitle";
import { RehearsalRulerUnitLabel } from "./RehearsalRulerUnitLabel/RehearsalRulerUnitLabel";
import type { ReactNode } from "react";

type Props = {
  slotPrefix: string;
  value: number;
  y: number;
};
/** Each numeric lane owns a fixed range, label, unit and current-value slot. */
export function RehearsalRuler({
  slotPrefix,
  value,
  y,
}: Readonly<Props>): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  return (
    <g>
      <RehearsalRulerTitle slotId={`${slotPrefix}.label`} />
      <SketchedShape
        shape={{
          kind: "path",
          d: `M380 ${y} H650 M380 ${y - 7} V${y + 7} M650 ${y - 7} V${y + 7}`,
        }}
        profile={tokens.sketch.shape}
        stroke={tokens.color.line}
        strokeWidth={scales.stroke(tokens.stroke.default)}
      />
      <RehearsalRulerMinimum slotId={`${slotPrefix}.min`} tokens={tokens} />
      <RehearsalRulerMaximum slotId={`${slotPrefix}.max`} tokens={tokens} />
      <RehearsalRulerUnitLabel slotId={`${slotPrefix}.unit`} tokens={tokens} />
      <RehearsalCheckedLabel
        slotId={`${slotPrefix}.value`}
        text={String(value)}
      />
    </g>
  );
}
