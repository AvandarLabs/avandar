import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { BatteryText } from "../batteryCopy/BatteryText";
import {
  getBatteryTextLayout,
  type BatteryTextBox,
} from "../batteryCopy/getBatteryTextLayout";
import { LABEL_SIZE } from "../batteryScene/batteryScene.constants";
import { EquationAmount } from "./EquationAmount";
import { StoredQualifier } from "./StoredQualifier";
import type { Input } from "../BatteryDispatchBalance.schema";
import type { BatteryTerm } from "../batteryLedger/getBatteryLedgerFromFrame";
import type { ReactNode } from "react";

type Props = {
  terms: readonly BatteryTerm[];
  /** Amounts are written down only once the cycle is over. */
  isSettled: boolean;
  copy: Input["copy"];
};

const COLUMN = { x: 32, pitch: 152, width: 124 } as const;
/** From the last line of the longest caption to the amounts. */
const AMOUNT_DROP = 28;

function _getCaptionBox({
  text,
  index,
}: Readonly<{ text: string; index: number }>): BatteryTextBox {
  return {
    text,
    x: COLUMN.x + index * COLUMN.pitch,
    y: 455,
    width: COLUMN.width,
    fontSize: LABEL_SIZE,
    maxLines: 4,
    bottom: 505,
  };
}

/**
 * The account of the cycle. Its captions wait in place from the start, and
 * all amounts appear together once the battery is at rest. Loss terms stay
 * when their channels are hidden or empty.
 */
export function BatteryEquation({
  terms,
  isSettled,
  copy,
}: Readonly<Props>): ReactNode {
  const role = GraphicThemeHooks.useGraphicTokens().text.graphic.data;
  const captions = terms.map(({ labelField }, index) => {
    return _getCaptionBox({ text: copy[labelField], index });
  });
  const amountY =
    AMOUNT_DROP +
    Math.max(
      ...captions.map((box) => {
        return getBatteryTextLayout({ box, role }).lastBaseline;
      }),
    );
  return (
    <g data-energy-equation="true">
      {terms.map((term, index) => {
        const { labelField, qualifier } = term;
        const { x, width } = captions[index];
        return (
          <g key={`${labelField}.${index}`}>
            {qualifier ? (
              <StoredQualifier {...{ qualifier, x, width }} />
            ) : undefined}
            <BatteryText
              box={captions[index]}
              fit={{
                slotId: `equation.${index}.label`,
                fieldPath: ["copy", labelField],
              }}
            />
            {isSettled ? (
              <EquationAmount y={amountY} {...{ term, index, x, width }} />
            ) : undefined}
          </g>
        );
      })}
    </g>
  );
}
