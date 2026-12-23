import { SteadyShape } from "../../primitives/SteadyShape/SteadyShape";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { UncertaintyText } from "./UncertaintyText";
import type { UncertaintyLayout } from "./layout/getUncertaintyLayout";
import type { ReactNode } from "react";

type Props = {
  anchors: UncertaintyLayout["anchors"];
  /** Strength of everything that names a bound. */
  boundOpacity: number;
};

/**
 * The estimate's value from the opening on, and both bounds' values once the
 * band has reached them.
 */
export function AnchorLabels({
  anchors,
  boundOpacity,
}: Readonly<Props>): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  return (
    <>
      {anchors.map(({ isPoint, value, roles, leader }) => {
        return (
          <g key={value.slotId}>
            {leader ? (
              <SteadyShape
                shape={{
                  kind: "line",
                  x1: leader.x,
                  y1: leader.top,
                  x2: leader.x,
                  y2: leader.bottom,
                }}
                profile={tokens.sketch.shape}
                data-value-leader="true"
                stroke={tokens.color.line}
                strokeWidth={scales.stroke(tokens.stroke.hairline)}
              />
            ) : undefined}
            <g opacity={isPoint ? 1 : boundOpacity}>
              <UncertaintyText text={value} />
            </g>
            {roles ? (
              <g opacity={boundOpacity}>
                <UncertaintyText text={roles} color={tokens.color.textMuted} />
              </g>
            ) : undefined}
          </g>
        );
      })}
    </>
  );
}
