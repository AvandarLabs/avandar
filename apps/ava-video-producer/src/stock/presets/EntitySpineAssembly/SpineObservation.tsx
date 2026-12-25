import { SteadyRect } from "../../primitives/SteadyShape/SteadyRect";
import { SteadyShape } from "../../primitives/SteadyShape/SteadyShape";
import { useCappedStroke } from "../../primitives/useCappedStroke/useCappedStroke";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { LIT_FRAMES } from "./spineCues.constants";
import { SPINE_RECORDS } from "./spineLayout.constants";
import { SpineObservationWords } from "./SpineObservationWords";
import type { RoomyType } from "../../primitives/RoomyLabel/getRoomyTypeFromRooms";
import type { SpineRecord } from "./getSpineGroupsFromInput";
import type { ReactNode } from "react";

type Props = {
  record: SpineRecord;
  frame: number;
  type: RoomyType;
  accent: string;
};

/** The heaviest edge that keeps two records apart. */
const HEAVIEST = 2;
/** The mark on a record whose value has counted. */
const CREDIT = { x: 268, radius: 3.5 };

/** One record. It keeps every figure, and lights once when its value counts. */
export function SpineObservation({
  record,
  frame,
  type,
  accent,
}: Readonly<Props>): ReactNode {
  const { color, corner, sketch } = GraphicThemeHooks.useGraphicTokens();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  const strokeWidth = Math.min(useCappedStroke("hairline"), HEAVIEST);
  const { left: x, width, height, top, pitch } = SPINE_RECORDS;
  const { cue, id, order } = record;
  const box = { x, y: top + order * pitch, width, height };
  const radius = scales.corner(corner.chip);
  const container = { left: x, top: box.y, width, height, radius };
  const isLit = frame >= cue && frame < cue + LIT_FRAMES;
  const credit = { cx: CREDIT.x, cy: box.y + height / 2, r: CREDIT.radius };
  return (
    <g data-observation-row={id} data-lit={isLit}>
      <SteadyRect
        {...{ ...box, strokeWidth }}
        rx={radius}
        fill={color.surface}
        stroke={isLit ? accent : color.line}
      />
      <SpineObservationWords
        {...{ record, type }}
        container={{ ...container, stroke: strokeWidth / 2 }}
      />
      {frame >= cue ? (
        <SteadyShape
          {...{ strokeWidth }}
          shape={{ kind: "circle", ...credit }}
          profile={sketch.shape}
          fill={accent}
          stroke={accent}
        />
      ) : undefined}
    </g>
  );
}
