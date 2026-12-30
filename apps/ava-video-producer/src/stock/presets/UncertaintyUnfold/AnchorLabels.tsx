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
 * band has reached them. A bound on an end of the ruler shares that end's
 * number, which is there from the opening in the ruler's own color.
 */
export function AnchorLabels({
  anchors,
  boundOpacity,
}: Readonly<Props>): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  return (
    <>
      {anchors.map(({ kind, value, roles, leader }) => {
        const isWaitingEnd = kind === "end" && boundOpacity === 0;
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
            <g opacity={kind === "bound" ? boundOpacity : 1}>
              <UncertaintyText
                text={value}
                color={isWaitingEnd ? tokens.color.textMuted : undefined}
              />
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
