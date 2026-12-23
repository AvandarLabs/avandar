import { MissingRoutes } from "./MissingRoutes";
import { RequestedRoutes } from "./RequestedRoutes";
import type { CacheScene } from "../getCacheSceneFromFrame";
import type { Input } from "../QueryColumnCacheGrowth.schema";
import type { ReactNode } from "react";

type Props = { id: string; input: Input; scene: CacheScene; accent: string };

/** The route of whichever request is being answered now. */
export function CacheRequestRoutes({
  id,
  input,
  scene,
  accent,
}: Readonly<Props>): ReactNode {
  return (
    <g>
      {scene.requestProgress === undefined ? undefined : (
        <RequestedRoutes
          id={id}
          input={input}
          original={scene.original}
          progress={scene.requestProgress}
          accent={accent}
        />
      )}
      {scene.missingProgress === undefined ? undefined : (
        <MissingRoutes id={id} scene={scene} progress={scene.missingProgress} />
      )}
    </g>
  );
}
