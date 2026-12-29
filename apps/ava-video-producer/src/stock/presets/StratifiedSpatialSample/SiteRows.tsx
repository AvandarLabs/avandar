import { useRoomyType } from "../../primitives/RoomyLabel/useRoomyType";
import { getSlotCuesFromIndex } from "./getSlotCuesFromIndex";
import { SAMPLE_CUES } from "./sampleCues.constants";
import { SITE_ROWS } from "./samplePlaces.constants";
import { SiteRow } from "./SiteRow";
import type { Site } from "./getSitesFromInput";
import type { ReactNode } from "react";

type Props = {
  sites: readonly Site[];
  frame: number;
  accent: string;
  /** The prefix of the textures. */
  identity: string;
  /** Whether sites have names without being selected. */
  areAllNamed: boolean;
};

const NAME = { width: 282, maxLines: 1 };

/** The sites by number, with the texture of their part and their name. */
export function SiteRows({
  sites,
  frame,
  accent,
  identity,
  areAllNamed,
}: Readonly<Props>): ReactNode {
  const names = sites.map(({ label }, index) => {
    const y = SITE_ROWS.y + index * SITE_ROWS.pitch;
    return { ...NAME, text: label, y: y + 4, bottom: y + 13 };
  });
  const type = useRoomyType({ step: "3xs", rooms: names });
  const isDivided = frame >= SAMPLE_CUES.parts;
  return (
    <g>
      {sites.map((site, index) => {
        const { rows } = getSlotCuesFromIndex(site.stratumIndex);
        const isRinged = site.isSelected && frame >= rows;
        return (
          <SiteRow
            key={site.id}
            {...{ site, index, accent, type, isRinged }}
            y={SITE_ROWS.y + index * SITE_ROWS.pitch}
            name={names[index]}
            texture={isDivided ? `${identity}-${site.stratumIndex}` : undefined}
            isNamed={areAllNamed || isRinged}
          />
        );
      })}
    </g>
  );
}
