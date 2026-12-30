import { CueFadeIn } from "../../primitives/CueFadeIn/CueFadeIn";
import { RoomyLabel } from "../../primitives/RoomyLabel/RoomyLabel";
import { BUFFER_CUES } from "./bufferCues.constants";
import { BeyondMark } from "./BufferPlot/BeyondMark";
import { HEADING_ROOMS, type useBufferType } from "./useBufferType";
import type { Input } from "./DistanceBufferEnvelope.schema";
import type { BufferInks } from "./useBufferInks";
import type { ReactNode } from "react";

type Props = {
  input: Input;
  frame: number;
  inks: BufferInks;
  types: ReturnType<typeof useBufferType>;
};

/** Left edges of the plot, the table and the result. */
const LEFT = { plot: 40, table: 448, result: 700, legend: 60 } as const;
/** The sign for locations beyond the radius, beside what it means. */
const SIGN = { point: { x: 47, y: 576 }, reach: 5 } as const;

type Heading = readonly [
  room: keyof typeof HEADING_ROOMS,
  x: number,
  text: string,
  ...fieldPath: string[],
];

function _getHeadings({
  copy,
  labels,
  origin,
  radiusUnits,
}: Readonly<Input>): Heading[] {
  const { plot, table, result, legend } = LEFT;
  return [
    ["context", plot, copy.context, "copy", "context"],
    ["qualifier", plot, labels.qualifier, "labels", "qualifier"],
    ["origin", plot, origin.label, "origin", "label"],
    ["column", table, copy.source, "copy", "source"],
    ["column", result, copy.result, "copy", "result"],
    ["radius", plot, `r = ${radiusUnits}`, "radiusUnits"],
    ["detail", table, labels.unit, "labels", "unit"],
    ["detail", result, labels.inside, "labels", "inside"],
    ["outside", legend, labels.outside, "labels", "outside"],
  ];
}

/** What the plot, the table, the numbers and the marks mean. */
export function BufferHeadings({
  input,
  frame,
  inks: { ground, beyond },
  types,
}: Readonly<Props>): ReactNode {
  return (
    <g>
      {_getHeadings(input).map(([room, x, text, ...fieldPath]) => {
        const isOwnSize = room === "context" || room === "qualifier";
        const slotId = fieldPath.join(".");
        return (
          <RoomyLabel
            key={slotId}
            {...{ ...HEADING_ROOMS[room], x, text }}
            type={types[isOwnSize ? room : "heads"]}
            fit={{ slotId, fieldPath }}
          />
        );
      })}
      <CueFadeIn
        frame={frame}
        cue={BUFFER_CUES.judge}
        last={BUFFER_CUES.judged}
        step="reveal"
      >
        <BeyondMark {...SIGN} fill={ground} stroke={beyond} />
      </CueFadeIn>
    </g>
  );
}
