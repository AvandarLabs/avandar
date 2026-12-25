import { SteadyShape } from "../../../primitives/SteadyShape/SteadyShape";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { PlaceKey } from "../PlaceKey/PlaceKey";
import type { CoordinationLook } from "../coordinationLook/useCoordinationLook";
import type { StagePoint } from "../coordinationPlan/coordinationPlan.types";
import type { ReactNode } from "react";

type Props = {
  /** The row's team, as an index into the authored teams. */
  teamIndex: number;
  placeIndex: number;

  /** The path of the arrow from the marker to the key. */
  arrow: string;
  center: StagePoint;
  look: CoordinationLook;
};

/** The arrow to the key of the place where a team is assigned. */
export function RowPlace({
  teamIndex,
  placeIndex,
  arrow,
  center,
  look,
}: Readonly<Props>): ReactNode {
  const { sketch } = GraphicThemeHooks.useGraphicTokens();
  return (
    <>
      <SteadyShape
        shape={{ kind: "path", d: arrow }}
        profile={sketch.shape}
        stroke={look.places[placeIndex].line}
        strokeWidth={look.lines.thin}
      />
      <PlaceKey
        {...{ ...center, look, placeIndex, part: "data-assignment-key" }}
        slotId={`teams.${teamIndex}.assignmentKey`}
        fieldPath={["teams", teamIndex]}
      />
    </>
  );
}
