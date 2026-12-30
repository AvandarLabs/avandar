import { SteadyShape } from "../../primitives/SteadyShape/SteadyShape";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { BLADE_REACH } from "./layout/uncertaintyLayout.constants";
import { UncertaintyText } from "./UncertaintyText";
import type { UncertaintyLayout } from "./layout/getUncertaintyLayout";
import type { ReactNode } from "react";

type Props = {
  layout: UncertaintyLayout;
  /** How far the blade has come down across the ruler. */
  progress: number;
  opacity: number;
};

/** The optional reference: its name and value on top of a vertical blade. */
export function UncertaintyReference({
  layout,
  progress,
  opacity,
}: Readonly<Props>): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  const { reference, referenceX, rulerY } = layout;
  if (!reference || referenceX === undefined) {
    return null;
  }
  const top = rulerY - BLADE_REACH;
  return (
    <g opacity={opacity}>
      <SteadyShape
        shape={{
          kind: "line",
          x1: referenceX,
          y1: top,
          x2: referenceX,
          y2: top + 2 * BLADE_REACH * progress,
        }}
        profile={tokens.sketch.shape}
        data-reference-blade="true"
        stroke={tokens.color.highlight}
        strokeWidth={scales.stroke(tokens.stroke.emphasis)}
      />
      <UncertaintyText text={reference.label} color={tokens.color.highlight} />
      {reference.value ? (
        <UncertaintyText
          text={reference.value}
          color={tokens.color.highlight}
        />
      ) : undefined}
    </g>
  );
}
