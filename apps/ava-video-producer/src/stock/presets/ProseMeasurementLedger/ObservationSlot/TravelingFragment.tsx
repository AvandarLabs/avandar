import { getUncertifiedMotionEasingFromTheme } from "../../../primitives/getUncertifiedMotionEasingFromTheme";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { ObservationTravelLabel } from "./ObservationTravelLabel";
import type { getObservationSlotFromFrame } from "../getObservationSlotFromFrame";
import type { ReactNode } from "react";

type Props = {
  scene: ReturnType<typeof getObservationSlotFromFrame>;
};

/** The selected text on its way to the slot, with its role's caption. */
export function TravelingFragment({ scene }: Readonly<Props>): ReactNode {
  const theme = GraphicThemeHooks.useGraphicTheme();
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const valueBounds = { x: scene.x, y: scene.y - 18, width: 244, height: 70 };
  // Certified travel stays between the endpoints even between sampled frames.
  const motionDiagnostic = getUncertifiedMotionEasingFromTheme({
    theme,
    kinds: ["travel"],
    neighbors: [],
  });
  return (
    <g opacity={scene.opacity}>
      <rect
        data-transfer-role={scene.role}
        {...valueBounds}
        fill={tokens.color.surface}
        fillOpacity={scene.progress * theme.atomic.opacity["70"]}
      />
      <g opacity={scene.movingCaptionOpacity}>
        <ObservationTravelLabel
          scene={scene}
          kind="caption"
          motionDiagnostic={motionDiagnostic}
        />
      </g>
      <ObservationTravelLabel
        scene={scene}
        kind="value"
        bounds={valueBounds}
        motionDiagnostic={motionDiagnostic}
      />
    </g>
  );
}
