import type { DuplicateBox } from "./getDuplicateCardsFromProgress";
import type { ReactNode } from "react";

type Props = {
  /** Starts the names of the clips. */
  id: string;
  /** The space the part takes. */
  bounds: DuplicateBox;
  /** What is painted in front of it later. */
  covers: readonly DuplicateBox[];
  /** The corner of the boxes in front. */
  radius: number;
  children: ReactNode;
};

/** More than the picture, so a clip only ever cuts where a cover is. */
const EVERYWHERE = "M-960 -600h2880v1800h-2880Z";

function _isTouching({
  bounds,
  cover,
}: Readonly<{ bounds: DuplicateBox; cover: DuplicateBox }>): boolean {
  return (
    cover.x < bounds.x + bounds.width &&
    bounds.x < cover.x + cover.width &&
    cover.y < bounds.y + bounds.height &&
    bounds.y < cover.y + cover.height
  );
}

function _getRoundedPath({
  box: { x, y, width, height },
  radius: r,
}: Readonly<{ box: DuplicateBox; radius: number }>): string {
  const across = width - 2 * r;
  const down = height - 2 * r;
  return [
    `M${x + r} ${y}h${across}a${r} ${r} 0 0 1 ${r} ${r}v${down}`,
    `a${r} ${r} 0 0 1 ${-r} ${r}h${-across}a${r} ${r} 0 0 1 ${-r} ${-r}`,
    `v${-down}a${r} ${r} 0 0 1 ${r} ${-r}Z`,
  ].join("");
}

/**
 * Paints a part only where nothing stands in front of it. A theme's surfaces
 * may be clear, and then text would show through the cards that pass over it
 * or stay on top of it.
 */
export function UncoveredPart({
  id,
  bounds,
  covers,
  radius,
  children,
}: Readonly<Props>): ReactNode {
  return covers
    .filter((cover) => {
      return _isTouching({ bounds, cover });
    })
    .reduce<ReactNode>((part, cover, index) => {
      const clipId = `${id}-uncovered-${index}`;
      const hole = _getRoundedPath({ box: cover, radius });
      // One clip for each cover: where two of them overlap, one path with
      // both would paint again.
      return (
        <g clipPath={`url(#${clipId})`}>
          <clipPath id={clipId}>
            <path d={`${EVERYWHERE}${hole}`} clipRule="evenodd" />
          </clipPath>
          {part}
        </g>
      );
    }, children);
}
