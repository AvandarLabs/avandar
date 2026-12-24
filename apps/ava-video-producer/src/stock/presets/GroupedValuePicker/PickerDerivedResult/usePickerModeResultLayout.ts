import { FIT_TEXT_SIZES } from "../../../primitives/FitText/wrapTextToLines";
import { getPaintedWidthFromLayout } from "../../../primitives/LabelInRoom/getPaintedWidthFromLayout";
import { useLabelInRoom } from "../../../primitives/LabelInRoom/useLabelInRoom";
import { getRoomyLabelLayout } from "../../../primitives/RoomyLabel/getRoomyTypeFromRooms";
import { useRoomyType } from "../../../primitives/RoomyLabel/useRoomyType";
import { useCappedStroke } from "../../../primitives/useCappedStroke/useCappedStroke";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import {
  PICKER_RESULT_BOX,
  RESULT_COLUMN,
  RESULT_CORNER,
  RESULT_TITLE_ROOM,
} from "./PickerDerivedResult.constants";
import type { StockTextLayout } from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type {
  LabelRoom,
  RoomyType,
} from "../../../primitives/RoomyLabel/getRoomyTypeFromRooms";
import type { TextFitContainer } from "../../../textFit/textFit.types";
import type { Input } from "../GroupedValuePicker.schema";

/** The words of the field that takes the most frequent value. */
export type PickerModeWords = {
  input: Input;
  value: number | null;
  /** The value, or the words for a missing one. */
  result: string;
  unit: string;
};

type Options = PickerModeWords;

/** The size that decides whether a unit fits beside its name. */
const LEAST_NAME_SIZE = FIT_TEXT_SIZES[1];
const { x: LEFT, width: WIDTH } = RESULT_COLUMN;
const KIND_ROOM = { text: "Mode value", y: 404, bottom: 413, maxLines: 1 };
const VALUE_ROOM = { y: 430, bottom: 462, maxLines: 3 };
const MISSING_BOTTOM = 530;
/** The unit has a line of its own, so that the value never reads as a count. */
const UNIT_ROOM = { y: 491, bottom: 533.5, maxLines: 3 };
/** The name of the unit, and its baseline when a long unit stands under it. */
const UNIT_NAME = { text: "Unit:", width: 60, space: 5, stackedY: 474 };
type RoomName = "title" | "kind" | "result" | "unitName" | "unit";

function _getRooms({
  input,
  value,
  result,
  unit,
  isStacked,
}: Readonly<
  Options & {
    /** Whether the unit is too long to stand beside its name. */
    isStacked: boolean;
  }
>): Record<RoomName, LabelRoom> {
  const { text, width, stackedY } = UNIT_NAME;
  return {
    title: { ...RESULT_TITLE_ROOM, text: input.labels.result, width: WIDTH },
    kind: { ...KIND_ROOM, width: WIDTH },
    result: {
      ...VALUE_ROOM,
      text: result,
      width: WIDTH,
      bottom: value === null ? MISSING_BOTTOM : VALUE_ROOM.bottom,
    },
    unitName: {
      text,
      width,
      maxLines: 1,
      ...(isStacked ? { y: stackedY, bottom: UNIT_ROOM.y - 11 } : UNIT_ROOM),
    },
    unit: {
      ...UNIT_ROOM,
      text: unit,
      width: isStacked ? WIDTH : WIDTH - width,
    },
  };
}

/** Where the words of the field stand, and how large the theme sets them. */
export type PickerModeResultLayout = {
  rooms: Record<RoomName, LabelRoom>;
  /** The left edge of every word but a unit that stands beside its name. */
  left: number;
  unitX: number;
  nameType: RoomyType;
  valueType: RoomyType;
  unitName: StockTextLayout | undefined;
  container: TextFitContainer;
};

/** The box of the field, for checking that its words stay in it. */
function useResultContainer(): TextFitContainer {
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  return {
    ...PICKER_RESULT_BOX,
    radius: scales.corner(RESULT_CORNER),
    stroke: useCappedStroke("hairline") / 2,
  };
}

/** Whether a unit is too long to stand beside its name. */
function useIsUnitStacked(unit: string): boolean {
  const role = GraphicThemeHooks.useGraphicTokens().text.graphic.data;
  const beside = getRoomyLabelLayout({
    role: { ...role, letterSpacing: undefined },
    text: unit,
    width: WIDTH - UNIT_NAME.width,
    fontSize: LEAST_NAME_SIZE,
    maxLines: 1,
  });
  return beside === undefined;
}

/** Lays out the field: its name, the value named as the mode, and the unit. */
export function usePickerModeResultLayout(
  words: Readonly<PickerModeWords>,
): PickerModeResultLayout {
  const container = useResultContainer();
  const isStacked = useIsUnitStacked(words.unit);
  const rooms = _getRooms({ ...words, isStacked });
  const { title, kind, unitName: nameRoom, unit } = rooms;
  const nameType = useRoomyType({
    step: "xs",
    rooms: words.value === null ? [title, kind] : [title, kind, nameRoom, unit],
  });
  const unitName = useLabelInRoom({
    ...nameRoom,
    x: LEFT,
    y: nameRoom.y + nameType.drop,
    fontSize: nameType.fontSize,
    fit: {
      slotId: "derivedResult.unitName",
      fieldPath: ["labels", "unit"],
      container,
    },
  });
  const nameWidth = unitName
    ? getPaintedWidthFromLayout(unitName)
    : UNIT_NAME.width;
  return {
    rooms,
    left: LEFT,
    unitX: isStacked ? LEFT : LEFT + UNIT_NAME.space + nameWidth,
    nameType,
    valueType: useRoomyType({ step: "2xl", rooms: [rooms.result] }),
    unitName,
    container,
  };
}
