import { isDefined } from "@avandar/utils";
import { getEffectiveStockTextStyle } from "../../graphics-common/getEffectiveStockTextStyle";
import { getLetterReachFromLayout } from "../../primitives/LabelInRoom/getLetterReachFromLayout";
import { getPaintedWidthFromLayout } from "../../primitives/LabelInRoom/getPaintedWidthFromLayout";
import { getTextFitInsideOwnBounds } from "../../textFit/getTextFitInsideOwnBounds";
import { getSingleLineSlotFromHint } from "../../textFit/textFitSlotHelpers";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { BAR_LABEL_SIZE, CALLOUT, ROW } from "./BarRace.constants";
import type { ResolvedTypeStyle } from "../../../videoTheme/videoTheme.types";
import type { TextFitHint } from "../../textFit/textFit.types";
import type { RaceBar } from "./BarRace.types";

/** The type every callout is set in, and where its two lines stand. */
export type CalloutType = Readonly<{
  /** Size of the names, or none to keep the theme's own step. */
  nameSize: number | undefined;
  /** Size of the values, or none to keep the theme's own role. */
  valueSize: number | undefined;
  /** From the middle of the callout down to the baseline of its value. */
  valueDrop: number;
}>;

/** What one line of type takes up, or that the theme's size cannot be set. */
type Line = Readonly<{ width: number; above: number; below: number }>;

/** The share of the type size that the figures of any font stay within. */
const FIGURE_RISE = 0.76;
/** A type size in which every figure fits, to measure it before it is set. */
const PROBE_SIZE = 20;

function _getLineFromText({
  text,
  role,
  fontSize,
  hint,
}: Readonly<{
  text: string;
  role: ResolvedTypeStyle;
  fontSize: number;
  hint: Omit<TextFitHint, "skip">;
}>): Line | undefined {
  const measured = getTextFitInsideOwnBounds(
    getSingleLineSlotFromHint({
      item: "bar-race",
      tokenPath: "text.graphic",
      x: CALLOUT.textX,
      y: ROW.top + ROW.height,
      ...{ text, role, fontSize, hint },
    }),
  );
  return measured.ok
    ? {
        ...getLetterReachFromLayout(measured.value),
        width: getPaintedWidthFromLayout(measured.value),
      }
    : undefined;
}

/** The most room any of the lines takes in each direction. */
function _getLargestLine(lines: readonly Line[]): Line {
  const getMost = (side: keyof Line): number => {
    return Math.max(
      ...lines.map((line) => {
        return line[side];
      }),
    );
  };
  return {
    width: getMost("width"),
    above: getMost("above"),
    below: getMost("below"),
  };
}

/** How much smaller a line has to be set to stay inside a width and a rise. */
function _getScale({
  line,
  reach,
  rise,
}: Readonly<{ line: Line; reach: number; rise: number }>): number {
  return Math.min(1, reach / line.width, rise / line.above);
}

/**
 * The room of the widest figure these bars count up to, in the theme's size.
 * It is measured small, as a size that does not fit cannot be measured.
 */
function _getFigureLine({
  bars,
  role,
}: Readonly<{
  bars: readonly RaceBar[];
  role: ResolvedTypeStyle;
}>): Line | undefined {
  const most = Math.round(
    Math.max(
      ...bars.flatMap(({ start, end }) => {
        return [start, end];
      }),
    ),
  );
  const line = _getLineFromText({
    text: most < 100 ? "8".repeat(String(most).length) : String(most),
    role,
    fontSize: PROBE_SIZE,
    hint: CALLOUT.valueHint,
  });
  const scale = role.fontSize / PROBE_SIZE;
  return (
    line && {
      width: line.width * scale,
      above: line.above * scale,
      below: line.below * scale,
    }
  );
}

/** Lets the two lines share a row, each as large as it can stay. */
function _getTypeFromLines({
  name,
  figure,
  sizes,
}: Readonly<{
  name: Line;
  figure: Line;
  sizes: Readonly<{ name: number; value: number }>;
}>): CalloutType {
  const nameScale = _getScale({
    line: name,
    reach: CALLOUT.nameReach,
    rise: CALLOUT.nameRise,
  });
  const nameDepth = name.below * nameScale + CALLOUT.lineGap;
  const above = Math.min(figure.above, sizes.value * FIGURE_RISE);
  const valueScale = _getScale({
    line: { ...figure, above },
    reach: CALLOUT.valueReach,
    rise: ROW.pitch - name.above * nameScale - nameDepth - CALLOUT.lineGap,
  });
  return {
    nameSize: nameScale < 1 ? sizes.name * nameScale : undefined,
    valueSize: valueScale < 1 ? sizes.value * valueScale : undefined,
    valueDrop: Math.max(
      CALLOUT.valueDrop,
      nameDepth - CALLOUT.labelRise + above * valueScale,
    ),
  };
}

/** The room all names together need, unless the theme's type refuses one. */
function _getNameLine({
  bars,
  ...type
}: Readonly<{
  bars: readonly RaceBar[];
  role: ResolvedTypeStyle;
  fontSize: number;
}>): Line | undefined {
  const lines = bars
    .map(({ label }) => {
      return _getLineFromText({
        ...type,
        text: label,
        hint: CALLOUT.nameHint,
      });
    })
    .filter(isDefined);
  return lines.length === bars.length ? _getLargestLine(lines) : undefined;
}

/**
 * Sets the names and values of all callouts in the theme's own sizes, and
 * moves the values down where large names need the room. Only type that would
 * leave the canvas or run into the next callout is set smaller, by the same
 * share in every callout. A name the theme refuses keeps its size, so that
 * the name itself reports why.
 */
export function useCalloutType(bars: readonly RaceBar[]): CalloutType {
  const { mantine } = GraphicThemeHooks.useGraphicTheme();
  const { body, code } = GraphicThemeHooks.useGraphicTokens().text.graphic;
  const { role, fontSize } = getEffectiveStockTextStyle({
    role: body,
    codeRole: code,
    fontSizes: mantine.fontSizes,
    size: BAR_LABEL_SIZE,
  });
  const name = _getNameLine({ bars, role, fontSize });
  const figure = _getFigureLine({ bars, role: code });
  return name && figure
    ? _getTypeFromLines({
        name,
        figure,
        sizes: { name: fontSize, value: code.fontSize },
      })
    : {
        nameSize: undefined,
        valueSize: undefined,
        valueDrop: CALLOUT.valueDrop,
      };
}
