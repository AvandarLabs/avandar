import { RoomyLabel } from "../../primitives/RoomyLabel/RoomyLabel";
import { useRoomyType } from "../../primitives/RoomyLabel/useRoomyType";
import { HeadingAbove } from "./HeadingAbove";
import { PAGE } from "./reviewLayout.constants";
import { SetupFadeIn } from "./SetupFadeIn";
import type { Input } from "./PdfNearestLabelReview.schema";
import type { ReactNode } from "react";

/** The room of the study's name, and of the page's name over the page. */
const ROOMS = {
  context: { x: PAGE.x, width: 840, y: 60, bottom: 90, maxLines: 2 },
  source: { x: PAGE.x, width: PAGE.width, y: 124, bottom: 164, maxLines: 3 },
};

/** The names of the study and of its page. */
export function ReviewHeadings({
  copy,
  frame,
}: Readonly<{ copy: Input["copy"]; frame: number }>): ReactNode {
  const context = { ...ROOMS.context, text: copy.context };
  const source = { ...ROOMS.source, text: copy.source };
  const contextType = useRoomyType({ step: "xl", rooms: [context] });
  return (
    <SetupFadeIn frame={frame}>
      <RoomyLabel
        {...context}
        type={contextType}
        fit={{ slotId: "copy.context", fieldPath: ["copy", "context"] }}
      />
      <HeadingAbove
        {...source}
        fit={{ slotId: "copy.source", fieldPath: ["copy", "source"] }}
      />
    </SetupFadeIn>
  );
}
