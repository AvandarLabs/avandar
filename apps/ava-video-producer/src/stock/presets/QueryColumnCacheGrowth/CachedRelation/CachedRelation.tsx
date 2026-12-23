import { CacheColumn } from "../CacheColumn";
import {
  getColumnIndexFromInput,
  type CacheScene,
} from "../getCacheSceneFromFrame";
import { AddedColumnsOutline } from "./AddedColumnsOutline";
import { CachedRelationFrame } from "./CachedRelationFrame";
import { useCachedRelationPresentation } from "./useCachedRelationPresentation";
import type { Input } from "../QueryColumnCacheGrowth.schema.ts";
import type { ReactNode } from "react";

type Props = { input: Input; scene: CacheScene; accent: string };

/**
 * The one cached table. It widens without joining or merging rows, and an
 * outline marks the columns that were just added until it fades.
 */
export function CachedRelation({
  input,
  scene,
  accent,
}: Readonly<Props>): ReactNode {
  const { table } = useCachedRelationPresentation({ scene });
  return (
    <g>
      <CachedRelationFrame scene={scene} />
      {scene.held.map((column, index) => {
        return (
          <CacheColumn
            key={column.id}
            column={column}
            table={table}
            columnIndex={getColumnIndexFromInput({ input, column })}
            index={index}
            rowCount={scene.rowCount}
            isAdded={index >= scene.original.length}
            accent={accent}
          />
        );
      })}
      <AddedColumnsOutline scene={scene} accent={accent} />
    </g>
  );
}
