import { type Storyboard } from "../../schema/schema";
import { type ProductSceneRenderer } from "../ShotView";
import type { CSSProperties } from "react";

/** Optional render-time caption overrides shared by reservation and drawing. */
export type StoryFilmCaptionOptions = Readonly<{
  fontSize?: number;
  bottom?: number;
  borderWidth?: number;
}>;

/** Inputs shared by the StoryFilm visuals. */
export type Props = {
  plan: Storyboard;
  productScene?: ProductSceneRenderer;
  showCaptions?: boolean;
  captionOptions?: StoryFilmCaptionOptions;
};

/** Inputs shared by the StoryFilm shot layers. */
export type ShotLayerProps = {
  shot: Storyboard["shots"][number];
  frame: number;
  width: number;
  height: number;
  productScene?: ProductSceneRenderer;
  style: CSSProperties;
};
