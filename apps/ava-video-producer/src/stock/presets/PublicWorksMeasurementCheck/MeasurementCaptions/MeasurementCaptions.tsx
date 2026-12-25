import { RoomyLabel } from "../../../primitives/RoomyLabel/RoomyLabel";
import { useRoomyType } from "../../../primitives/RoomyLabel/useRoomyType";
import { CaptionKeys } from "./CaptionKeys";
import { useCaptionColumn } from "./useCaptionColumn";
import type { LabelRoom } from "../../../primitives/RoomyLabel/getRoomyTypeFromRooms";
import type { Input } from "../PublicWorksMeasurementCheck.schema";
import type { ReactNode } from "react";

type Props = { input: Input; accent: string };

const EXAMPLE = { x: 48, y: 40, width: 864, maxLines: 2, bottom: 62 };
/** The two columns, behind the keys to their lines. */
const PROMISE = { x: 82, width: 376 };
const OBSERVATION = { x: 539, width: 373 };
/** The lowest places of the captions of a column. */
const HEADING = { y: 80, maxLines: 3, bottom: 128 };
const NAME = { y: 146, maxLines: 3, bottom: 194 };
const SOURCE = { y: 211, maxLines: 3, bottom: 245 };

type Caption = LabelRoom & { x: number; fieldPath: string[] };

/** The heading and the name of a column. */
function _getColumn({
  name,
  heading,
  label,
  room,
}: Readonly<{
  name: "specification" | "observation";
  heading: string;
  label: string;
  room: { x: number; width: number };
}>): Caption[] {
  return [
    { ...room, ...HEADING, text: heading, fieldPath: ["labels", name] },
    { ...room, ...NAME, text: label, fieldPath: [name, "label"] },
  ];
}

/** Every caption at the size and in the place it has room for. */
function useCaptions({ labels, specification, observation }: Input) {
  const example: Caption = {
    ...EXAMPLE,
    text: labels.example,
    fieldPath: ["labels", "example"],
  };
  const promise = _getColumn({
    name: "specification",
    heading: labels.specification,
    label: specification.label,
    room: PROMISE,
  });
  const observed = _getColumn({
    name: "observation",
    heading: labels.observation,
    label: observation.label,
    room: OBSERVATION,
  });
  const source: Caption = {
    ...OBSERVATION,
    ...SOURCE,
    text: observation.sourceLabel,
    fieldPath: ["observation", "sourceLabel"],
  };
  const rooms = [example, ...promise, ...observed];
  const type = useRoomyType({ step: "md", rooms });
  const sourceType = useRoomyType({ step: "3xs", rooms: [source] });
  const withType = (caption: Caption) => {
    return { ...caption, type };
  };
  return [
    withType(example),
    ...useCaptionColumn(promise.map(withType)),
    ...useCaptionColumn([
      ...observed.map(withType),
      { ...source, type: sourceType },
    ]),
  ];
}

/**
 * What was promised and what was observed, side by side, each after a sample
 * of the line it is drawn with. The numbers stand at the ends themselves.
 */
export function MeasurementCaptions({
  input,
  accent,
}: Readonly<Props>): ReactNode {
  const captions = useCaptions(input);
  return (
    <g>
      <CaptionKeys accent={accent} />
      {captions.map(({ fieldPath, ...caption }) => {
        const slotId = fieldPath.join(".");
        return (
          <RoomyLabel key={slotId} {...caption} fit={{ slotId, fieldPath }} />
        );
      })}
    </g>
  );
}
