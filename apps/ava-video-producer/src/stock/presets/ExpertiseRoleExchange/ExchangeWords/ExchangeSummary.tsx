import { CueFadeIn } from "../../../primitives/CueFadeIn/CueFadeIn";
import { RoomyLabel } from "../../../primitives/RoomyLabel/RoomyLabel";
import { useRoomyType } from "../../../primitives/RoomyLabel/useRoomyType";
import { SUMMARY_CUE } from "../getExchangeSchedule";
import { ClosingLabel } from "./ClosingLabel";
import type { Input } from "../ExpertiseRoleExchange.schema";
import type { ExchangeScene } from "../useExchangeScene";
import type { ReactNode } from "react";
import { prop } from "@avandar/utils";

type Props = Pick<ExchangeScene, "expertIndices"> & {
  input: Input;
  frame: number;
};

const ROW = { y: 468, pitch: 45, height: 27, maxLines: 4 };

const COLUMNS = {
  topic: { x: 130, width: 270 },
  expert: { x: 415, width: 210 },
  role: { x: 640, width: 250 },
};

/** The frame on which everything can be read, however slow a theme is. */
const LAST = 149;

type CellSource = {
  text: string;
  slot: string;
  fieldPath: Array<string | number>;
};

/** A text in its column of the row at an index, with the field it is from. */
function _getCell({
  index,
  column,
  source: { text, slot, fieldPath },
}: Readonly<{
  index: number;
  column: keyof typeof COLUMNS;
  source: CellSource;
}>) {
  const y = ROW.y + index * ROW.pitch;
  return {
    ...COLUMNS[column],
    y,
    bottom: y + ROW.height,
    maxLines: ROW.maxLines,
    text,
    fit: { slotId: `topics.${index}.${slot}`, fieldPath },
  };
}

/** Each topic with whoever showed it, and what that means. */
function _getRows({
  expertIndices,
  input: { people, topics, labels },
}: Readonly<Pick<Props, "expertIndices" | "input">>) {
  return topics.map(({ id, label }, index) => {
    const expertIndex = expertIndices[index];
    const topic = {
      text: label,
      slot: "attribution",
      fieldPath: ["topics", index, "label"],
    };
    const expert = {
      text: people[expertIndex].label,
      slot: "expert",
      fieldPath: ["people", expertIndex, "label"],
    };
    const role = {
      text: labels.demonstrates,
      slot: "demonstrates",
      fieldPath: ["labels", "demonstrates"],
    };
    return {
      id,
      cells: [
        _getCell({ index, column: "topic", source: topic }),
        _getCell({ index, column: "expert", source: expert }),
        _getCell({ index, column: "role", source: role }),
      ],
    };
  });
}

/** One row for each topic that says who showed it, and what that means. */
export function ExchangeSummary({
  expertIndices,
  input,
  frame,
}: Readonly<Props>): ReactNode {
  const rows = _getRows({ expertIndices, input });
  const type = useRoomyType({
    step: "xs",
    rooms: rows.flatMap(prop("cells")),
  });
  return (
    <CueFadeIn frame={frame} cue={SUMMARY_CUE} last={LAST} step="reveal">
      {rows.map(({ id, cells }) => {
        return (
          <g key={id} data-topic-attribution={id}>
            {cells.map((cell) => {
              return <RoomyLabel key={cell.fit.slotId} {...cell} type={type} />;
            })}
          </g>
        );
      })}
      <ClosingLabel text={input.closingLabel} />
    </CueFadeIn>
  );
}
