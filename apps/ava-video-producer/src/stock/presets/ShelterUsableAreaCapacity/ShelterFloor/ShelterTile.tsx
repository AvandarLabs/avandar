import { SteadyRect } from "../../../primitives/SteadyShape/SteadyRect";
import { useCappedStroke } from "../../../primitives/useCappedStroke/useCappedStroke";
import { Figure } from "../AccountTable/Figure";
import { FLOOR_ROLES } from "../AccountTable/roles.constants";
import { FLOOR } from "../shelterPlaces.constants";
import type { FitTextSize } from "../../../primitives/FitText/wrapTextToLines";
import type { Input } from "../ShelterUsableAreaCapacity.schema";
import type { AreaPaint } from "../useShelterPaints";
import type { ReactNode } from "react";

type Props = {
  tile: Input["floorTiles"][number];
  /** The tile's place in the input. */
  index: number;
  areaPerTile: number;
  fontSize: FitTextSize;
  paint: AreaPaint;
};

/** One tile of the floor with the number of its role. It never moves. */
export function ShelterTile({
  tile: { id, column, row, role },
  index,
  areaPerTile,
  fontSize,
  paint: { fill, line, ink },
}: Readonly<Props>): ReactNode {
  const strokeWidth = useCappedStroke("hairline");
  const { tileWidth: width, tileHeight: height } = FLOOR;
  const x = FLOOR.x + column * width;
  const y = FLOOR.y + row * height;
  return (
    <g>
      <SteadyRect
        data-floor-tile={id}
        data-role={role}
        data-usable-area={role === "sleeping" ? areaPerTile : 0}
        {...{ x, y, width, height, fill, strokeWidth }}
        stroke={line}
      />
      <Figure
        figure={String(FLOOR_ROLES.indexOf(role) + 1)}
        x={x + width / 2}
        middle={y + height / 2}
        anchor="middle"
        color={ink}
        {...{ width, fontSize }}
        fit={{
          slotId: `floorTiles.${id}.role`,
          fieldPath: ["floorTiles", index, "role"],
          container: {
            ...{ left: x, top: y, width, height },
            radius: 0,
            stroke: strokeWidth / 2,
          },
        }}
      />
    </g>
  );
}
