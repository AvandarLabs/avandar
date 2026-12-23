import { CacheRequestCard } from "./CacheRequestCard";
import type { CacheScene } from "./getCacheSceneFromFrame";
import type { Input } from "./QueryColumnCacheGrowth.schema";
import type { ReactNode } from "react";

type Props = { input: Input; scene: CacheScene; accent: string };

/** Both requests. Each gets its check once the table holds its columns. */
export function CacheRequestCards({
  input,
  scene,
  accent,
}: Readonly<Props>): ReactNode {
  return (
    <g>
      {input.requests.map((request, index) => {
        return (
          // The schema gives these two fixed request slots no record IDs.
          // react-doctor-disable-next-line no-array-index-as-key
          <CacheRequestCard
            key={index}
            {...{ request, index, accent }}
            isAnswered={index === 0 ? scene.isCovered : scene.isCommitted}
          />
        );
      })}
    </g>
  );
}
