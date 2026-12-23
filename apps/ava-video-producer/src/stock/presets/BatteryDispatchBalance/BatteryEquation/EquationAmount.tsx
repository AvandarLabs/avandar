import { Text } from "../../../graphics-common/Text";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { BatteryText } from "../batteryCopy/BatteryText";
import {
  getBatteryTextLayout,
  type BatteryTextBox,
} from "../batteryCopy/getBatteryTextLayout";
import { LABEL_SIZE } from "../batteryScene/batteryScene.constants";
import type { BatteryTerm } from "../batteryLedger/getBatteryLedgerFromFrame";
import type { ReactNode } from "react";

type Props = {
  term: BatteryTerm;
  /** Names the term's texts for fit checks. */
  index: number;
  x: number;
  y: number;
  width: number;
};

/** Size of an amount that fits its column on one line. */
const AMOUNT_SIZE = 20;
/** Largest sign that stays inside the gap between two amounts. */
const MAX_OPERATOR_SIZE = 40;
/** Room between a column and the middle of the sign after it. */
const OPERATOR_OFFSET = 12;

/** One amount of the equation and the sign that leads to the next. */
export function EquationAmount({
  term: { valueKwh, valuePath, operator },
  index,
  x,
  y,
  width,
}: Readonly<Props>): ReactNode {
  const { data, secondary } = GraphicThemeHooks.useGraphicTokens().text.graphic;
  const wide: BatteryTextBox = {
    text: String(valueKwh),
    x,
    y,
    width,
    fontSize: AMOUNT_SIZE,
    maxLines: 3,
    bottom: 574,
  };
  const { numLines } = getBatteryTextLayout({ box: wide, role: data });
  return (
    <>
      <BatteryText
        box={numLines === 1 ? wide : { ...wide, fontSize: LABEL_SIZE }}
        fit={{ slotId: `equation.${index}.value`, fieldPath: valuePath }}
      />
      {operator ? (
        <Text
          fit={{ slotId: `equation.${index}.operator`, fieldPath: ["cycle"] }}
          x={x + width + OPERATOR_OFFSET}
          y={y}
          anchor="middle"
          role="secondary"
          fittedSize={Math.min(secondary.fontSize, MAX_OPERATOR_SIZE)}
        >
          {operator}
        </Text>
      ) : undefined}
    </>
  );
}
