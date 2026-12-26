import { SteadyShape } from "../../../primitives/SteadyShape/SteadyShape";
import { useCappedStroke } from "../../../primitives/useCappedStroke/useCappedStroke";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { makeFloorOutlineFromTiles } from "../makeFloorOutlineFromTiles";
import { SHELTER_CUES } from "../shelterCues.constants";
import { ShelterTile } from "./ShelterTile";
import type { FitTextSize } from "../../../primitives/FitText/wrapTextToLines";
import type { Input } from "../ShelterUsableAreaCapacity.schema";
import type { ShelterPaints } from "../useShelterPaints";
import type { ReactNode } from "react";

type Props = {
  input: Input;
  frame: number;
  fontSize: FitTextSize;
  paints: ShelterPaints;
};

/**
 * The plan. Its tiles stay where they are and keep their numbers. Sleeping
 * tiles are painted last, so that no quiet edge lies on theirs.
 */
export function ShelterFloor({
  input: { areaPerTile, floorTiles, keepGrossOutline },
  frame,
  fontSize,
  paints,
}: Readonly<Props>): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const outlineWidth = useCappedStroke("default");
  const renderTiles = (isSleeping: boolean): ReactNode => {
    return floorTiles.map((tile, index) => {
      return (tile.role === "sleeping") === isSleeping ? (
        <ShelterTile
          key={tile.id}
          {...{ tile, index, areaPerTile, fontSize }}
          paint={isSleeping ? paints.sleeping : paints.other}
        />
      ) : undefined;
    });
  };
  return (
    <g>
      {keepGrossOutline || frame < SHELTER_CUES.outlineOff ? (
        <g data-gross-outline="">
          <SteadyShape
            shape={{ kind: "path", d: makeFloorOutlineFromTiles(floorTiles) }}
            profile={tokens.sketch.shape}
            stroke={paints.outline}
            strokeWidth={outlineWidth}
          />
        </g>
      ) : undefined}
      {renderTiles(false)}
      {renderTiles(true)}
    </g>
  );
}
