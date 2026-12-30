import { RoomyLabel } from "../../primitives/RoomyLabel/RoomyLabel";
import { useRoomyType } from "../../primitives/RoomyLabel/useRoomyType";
import { SENTENCE_WIDTH, SENTENCE_X } from "./sentenceLayout";
import { SetupFadeIn } from "./SetupFadeIn";
import type { Input } from "./ProseMeasurementLedger.schema";
import type { ReactNode } from "react";

const WIDE = { x: SENTENCE_X, width: SENTENCE_WIDTH, maxLines: 2 };
/** The rooms of the study's name and of the sentence's name over it. */
const ROOMS = {
  context: { ...WIDE, y: 56, bottom: 96 },
  source: { ...WIDE, y: 140, bottom: 156 },
};
/** The name of the result stands under its fields, clear of every card. */
const RESULT = { x: SENTENCE_X, width: 428, maxLines: 3, below: 22, room: 64 };

/** The names of the study, of the sentence and of the row of fields. */
export function ProseHeadings({
  copy,
  frame,
  rowBottom,
}: Readonly<{
  copy: Input["copy"];
  frame: number;
  /** Where the row of fields ends. */
  rowBottom: number;
}>): ReactNode {
  const { below, room, ...result } = RESULT;
  const context = { ...ROOMS.context, text: copy.context };
  const names = {
    source: { ...ROOMS.source, text: copy.source },
    result: {
      ...{ ...result, text: copy.result },
      y: rowBottom + below,
      bottom: rowBottom + room,
    },
  };
  const large = useRoomyType({ step: "xl", rooms: [context] });
  const usual = useRoomyType({
    step: "xs",
    rooms: [names.source, names.result],
  });
  return (
    <SetupFadeIn frame={frame}>
      <RoomyLabel
        {...context}
        type={large}
        fit={{ slotId: "copy.context", fieldPath: ["copy", "context"] }}
      />
      {(["source", "result"] as const).map((name) => {
        return (
          <RoomyLabel
            key={name}
            {...names[name]}
            type={usual}
            fit={{ slotId: `copy.${name}`, fieldPath: ["copy", name] }}
          />
        );
      })}
    </SetupFadeIn>
  );
}
