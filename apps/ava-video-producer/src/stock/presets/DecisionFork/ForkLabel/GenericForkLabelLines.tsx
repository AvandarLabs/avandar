import { GenericText } from "../../../graphics-common/GenericText";
import type { ResolvedTypeStyle } from "../../../../videoTheme/videoTheme.types";
import type { StockTextLayout } from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { ReactNode } from "react";

type Props = {
  fitted: StockTextLayout & { profile: "generic" };
  roleStyle: ResolvedTypeStyle;
  fill?: string;
  slotId?: string;
  filter?: string;
};

/** Paints generic-profile lines for ForkLabelLines from measured runs. */
export function GenericForkLabelLines({
  fitted,
  roleStyle,
  fill,
  slotId,
  filter,
}: Readonly<Props>): ReactNode {
  const firstBaseline = fitted.layout.lines[0]?.baseline ?? 0;
  return (
    <>
      {fitted.layout.lines.map((line) => {
        return (
          <GenericText
            key={line.start}
            x={fitted.slot.x}
            y={fitted.slot.y + line.baseline - firstBaseline}
            anchor="middle"
            role={roleStyle}
            style={fitted.style}
            run={line.run}
            slotId={slotId}
            fill={fill}
            filter={filter}
          >
            {fitted.slot.text.slice(line.start, line.end)}
          </GenericText>
        );
      })}
    </>
  );
}
