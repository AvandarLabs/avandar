import { RoomyLabel } from "../../primitives/RoomyLabel/RoomyLabel";
import { useFigureType } from "../../primitives/RoomyLabel/useFigureType";
import { usePaintedWidth } from "../../primitives/RoomyLabel/usePaintedWidth";
import { useRoomyType } from "../../primitives/RoomyLabel/useRoomyType";
import type { Input } from "./GisLayerIntersectionTally.schema";
import type { ReactNode } from "react";

type Props = {
  copy: Input["copy"];
  field: "selected" | "total";
  measure: Input["measure"];
  numHomes: number;
  x: number;
};

const WORDS = { width: 420, maxLines: 3, y: 510, bottom: 539 };
const FIGURE = { width: 42, maxLines: 1, y: 558, bottom: 566 };
const UNIT = { width: 368, maxLines: 3, y: 558, bottom: 597 };

/** One total under its words, with its unit right beside it. */
export function HomeTotal({
  copy,
  field,
  measure,
  numHomes,
  x,
}: Readonly<Props>): ReactNode {
  const words = { ...WORDS, text: copy[field] };
  const figure = { ...FIGURE, text: String(numHomes) };
  const unit = { ...UNIT, text: copy[measure] };
  const type = useRoomyType({ step: "3xs", rooms: [words] });
  const unitType = useRoomyType({ step: "xs", rooms: [unit] });
  const figureType = useFigureType([figure]);
  const figureWidth = usePaintedWidth({ rooms: [figure], type: figureType });
  return (
    <g>
      <RoomyLabel
        {...{ ...words, x, type }}
        fit={{ slotId: `copy.${field}`, fieldPath: ["copy", field] }}
      />
      <RoomyLabel
        {...{ ...figure, x }}
        type={figureType}
        fit={{ slotId: `tally.${field}`, fieldPath: ["households"] }}
      />
      <RoomyLabel
        {...unit}
        x={x + figureWidth + 10}
        type={unitType}
        fit={{
          slotId: `copy.${measure}.${field}`,
          fieldPath: ["copy", measure],
        }}
      />
    </g>
  );
}
