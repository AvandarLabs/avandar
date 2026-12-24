import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { CargoShape } from "../cargoLook/CargoShape";
import { GROUND_Y, RAIL_Y } from "../cargoStage.constants";
import { HoistParcelLine } from "./HoistParcelLine";
import type { HoistLine } from "../getCargoSceneFromFrame";
import type { ReactNode } from "react";

type Props = {
  /** The IDs of the parcels, in the order of their lines. */
  ids: readonly string[];
  lines: readonly HoistLine[];
  /** The end of the rail over the first deck, and the post behind the other. */
  rail: { from: number; to: number };
};

/** A dock crane: a post on the road, a rail, and a line for each parcel. */
export function CargoHoist({ ids, lines, rail }: Readonly<Props>): ReactNode {
  const { inactive } = GraphicThemeHooks.useGraphicTokens().color;
  const { from, to } = rail;
  const frame = `M${from} ${RAIL_Y} H${to} V${GROUND_Y}`;
  const brace = `M${to - 24} ${RAIL_Y} L${to} ${RAIL_Y + 24}`;
  return (
    <>
      <CargoShape
        part="equipment"
        shape={{ kind: "path", d: `${frame} ${brace}` }}
        color={inactive}
      />
      {lines.map((line, index) => {
        return <HoistParcelLine key={ids[index]} id={ids[index]} line={line} />;
      })}
    </>
  );
}
