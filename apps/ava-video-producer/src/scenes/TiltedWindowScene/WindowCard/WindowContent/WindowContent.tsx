import { Motion } from "../../../../motion";
import { MediaPlane } from "../../../MediaPlane";
import { WindowMotion } from "../../WindowMotion/WindowMotion";
import css from "./WindowContent.module.css";
import { WindowPicture } from "./WindowPicture";
import type { WindowContentOptions as Props } from "../WindowCard.types";
import type { CSSProperties, ReactNode } from "react";

/** Fits a picture to its window, or moves a tall one to where it scrolled. */
function _getMediaStyle({
  source,
  scroll,
}: Readonly<
  Pick<Props, "source"> & { scroll: number | undefined }
>): CSSProperties {
  if (scroll !== undefined) {
    const offset = Motion.mix({ t: scroll, from: 0, to: -100 });
    return {
      display: "block",
      width: "100%",
      height: "auto",
      transform: `translateY(${offset.toFixed(3)}%)`,
    };
  }
  const position = source.objectPosition ?? { x: 0.5, y: 0 };
  return {
    display: "block",
    width: "100%",
    height: "100%",
    objectFit: source.fit ?? "cover",
    objectPosition: `${position.x * 100}% ${position.y * 100}%`,
  };
}

/**
 * The still or footage, fitted to the window or scrolled through, or placed by
 * its own fractions when the source names a region or a highlight.
 */
export function WindowContent(props: Readonly<Props>): ReactNode {
  const { frame, source, height, stage } = props;
  const scroll = source.scrollSteps
    ? WindowMotion.getScrollOffset({ frame, steps: source.scrollSteps, stage })
    : undefined;
  return (
    <div className={css.windowContentdiv1} style={{ height }}>
      {source.region || source.highlight ? (
        <WindowPicture {...props} scroll={scroll} />
      ) : (
        <MediaPlane
          frame={frame}
          kind={source.kind}
          src={source.src}
          trimBefore={source.trimBefore}
          alt=""
          style={_getMediaStyle({ source, scroll })}
        />
      )}
    </div>
  );
}
