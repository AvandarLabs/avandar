import { JoinLiteral } from "../JoinLiteral";
import type { TextFitContainer } from "../../../textFit/textFit.types";
import type { getJoinRowLayoutFromInputAndFrame } from "../getJoinRowLayoutFromInputAndFrame";
import type { Input } from "../KeyedRowZipper.schema";
import type { ReactNode } from "react";

type Props = {
  row: Input["leftRows"][number];
  source: "leftRows" | "rightRows";
  index: number;
  container: TextFitContainer;
  x: ReturnType<typeof getJoinRowLayoutFromInputAndFrame>["x"];
  y: ReturnType<typeof getJoinRowLayoutFromInputAndFrame>["y"];
  isContext: ReturnType<typeof getJoinRowLayoutFromInputAndFrame>["isContext"];
};

/** Renders the outline row with authored geometry. */
export function JoinRowLiteralValue({
  row,
  x,
  y,
  isContext,
  source,
  index,
  container,
}: Readonly<Props>): ReactNode {
  return (
    <JoinLiteral
      fit={{
        slotId: `${source}.${index}.value`,
        fieldPath: [source, index, "value"],
        container,
      }}
      value={row.value}
      x={x + 12}
      y={y + (isContext ? 33 : 43)}
    />
  );
}
