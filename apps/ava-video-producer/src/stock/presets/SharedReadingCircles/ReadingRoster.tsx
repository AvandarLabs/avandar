import { LabelInRoom } from "../../primitives/LabelInRoom/LabelInRoom";
import type { Input } from "./SharedReadingCircles.schema";
import type { ReadingType } from "./useReadingType";
import type { ReactNode } from "react";

type Props = { learners: Input["learners"]; type: ReadingType };

const COLUMN = { count: 4, x: 40, step: 230 };
const ROW = { y: 78, step: 36, height: 20 };

/** Who is behind the number of each reader. */
export function ReadingRoster({
  learners,
  type: { note },
}: Readonly<Props>): ReactNode {
  return learners.map(({ id, label }, index) => {
    const x = COLUMN.x + (index % COLUMN.count) * COLUMN.step;
    const y = ROW.y + Math.floor(index / COLUMN.count) * ROW.step;
    const line = {
      y: y + note.drop,
      bottom: y + ROW.height,
      fontSize: note.fontSize,
    };
    return (
      <g key={id}>
        <LabelInRoom
          {...{ ...line, x, width: 20, maxLines: 1 }}
          text={String(index + 1)}
          fit={{
            slotId: `learners.${index}.rosterNumber`,
            fieldPath: ["learners", index],
          }}
        />
        <LabelInRoom
          {...{ ...line, x: x + 22, width: 196, maxLines: 2 }}
          text={label}
          fit={{
            slotId: `learners.${index}.label`,
            fieldPath: ["learners", index, "label"],
          }}
        />
      </g>
    );
  });
}
