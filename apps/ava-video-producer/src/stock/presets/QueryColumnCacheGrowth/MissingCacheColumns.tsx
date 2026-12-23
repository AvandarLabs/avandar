import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { useCachedRelationPresentation } from "./CachedRelation/useCachedRelationPresentation";
import {
  COLUMN_WIDTH,
  getColumnIndexFromInput,
  type CacheScene,
} from "./getCacheSceneFromFrame";
import { MissingCacheColumnCard } from "./MissingCacheColumnCard";
import type { Input } from "./QueryColumnCacheGrowth.schema";
import type { ReactNode } from "react";

type Props = { input: Input; scene: CacheScene };

/** The columns still to be read, each in the place where it will be added. */
export function MissingCacheColumns({
  input,
  scene,
}: Readonly<Props>): ReactNode {
  const { tableFrame, table, style } = useCachedRelationPresentation({ scene });
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  const numColumns = scene.original.length + scene.missing.length;
  return (
    <g>
      {scene.missing.map((column, index) => {
        return (
          <MissingCacheColumnCard
            key={column.id}
            column={column}
            index={scene.original.length + index}
            columnIndex={getColumnIndexFromInput({ input, column })}
            height={tableFrame.height}
            gridStroke={scales.stroke(style.gridStrokeWidth) / 2}
            table={{ ...table, width: numColumns * COLUMN_WIDTH }}
          />
        );
      })}
    </g>
  );
}
