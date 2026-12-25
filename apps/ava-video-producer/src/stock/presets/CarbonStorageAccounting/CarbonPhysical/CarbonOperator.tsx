import { Motion } from "../../../../motion";
import { getSteadyProgress } from "../../../primitives/getSteadyProgress/getSteadyProgress";
import { PersonGlyph } from "../../../primitives/PersonGlyph/PersonGlyph";
import { SteadyShape } from "../../../primitives/SteadyShape/SteadyShape";
import { useCappedStroke } from "../../../primitives/useCappedStroke/useCappedStroke";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { CARBON_CUES } from "../carbonCues.constants";
import { CARBON_PLACES } from "../carbonPlaces.constants";
import type { ReactNode } from "react";

const { operator, valve } = CARBON_PLACES;
/** Where the glyph's own hand would hang, seen from the shoulder. */
const REST = { x: operator.x + 9, y: operator.y + 5 };
/** The feet of the glyph, seen from the shoulder. */
const FLOOR = operator.y + 24;
/** The reach at the theme's usual tempo, and the longest it may take. */
const REACH_FRAMES = 10;
const LONGEST_REACH = 19;

/** Where the hand is on its way to the wheel. */
function useHand(frame: number): { x: number; y: number } {
  const motion = GraphicThemeHooks.useGraphicMotion();
  const { contact } = CARBON_CUES;
  const reach = getSteadyProgress({
    frame,
    from: contact - Math.min(motion.scale(REACH_FRAMES), LONGEST_REACH),
    to: contact,
    easing: motion.travel.easing,
  });
  return {
    x: Motion.mix({ t: reach, from: REST.x, to: valve.wheel.x }),
    y: Motion.mix({ t: reach, from: REST.y, to: valve.wheel.y }),
  };
}

/** The operator, whose hand is on the wheel when the valve opens. */
export function CarbonOperator({
  frame,
}: Readonly<{ frame: number }>): ReactNode {
  const { color, sketch } = GraphicThemeHooks.useGraphicTokens();
  const hand = useHand(frame);
  const { x, y, size } = operator;
  return (
    <>
      <SteadyShape
        shape={{ kind: "path", d: `M${x - 14} ${FLOOR} H${x + 34}` }}
        profile={sketch.shape}
        stroke={color.line}
        strokeWidth={useCappedStroke("hairline")}
      />
      <PersonGlyph
        {...{ x, y, size }}
        role="worker"
        color={color.highlight}
        omittedArms="right"
      />
      <g data-operator-arm>
        <SteadyShape
          shape={{ kind: "path", d: `M${x} ${y} L${hand.x} ${hand.y}` }}
          profile={sketch.shape}
          stroke={color.highlight}
          strokeWidth={useCappedStroke("emphasis")}
          strokeLinecap="round"
        />
      </g>
      <circle
        data-operator-hand
        cx={hand.x}
        cy={hand.y}
        r={3}
        fill={color.highlight}
      />
    </>
  );
}
