import { RoomyLabel } from "../../primitives/RoomyLabel/RoomyLabel";
import { useRoomyType } from "../../primitives/RoomyLabel/useRoomyType";
import { CAPTION_BAND } from "./draftLayout";
import { SetupFadeIn } from "./SetupFadeIn";
import type { Input } from "./UtteranceToModelDraft.schema";
import type { ReactNode } from "react";

const WIDE = { x: 60, width: 840, maxLines: 2 };
/** The rooms of the sentence's title, of its note and of the draft's title. */
const ROOMS = {
  source: { ...WIDE, y: 45, bottom: 64 },
  example: { ...WIDE, y: 75, bottom: 94 },
  draft: { ...WIDE, y: 230, bottom: CAPTION_BAND.y + CAPTION_BAND.height - 1 },
};

/** The titles, with a cover that hides what moves behind the draft's own. */
export function DraftHeadings({
  copy,
  frame,
  cover,
}: Readonly<{
  copy: Input["copy"];
  frame: number;
  /** The color of the cover. */
  cover: string;
}>): ReactNode {
  const rooms = {
    source: { ...ROOMS.source, text: copy.source },
    example: { ...ROOMS.example, text: copy.example },
    draft: { ...ROOMS.draft, text: copy.draft },
  };
  const title = useRoomyType({
    step: "md",
    rooms: [rooms.source, rooms.draft],
  });
  const note = useRoomyType({ step: "3xs", rooms: [rooms.example] });
  return (
    <>
      <rect data-draft-caption-backing="true" {...CAPTION_BAND} fill={cover} />
      <SetupFadeIn frame={frame}>
        {(["source", "draft", "example"] as const).map((name) => {
          return (
            <RoomyLabel
              key={name}
              {...rooms[name]}
              type={name === "example" ? note : title}
              fit={{
                slotId: `copy.${name}`,
                fieldPath: ["copy", name],
                bounds: name === "draft" ? CAPTION_BAND : undefined,
              }}
            />
          );
        })}
      </SetupFadeIn>
    </>
  );
}
