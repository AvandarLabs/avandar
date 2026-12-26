import { getTextLinesFromLayout } from "../../primitives/FitText/wrapTextToLines";
import { getPaintedWidthFromLayout } from "../../primitives/LabelInRoom/getPaintedWidthFromLayout";
import { getRoomyLabelLayout } from "../../primitives/RoomyLabel/getRoomyTypeFromRooms";
import {
  FIELD_PADDING,
  type LedgerColumns,
  ROW_ORDER,
  USUAL_COLUMNS,
} from "./ledgerLayout.constants";
import type { ResolvedTypeStyle } from "../../../videoTheme/videoTheme.types";
import type { FitTextSize } from "../../primitives/FitText/wrapTextToLines";
import type { ProseSemanticRole } from "./ProseSemanticRoles";

/** What a field shows. */
export type FieldText = {
  /** The part of the sentence it is for. */
  role: ProseSemanticRole;
  /** Its name. */
  name: string;
  /** Its value. */
  text: string;
};

/** The fields when each is as wide as its own words need. */
export type FittedFields = {
  /** Where each field is. */
  columns: LedgerColumns;
  /** The width the words of each field are broken at. */
  rooms: Record<ProseSemanticRole, number>;
  /** The size of the number. */
  number: FitTextSize;
  /** The size of all other values. */
  words: FitTextSize;
};

/** The width words are broken at, and the width their ink then takes. */
type Need = { room: number; width: number };
type Text = {
  text: string;
  style: ResolvedTypeStyle;
  fontSize: FitTextSize;
};
type Sizes = Pick<FittedFields, "number" | "words">;

/** Wider than any one word or name. */
const WIDEST = 900;
/** The size at which every theme can set the names of the fields. */
const NAME_SIZE = 12;
/** The sizes of words in columns that follow them, the preferred one first. */
const WORD_SIZES = [14, 12] as const;
/** A number gets no smaller than this while smaller words can prevent it. */
const LEAST_NUMBER = 18;

/** The width a usual field has for its words. */
export function getUsualRoom(role: ProseSemanticRole): number {
  return USUAL_COLUMNS[role].width - 2 * FIELD_PADDING;
}

/** The width all fields of the row have for their words together. */
const ROW_ROOM = ROW_ORDER.reduce((total, role) => {
  return total + getUsualRoom(role);
}, 0);

/** The width a text is broken at when it only just stays on one line. */
function _getLineRoom({ text, style, fontSize }: Readonly<Text>): number {
  const label = { text, width: WIDEST, role: style, fontSize };
  return Math.ceil(getRoomyLabelLayout(label)?.width ?? WIDEST);
}

/** How wide the ink of a text is when it is broken at a width. */
function _getInkWidth({
  room,
  ...text
}: Readonly<Text & Readonly<{ room: number }>>): number {
  const { style: role, ...label } = text;
  const layout = getRoomyLabelLayout({ ...label, width: room, role });
  return layout ? Math.ceil(getPaintedWidthFromLayout(layout)) : WIDEST;
}

/** The least a field needs for its name and for whole words on few lines. */
function _getNeed({
  field: { role, name, text },
  style,
  sizes: { number, words },
}: Readonly<{
  field: FieldText;
  style: ResolvedTypeStyle;
  sizes: Sizes;
}>): Need {
  const title = { text: name, style, fontSize: NAME_SIZE } as const;
  const value = { style, fontSize: role === "value" ? number : words };
  const longest = text.split(/\s+/u).map((word) => {
    return _getLineRoom({ ...value, text: word });
  });
  const room = Math.max(
    _getLineRoom(title),
    // Lines at least half as wide as the whole text are never more than three.
    _getLineRoom({ ...value, text }) / 2,
    ...longest,
  );
  const width = Math.max(
    _getInkWidth({ ...title, room }),
    _getInkWidth({ ...value, text, room }),
  );
  return { room, width };
}

/** The columns side by side, with the gaps of the usual ones between them. */
function _getColumns(
  widths: Readonly<Record<ProseSemanticRole, number>>,
): LedgerColumns {
  let moved = 0;
  const columns = ROW_ORDER.map((role) => {
    const usual = USUAL_COLUMNS[role];
    const column = { x: usual.x + moved, width: widths[role] };
    moved += column.width - usual.width;
    return [role, column] as const;
  });
  return Object.fromEntries(columns) as LedgerColumns;
}

/** The pairs of sizes to try, the preferred one first. */
function _getSizes(numbers: readonly FitTextSize[]): Sizes[] {
  const least = Math.min(LEAST_NUMBER, Math.max(...numbers));
  const [large, small] = [true, false].map((isLarge) => {
    return numbers.filter((number) => {
      return number >= least === isLarge;
    });
  });
  return [
    ...WORD_SIZES.flatMap((words) => {
      return large.map((number) => {
        return { number, words };
      });
    }),
    ...small.map((number) => {
      return { number, words: WORD_SIZES[WORD_SIZES.length - 1] };
    }),
  ];
}

type FieldsOptions = {
  fields: readonly FieldText[];
  style: ResolvedTypeStyle;
};

/** The fields at two sizes, or undefined when they are too wide for the row. */
function _getFieldsAtSizes({
  fields,
  style,
  sizes,
}: Readonly<FieldsOptions & Readonly<{ sizes: Sizes }>>):
  | FittedFields
  | undefined {
  const needs = fields.map((field) => {
    return { ...field, ..._getNeed({ field, style, sizes }) };
  });
  const spare = needs.reduce((left, { width }) => {
    return left - width;
  }, ROW_ROOM);
  if (spare < 0) {
    return undefined;
  }
  const fitted = needs.map(({ role, text, room, width }) => {
    const own = width + spare / needs.length;
    const fontSize = role === "value" ? sizes.number : sizes.words;
    // Words may use all of their field, unless their ink would then leave it.
    const isRoomy =
      own >= room && _getInkWidth({ text, style, fontSize, room: own }) <= own;
    return { role, width: own + 2 * FIELD_PADDING, room: isRoomy ? own : room };
  });
  const [widths, rooms] = (["width", "room"] as const).map((side) => {
    return Object.fromEntries(
      fitted.map((field) => {
        return [field.role, field[side]];
      }),
    ) as Record<ProseSemanticRole, number>;
  });
  return { ...sizes, columns: _getColumns(widths), rooms };
}

/**
 * Fields as wide as their own words need, so that none is broken: the room a
 * short value leaves goes to a long one. Undefined when even the smallest
 * letters are too wide for the row.
 */
export function getFittedFields({
  numbers,
  ...options
}: Readonly<
  FieldsOptions &
    Readonly<{
      /** The sizes the number may have, the largest first. */
      numbers: readonly FitTextSize[];
    }>
>): FittedFields | undefined {
  return _getSizes(numbers).reduce<FittedFields | undefined>((found, sizes) => {
    return found ?? _getFieldsAtSizes({ ...options, sizes });
  }, undefined);
}

/** Whether a text broken at a width keeps every word in one piece. */
export function hasWholeWords({
  text,
  style: role,
  fontSize,
  room: width,
}: Readonly<Text & Readonly<{ room: number }>>): boolean {
  const layout = getRoomyLabelLayout({ text, width, role, fontSize });
  const words = text.trim().split(/\s+/u).join(" ");
  return (
    layout !== undefined && getTextLinesFromLayout(layout).join(" ") === words
  );
}
