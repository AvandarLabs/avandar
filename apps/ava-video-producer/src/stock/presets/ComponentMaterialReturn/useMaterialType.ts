import { isDefined, propEq } from "@avandar/utils";
import {
  getRoomyLabelLayout,
  getRoomyTypeFromRooms,
} from "../../primitives/RoomyLabel/getRoomyTypeFromRooms";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { getEquationY, getLegendPlace } from "./getLegendPlace";
import { getMaterialTotalsFromInput } from "./getMaterialBalanceFromInput";
import { getMaterialItemsFromInput } from "./getMaterialItemsFromInput";
import {
  getEquationText,
  getLegendText,
  getMassText,
} from "./getMaterialTexts";
import { MATERIAL_WORDS, PART_WORDS } from "./materialWords.constants";
import type { ResolvedTypeStyle } from "../../../videoTheme/videoTheme.types";
import type {
  LabelRoom,
  RoomyType,
} from "../../primitives/RoomyLabel/getRoomyTypeFromRooms";
import type { Input } from "./ComponentMaterialReturn.schema";
import type { MaterialBoard } from "./getMaterialBoardFromInput";

/** One size for each group of words, and the rows that depend on them. */
export type MaterialType = {
  heading: RoomyType;
  /** The names of zones and routes. */
  name: RoomyType;
  /** The first baseline of the names under the zones. */
  nameY: number;
  /** The totals under the zones, their first baseline and where they end. */
  total: RoomyType;
  totalY: number;
  totalBottom: number;
  /** The numbers of the parts. */
  number: RoomyType;
  /** The masses on the parts, or undefined if one of them has no room. */
  partMass: RoomyType | undefined;
  legend: RoomyType;
  equation: RoomyType;
  note: RoomyType;
  /** The room for the repair route's name below the cradle, if it fits. */
  cradleNameWidth: number | undefined;
};

type Sources = { board: MaterialBoard; input: Input };
type TypeStep = "small" | "medium" | "large" | "largest";
/** Finds the size of a group of words from the rooms they have. */
type GetType = (
  options: Readonly<{ size: TypeStep; rooms: LabelRoom[] }>,
) => RoomyType;
/** Whether a text has room on one line. */
type FitsOnLine = (
  options: Readonly<
    Pick<LabelRoom, "text" | "width"> & Partial<Pick<RoomyType, "fontSize">>
  >,
) => boolean;

/** The smallest size, for which every place on the stage is made. */
const USUAL_SIZE = 12;
/** The least room between the names of two zones. */
const NAME_GAP = 4;

/** A room that starts at its own first baseline. */
function _makeRoom({
  text,
  width,
  maxLines = 1,
  height,
}: Readonly<{
  text: string;
  width: number;
  maxLines?: number;
  height: number;
}>): LabelRoom {
  return { text, width, maxLines, y: 0, bottom: height };
}

/** The totals of all zones on as few lines as all of them fit on. */
function _getTotalRows({
  board,
  input,
  getType,
  fitsOnLine,
}: Readonly<
  Sources & Readonly<{ getType: GetType; fitsOnLine: FitsOnLine }>
>): Pick<MaterialType, "total" | "totalY" | "totalBottom" | "nameY"> {
  const { total: row, name } = MATERIAL_WORDS;
  const width = board.wordWidth;
  const texts = Object.values(getMaterialTotalsFromInput(input))
    .flat()
    .map(({ massKg }) => {
      return getMassText({ massKg, unit: input.copy.unit });
    });
  const total = getType({
    size: "largest",
    rooms: texts.map((text) => {
      return _makeRoom({ text, width, height: 2 * row.depth });
    }),
  });
  const isOnOneLine = texts.every((text) => {
    return fitsOnLine({ text, width, fontSize: total.fontSize });
  });
  const totalY = board.floor + row.fromFloor;
  const lowest = totalY + total.drop + (isOnOneLine ? 0 : row.lineStep);
  return {
    total,
    totalY,
    // Room for its lines only, so that no letter spacing adds another one.
    totalBottom: lowest + row.depth,
    nameY: lowest + name.step,
  };
}

/** The rooms of all names under zones and behind the marks over the bench. */
function _getNameRooms({
  board,
  input: { copy },
  nameY,
}: Readonly<Sources & Readonly<{ nameY: number }>>): LabelRoom[] {
  const { heading, key, mark, name } = MATERIAL_WORDS;
  return [
    ...[
      copy.returned,
      copy.output,
      copy.recycle,
      copy.residue,
      copy.replacement,
    ].map((text) => {
      return _makeRoom({
        text,
        width: board.wordWidth,
        maxLines: name.maxLines,
        height: name.bottom - nameY,
      });
    }),
    ...[copy.reuse, copy.repair].map((text) => {
      return _makeRoom({
        text,
        width: heading.columnWidth - mark.step,
        height: key.bottom - key.y,
      });
    }),
  ];
}

/** The room between two zone names, if repair can be named there. */
function _getCradleNameWidth({
  board: { middles, wordWidth },
  input: { copy, parts },
  name: { fontSize },
  fitsOnLine,
}: Readonly<Sources & Readonly<{ name: RoomyType; fitsOnLine: FitsOnLine }>>):
  | number
  | undefined {
  const width = middles.assembled - middles.returned - wordWidth - 2 * NAME_GAP;
  return parts.some(propEq("route", "repair")) &&
    fitsOnLine({ text: copy.repair, width, fontSize })
    ? width
    : undefined;
}

/** The sizes of the words on the parts and of the names behind them. */
function _getPartTypes({
  board: { part },
  input,
  getType,
  fitsOnLine,
}: Readonly<
  Sources & Readonly<{ getType: GetType; fitsOnLine: FitsOnLine }>
>): Pick<MaterialType, "number" | "partMass" | "legend"> {
  const { number, mass, margin } = PART_WORDS;
  const width = part.width - margin;
  const items = getMaterialItemsFromInput(input);
  const masses = items.map(({ massKg }) => {
    const text = getMassText({ massKg, unit: input.copy.unit });
    return _makeRoom({ text, width, height: mass.bottom - mass.y });
  });
  const hasMasses = part.height > mass.bottom && masses.every(fitsOnLine);
  const { y, bottom } = getLegendPlace({ index: 0, numItems: items.length });
  return {
    number: getType({
      size: "large",
      rooms: items.map((_, index) => {
        const height = number.bottom - number.y;
        return _makeRoom({ text: String(index + 1), width, height });
      }),
    }),
    partMass: hasMasses ? getType({ size: "small", rooms: masses }) : undefined,
    legend: getType({
      size: "medium",
      rooms: items.map(({ label }, index) => {
        const own = hasMasses ? undefined : masses[index].text;
        return _makeRoom({
          text: getLegendText({ index, label, mass: own }),
          width: MATERIAL_WORDS.legend.columnWidth,
          maxLines: 3,
          height: bottom - y,
        });
      }),
    }),
  };
}

/** The sizes of what stands over the bench and at the foot of the stage. */
function _getOuterTypes({
  input,
  getType,
}: Readonly<{ input: Input; getType: GetType }>): Pick<
  MaterialType,
  "heading" | "equation" | "note"
> {
  const { equation, heading, note, width } = MATERIAL_WORDS;
  const equationY = getEquationY(getMaterialItemsFromInput(input).length);
  return {
    heading: getType({
      size: "medium",
      rooms: Object.values(input.decision).map((text) => {
        return _makeRoom({
          text,
          width: heading.columnWidth,
          maxLines: 2,
          height: heading.bottom - heading.y,
        });
      }),
    }),
    equation: getType({
      size: "largest",
      rooms: [
        _makeRoom({
          text: getEquationText(input),
          width,
          height: equation.bottom - equationY,
        }),
      ],
    }),
    note: getType({
      size: "small",
      rooms: [
        _makeRoom({
          text: input.copy.disclaimer,
          width,
          height: note.bottom - note.y,
        }),
      ],
    }),
  };
}

/** Finds sizes and checks lines in one type style. */
function _makeReaders({
  role,
  sizes,
}: Readonly<{ role: ResolvedTypeStyle; sizes: Record<TypeStep, number> }>): {
  getType: GetType;
  fitsOnLine: FitsOnLine;
} {
  return {
    getType: ({ size, rooms }) => {
      const themeSize = sizes[size];
      return getRoomyTypeFromRooms({
        role,
        themeSize,
        usualSize: USUAL_SIZE,
        rooms,
      });
    },
    fitsOnLine: ({ text, width, fontSize = USUAL_SIZE }) => {
      const line = { role, fontSize, text, width, maxLines: 1 };
      return isDefined(getRoomyLabelLayout(line));
    },
  };
}

/** The sizes of all words, so that alike things look alike. */
export function useMaterialType({
  board,
  input,
}: Readonly<Sources>): MaterialType {
  const { getType, fitsOnLine } = _makeReaders({
    role: GraphicThemeHooks.useGraphicTokens().text.graphic.data,
    sizes: {
      small: GraphicThemeHooks.useGraphicFontSize("3xs"),
      medium: GraphicThemeHooks.useGraphicFontSize("xs"),
      large: GraphicThemeHooks.useGraphicFontSize("md"),
      largest: GraphicThemeHooks.useGraphicFontSize("xl"),
    },
  });
  const sources = { board, input };
  const totals = _getTotalRows({ ...sources, getType, fitsOnLine });
  const name = getType({
    size: "medium",
    rooms: _getNameRooms({ ...sources, nameY: totals.nameY }),
  });
  return {
    ...totals,
    ..._getPartTypes({ ...sources, getType, fitsOnLine }),
    ..._getOuterTypes({ input, getType }),
    name,
    cradleNameWidth: _getCradleNameWidth({ ...sources, name, fitsOnLine }),
  };
}
