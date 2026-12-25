import { Motion } from "../../../../motion";
import { SteadyShape } from "../../../primitives/SteadyShape/SteadyShape";
import { useCappedStroke } from "../../../primitives/useCappedStroke/useCappedStroke";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { useDoorFills } from "./useDoorFills";
import type { ServiceEntranceLayout } from "../getServiceAccessLayout/getServiceAccessLayout";
import type { EntranceInk } from "../useEntranceInks/useEntranceInks";
import type { ReactNode } from "react";

type Props = {
  entrance: ServiceEntranceLayout;
  ink: EntranceInk;
  /** From closed at 0 to folded against the wall at 1. */
  opening: number;
};

/** The room around the leaf in its frame. */
const LEAF_GAP = 6;
/** How wide the leaf still looks when it is folded against the wall. */
const FOLDED_WIDTH = 1;
/** How much the near edge of the leaf comes down as it swings. */
const SWING_DROP = 10;

/** The door itself. It swings open on the side away from the way up. */
export function ServiceDoorLeaf({
  entrance: { id, door },
  ink,
  opening,
}: Readonly<Props>): ReactNode {
  const { sketch } = GraphicThemeHooks.useGraphicTokens();
  const fills = useDoorFills();
  const strokeWidth = useCappedStroke("hairline");
  const { left, right, top, threshold } = door;
  const hingeX = right - LEAF_GAP;
  const leafX = Motion.mix({
    t: opening,
    from: left + LEAF_GAP,
    to: hingeX - FOLDED_WIDTH,
  });
  const leafTop = top + LEAF_GAP;
  return (
    <SteadyShape
      data-door={id}
      shape={{
        kind: "path",
        d: `M${hingeX} ${leafTop} L${leafX} ${leafTop + SWING_DROP * opening} V${threshold} H${hingeX} Z`,
      }}
      profile={sketch.shape}
      fill={fills.leaf}
      stroke={ink.color}
      strokeOpacity={ink.opacity}
      strokeWidth={strokeWidth}
    />
  );
}
