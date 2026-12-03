import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { SceneLabel } from "./SceneLabel";
import { getStormwaterVolumes } from "./StormwaterStorageSpillTextGeometry";
import type { Input } from "./StormwaterStorageSpill.schema";
import type { ReactNode } from "react";

type Props = { input: Input; frame: number };

/** All supplied inflow remains in the four explicit destinations. */
export function WaterEquation({ input, frame }: Readonly<Props>): ReactNode {
  const motion = GraphicThemeHooks.useGraphicMotion();
  const { overflow } = getStormwaterVolumes(input);
  return (
    <g>
      <g
        data-overflow="quantity"
        data-quantity={overflow}
        opacity={motion.reveal(frame, 108)}
      >
        {input.showBalance ? <SceneLabel slotId="balance" /> : undefined}
      </g>
    </g>
  );
}
