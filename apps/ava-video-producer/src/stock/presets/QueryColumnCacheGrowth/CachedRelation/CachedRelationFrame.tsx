import { StockRect } from "../../../primitives/StockRect";
import type { useCachedRelationPresentation } from "./useCachedRelationPresentation";
import type { ReactNode } from "react";

type Props = Pick<
  ReturnType<typeof useCachedRelationPresentation>,
  "tableFrame" | "color"
>;
/** Render the cached relation frame. */
export function CachedRelationFrame(props: Readonly<Props>): ReactNode {
  const { tableFrame } = props;
  return (
    <StockRect
      data-cache-table="one"
      x={tableFrame.x}
      y={tableFrame.y}
      width={tableFrame.width}
      height={tableFrame.height}
      rx={tableFrame.rx}
      fill={props.color.surface}
      stroke={props.color.line}
      strokeWidth={tableFrame.strokeWidth}
    />
  );
}
