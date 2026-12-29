import { SteadyShape } from "../../primitives/SteadyShape/SteadyShape";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { ReactNode } from "react";

type Props = { hasDrawer: boolean };
/** Saved impressions sit in a local drawer or a labeled margin recess. */
export function RevisionDrawer({ hasDrawer }: Readonly<Props>): ReactNode {
  const { atomic } = GraphicThemeHooks.useGraphicTheme();
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  return (
    <g>
      {hasDrawer ? (
        <SteadyShape
          shape={{ kind: "path", d: "M30 385 V582 H930 V385 M30 390 H930" }}
          profile={tokens.sketch.shape}
          data-storage-drawer="true"
          fill="none"
          stroke={tokens.color.line}
          strokeWidth={scales.stroke(tokens.stroke.default)}
        />
      ) : (
        <SteadyShape
          shape={{ kind: "path", d: "M30 382 V582 H930" }}
          profile={tokens.sketch.shape}
          data-storage-recess="true"
          fill="none"
          stroke={tokens.color.line}
          strokeWidth={scales.stroke(tokens.stroke.hairline)}
          strokeDasharray={atomic.dash.medium.join(" ")}
        />
      )}
    </g>
  );
}
