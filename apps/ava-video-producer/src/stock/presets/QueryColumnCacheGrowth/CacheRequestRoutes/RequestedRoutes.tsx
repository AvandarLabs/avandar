import { propEq } from "@avandar/utils";
import { ColumnRoute } from "./ColumnRoute";
import type { CacheScene } from "../getCacheSceneFromFrame";
import type { Input } from "../QueryColumnCacheGrowth.schema";
import type { ReactNode } from "react";

type Props = Pick<CacheScene, "original"> & {
  /** Unique to this graphic on its canvas. */
  id: string;
  input: Input;
  progress: number;
  accent: string;
};

/** Leads the first request to the cached columns it asks for. */
export function RequestedRoutes({
  id: graphicId,
  input,
  original,
  progress,
  accent,
}: Readonly<Props>): ReactNode {
  return input.requests[0].columnIds.map((id, index) => {
    return (
      <g key={id} data-requested-column={id}>
        <ColumnRoute
          id={`${graphicId}-requested-${index}`}
          startX={260}
          columnIndex={original.findIndex(propEq("id", id))}
          progress={progress}
          color={accent}
        />
      </g>
    );
  });
}
