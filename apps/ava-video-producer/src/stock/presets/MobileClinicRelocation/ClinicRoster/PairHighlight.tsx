import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { useBandOpacity } from "../clinicColors/useBandOpacity";
import { ClinicShape } from "../ClinicShape";
import { useClinicLine } from "../useClinicLine";
import {
  PERSON_TAG_X,
  ROSTER_COLUMNS,
  ROSTER_EDGES,
  SLOT_SIZE,
  TAG_SIZE,
} from "./rosterPlaces.constants";
import type { ReactNode } from "react";

type Props = {
  slotId: string;
  y: number;
  pitch: number;
  opacity: number;
  accent: string;
};

/** How far a ring stands off what it goes around. */
const DISTANCE = 3;
/** What stays free between the grounds of two rows. */
const BAND_GAP = 4;
/** The ground of a pair, from past the ring of its slot to the right end. */
const BAND = {
  x: ROSTER_EDGES.left - 2 * DISTANCE,
  width: ROSTER_EDGES.right - ROSTER_EDGES.left + 2 * DISTANCE,
};

/** Both tags of a pair, each by its place and the side of its ring. */
const RINGS = [
  { part: "slot", x: ROSTER_COLUMNS.slots.markX, size: SLOT_SIZE },
  { part: "person", x: PERSON_TAG_X, size: TAG_SIZE },
].map(({ part, x, size }) => {
  return { part, x, size: size + 2 * DISTANCE };
});

/**
 * Brings out one pair: a tinted ground under the whole row and a ring around
 * the slot and the person's tag. It is drawn under the row, which itself
 * stays as it is, and so does everyone else's.
 */
export function PairHighlight({
  slotId,
  y,
  pitch,
  opacity,
  accent,
}: Readonly<Props>): ReactNode {
  const { color, corner } = GraphicThemeHooks.useGraphicTokens();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  const line = useClinicLine("ring");
  const tint = useBandOpacity(accent);
  const height = pitch - BAND_GAP;
  return (
    <g data-highlight={slotId} opacity={opacity}>
      <rect
        data-band="pair"
        {...BAND}
        y={y - height / 2}
        height={height}
        rx={scales.corner(corner.chip)}
        fill={accent}
        fillOpacity={tint}
      />
      {RINGS.map(({ part, x, size }) => {
        return (
          <g key={part} data-ring={part}>
            <ClinicShape
              shape={{
                kind: "rect",
                x: x - size / 2,
                y: y - size / 2,
                width: size,
                height: size,
              }}
              corner={scales.corner(corner.chip)}
              stroke={color.text}
              strokeWidth={line}
            />
          </g>
        );
      })}
    </g>
  );
}
