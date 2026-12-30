import { getTextLinesFromLayout } from "../../../primitives/FitText/wrapTextToLines";
import {
  getRoomyLabelLayout,
  getRoomySizes,
} from "../../../primitives/RoomyLabel/roomyLabelHelpers";
import { useRoomyType } from "../../../primitives/RoomyLabel/useRoomyType";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { getGroupNameType } from "../GroupName/groupNameTypeHelpers";
import {
  BASELINES,
  CARD,
  PATH_ROOMS,
  STAGE_X,
  WORD_BOTTOMS,
  WORD_INSET,
} from "./drillPlaces.constants";
import type { ResolvedTypeStyle } from "../../../../videoTheme/videoTheme.types";
import type { FitTextSize } from "../../../primitives/FitText/wrapTextToLines";
import type { RoomyType } from "../../../primitives/RoomyLabel/roomyLabelHelpers";
import type { GroupNameType } from "../GroupName/groupNameTypeHelpers";
import type { Input } from "../NestedDrilldownWindow.schema";
import type { DrillPlan } from "./drillPlan.types";

/** The type sizes of a frame. No part of the motion changes any of them. */
export type DrillTypes = {
  title: FitTextSize;
  /** The root of the path and the words over the records. */
  heads: RoomyType;
  /** Every group name, wherever it stands. */
  groups: GroupNameType;
  /** The names of the records. */
  names: FitTextSize;
};

/** The sizes that are kept even if a long word has to be broken. */
const USUAL_SIZES = { title: 24, name: 14 };
/** Over and under the lines of a name. */
const NAME_MARGIN = 3.5;
/** From the top of the title's letters to where its room ends. */
const TITLE_HEIGHT = 66;
/** A title or a name has one line or two. */
const MOST_LINES = 2;

type SizeRoom = { width: number; height: number; usualSize: number };

/** Whether a text fits, with whole words if it is set larger than usual. */
function _isFitting({
  text,
  room: { width, height, usualSize },
  role,
  fontSize,
}: Readonly<{
  text: string;
  room: SizeRoom;
  role: ResolvedTypeStyle;
  fontSize: FitTextSize;
}>): boolean {
  const layout = getRoomyLabelLayout({
    ...{ text, width, role, fontSize },
    maxLines: MOST_LINES,
  });
  if (!layout) {
    return false;
  }
  const lines = getTextLinesFromLayout(layout);
  const isWhole = lines.join(" ") === text.trim().split(/\s+/u).join(" ");
  return (
    (isWhole || fontSize <= usualSize) && lines.length * fontSize <= height
  );
}

/** The largest size of a step of the theme at which every text fits. */
function useFittingSize({
  step,
  texts,
  room,
}: Readonly<{
  step: "6xl" | "xs";
  texts: readonly string[];
  room: SizeRoom;
}>): FitTextSize {
  const role = GraphicThemeHooks.useGraphicTokens().text.graphic.data;
  const sizes = getRoomySizes(GraphicThemeHooks.useGraphicFontSize(step));
  return (
    sizes.find((fontSize) => {
      return texts.every((text) => {
        return _isFitting({ text, room, role, fontSize });
      });
    }) ?? sizes[sizes.length - 1]
  );
}

/** The words that are set like the root of the path, and their rooms. */
function _getHeadRooms({
  dimensions,
  labels,
}: Readonly<Input>): Parameters<typeof useRoomyType>[0]["rooms"] {
  const width = STAGE_X.right - STAGE_X.left - 2 * WORD_INSET;
  const getRoom = ({
    text,
    row,
  }: Readonly<{ text: string; row: "row" | "detail" | "dimension" }>) => {
    const [y, bottom] = [BASELINES[row], WORD_BOTTOMS[row]];
    return { text, width, maxLines: 1, y, bottom };
  };
  return [
    {
      text: labels.root,
      width: PATH_ROOMS.root,
      maxLines: 2,
      y: BASELINES.path,
      bottom: WORD_BOTTOMS.path,
    },
    getRoom({ text: dimensions[0], row: "row" }),
    getRoom({ text: labels.context, row: "row" }),
    getRoom({ text: labels.detail, row: "detail" }),
    getRoom({ text: dimensions[1], row: "dimension" }),
  ];
}

/** The type sizes a theme has room for in the places of an input. */
export function useDrillTypes({
  input,
  plan,
}: Readonly<{ input: Input; plan: DrillPlan }>): DrillTypes {
  const theme = GraphicThemeHooks.useGraphicTheme();
  const heads = useRoomyType({ step: "xs", rooms: _getHeadRooms(input) });
  const title = useFittingSize({
    step: "6xl",
    texts: [input.labels.title],
    room: {
      width: STAGE_X.right - STAGE_X.left,
      height: TITLE_HEIGHT,
      usualSize: USUAL_SIZES.title,
    },
  });
  const names = useFittingSize({
    step: "xs",
    texts: input.records.map(({ label }) => {
      return label;
    }),
    room: {
      width: plan.leastCardWidth - 2 * CARD.inset,
      height: plan.cardHeight - 2 * NAME_MARGIN,
      usualSize: USUAL_SIZES.name,
    },
  });
  const columns = [...plan.groups, ...plan.subgroups];
  const groups = getGroupNameType({
    theme,
    names: columns.map(({ name }) => {
      return name;
    }),
    room: Math.min(
      PATH_ROOMS.level,
      ...columns.map(({ box }) => {
        return box.width - 2 * WORD_INSET;
      }),
    ),
  });
  return { title, heads, names, groups };
}
