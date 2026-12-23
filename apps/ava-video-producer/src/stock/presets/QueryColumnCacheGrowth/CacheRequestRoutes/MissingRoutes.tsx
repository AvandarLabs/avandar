import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { ColumnRoute } from "./ColumnRoute";
import type { CacheScene } from "../getCacheSceneFromFrame";
import type { ReactNode } from "react";

type Props = {
  /** Unique to this graphic on its canvas. */
  id: string;
  scene: CacheScene;
  progress: number;
};

/** Leads the second request to where its missing columns will be added. */
export function MissingRoutes({
  id: graphicId,
  scene,
  progress,
}: Readonly<Props>): ReactNode {
  const { color } = GraphicThemeHooks.useGraphicTokens();
  return scene.missing.map(({ id }, index) => {
    return (
      <g key={id} data-missing-route={id}>
        <ColumnRoute
          id={`${graphicId}-missing-${index}`}
          startX={700}
          columnIndex={scene.original.length + index}
          progress={progress}
          color={color.highlight}
        />
      </g>
    );
  });
}
