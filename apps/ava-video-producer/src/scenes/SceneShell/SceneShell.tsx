import { useVideoMotion } from "../../videoTheme/useVideoMotion";
import {
  useVideoTheme,
  useVideoTokens,
} from "../../videoTheme/videoThemeHelpers";
import { SceneGeometry } from "../layout/SceneGeometry";
import { StageTheme } from "../StageTheme/StageTheme";
import { SceneHeader } from "./SceneHeader/SceneHeader";
import css from "./SceneShell.module.css";
import type { SceneBase } from "../scenes.types";
import type { ReactNode } from "react";

type Props = SceneBase & {
  children: ReactNode;
};
/**
 * Shared chrome for a scene: the ground, title/kicker header, and content area.
 * The title is `text.stage.sceneHeading` fitted to the header, the kicker
 * `text.stage.sceneBody` in the muted foreground, on the scene palette.
 */
export function SceneShell({
  frame,
  width = 1600,
  height = 1000,
  title,
  kicker,
  headingReveal,
  children,
}: Readonly<Props>): ReactNode {
  SceneGeometry.assertFinite({ value: frame, name: "scene frame" });
  const tokens = useVideoTokens();
  const { spacing } = useVideoTheme().mantine;
  const motion = useVideoMotion();
  const shellStyle = {
    width,
    height,
    background: tokens.color.scene.ground,
    color: tokens.color.scene.foreground,
    ...StageTheme.getStageTextStyle({
      role: tokens.text.stage.sceneHeading,
      fields: ["fontFamily"],
    }),
  };
  return (
    <div className={css.sceneShelldiv1} style={shellStyle}>
      {title || kicker ? (
        <SceneHeader
          frame={frame}
          width={width}
          title={title}
          kicker={kicker}
          headingReveal={headingReveal}
          tokens={tokens}
          spacing={spacing}
          motion={motion}
        />
      ) : null}
      {children}
    </div>
  );
}
