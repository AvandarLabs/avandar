import { Motion } from "../../../../motion";
import { PersonGlyph } from "../../../primitives/PersonGlyph/PersonGlyph";
import { SteadyShape } from "../../../primitives/SteadyShape/SteadyShape";
import { useCappedStroke } from "../../../primitives/useCappedStroke/useCappedStroke";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { AQUIFER_PLACES } from "../aquiferPlaces.constants";
import { PlannerArm } from "./PlannerArm";
import type { ReactNode } from "react";

type Props = {
  accent: string;
  /** The share of the request that is approved so far, from 0 to 1. */
  share: number;
  /** How far the hand has come to the knob. */
  reach: number;
};

const { column, planner } = AQUIFER_PLACES;
const KNOB = { x: column.x + column.width + 8, radius: 7 };
/** Where the glyph's own hand would hang. */
const REST = { x: planner.x - 10, y: planner.y + 5 };
/** The feet of the glyph. */
const FLOOR = planner.y + 26;

/** The planner, whose hand sets the approved share and stays on the knob. */
export function AllocationPlanner({
  accent,
  share,
  reach,
}: Readonly<Props>): ReactNode {
  const { color, sketch } = GraphicThemeHooks.useGraphicTokens();
  const knobY = column.bottom - (column.bottom - column.top) * share;
  const hand = {
    x: Motion.mix({ t: reach, from: REST.x, to: KNOB.x }),
    y: Motion.mix({ t: reach, from: REST.y, to: knobY }),
  };
  const { x, y, size } = planner;
  return (
    <>
      <SteadyShape
        shape={{ kind: "path", d: `M${x - 16} ${FLOOR} H${x + 34}` }}
        profile={sketch.shape}
        stroke={color.line}
        strokeWidth={useCappedStroke("hairline")}
      />
      <PersonGlyph
        {...{ x, y, size }}
        role="worker"
        color={color.highlight}
        omittedArms="left"
      />
      <circle
        data-approval-knob="true"
        cx={KNOB.x}
        cy={knobY}
        r={KNOB.radius}
        fill={accent}
      />
      <PlannerArm {...{ hand }} />
    </>
  );
}
