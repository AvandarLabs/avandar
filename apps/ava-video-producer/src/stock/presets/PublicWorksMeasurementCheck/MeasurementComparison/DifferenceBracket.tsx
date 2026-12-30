import { RoomyLabel } from "../../../primitives/RoomyLabel/RoomyLabel";
import { useRoomyType } from "../../../primitives/RoomyLabel/useRoomyType";
import { BracketLine } from "./BracketLine";
import type { Input } from "../PublicWorksMeasurementCheck.schema";
import type { Measurement } from "../useMeasurement";
import type { ComparisonPlaces } from "./getComparisonPlaces";
import type { ReactNode } from "react";

type Props = {
  input: Input;
  measurement: Measurement;
  places: ComparisonPlaces;
};

/** The two lines over the bracket. */
const LINE = { width: 480, maxLines: 2, anchor: "middle" } as const;
const CAPTION = { ...LINE, y: 258, bottom: 270 };
const VALUE = { ...LINE, y: 286, bottom: 296 };
/** How near to the stage's edges the middle of the lines may be. */
const MIDDLE = { least: 288, most: 672 };

/**
 * The bracket from one end to the other, with the signed difference right over
 * it. Equal lengths have no bracket, only the zero over their one mark.
 */
export function DifferenceBracket({
  input: { labels, specification },
  measurement,
  places,
}: Readonly<Props>): ReactNode {
  const { difference } = measurement;
  const x = Math.min(MIDDLE.most, Math.max(MIDDLE.least, places.middle));
  const sign = difference > 0 ? "+" : "";
  const caption = { ...CAPTION, x, text: labels.difference };
  const value = {
    ...VALUE,
    x,
    text: `${sign}${difference} ${specification.unit}`,
  };
  const captionType = useRoomyType({ step: "3xs", rooms: [caption] });
  const valueType = useRoomyType({ step: "md", rooms: [value] });
  return (
    <g>
      {difference === 0 ? undefined : (
        <BracketLine measurement={measurement} places={places} />
      )}
      <RoomyLabel
        {...caption}
        type={captionType}
        fit={{
          slotId: "labels.difference",
          fieldPath: ["labels", "difference"],
        }}
      />
      <RoomyLabel
        {...value}
        type={valueType}
        fit={{
          slotId: "measurement.difference",
          fieldPath: ["observation", "length"],
        }}
      />
    </g>
  );
}
