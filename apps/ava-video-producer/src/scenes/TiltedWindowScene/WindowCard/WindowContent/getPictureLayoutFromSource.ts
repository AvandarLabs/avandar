import type { Rect } from "../../../layout/SceneGeometry";
import type { WindowSource } from "../../../scenes.types";

/** Width over height of the captured 1440 by 900 screens. */
const SCREEN_ASPECT_RATIO = 1.6;
const WHOLE_PICTURE = { x: 0, y: 0, width: 1, height: 1 };

type PictureLayoutOptions = Readonly<{
  source: Pick<
    WindowSource,
    "aspectRatio" | "fit" | "objectPosition" | "region"
  >;
  /** The part of the window below its titlebar. */
  area: Readonly<{ width: number; height: number }>;
  /** How far a tall still has scrolled, as a fraction of its height. */
  scroll?: number;
}>;

/**
 * Where a picture lies in its window: `view` is the part of the window that
 * shows it, and `picture` is the whole picture, placed from the view's corner.
 * It follows the window's own `object-fit` rules, applied to the region the
 * source shows, so anything drawn over the picture can use its fractions.
 */
export function getPictureLayoutFromSource({
  source,
  area,
  scroll,
}: PictureLayoutOptions): { view: Rect; picture: Rect } {
  const { aspectRatio = SCREEN_ASPECT_RATIO, region = WHOLE_PICTURE } = source;
  const isScrolled = scroll !== undefined;
  const byWidth = area.width / (region.width * aspectRatio);
  const byHeight = area.height / region.height;
  const pickHeight = source.fit === "contain" ? Math.min : Math.max;
  const height = isScrolled ? byWidth : pickHeight(byWidth, byHeight);
  const width = height * aspectRatio;
  const shown = {
    width: region.width * width,
    height: region.height * height,
  };
  const position = isScrolled
    ? { x: 0, y: 0 }
    : (source.objectPosition ?? { x: 0.5, y: 0 });
  return {
    view: {
      x: (area.width - shown.width) * position.x,
      y: isScrolled
        ? -scroll * height
        : (area.height - shown.height) * position.y,
      ...shown,
    },
    picture: {
      x: -region.x * width,
      y: -region.y * height,
      width,
      height,
    },
  };
}
