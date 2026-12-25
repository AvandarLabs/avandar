import { SteadyShape } from "../../primitives/SteadyShape/SteadyShape";
import { useCappedStroke } from "../../primitives/useCappedStroke/useCappedStroke";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { getMeetingFromInput } from "./getMeetingFromInput";
import { REUNION_PLACES } from "./reunionPlaces.constants";
import type { Input } from "./VoluntaryFamilyReunion.schema";
import type { ReactNode } from "react";

const { ground, line, canopy } = REUNION_PLACES;

/** The line with its two posts, and the cords the canopy hangs from. */
function _getSupports({
  left,
  right,
}: Readonly<{ left: number; right: number }>): string {
  const cord = (right - left) / 4;
  const slope = (canopy.eaves + canopy.ridge) / 2;
  return [
    `M${line.left} ${ground} V${line.y} H${line.right} V${ground}`,
    `M${canopy.middle - cord} ${line.y} V${slope}`,
    `M${canopy.middle + cord} ${line.y} V${slope}`,
  ].join(" ");
}

/**
 * The place where the groups meet: a canopy without walls that hangs between
 * two posts far outside everybody's way, so that nobody walks through a wall.
 */
export function MeetingPlace({ input }: Readonly<{ input: Input }>): ReactNode {
  const { color, sketch } = GraphicThemeHooks.useGraphicTokens();
  const { left, right } = getMeetingFromInput(input).canopy;
  const outline = {
    profile: sketch.shape,
    stroke: color.line,
    strokeWidth: useCappedStroke("default"),
  };
  return (
    <>
      <SteadyShape
        {...outline}
        shape={{ kind: "path", d: `M${line.left} ${ground} H${line.right}` }}
      />
      <g data-meeting-support>
        <SteadyShape
          {...outline}
          shape={{ kind: "path", d: _getSupports({ left, right }) }}
        />
      </g>
      <g data-meeting-roof>
        <SteadyShape
          {...outline}
          shape={{
            kind: "path",
            d: `M${left} ${canopy.eaves} L${canopy.middle} ${canopy.ridge} L${right} ${canopy.eaves} Z`,
          }}
          fill={color.surface}
          strokeLinejoin="round"
        />
      </g>
    </>
  );
}
