import { MediaPlane } from "../../../MediaPlane";
import { positioned } from "../../../positioned";
import { getPictureLayoutFromSource } from "./getPictureLayoutFromSource";
import { WindowHighlight } from "./WindowHighlight";
import type { WindowContentOptions } from "../WindowCard.types";
import type { ReactNode } from "react";

type Props = WindowContentOptions & {
  /** How far a tall still has scrolled, as a fraction of its height. */
  scroll: number | undefined;
};

/**
 * A picture placed by its own fractions, for a source that shows a region of
 * it or outlines a part of it. The outline is drawn in the picture's plane, so
 * it follows every fit, scroll, tilt and camera move of the window.
 */
export function WindowPicture({
  frame,
  source,
  width,
  height,
  stage,
  scroll,
}: Readonly<Props>): ReactNode {
  const { view, picture } = getPictureLayoutFromSource({
    source,
    area: { width, height },
    scroll,
  });
  return (
    <div style={{ ...positioned(view), overflow: "hidden" }}>
      <MediaPlane
        frame={frame}
        kind={source.kind}
        src={source.src}
        trimBefore={source.trimBefore}
        alt=""
        style={{ ...positioned(picture), objectFit: "cover" }}
      />
      {source.highlight ? (
        <WindowHighlight
          frame={frame}
          highlight={source.highlight}
          picture={picture}
          motion={stage.motion}
        />
      ) : null}
    </div>
  );
}
