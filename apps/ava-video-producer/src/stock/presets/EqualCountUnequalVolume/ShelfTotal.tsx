import { CueFadeIn } from "../../primitives/CueFadeIn/CueFadeIn";
import { getPiecesFromItems, getTotalBytes } from "./getPiecesFromItems";
import { VOLUME_CUES } from "./getPieceSpan";
import { TotalName } from "./TotalName";
import { TotalNumber } from "./TotalNumber";
import { BARS } from "./volumePlaceHelpers";
import type { Input } from "./EqualCountUnequalVolume.schema";
import type { ReactNode } from "react";

type Props = {
  input: Input;
  frame: number;
  accent: string;
  groupIndex: number;
  shelfY: number;
  /** How much of its piece an item has laid. */
  getLaid: (index: number) => number;
};

/** All items of a shelf end to end, and what they come to. */
export function ShelfTotal({
  input,
  frame,
  accent,
  groupIndex,
  shelfY,
  getLaid,
}: Readonly<Props>): ReactNode {
  const { items } = input.groups[groupIndex];
  const maximum = input.measure.scaleMaximumBytes;
  const y = shelfY + BARS.totalY;
  return (
    <g data-total-bytes={getTotalBytes(items)}>
      <CueFadeIn
        frame={frame}
        cue={VOLUME_CUES.pieces}
        last={VOLUME_CUES.named}
        step="reveal"
      >
        <TotalName name={input.copy.total} y={y} />
      </CueFadeIn>
      {getPiecesFromItems({ items, maximum }).map(({ id, index, x, width }) => {
        const laid = getLaid(index);
        return laid > 0 ? (
          <rect
            key={id}
            data-total-piece={id}
            {...{ x, y, width: width * laid, height: BARS.height }}
            fill={accent}
          />
        ) : null;
      })}
      {frame >= VOLUME_CUES.totals ? (
        <TotalNumber {...{ input, groupIndex, y }} />
      ) : null}
    </g>
  );
}
