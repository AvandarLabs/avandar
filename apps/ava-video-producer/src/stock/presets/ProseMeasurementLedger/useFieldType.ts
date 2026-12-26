import { propEq } from "@avandar/utils";
import { getTextLinesFromLayout } from "../../primitives/FitText/wrapTextToLines";
import { getLastBaselineRise } from "../../primitives/LabelInRoom/getLastBaselineRise";
import { getLastLineDepthFromLayout } from "../../primitives/LabelInRoom/getLastLineDepthFromLayout";
import { getPaintedWidthFromLayout } from "../../primitives/LabelInRoom/getPaintedWidthFromLayout";
import {
  getRoomyLabelLayout,
  getRoomySizes,
  getRoomyTypeFromRooms,
} from "../../primitives/RoomyLabel/getRoomyTypeFromRooms";
import { useRoomyType } from "../../primitives/RoomyLabel/useRoomyType";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { getFieldValue } from "./getFieldValue";
import {
  getFittedFields,
  getUsualRoom,
  hasWholeWords,
  type FieldText,
  type FittedFields,
} from "./getFittedFields";
import {
  type LedgerColumns,
  NAME_BASELINE,
  NAME_BOTTOM,
  ROW_HEIGHTS,
  USUAL_COLUMNS,
} from "./ledgerLayout.constants";
import { roleMessages } from "./ProseMeasurementLedger.controls";
import { ProseSemanticRoles } from "./ProseSemanticRoles";
import type { ResolvedTypeStyle } from "../../../videoTheme/videoTheme.types";
import type { FitTextSize } from "../../primitives/FitText/wrapTextToLines";
import type { RoomyType } from "../../primitives/RoomyLabel/getRoomyTypeFromRooms";
import type { Input } from "./ProseMeasurementLedger.schema";
import type { ProseSemanticRole } from "./ProseSemanticRoles";

/** How the names and the values of all fields are set. */
export type FieldType = {
  /** The names of the fields. */
  names: RoomyType;
  /** The size of the number. */
  number: FitTextSize;
  /** The size of all other values. */
  words: FitTextSize;
  /** The first baseline of every value, from the top of its field. */
  baseline: number;
  /** The height of every field. */
  height: number;
  /** Where each field is. */
  columns: LedgerColumns;
  /** The width the words of each field are broken at. */
  rooms: Record<ProseSemanticRole, number>;
};

/** The size that always has room for the longest words on a few lines. */
const USUAL_WORDS = 14;
/** From this size on a value counts as large. */
const LEAST_LARGE = 18;
/** The room of values larger than that, on two lines at most. */
const LARGE_WORDS = { maxLines: 2, y: 40, bottom: 104 };
/** Capitals are this much of their size high. */
const CAPITAL_HEIGHT = 0.78;
/** What stays free over the values and under them. */
const GAPS = { above: 4, below: 10 };

/** The names of all fields at one size. */
function useNameType(rooms: FieldType["rooms"]): RoomyType {
  return useRoomyType({
    step: "3xs",
    rooms: ProseSemanticRoles.values.map((role) => {
      return {
        text: roleMessages[role].message,
        width: rooms[role],
        maxLines: 1,
        y: NAME_BASELINE,
        bottom: NAME_BOTTOM,
      };
    }),
  });
}

type Value = { text: string; width: number };

/** Whether a value is whole on one line at a size. */
function _isOnOneLine({
  text,
  width,
  role,
  fontSize,
}: Readonly<
  Value & { role: ResolvedTypeStyle; fontSize: FitTextSize }
>): boolean {
  const layout = getRoomyLabelLayout({ text, width, role, fontSize });
  return (
    layout !== undefined &&
    getTextLinesFromLayout(layout).length === 1 &&
    getPaintedWidthFromLayout(layout) <= width
  );
}

/** The sizes at which the number stays in one piece, the largest first. */
function useNumberSizes(text: string): FitTextSize[] {
  const role = GraphicThemeHooks.useGraphicTokens().text.graphic.data;
  const sizes = getRoomySizes(GraphicThemeHooks.useGraphicFontSize("6xl"));
  const width = getUsualRoom("value");
  const largest = sizes.findIndex((fontSize) => {
    return _isOnOneLine({ text, width, role, fontSize });
  });
  // Without such a size, the smallest one.
  return sizes.slice(largest);
}

/**
 * The size of all other values. They stay on one line as long as that leaves
 * them large, then they take two, and the longest ones as many as they need.
 */
function useWordSize(values: readonly Value[]): FitTextSize {
  const role = GraphicThemeHooks.useGraphicTokens().text.graphic.data;
  const themeSize = GraphicThemeHooks.useGraphicFontSize("2xl");
  const large = getRoomySizes(themeSize).find((fontSize) => {
    return (
      fontSize >= LEAST_LARGE &&
      values.every((value) => {
        return _isOnOneLine({ ...value, role, fontSize });
      })
    );
  });
  const { fontSize } = getRoomyTypeFromRooms({
    ...{ role, themeSize, usualSize: USUAL_WORDS },
    rooms: values.map((value) => {
      return { ...value, ...LARGE_WORDS };
    }),
  });
  return large ?? fontSize;
}

/** The usual fields, or others where one of their words would be broken. */
function useFields(fields: readonly FieldText[]): FittedFields {
  const style = GraphicThemeHooks.useGraphicTokens().text.graphic.data;
  const numbers = useNumberSizes(
    fields.find(propEq("role", "value"))?.text ?? "",
  );
  const values = fields
    .filter(({ role }) => {
      return role !== "value";
    })
    .map(({ role, text }) => {
      return { text, width: getUsualRoom(role) };
    });
  const words = useWordSize(values);
  const isWhole = values.every(({ text, width }) => {
    return hasWholeWords({ text, style, fontSize: words, room: width });
  });
  const fitted = isWhole
    ? undefined
    : getFittedFields({ fields, style, numbers });
  const rooms = Object.fromEntries(
    fields.map(({ role }) => {
      return [role, getUsualRoom(role)];
    }),
  ) as FittedFields["rooms"];
  return fitted ?? { columns: USUAL_COLUMNS, rooms, number: numbers[0], words };
}

/** The sizes of all words in the fields, and the room they need. */
export function useFieldType(input: Readonly<Input>): FieldType {
  const style = GraphicThemeHooks.useGraphicTokens().text.graphic.data;
  const fields = ProseSemanticRoles.values.map((role) => {
    const { text } = getFieldValue({ input, role });
    return { role, name: roleMessages[role].message, text };
  });
  const { columns, rooms, number, words } = useFields(fields);
  const names = useNameType(rooms);
  const baseline =
    NAME_BOTTOM + GAPS.above + CAPITAL_HEIGHT * Math.max(number, words);
  const depths = fields.map(({ role, text }) => {
    const fontSize = role === "value" ? number : words;
    const label = { text, width: rooms[role], role: style, fontSize };
    const layout = getRoomyLabelLayout(label);
    return layout
      ? getLastBaselineRise(layout) + getLastLineDepthFromLayout(layout)
      : 0;
  });
  const { least, most } = ROW_HEIGHTS;
  const needed = baseline + Math.max(...depths) + GAPS.below;
  const height = Math.min(most, Math.max(least, needed));
  return { names, number, words, baseline, height, columns, rooms };
}
