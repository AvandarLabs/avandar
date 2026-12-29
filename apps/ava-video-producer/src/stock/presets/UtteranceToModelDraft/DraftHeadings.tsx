import { PaintedFitText } from "../../primitives/FitText/PaintedFitText/PaintedFitText";
import { RoomyLabel } from "../../primitives/RoomyLabel/RoomyLabel";
import { useRoomyType } from "../../primitives/RoomyLabel/useRoomyType";
import { SetupFadeIn } from "./SetupFadeIn";
import { SOURCE_TITLE_ROOM } from "./useDraftTitle";
import type { DraftTitle } from "./useDraftTitle";
import type { Input } from "./UtteranceToModelDraft.schema";
import type { ReactNode } from "react";

/** The room of the note under the sentence's title. */
const NOTE_ROOM = { ...SOURCE_TITLE_ROOM, y: 75, bottom: 94 };

/** The titles, with a cover under the words of the draft's own. */
export function DraftHeadings({
  copy,
  frame,
  color,
  title: { type, fitted, cover },
}: Readonly<{
  copy: Input["copy"];
  frame: number;
  /** The color of the cover. */
  color: string;
  title: DraftTitle;
}>): ReactNode {
  const note = { ...NOTE_ROOM, text: copy.example };
  const noteType = useRoomyType({ step: "3xs", rooms: [note] });
  return (
    <>
      <rect
        data-draft-caption-backing="true"
        x={cover.left}
        y={cover.top}
        width={cover.right - cover.left}
        height={cover.bottom - cover.top}
        fill={color}
      />
      <SetupFadeIn frame={frame}>
        <RoomyLabel
          {...{ ...SOURCE_TITLE_ROOM, type }}
          text={copy.source}
          fit={{ slotId: "copy.source", fieldPath: ["copy", "source"] }}
        />
        <PaintedFitText fitted={fitted} />
        <RoomyLabel
          {...{ ...note, type: noteType }}
          fit={{ slotId: "copy.example", fieldPath: ["copy", "example"] }}
        />
      </SetupFadeIn>
    </>
  );
}
