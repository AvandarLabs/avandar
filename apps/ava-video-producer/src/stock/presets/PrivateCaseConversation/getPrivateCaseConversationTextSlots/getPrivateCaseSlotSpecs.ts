import type { FitTextSize } from "../../../primitives/FitText/wrapTextToLines";
import type { Input } from "../PrivateCaseConversation.schema";

/** Room container enclosing a private conversation label slot. */
export type RoomContainer =
  | "none"
  | "meeting"
  | "waiting"
  | "supporter-transit";

/** Authored geometry and neighbor descriptor for one conversation slot. */
export type PrivateCaseSlotSpec = {
  fieldPath: ReadonlyArray<string | number>;
  text: string;
  x: number;
  y: number;
  width: number;
  fontSize: FitTextSize;
  maxLines: number;
  container: RoomContainer;
  hasBoxNeighbor: boolean;
  hasShapeNeighbor: boolean;
  requiresWaitingVisible: boolean;
};

function _spec(
  fieldPath: ReadonlyArray<string | number>,
  text: string,
  geometry: readonly [number, number, number, FitTextSize, number],
  flags: readonly [RoomContainer, boolean, boolean, boolean],
): PrivateCaseSlotSpec {
  const [x, y, width, fontSize, maxLines] = geometry;
  const [container, hasBoxNeighbor, hasShapeNeighbor, requiresWaitingVisible] =
    flags;
  return {
    fieldPath,
    text,
    x,
    y,
    width,
    fontSize,
    maxLines,
    container,
    hasBoxNeighbor,
    hasShapeNeighbor,
    requiresWaitingVisible,
  };
}

function _getStaticSpecs(input: Readonly<Input>): PrivateCaseSlotSpec[] {
  return [
    _spec(
      ["copy", "example"],
      input.copy.example,
      [48, 38, 864, 18, 1],
      ["none", false, false, false],
    ),
    _spec(
      ["requestLabel"],
      input.requestLabel,
      [70, 96, 510, 16, 3],
      ["none", true, false, false],
    ),
    _spec(
      ["roomLabels", "meeting"],
      input.roomLabels.meeting,
      [70, 173, 500, 14, 2],
      ["meeting", true, false, false],
    ),
    _spec(
      ["copy", "hold"],
      input.copy.hold,
      [48, 551, 864, 18, 2],
      ["none", true, false, false],
    ),
    _spec(
      ["roomLabels", "waiting"],
      input.roomLabels.waiting,
      [670, 173, 222, 14, 3],
      ["waiting", true, true, true],
    ),
    _spec(
      ["copy", "acknowledgement"],
      input.copy.acknowledgement,
      [650, 88, 262, 14, 4],
      ["none", true, false, true],
    ),
  ];
}

function _getPersonSpecs(input: Readonly<Input>): PrivateCaseSlotSpec[] {
  return input.people.map((person, index) => {
    const isSupporter = person.role === "supporter";
    const x = isSupporter ? 225 : person.role === "participant" ? 115 : 355;
    return _spec(
      ["people", index, "label"],
      person.label,
      [x, isSupporter ? 483 : 218, 210, 14, 3],
      [
        isSupporter ? "supporter-transit" : "meeting",
        true,
        isSupporter,
        isSupporter,
      ],
    );
  });
}

/** Returns every authored static and participant slot descriptor. */
export function getPrivateCaseSlotSpecs(
  input: Readonly<Input>,
): PrivateCaseSlotSpec[] {
  return [..._getStaticSpecs(input), ..._getPersonSpecs(input)];
}
