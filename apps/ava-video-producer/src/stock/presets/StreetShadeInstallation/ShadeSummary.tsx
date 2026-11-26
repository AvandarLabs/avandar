import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { SceneLabel } from "./SceneLabel";
import type { Input } from "./StreetShadeInstallation.schema";
import type { ReactNode } from "react";

type Props = { input: Input; frame: number };

/** Resolved quantities retain their supplied denominator and copy. */
export function ShadeSummary({ input, frame }: Readonly<Props>): ReactNode {
  const motion = GraphicThemeHooks.useGraphicMotion();
  const total = input.zones.reduce((sum, zone) => {
    return sum + zone.areaM2;
  }, 0);
  const shaded =
    input.zones.reduce((sum, zone) => {
      return sum + zone.existingShadeM2;
    }, 0) +
    input.installations.reduce((sum, item) => {
      return sum + item.addedShadeM2;
    }, 0);
  return (
    <g>
      <g
        data-shaded="total"
        data-quantity={shaded}
        data-denominator={total}
        opacity={motion.reveal(frame, 108)}
      >
        {input.showAreaBalance ? (
          <SceneLabel slotId="areaBalance" />
        ) : undefined}
      </g>
      <SceneLabel slotId="copy.disclaimer" />
    </g>
  );
}
