import { RoomLabel } from "../../../primitives/RoomyLabel/RoomLabel";
import { StageCaption } from "../StageCaption";
import { getWideRooms, getWordsRoom } from "../wideRoomHelpers";
import { CellWords } from "./CellWords";
import { MeasureWords } from "./MeasureWords";
import type { MeasuredCell } from "../measuredCellHelpers";
import type { ObservationLayout } from "../observationLayout/observationLayout.types";
import type { Input } from "../WideTableToObservations.schema";
import type { ReactNode } from "react";

type Props = {
  input: Input;
  frame: number;
  cells: readonly MeasuredCell[];
  layout: ObservationLayout;
  accent: string;
};

/** Every word of the wide table, from its caption to its values. */
export function WideWords(props: Readonly<Props>): ReactNode {
  const { input, cells, layout } = props;
  return (
    <g data-source-words="">
      <StageCaption
        text={input.copy.source}
        room={layout.captions.source}
        step="md"
        fit={{ slotId: "copy.source", fieldPath: ["copy", "source"] }}
      />
      {input.measures.map((measure, measureIndex) => {
        return (
          <MeasureWords
            key={measure.id}
            {...{ measure, measureIndex, layout }}
          />
        );
      })}
      {input.subjects.map(({ id, label }, subjectIndex) => {
        const cell = { subjectIndex, measureIndex: 0 };
        const { name } = getWideRooms({ layout, cell });
        return (
          <RoomLabel
            key={id}
            text={label}
            room={getWordsRoom({ room: name, layout })}
            fontSize={layout.type.data}
            fit={{
              slotId: `source.subjects.${subjectIndex}.label`,
              fieldPath: ["subjects", subjectIndex, "label"],
            }}
            card="elevated"
          />
        );
      })}
      {cells.map((cell) => {
        return <CellWords key={cell.key} {...{ ...props, cell }} />;
      })}
    </g>
  );
}
