import { useQuietLineColor } from "../../primitives/useQuietLineColor/useQuietLineColor";
import { ROWS } from "./installPlaces";
import { ReadingMark } from "./ReadingMark";
import { RecordCells } from "./RecordCells";
import { RecordWords } from "./RecordWords";
import type { Input } from "./PluginCapabilityInstall.schema";
import type { ReactNode } from "react";

type Props = {
  id: string;
  index: number;
  categories: Input["categories"];
  categoryIndex: number;
  accent: string;
  isIdShown: boolean;
  isRead: boolean;
  isReading: boolean;
};

/** One source row. Being read marks its category cell and changes nothing. */
export function RetainedRecord({
  isRead,
  isReading,
  accent,
  ...words
}: Readonly<Props>): ReactNode {
  const quiet = useQuietLineColor({ accent, on: "surface" });
  const { id, index, categories, categoryIndex } = words;
  const y = ROWS.y + index * ROWS.pitch;
  return (
    <g
      data-source-record={id}
      data-source-category={categories[categoryIndex].id}
    >
      <RecordCells id={id} y={y} />
      <g data-record-read={isRead}>
        <circle
          cx={ROWS.x + 8}
          cy={y + ROWS.height / 2}
          r={3}
          fill={isRead ? accent : quiet}
        />
      </g>
      {isReading ? <ReadingMark {...{ id, y, accent }} /> : null}
      <RecordWords {...words} y={y} />
    </g>
  );
}
