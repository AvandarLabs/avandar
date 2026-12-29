import { isDefined } from "@avandar/utils";
import { SteadyShape } from "../../primitives/SteadyShape/SteadyShape";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { RULER } from "./layout/uncertaintyLayout.constants";
import { UncertaintyText } from "./UncertaintyText";
import type { UncertaintyLayout } from "./layout/getUncertaintyLayout";
import type { ReactNode } from "react";

type Props = { layout: UncertaintyLayout };

/** The fixed ruler with its end numbers and unit, and what it measures. */
export function UncertaintyRuler({ layout }: Readonly<Props>): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  const { rulerY, context, title, axisMin, axisMax, unit } = layout;
  const { left, right } = RULER;
  const ends = `M${left} ${rulerY - 12} V${rulerY + 12} M${right} ${rulerY - 12} V${rulerY + 12}`;
  return (
    <>
      <UncertaintyText text={context} color={tokens.color.textMuted} />
      <UncertaintyText text={title} />
      <SteadyShape
        shape={{ kind: "path", d: `M${left} ${rulerY} H${right} ${ends}` }}
        profile={tokens.sketch.shape}
        stroke={tokens.color.line}
        strokeWidth={scales.stroke(tokens.stroke.default)}
      />
      {[axisMin, axisMax].filter(isDefined).map((end) => {
        return (
          <UncertaintyText
            key={end.slotId}
            text={end}
            color={tokens.color.textMuted}
          />
        );
      })}
      <UncertaintyText text={unit} color={tokens.color.textMuted} />
    </>
  );
}
