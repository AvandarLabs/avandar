import { Motion } from "../../../../motion";
import { PersonGlyph } from "../../../primitives/PersonGlyph/PersonGlyph";
import { SteadyShape } from "../../../primitives/SteadyShape/SteadyShape";
import { useCappedStroke } from "../../../primitives/useCappedStroke/useCappedStroke";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { STORMWATER_PLACES } from "../stormwaterPlaces.constants";
import { OutletWheel } from "./OutletWheel";
import type { ReactNode } from "react";

type Props = {
  /** How far the wheel is turned, from 0 to 1. */
  turning: number;
  accent: string;
  quietColor: string;
};

const { operator, wheel } = STORMWATER_PLACES;
/** Where the handle is on the wheel, in degrees from straight ahead. */
const TURN = { from: 145, to: 260 };
const HAND_RADIUS = 3.5;

/** The place of the wheel's handle for a spill to the right. */
function _getHandlePlace(turning: number): { x: number; y: number } {
  const angle = (Motion.mix({ t: turning, ...TURN }) * Math.PI) / 180;
  return {
    x: wheel.x + wheel.radius * Math.cos(angle),
    y: wheel.y + wheel.radius * Math.sin(angle),
  };
}

/** The person and the wheel, placed for a spill to the right. */
export function OperatorAtWheel({
  turning,
  accent,
  quietColor,
}: Readonly<Props>): ReactNode {
  const { sketch } = GraphicThemeHooks.useGraphicTokens();
  const armWidth = useCappedStroke("emphasis");
  const hand = _getHandlePlace(turning);
  return (
    <>
      <OutletWheel handle={hand} color={quietColor} />
      <g data-operator>
        {/* The glyph carries its toolbox on its right, where the wheel is. */}
        <g transform={`translate(${2 * operator.x} 0) scale(-1 1)`}>
          <PersonGlyph
            {...operator}
            role="worker"
            color={accent}
            omittedArms="left"
          />
        </g>
        <SteadyShape
          shape={{
            kind: "path",
            d: `M${operator.x} ${operator.y} L${hand.x} ${hand.y}`,
          }}
          profile={sketch.shape}
          stroke={accent}
          strokeWidth={armWidth}
          strokeLinecap="round"
        />
      </g>
      <circle
        data-hand="contact"
        cx={hand.x}
        cy={hand.y}
        r={HAND_RADIUS}
        fill={accent}
      />
    </>
  );
}
