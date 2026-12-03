import { StockRect } from "../../../primitives/StockRect";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { getFloorTileGeometryFromInputAndFrame } from "../getFloorTileGeometryFromInputAndFrame";
import { ShelterCapacityCheckedLabel } from "../ShelterCapacityCheckedLabel";
import { CutawayLip } from "./CutawayLip";
import type { Input } from "../ShelterUsableAreaCapacity.schema";
import type { ReactNode } from "react";

type Props = {
  input: Input;
  tile: Input["floorTiles"][number];
  frame: number;
  accent: string;
};

const ROLE_NUMBER_BY_ROLE: Readonly<
  Record<Input["floorTiles"][number]["role"], string>
> = {
  sleeping: "1",
  circulation: "2",
  storage: "3",
  closed: "4",
};

/** A shallow raised cutaway exposes every excluded role without usable area. */
export function ShelterTile({
  input,
  tile,
  frame,
  accent,
}: Readonly<Props>): ReactNode {
  const motion = GraphicThemeHooks.useGraphicMotion();
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const { x, y, width, height, lift, isSleeping } =
    getFloorTileGeometryFromInputAndFrame({ input, tile, frame, motion });
  const tileIndex = input.floorTiles.findIndex((candidate) => {
    return candidate.id === tile.id;
  });
  return (
    <g>
      {!isSleeping ? (
        <CutawayLip x={x} y={y + height} lift={lift} />
      ) : undefined}
      <StockRect
        data-floor-tile={tile.id}
        data-role={tile.role}
        data-usable-area={isSleeping ? input.areaPerTile : 0}
        x={x}
        y={y}
        width={width}
        height={height}
        fill={isSleeping ? accent : tokens.color.surface}
        fillOpacity={isSleeping ? tokens.alpha.dimmed : 1}
        stroke={isSleeping ? accent : tokens.color.highlight}
      />
      {!isSleeping ? (
        <g>
          <ShelterCapacityCheckedLabel
            slotId={`floorTiles.${tileIndex}.roleNumber`}
            text={ROLE_NUMBER_BY_ROLE[tile.role]}
            liveY={y + 36}
          />
        </g>
      ) : undefined}
    </g>
  );
}
