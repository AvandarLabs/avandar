import type { FitTextSize } from "../../../primitives/FitText/wrapTextToLines";
import type { Input } from "../PrivateCaseConversation.schema";
import type { PrivateCaseMotionKind } from "../PrivateCaseConversationTextGeometry";

/** Room container enclosing a private conversation label slot. */
export type RoomContainer =
  | "none"
  | "meeting"
  | "waiting"
  | "supporter-transit";

/** Authored geometry and motion descriptor for one conversation slot. */
export type PrivateCaseSlotSpec = {
  fieldPath: ReadonlyArray<string | number>;
  text: string;
  x: number;
  y: number;
  width: number;
  fontSize: FitTextSize;
  maxLines: number;
  container: RoomContainer;
  requiresWaitingVisible: boolean;
  ownMotions: readonly PrivateCaseMotionKind[];
};

const NO_MOTIONS: readonly PrivateCaseMotionKind[] = [];
const REVEAL_MOTIONS: readonly PrivateCaseMotionKind[] = ["reveal"];

function _createSpec(
  fieldPath: ReadonlyArray<string | number>,
  text: string,
  geometry: readonly [number, number, number, FitTextSize, number],
  container: RoomContainer,
  requiresWaitingVisible: boolean,
  ownMotions: readonly PrivateCaseMotionKind[],
): PrivateCaseSlotSpec {
  const [x, y, width, fontSize, maxLines] = geometry;
  return {
    fieldPath,
    text,
    x,
    y,
    width,
    fontSize,
    maxLines,
    container,
    requiresWaitingVisible,
    ownMotions,
  };
}

function _getMeetingStaticSpecs(input: Readonly<Input>): PrivateCaseSlotSpec[] {
  return [
    _createSpec(
      ["copy", "example"],
      input.copy.example,
      [48, 38, 864, 18, 1],
      "none",
      false,
      NO_MOTIONS,
    ),
    _createSpec(
      ["requestLabel"],
      input.requestLabel,
      [70, 96, 510, 16, 3],
      "none",
      false,
      NO_MOTIONS,
    ),
    _createSpec(
      ["roomLabels", "meeting"],
      input.roomLabels.meeting,
      [70, 173, 500, 14, 2],
      "meeting",
      false,
      NO_MOTIONS,
    ),
    _createSpec(
      ["copy", "hold"],
      input.copy.hold,
      [48, 551, 864, 18, 2],
      "none",
      false,
      NO_MOTIONS,
    ),
  ];
}

function _getWaitingStaticSpecs(input: Readonly<Input>): PrivateCaseSlotSpec[] {
  const waitingMotions = input.showWaitingSupporter
    ? NO_MOTIONS
    : REVEAL_MOTIONS;
  return [
    _createSpec(
      ["roomLabels", "waiting"],
      input.roomLabels.waiting,
      [670, 173, 222, 14, 3],
      "waiting",
      true,
      waitingMotions,
    ),
    _createSpec(
      ["copy", "acknowledgement"],
      input.copy.acknowledgement,
      [650, 88, 262, 14, 4],
      "none",
      true,
      waitingMotions,
    ),
  ];
}

function _getPersonSpecs(input: Readonly<Input>): PrivateCaseSlotSpec[] {
  const supporterMotions: readonly PrivateCaseMotionKind[] =
    input.showWaitingSupporter ? ["travel"] : ["travel", "reveal"];
  return input.people.map((person, index) => {
    const isSupporter = person.role === "supporter";
    const x = isSupporter ? 225 : person.role === "participant" ? 115 : 355;
    return _createSpec(
      ["people", index, "label"],
      person.label,
      [x, isSupporter ? 483 : 218, 210, 14, 3],
      isSupporter ? "supporter-transit" : "meeting",
      isSupporter,
      isSupporter ? supporterMotions : NO_MOTIONS,
    );
  });
}

/** Returns every authored static and participant slot descriptor. */
export function getPrivateCaseSlotSpecs(
  input: Readonly<Input>,
): PrivateCaseSlotSpec[] {
  return [
    ..._getMeetingStaticSpecs(input),
    ..._getWaitingStaticSpecs(input),
    ..._getPersonSpecs(input),
  ];
}
