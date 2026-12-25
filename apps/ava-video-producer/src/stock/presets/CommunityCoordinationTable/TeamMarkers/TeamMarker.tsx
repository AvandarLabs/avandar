import { SteadyRect } from "../../../primitives/SteadyShape/SteadyRect";
import { SteadyShape } from "../../../primitives/SteadyShape/SteadyShape";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { KeyText } from "../KeyText/KeyText";
import type { Input } from "../CommunityCoordinationTable.schema";
import type { StagePoint } from "../coordinationPlan/coordinationPlan.types";
import type { ReactNode } from "react";

type Props = StagePoint & {
  teamId: string;

  /** The team's position in the authored list, which is its number. */
  teamIndex: number;
  markerStyle: Input["markerStyle"];

  /** Whether it already stands at the place it was moved to. */
  isMoved: boolean;
  stroke: string;
  strokeWidth: number;
  surface: string;
  ink: string;
};

/** The largest number that stays inside a marker. */
const NUMBER_CAP = 12.5;

/** Finds the face of a marker: the cloth of a flag, or the whole piece. */
function _getBox({
  x,
  y,
  isFlag,
}: Readonly<StagePoint & { isFlag: boolean }>): Readonly<
  StagePoint & { width: number; height: number }
> {
  return isFlag
    ? { x: x - 6, y: y - 9, width: 13, height: 16 }
    : { x: x - 7, y: y - 9, width: 14, height: 18 };
}

/** A team's numbered marker: a wooden piece, or a flag on its pole. */
export function TeamMarker({
  x,
  y,
  teamId,
  teamIndex,
  markerStyle,
  isMoved,
  stroke,
  strokeWidth,
  surface,
  ink,
}: Readonly<Props>): ReactNode {
  const { sketch, corner } = GraphicThemeHooks.useGraphicTokens();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  const isFlag = markerStyle === "flags";
  const box = _getBox({ x, y, isFlag });
  const radius = isFlag ? 0 : scales.corner(corner.chip);
  const paint = { fill: surface, stroke, strokeWidth };
  const flag = `M${box.x} ${y + 9} V${box.y} H${x + 7} V${y + 7} H${box.x}`;
  return (
    <g data-team={teamId} data-team-moved={isMoved} data-x={x} data-y={y}>
      {isFlag ? (
        <SteadyShape
          shape={{ kind: "path", d: flag }}
          profile={sketch.shape}
          {...paint}
        />
      ) : (
        <SteadyRect {...box} {...paint} rx={radius} />
      )}
      <KeyText
        part="data-team-key"
        middle={{ x, y: y - 1 }}
        cap={NUMBER_CAP}
        color={ink}
        frame={{ ...box, radius, line: strokeWidth }}
        slotId={`teams.${teamIndex}.ordinal`}
        fieldPath={["teams", teamIndex]}
      >
        {String(teamIndex + 1)}
      </KeyText>
    </g>
  );
}
