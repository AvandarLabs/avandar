import { Text } from "../../../graphics-common/Text";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { BatteryText } from "../batteryCopy/BatteryText";
import {
  getBatteryTextLayout,
  type BatteryTextPlace,
} from "../batteryCopy/getBatteryTextLayout";
import { getFontSizeFromPlaces } from "../batteryCopy/getFontSizeFromPlaces";
import type { EquationColumn } from "./equationColumn.types";
import type { ReactNode } from "react";

type Props = {
  columns: readonly EquationColumn[];
  /** The line all amounts stand on, and the highest they may reach. */
  line: { y: number; top: number };
};

/** The lowest an amount may reach, above the note under the graphic. */
const BOTTOM = 574;
/** Largest sign that stays inside the gap between two amounts. */
const MAX_OPERATOR_SIZE = 40;
/** Room between a column and the middle of the sign after it. */
const OPERATOR_OFFSET = 12;

/** All six amounts in one size, and the signs that make them an equation. */
export function EquationAmounts({ columns, line }: Readonly<Props>): ReactNode {
  const { data, secondary } = GraphicThemeHooks.useGraphicTokens().text.graphic;
  const themeSize = GraphicThemeHooks.useGraphicFontSize("2xl");
  const places = columns.map(({ term, x, width }): BatteryTextPlace => {
    const text = String(term.valueKwh);
    return { ...line, text, x, width, maxLines: 3, bottom: BOTTOM };
  });
  const fontSize = getFontSizeFromPlaces({
    getPlaces: () => {
      return places;
    },
    role: data,
    themeSize,
  });
  return columns.map(({ term: { operator, valuePath }, x, width }, index) => {
    const box = { ...places[index], fontSize };
    return (
      <g key={index}>
        <BatteryText
          box={box}
          fit={{ slotId: `equation.${index}.value`, fieldPath: valuePath }}
        />
        {operator ? (
          <Text
            fit={{ slotId: `equation.${index}.operator`, fieldPath: ["cycle"] }}
            x={x + width + OPERATOR_OFFSET}
            y={getBatteryTextLayout({ box, role: data }).baseline}
            anchor="middle"
            role="secondary"
            fittedSize={Math.min(secondary.fontSize, MAX_OPERATOR_SIZE)}
          >
            {operator}
          </Text>
        ) : undefined}
      </g>
    );
  });
}
