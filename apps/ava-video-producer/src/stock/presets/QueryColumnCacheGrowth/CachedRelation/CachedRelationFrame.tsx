import { StockRect } from "../../../primitives/StockRect";
import { useCachedRelationPresentation } from "./useCachedRelationPresentation";
import type { CacheScene } from "../getCacheSceneFromFrame";
import type { ReactNode } from "react";

type Props = { scene: CacheScene };

/** The table's paper and one strip per row, as wide as the table is now. */
export function CachedRelationFrame({ scene }: Readonly<Props>): ReactNode {
  const { tableFrame, style, scales, color } = useCachedRelationPresentation({
    scene,
  });
  return (
    <>
      <StockRect
        data-cache-table="one"
        {...tableFrame}
        fill={color.surface}
        stroke={color.line}
      />
      {Array.from({ length: scene.rowCount }, (_, rowIndex) => {
        return (
          <StockRect
            key={rowIndex}
            data-cache-row={rowIndex}
            x={60}
            y={334 + rowIndex * 44}
            width={tableFrame.width}
            height={44}
            fill="none"
            stroke={color.line}
            strokeWidth={scales.stroke(style.gridStrokeWidth)}
          />
        );
      })}
    </>
  );
}
