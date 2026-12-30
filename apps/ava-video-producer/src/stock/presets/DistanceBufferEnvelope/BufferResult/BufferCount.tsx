import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { BufferNumeral } from "../BufferNumeral";
import { HEADING_ROOMS } from "../useBufferType";
import { useNumeralType } from "../useNumeralType";
import type { ReactNode } from "react";

type Props = { numInside: number; numPlaces: number; ink: string };

/** Right end of the count, over the plot that it counts. */
const RIGHT = 400;
/** The width it may take, so that it stays as low as the line above asks. */
const WIDTH = 36;
/** How far it may drop before it touches the plot. */
const MOST_DROP = 6;

/** How many of the supplied locations lie in the circle. */
export function BufferCount({
  numInside,
  numPlaces,
  ink,
}: Readonly<Props>): ReactNode {
  const { data } = GraphicThemeHooks.useGraphicTokens().text.graphic;
  const label = `${numInside}/${numPlaces}`;
  const { fontSize, drop } = useNumeralType({
    width: WIDTH,
    length: label.length,
  });
  return (
    <BufferNumeral fit={{ slotId: "buffer.count", fieldPath: ["locations"] }}>
      <text
        data-buffer-count={label}
        x={RIGHT}
        y={HEADING_ROOMS.radius.y + Math.min(drop, MOST_DROP)}
        textAnchor="end"
        fontSize={fontSize}
        fontWeight={data.fontWeight}
        fill={ink}
      >
        {numInside}/{numPlaces}
      </text>
    </BufferNumeral>
  );
}
