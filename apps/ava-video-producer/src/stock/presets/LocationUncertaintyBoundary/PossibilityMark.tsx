import { useCardInk } from "../../primitives/RoomyLabel/useCardInk";
import { SteadyShape } from "../../primitives/SteadyShape/SteadyShape";
import { useCappedStroke } from "../../primitives/useCappedStroke/useCappedStroke";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { ReactNode } from "react";

type Props = {
  districtId: string;
  /** The middle of its cell. */
  x: number;
  y: number;
  isPossible: boolean;
};

/** A tick for a possible district, a dash for one ruled out. */
export function PossibilityMark({
  districtId,
  x,
  y,
  isPossible,
}: Readonly<Props>): ReactNode {
  const { color, sketch } = GraphicThemeHooks.useGraphicTokens();
  const cardInk = useCardInk("surface");
  const strokeWidth = useCappedStroke("default");
  return (
    <g data-possibility={districtId} data-is-possible={isPossible}>
      <SteadyShape
        shape={{
          kind: "path",
          d: isPossible ? `M${x - 7} ${y}l5 5 9-10` : `M${x - 6} ${y}h12`,
        }}
        profile={sketch.shape}
        stroke={cardInk ?? (isPossible ? color.positive : color.textMuted)}
        strokeWidth={strokeWidth}
      />
    </g>
  );
}
