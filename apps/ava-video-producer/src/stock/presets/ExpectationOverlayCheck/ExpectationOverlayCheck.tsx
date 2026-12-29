import { LabelInRoom } from "../../primitives/LabelInRoom/LabelInRoom";
import { useRoomyType } from "../../primitives/RoomyLabel/useRoomyType";
import { ExpectationStation } from "./ExpectationStation";
import { useStationType } from "./useStationType";
import type { GraphicProps } from "../../graphics-common/graphicCommon.types";
import type { Input } from "./ExpectationOverlayCheck.schema";
import type { ReactNode } from "react";

/** Frame-driven expected/observed string comparison. */
export type Props = GraphicProps & { input: Input };

/** The room of the title, over the first case. */
const TITLE = { x: 45, y: 50, width: 870, maxLines: 2, bottom: 84 } as const;

/** Lays each expectation on its observation, and names what came of it. */
export function ExpectationOverlayCheck({
  frame,
  input,
  accent,
}: Readonly<Props>): ReactNode {
  const { exampleLabel: text } = input;
  const title = useRoomyType({ step: "md", rooms: [{ ...TITLE, text }] });
  const type = useStationType(input);
  return (
    <g>
      <LabelInRoom
        {...TITLE}
        text={text}
        y={TITLE.y + title.drop}
        fontSize={title.fontSize}
        fit={{ slotId: "exampleLabel", fieldPath: ["exampleLabel"] }}
      />
      {input.tests.map(({ id }, index) => {
        return (
          <ExpectationStation
            key={id}
            {...{ frame, input, index, accent, type }}
          />
        );
      })}
    </g>
  );
}
