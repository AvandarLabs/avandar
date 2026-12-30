import { Text } from "../../graphics-common/Text";
import { CALLOUT } from "./BarRace.constants";
import { useCalloutValueFit } from "./useCalloutValueFit";
import type { ReactNode } from "react";

type Props = {
  value: number;
  /** The bar's position in the list. */
  barIndex: number;
  /** Baseline of the value. */
  y: number;
  /** The size it is set in, if not the theme's own role. */
  size: number | undefined;
  color: string;
};

/** The whole number a bar's length stands for, counting as the bar moves. */
export function CalloutValue({
  value,
  color,
  ...line
}: Readonly<Props>): ReactNode {
  const text = String(Math.round(value));
  const fit = useCalloutValueFit({ ...line, text });
  return fit ? (
    <Text
      role="code"
      x={CALLOUT.textX}
      y={line.y}
      fittedSize={line.size}
      fill={color}
      fit={fit}
    >
      {text}
    </Text>
  ) : null;
}
