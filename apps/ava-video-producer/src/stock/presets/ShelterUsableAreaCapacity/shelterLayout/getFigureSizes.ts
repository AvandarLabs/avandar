import { getLetterReachFromLayout } from "../../../primitives/LabelInRoom/getLetterReachFromLayout";
import { getPaintedWidthFromLayout } from "../../../primitives/LabelInRoom/getPaintedWidthFromLayout";
import {
  getRoomyLabelLayout,
  getRoomySizes,
} from "../../../primitives/RoomyLabel/getRoomyTypeFromRooms";
import { getRulerParts } from "../AreaRuler/getRulerParts";
import { getCapacityFromFloorTiles } from "../getCapacityFromFloorTiles";
import { PLAN_COLUMN, TABLE } from "../shelterPlaces.constants";
import type { ResolvedTypeStyle } from "../../../../videoTheme/videoTheme.types";
import type { FitTextSize } from "../../../primitives/FitText/wrapTextToLines";
import type { FigureSizes, LayoutOptions } from "./shelterLayout.types";

type RoomyFigure = {
  /** The figure and the width it has. */
  figure: number;
  width: number;
};

/** How wide a figure is painted, or undefined if it takes two lines. */
function _getPaintedWidth({
  figure,
  width,
  fontSize,
  role,
}: Readonly<
  RoomyFigure & Readonly<{ fontSize: FitTextSize; role: ResolvedTypeStyle }>
>): number | undefined {
  const text = String(figure);
  const layout = getRoomyLabelLayout({ text, width, role, fontSize });
  const isOnOneLine =
    layout !== undefined && getLetterReachFromLayout(layout).numLines === 1;
  return isOnOneLine ? getPaintedWidthFromLayout(layout) : undefined;
}

/**
 * The largest size up to the theme's at which figures fit their columns.
 * Letters that the theme sets apart move closer where a figure is long.
 */
function _getFigureSize({
  figures,
  themeSize,
  role: { letterSpacing: _letterSpacing, ...role },
}: Readonly<{
  figures: readonly RoomyFigure[];
  themeSize: number;
  role: ResolvedTypeStyle;
}>): FitTextSize {
  const sizes = getRoomySizes(themeSize);
  return (
    sizes.find((fontSize) => {
      return figures.every((entry) => {
        const width = _getPaintedWidth({ ...entry, fontSize, role });
        return width !== undefined && width <= entry.width;
      });
    }) ?? sizes[sizes.length - 1]
  );
}

/** The figures over the plan and the ruler, and those of the accounts. */
function _getFigures(input: LayoutOptions["input"]): {
  onPlan: RoomyFigure[];
  inTable: RoomyFigure[];
} {
  const { gross, usable, equivalents, shortfall, spare } =
    getCapacityFromFloorTiles(input);
  const { illustrativeAreaPerPlace, registeredPeople } = input;
  return {
    onPlan: [gross, usable].map((figure) => {
      return { figure, width: PLAN_COLUMN.figureWidth };
    }),
    inTable: [
      ...[illustrativeAreaPerPlace, equivalents, registeredPeople],
      ...[shortfall, spare],
    ].map((figure) => {
      return { figure, width: TABLE.figureWidth };
    }),
  };
}

/** The figures' sizes, and the column their words get over the plan. */
export function getFigureSizes({
  input,
  role,
  themeSizes,
  line,
}: Readonly<LayoutOptions>): FigureSizes {
  const { equivalents, roleAreas } = getCapacityFromFloorTiles(input);
  const { onPlan, inTable } = _getFigures(input);
  const fontSize = _getFigureSize({
    figures: [...onPlan, ...inTable],
    themeSize: themeSizes.figure,
    role,
  });
  const widest = Math.max(
    ...onPlan.map((entry) => {
      return _getPaintedWidth({ ...entry, fontSize, role }) ?? entry.width;
    }),
  );
  const x = PLAN_COLUMN.x + widest + PLAN_COLUMN.gap;
  const usedWidth = getRulerParts({ input, line }).usedWidth;
  return {
    figure: fontSize,
    number: getRoomySizes(themeSizes.area)[0],
    planWords: { x, width: PLAN_COLUMN.right - x },
    used: _getFigureSize({
      figures: [
        { figure: equivalents, width: usedWidth - 2 * line - TABLE.margin },
      ],
      themeSize: themeSizes.area,
      role,
    }),
    area: _getFigureSize({
      figures: Object.values(roleAreas).map((figure) => {
        return { figure, width: TABLE.areaWidth };
      }),
      themeSize: themeSizes.area,
      role,
    }),
  };
}
