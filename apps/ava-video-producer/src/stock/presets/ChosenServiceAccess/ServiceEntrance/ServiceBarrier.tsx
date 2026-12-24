import { SteadyShape } from "../../../primitives/SteadyShape/SteadyShape";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { Input } from "../ChosenServiceAccess.schema";
import type { ServiceBarrierPose } from "../getServiceBarrierPose";
import type { EntranceInk } from "../useEntranceInks/useEntranceInks";
import type { ReactNode } from "react";

type Props = {
  id: string;
  accessChange: Input["accessChange"];
  pose: ServiceBarrierPose;
  ink: EntranceInk;
  isChosen: boolean;
};

const HANDLE_RADIUS = 3;

/** The folded ramp at a step, or the block in front of a level door. */
export function ServiceBarrier({
  id,
  accessChange,
  pose: { path, handle },
  ink: { color, opacity, strokeWidth },
  isChosen,
}: Readonly<Props>): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const line = { stroke: color, strokeOpacity: opacity, strokeWidth };
  return (
    <>
      <SteadyShape
        data-barrier={id}
        data-barrier-selected={isChosen}
        shape={{ kind: "path", d: path }}
        profile={tokens.sketch.shape}
        fill={accessChange === "unfold-ramp" ? "none" : tokens.color.surface}
        {...line}
      />
      <circle
        data-barrier-handle={id}
        cx={handle.x}
        cy={handle.y}
        r={HANDLE_RADIUS}
        fill={tokens.color.ground}
        {...line}
      />
    </>
  );
}
