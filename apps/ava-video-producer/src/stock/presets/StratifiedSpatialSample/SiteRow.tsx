import { RoomyLabel } from "../../primitives/RoomyLabel/RoomyLabel";
import { SITE_ROWS } from "./samplePlaces.constants";
import { SiteBadge } from "./SiteBadge";
import { StratumSwatch } from "./StratumSwatch";
import type {
  LabelRoom,
  RoomyType,
} from "../../primitives/RoomyLabel/getRoomyTypeFromRooms";
import type { Site } from "./getSitesFromInput";
import type { ReactNode } from "react";

type Props = {
  site: Site;
  index: number;
  /** Its middle. */
  y: number;
  accent: string;
  /** The ID of the texture of its part, once the map is divided. */
  texture: string | undefined;
  name: LabelRoom;
  type: RoomyType;
  isRinged: boolean;
  isNamed: boolean;
};

/** The side of the texture sample. */
const SWATCH = 14;

/** A site by number, with the texture of its part and its name. */
export function SiteRow({
  site: { id, isSelected },
  index,
  y,
  accent,
  texture,
  name,
  type,
  isRinged,
  isNamed,
}: Readonly<Props>): ReactNode {
  const fieldPath = ["sites", index, "label"];
  return (
    <g data-site={id} data-selected-site={isSelected}>
      {texture ? (
        <StratumSwatch
          {...{ accent, texture }}
          x={SITE_ROWS.textureX}
          y={y - SWATCH / 2}
          width={SWATCH}
          height={SWATCH}
        />
      ) : undefined}
      <SiteBadge
        {...{ id, index, y, accent, isRinged }}
        x={SITE_ROWS.x}
        place="list"
      />
      {isNamed ? (
        <RoomyLabel
          {...name}
          x={SITE_ROWS.namesX}
          type={type}
          fit={{ slotId: `sites.${index}.label`, fieldPath }}
        />
      ) : undefined}
    </g>
  );
}
