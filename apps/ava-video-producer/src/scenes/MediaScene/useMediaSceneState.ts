import { useVideoMotion } from "../../videoTheme/useVideoMotion";
import { useVideoShapeScales } from "../../videoTheme/useVideoShapeScales";
import {
  useVideoTheme,
  useVideoTokens,
} from "../../videoTheme/videoThemeHelpers";
import { assertMediaScene } from "../assertMediaScene";
import { MediaLayout } from "./MediaLayout";
import type { Rect } from "../layout/SceneGeometry";
import type { TextLayout } from "../layout/TextLayout";
import type { MediaSceneProps as Props } from "../scenes.types";
import type { MediaFigure } from "./MediaFigure/MediaFigure";
import type { MediaHeader } from "./MediaHeader/MediaHeader";
import type { CSSProperties, ComponentProps } from "react";

type MediaInput = Props &
  Required<
    Pick<
      Props,
      | "width"
      | "height"
      | "trimBefore"
      | "fit"
      | "objectPosition"
      | "crop"
      | "callouts"
    >
  >;
type MediaState = ComponentProps<typeof MediaHeader> &
  ComponentProps<typeof MediaFigure>;
/** Fits header copy and the fixed media crop into the authored canvas. */
function _getMediaGeometryFromScene({
  input,
  text,
}: Readonly<{
  input: Readonly<MediaInput>;
  text: ReturnType<typeof useVideoTokens>["text"];
}>): MediaGeometry {
  const bounds = MediaLayout.getBounds({
    width: input.width,
    height: input.height,
    hasHeading: Boolean(input.title || input.kicker),
  });
  const heading = input.title
    ? MediaLayout.fitTitle({ title: input.title, width: input.width, text })
    : undefined;
  const subtitle = input.kicker
    ? MediaLayout.fitKicker({ kicker: input.kicker, width: input.width, text })
    : undefined;
  const mediaStyle: CSSProperties = {
    display: "block",
    width: "100%",
    height: "100%",
    objectFit: input.fit,
    objectPosition: `${input.objectPosition.x * 100}% ${input.objectPosition.y * 100}%`,
  };
  return { bounds, heading, subtitle, mediaStyle };
}

/** Preserves media validation and the four original theme hook reads. */
export function useMediaSceneState({
  input,
}: Readonly<{ input: MediaInput }>): MediaState {
  assertMediaScene(input);

  const tokens = useVideoTokens();
  const { spacing } = useVideoTheme().mantine;
  const motion = useVideoMotion();
  const scales = useVideoShapeScales();
  const scene = tokens.color.scene;
  const cardTitle = tokens.text.stage.cardTitle;
  const caption = tokens.text.stage.caption;
  const geometry = _getMediaGeometryFromScene({ input, text: tokens.text });
  return {
    ...input,
    title: input.title,
    tokens,
    spacing,
    motion,
    scales,
    scene,
    cardTitle,
    caption,
    ...geometry,
  };
}
type MediaGeometry = {
  bounds: Rect;
  heading: ReturnType<typeof TextLayout.fitTextLines> | undefined;
  subtitle: ReturnType<typeof TextLayout.fitTextLines> | undefined;
  mediaStyle: CSSProperties;
};
