import { Text } from "../../graphics-common/Text";
import { BAR_LABEL_SIZE, CALLOUT } from "./BarRace.constants";
import type { ReactNode } from "react";

type Props = {
  label: string;
  /** The bar's position in the list. */
  barIndex: number;
  /** Baseline of the name. */
  y: number;
  /** The size it is set in, if not the theme's own step. */
  size: number | undefined;
};

/** A bar's name in its callout, held to the width every theme gives it. */
export function CalloutName({
  label,
  barIndex,
  y,
  size,
}: Readonly<Props>): ReactNode {
  return (
    <Text
      x={CALLOUT.textX}
      y={y}
      size={BAR_LABEL_SIZE}
      fittedSize={size}
      fit={{
        ...CALLOUT.nameHint,
        slotId: `bars.${barIndex}.label`,
        fieldPath: ["bars", barIndex, "label"],
      }}
    >
      {label}
    </Text>
  );
}
