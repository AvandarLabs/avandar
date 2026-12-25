import { Motion } from "../../../motion";
import { PersonGlyph } from "../../primitives/PersonGlyph/PersonGlyph";
import { SteadyRect } from "../../primitives/SteadyShape/SteadyRect";
import { SteadyShape } from "../../primitives/SteadyShape/SteadyShape";
import { useCappedStroke } from "../../primitives/useCappedStroke/useCappedStroke";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { HABITAT_PLACES } from "./habitatPlaces.constants";
import type { ReactNode } from "react";

type Props = {
  /** How far the hand has come to the control. */
  reach: number;
};

const { size: side, ...corner } = HABITAT_PLACES.control;
const CONTROL = { ...corner, width: side, height: side };
const { x, y, size } = HABITAT_PLACES.planner;
/** Where the glyph's own hand would hang. */
const REST = { x: x + 9, y: y + 5 };
const HOLD = { x: CONTROL.x + side / 2, y: CONTROL.y + side / 2 };
const HAND_RADIUS = 3;

/** The planner, whose hand sets the control for the strip. */
export function PlannerControl({ reach }: Readonly<Props>): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const { surface, highlight } = tokens.color;
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  const handX = Motion.mix({ t: reach, from: REST.x, to: HOLD.x });
  const handY = Motion.mix({ t: reach, from: REST.y, to: HOLD.y });
  return (
    <>
      <PersonGlyph
        {...{ x, y, size }}
        role="worker"
        color={highlight}
        omittedArms="right"
      />
      <g data-plan-control>
        <SteadyRect
          {...CONTROL}
          rx={scales.corner(tokens.corner.cell)}
          fill={surface}
          stroke={highlight}
          strokeWidth={useCappedStroke("hairline")}
        />
      </g>
      <SteadyShape
        shape={{ kind: "path", d: `M${x} ${y} L${handX} ${handY}` }}
        profile={tokens.sketch.shape}
        stroke={highlight}
        strokeWidth={useCappedStroke("emphasis")}
        strokeLinecap="round"
      />
      <circle
        data-plan-hand
        cx={handX}
        cy={handY}
        r={HAND_RADIUS}
        fill={highlight}
      />
    </>
  );
}
