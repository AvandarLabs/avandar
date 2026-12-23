import { SteadyRect } from "../../../primitives/SteadyShape/SteadyRect";
import { COLUMN_WIDTH } from "../getCacheSceneFromFrame";
import { useCachedRelationPresentation } from "./useCachedRelationPresentation";
import type { CacheScene } from "../getCacheSceneFromFrame";
import type { ReactNode } from "react";

type Props = { scene: CacheScene; accent: string };

/** Marks the columns that were just added, until the emphasis is gone. */
export function AddedColumnsOutline({
  scene,
  accent,
}: Readonly<Props>): ReactNode {
  const { tableFrame, style, scales } = useCachedRelationPresentation({
    scene,
  });
  if (scene.addedEmphasis === 0) {
    return undefined;
  }
  return (
    <SteadyRect
      data-cache-added="true"
      x={tableFrame.x + scene.original.length * COLUMN_WIDTH}
      y={tableFrame.y}
      width={scene.missing.length * COLUMN_WIDTH}
      height={tableFrame.height}
      rx={tableFrame.rx}
      fill="none"
      stroke={accent}
      strokeWidth={scales.stroke(style.checkWidth)}
      opacity={scene.addedEmphasis}
    />
  );
}
