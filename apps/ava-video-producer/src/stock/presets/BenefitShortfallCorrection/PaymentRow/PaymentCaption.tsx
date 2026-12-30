import { PaintedFitText } from "../../../primitives/FitText/PaintedFitText/PaintedFitText";
import { getLastBaselineRise } from "../../../primitives/LabelInRoom/getLastBaselineRise";
import { LabelInRoom } from "../../../primitives/LabelInRoom/LabelInRoom";
import { useLabelInRoom } from "../../../primitives/LabelInRoom/useLabelInRoom";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { Input } from "../BenefitShortfallCorrection.schema";
import type { ReactNode } from "react";

type Props = {
  payment: Input["payments"][number];
  index: number;
  unitLabel: string;
  /** The middle of the payment's row. */
  y: number;
};

const COLUMN = { x: 48, width: 220 };
const UNIT_SIZE = 12;
/** Baselines of the name's last line and the unit's first, from the middle. */
const NAME_Y = -4;
const UNIT_Y = 15;
/** The highest the name's first baseline may stand, from the middle. */
const NAME_FIRST_Y = -42;
/** Where the unit's room ends, over the name of a payment in the next row. */
const UNIT_BOTTOM = 109;

/**
 * The payment's name beside its wells. The first one also says what one unit
 * is, as a list of amounts names its currency once. A longer name grows
 * upward, so the two always stand together at the row's middle.
 */
export function PaymentCaption({
  payment,
  index,
  unitLabel,
  y,
}: Readonly<Props>): ReactNode {
  const { color } = GraphicThemeHooks.useGraphicTokens();
  const name = useLabelInRoom({
    ...COLUMN,
    text: payment.label,
    y: y + NAME_FIRST_Y,
    fontSize: 14,
    maxLines: 3,
    bottom: y,
    fit: {
      slotId: `payments.${index}.label`,
      fieldPath: ["payments", index, "label"],
    },
  });
  return (
    <g>
      <PaintedFitText
        fitted={name}
        position={{ y: y + NAME_Y - (name ? getLastBaselineRise(name) : 0) }}
      />
      {index > 0 ? undefined : (
        <LabelInRoom
          {...COLUMN}
          text={unitLabel}
          y={y + UNIT_Y}
          fontSize={UNIT_SIZE}
          maxLines={3}
          bottom={y + UNIT_BOTTOM}
          color={color.textMuted}
          fit={{ slotId: "unitLabel", fieldPath: ["unitLabel"] }}
        />
      )}
    </g>
  );
}
