import { SketchedShape } from "../../primitives/SketchedShape";
import { useCappedStroke } from "../../primitives/useCappedStroke/useCappedStroke";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { ConsentPerson } from "./getConsentPeople";
import type { ReactNode } from "react";

type Props = {
  person: ConsentPerson;
  color: string;
  [data: `data-${string}`]: string;
};

/**
 * The arm one of `ReferralPeople` has on a slip or a card, from the shoulder
 * to the edge they hold. Nothing while their hands are free.
 */
export function WorkingArm({
  person: { x, y, hand },
  color,
  ...marks
}: Readonly<Props>): ReactNode {
  const { sketch } = GraphicThemeHooks.useGraphicTokens();
  const strokeWidth = useCappedStroke("emphasis");
  return hand ? (
    <g {...marks} data-hand-x={hand.x} data-hand-y={hand.y}>
      <SketchedShape
        shape={{ kind: "path", d: `M${x} ${y} L${hand.x} ${hand.y}` }}
        profile={sketch.shape}
        fill="none"
        stroke={color}
        strokeWidth={strokeWidth}
        strokeLinecap="round"
      />
    </g>
  ) : undefined;
}
