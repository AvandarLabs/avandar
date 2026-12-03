import { Text } from "../../../graphics-common/Text";
import type { StockTextLayout } from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { ReactNode } from "react";

type Props = {
  fitted: StockTextLayout & { profile: "classic" };
  role: "choice" | "question";
  fill?: string;
};

/** Paints classic-profile lines for ForkLabelLines without altering layout. */
export function ClassicForkLabelLines({
  fitted,
  role,
  fill,
}: Readonly<Props>): ReactNode {
  const lines = fitted.lines.reduce<Array<{ text: string; start: number }>>(
    (result, text) => {
      const last = result.at(-1);
      result.push({ text, start: last ? last.start + last.text.length : 0 });
      return result;
    },
    [],
  );
  return (
    <>
      {lines.map(({ text, start }, index) => {
        return (
          <Text
            key={start}
            role={role}
            x={fitted.slot.x}
            y={fitted.slot.y + index * fitted.style.lineHeight}
            fittedSize={fitted.slot.fontSize}
            anchor="middle"
            fill={fill}
          >
            {text}
          </Text>
        );
      })}
    </>
  );
}
