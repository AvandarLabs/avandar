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
  COLUMNS,
  FIELD_PADDING,
  NAME_BASELINE,
  NAME_BOTTOM,
  ROW_HEIGHTS,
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

/** The width a field has for its words. */
export function getTextWidth(role: ProseSemanticRole): number {
  return COLUMNS[role].width - 2 * FIELD_PADDING;
}

/** The names of all fields at one size. */
function useNameType(): RoomyType {
  return useRoomyType({
    step: "3xs",
    rooms: ProseSemanticRoles.values.map((role) => {
      return {
        text: roleMessages[role].message,
        width: getTextWidth(role),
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

/** The largest size of the theme at which the number stays in one piece. */
function useNumberSize(text: string): FitTextSize {
  const role = GraphicThemeHooks.useGraphicTokens().text.graphic.data;
  const sizes = getRoomySizes(GraphicThemeHooks.useGraphicFontSize("6xl"));
  const width = getTextWidth("value");
  return (
    sizes.find((fontSize) => {
      return _isOnOneLine({ text, width, role, fontSize });
    }) ?? sizes[sizes.length - 1]
  );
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

/** The sizes of all words in the fields, and the height they need. */
export function useFieldType(input: Readonly<Input>): FieldType {
  const role = GraphicThemeHooks.useGraphicTokens().text.graphic.data;
  const names = useNameType();
  const values = ProseSemanticRoles.values.map((name) => {
    const { text } = getFieldValue({ input, role: name });
    return { name, text, width: getTextWidth(name) };
  });
  const number = useNumberSize(getFieldValue({ input, role: "value" }).text);
  const words = useWordSize(
    values.filter(({ name }) => {
      return name !== "value";
    }),
  );
  const baseline =
    NAME_BOTTOM + GAPS.above + CAPITAL_HEIGHT * Math.max(number, words);
  const depths = values.map(({ name, text, width }) => {
    const fontSize = name === "value" ? number : words;
    const layout = getRoomyLabelLayout({ text, width, role, fontSize });
    return layout
      ? getLastBaselineRise(layout) + getLastLineDepthFromLayout(layout)
      : 0;
  });
  const { least, most } = ROW_HEIGHTS;
  const needed = baseline + Math.max(...depths) + GAPS.below;
  const height = Math.min(most, Math.max(least, needed));
  return { names, number, words, baseline, height };
}
