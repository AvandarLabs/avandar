import { prop } from "@avandar/utils";
import { getRoomySizes } from "../../../primitives/RoomyLabel/roomyLabelHelpers";
import { getRulerParts } from "../AreaRuler/getRulerParts";
import { getCapacityFromFloorTiles } from "../getCapacityFromFloorTiles";
import {
  CONTEXT_COLUMN,
  PLAN_COLUMN,
  RULER,
  TABLE,
} from "../shelterPlaces.constants";
import { getStackSize, isStackPainted } from "../WordStack/wordStackHelpers";
import { getAccountRooms } from "./getAccountRooms";
import { getFigureSizes } from "./getFigureSizes";
import { getRestColumn } from "./getRestColumn";
import type { FitTextSize } from "../../../primitives/FitText/wrapTextToLines";
import type {
  FigureSizes,
  LayoutOptions,
  ShelterLayout,
} from "./shelterLayout.types";

type SizedOptions = LayoutOptions &
  Readonly<{ sizes: FigureSizes; fontSize: FitTextSize }>;
type StackSize = ReturnType<typeof getStackSize>;

/** How high all words are at one size. */
type WordSizes = {
  gross: StackSize;
  grossWithUnit: StackSize;
  usable: StackSize;
  rest: StackSize;
  roles: StackSize[];
  accounts: StackSize[];
};

/** The largest size at which the line over everything keeps its room. */
function _getContextSize({
  input,
  role,
  themeSizes,
}: Readonly<LayoutOptions>): FitTextSize {
  const { width, top, bottom } = CONTEXT_COLUMN;
  const sizes = getRoomySizes(themeSizes.words);
  return (
    sizes.find((fontSize) => {
      const texts = [input.copy.context];
      const { height, isWhole } = getStackSize({
        ...{ texts, width, fontSize, role },
      });
      return isWhole && height <= bottom - top;
    }) ?? sizes[sizes.length - 1]
  );
}

function _getRestText({ input }: Pick<LayoutOptions, "input">): string {
  return `${getCapacityFromFloorTiles(input).rest} ${input.copy.areaUnit}`;
}

function _getWordSizes({
  input,
  role,
  sizes,
  fontSize,
}: Readonly<SizedOptions>): WordSizes {
  const { copy } = input;
  const getPlanSize = (texts: readonly string[]) => {
    const { width } = sizes.planWords;
    return getStackSize({ texts, width, fontSize, role });
  };
  const getTableSize = (texts: readonly string[]) => {
    const { width } = TABLE.words;
    return getStackSize({ texts, width, fontSize, role });
  };
  return {
    gross: getPlanSize([copy.gross]),
    grossWithUnit: getPlanSize([copy.gross, copy.areaUnit]),
    usable: getPlanSize([copy.usable, copy.areaUnit]),
    rest: getStackSize({
      texts: [_getRestText({ input })],
      width: PLAN_COLUMN.right - PLAN_COLUMN.x,
      ...{ fontSize, role },
    }),
    roles: [
      ...[copy.sleeping, copy.circulation],
      ...[copy.storage, copy.closed],
    ].map((name) => {
      return getTableSize([name]);
    }),
    accounts: [
      getTableSize([copy.benchmark, copy.areaUnit]),
      ...[copy.capacity, copy.demand, copy.shortfall, copy.spare].map(
        (name) => {
          return getTableSize([name]);
        },
      ),
    ],
  };
}

type Placed = { layout: ShelterLayout; isTableFitting: boolean };

/** The words of the rest under a ruler. */
function _getRest({
  input,
  role,
  line,
  fontSize,
  rulerTop,
}: Readonly<
  SizedOptions & Readonly<{ rulerTop: number }>
>): ShelterLayout["rest"] {
  return {
    ...getRestColumn({
      text: _getRestText({ input }),
      restLeft: getRulerParts({ input, line }).restLeft,
      ...{ role, fontSize },
    }),
    room: {
      top: rulerTop + RULER.height + RULER.gap,
      bottom: PLAN_COLUMN.bottom,
      align: "top",
    },
  };
}

/** Everything in its place with words of one size. */
function _placeAll({
  words,
  ...options
}: Readonly<SizedOptions & Readonly<{ words: WordSizes }>>): Placed {
  const { line, sizes, fontSize } = options;
  const { gross, usable } = PLAN_COLUMN;
  const usableBottom = usable.top + words.usable.height;
  const rulerTop = Math.max(RULER.top, usableBottom + RULER.gap);
  const { isFitting: isTableFitting, ...rooms } = getAccountRooms({
    line,
    wordHeights: words.accounts.map(prop("height")),
  });
  return {
    isTableFitting,
    layout: {
      ...sizes,
      ...rooms,
      context: _getContextSize(options),
      words: fontSize,
      gross: {
        room: { ...gross, align: "bottom" },
        hasUnit: words.grossWithUnit.height <= gross.bottom - gross.top,
      },
      usable: {
        top: usable.top,
        bottom: rulerTop - RULER.gap,
        align: "bottom",
      },
      rulerTop,
      rest: _getRest({ ...options, rulerTop }),
    },
  };
}

/** Whether all labels keep their words whole and their room. */
function _isFitting({
  input,
  role,
  words,
  placed: { layout, isTableFitting },
}: Readonly<
  LayoutOptions & Readonly<{ words: WordSizes; placed: Placed }>
>): boolean {
  const { gross, usable } = PLAN_COLUMN;
  const { rest, accountWords, words: fontSize } = layout;
  // Both of these end near the edge of the stage.
  const lowest = [
    { texts: [_getRestText({ input })], ...rest },
    {
      texts: [input.copy.spare],
      width: TABLE.words.width,
      room: accountWords.spare,
    },
  ];
  return (
    isTableFitting &&
    words.gross.height <= gross.bottom - gross.top &&
    words.usable.height <= usable.bottom - usable.top &&
    words.rest.height <= rest.room.bottom - rest.room.top &&
    words.roles.every(({ height }) => {
      return height <= TABLE.roles.height - TABLE.margin;
    }) &&
    [
      ...[words.gross, words.usable, words.rest],
      ...[...words.roles, ...words.accounts],
    ].every(({ isWhole }) => {
      return isWhole;
    }) &&
    lowest.every(({ texts, width, room }) => {
      return isStackPainted({ texts, width, room, fontSize, role });
    })
  );
}

/**
 * Lays an input out for the theme's type. Words that belong together get one
 * size: the theme's, or the largest smaller one at which every label keeps
 * its words whole and its room. The longest labels get the smallest size.
 */
export function getShelterLayout(
  options: Readonly<LayoutOptions>,
): ShelterLayout {
  const sizes = getFigureSizes(options);
  const getLargest = ([
    fontSize,
    ...smaller
  ]: readonly FitTextSize[]): ShelterLayout => {
    const words = _getWordSizes({ ...options, sizes, fontSize });
    const placed = _placeAll({ ...options, sizes, fontSize, words });
    const isFitting = _isFitting({ ...options, words, placed });
    return isFitting || smaller.length === 0
      ? placed.layout
      : getLargest(smaller);
  };
  return getLargest(getRoomySizes(options.themeSizes.words));
}
