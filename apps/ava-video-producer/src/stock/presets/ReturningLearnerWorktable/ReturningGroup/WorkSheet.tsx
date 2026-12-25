import { SteadyRect } from "../../../primitives/SteadyShape/SteadyRect";
import { SteadyShape } from "../../../primitives/SteadyShape/SteadyShape";
import { useCappedStroke } from "../../../primitives/useCappedStroke/useCappedStroke";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { PaperNumber } from "../PaperNumber";
import { RETURN_PLACES } from "../returnPlaces.constants";
import type { RoomyType } from "../../../primitives/RoomyLabel/getRoomyTypeFromRooms";
import type { Input } from "../ReturningLearnerWorktable.schema";
import type { ReactNode } from "react";

type Props = {
  accent: string;
  index: number;
  type: RoomyType;
  work: Input["priorWork"][number];
  x: number;
  y: number;
};

const { width, height } = RETURN_PLACES.sheet;
/** The number stands this far over the middle of the sheet. */
const NUMBER_RISE = 34;
const MARKS = {
  drawing: "M-12 5 L0 -13 L12 5 Z M-7 10 H7",
  writing: "M-12 -13 H12 M-12 -5 H7 M-12 3 H12 M-12 11 H2",
  "number-work": "M-12 -12 V-2 M-6 -12 V-2 M4 -7 H14 M9 -12 V-2 M-12 7 H14",
};

/** One sheet of earlier work under its number, with the marks it came with. */
export function WorkSheet({
  accent,
  index,
  type,
  work,
  x,
  y,
}: Readonly<Props>): ReactNode {
  const { color, corner, sketch } = GraphicThemeHooks.useGraphicTokens();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  return (
    <>
      <g data-work-id={work.id} transform={`translate(${x} ${y})`}>
        <SteadyRect
          x={-width / 2}
          y={-height / 2}
          {...{ width, height }}
          rx={scales.corner(corner.cell)}
          fill={color.surface}
          stroke={accent}
          strokeWidth={useCappedStroke("hairline")}
        />
        <g data-work-marks={work.id}>
          <SteadyShape
            shape={{ kind: "path", d: MARKS[work.form] }}
            profile={sketch.shape}
            stroke={accent}
            strokeWidth={useCappedStroke("default")}
          />
        </g>
      </g>
      <PaperNumber
        {...{ index, x, type }}
        y={y - NUMBER_RISE}
        fit={{
          slotId: `priorWork.${index}.number`,
          fieldPath: ["priorWork", index],
        }}
      />
    </>
  );
}
