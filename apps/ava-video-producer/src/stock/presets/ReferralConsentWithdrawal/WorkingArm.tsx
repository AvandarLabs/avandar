import { SketchedShape } from "../../primitives/SketchedShape";
import { useCappedStroke } from "../../primitives/useCappedStroke/useCappedStroke";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { ConsentPerson } from "./consentPeopleHelpers";
import type { ReactNode } from "react";

type Props = {
  person: ConsentPerson;
  color: string;
  [data: `data-${string}`]: string;
};

/**
 * Where the elbow is on the way to the hand, across and up or down, and the
 * highest it goes over the shoulder.
 */
const ELBOW = { across: 0.7, along: 0.2, highest: 8 };

/**
 * The arm one of `ReferralPeople` has on a slip or a card, from the shoulder
 * to the edge they hold. The elbow goes out first, so an arm that reaches up
 * goes around the head. Nothing while their hands are free.
 */
export function WorkingArm({
  person: { x, y, hand },
  color,
  ...marks
}: Readonly<Props>): ReactNode {
  const { sketch } = GraphicThemeHooks.useGraphicTokens();
  const strokeWidth = useCappedStroke("emphasis");
  const elbow = hand && {
    x: x + ELBOW.across * (hand.x - x),
    y: y + Math.max(-ELBOW.highest, ELBOW.along * (hand.y - y)),
  };
  return hand && elbow ? (
    <g {...marks} data-hand-x={hand.x} data-hand-y={hand.y}>
      <SketchedShape
        shape={{
          kind: "path",
          d: `M${x} ${y} L${elbow.x} ${elbow.y} L${hand.x} ${hand.y}`,
        }}
        profile={sketch.shape}
        fill="none"
        stroke={color}
        strokeWidth={strokeWidth}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </g>
  ) : undefined;
}
