import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { MARK_REACH, type StagePoint } from "./bufferLayout.constants";
import { BufferNumeral } from "./BufferNumeral";
import { useNumeralType } from "./useNumeralType";
import type { ReactNode } from "react";

type Props = {
  /** The middle of the mark. */
  point: StagePoint;
  /** Of its location among all locations, from 0. */
  index: number;
  /** Tells the numbers of one location apart. */
  part: "mark" | "verdict" | "token";
  ink: string;
  /** What the mark is filled with. */
  fill: string;
};

/** The width inside a mark that its number may take. */
const ROOM = 8.2;
/** Half the height of a digit, in parts of its size. */
const MIDDLE = 0.36;

/** The number of a location on its mark, the same as in the table. */
export function MarkKey({
  point: { x, y },
  index,
  part,
  ink,
  fill,
}: Readonly<Props>): ReactNode {
  const { fontWeight } = GraphicThemeHooks.useGraphicTokens().text.graphic.data;
  const { fontSize } = useNumeralType({ width: ROOM, length: 1 });
  return (
    <g data-key-fill={fill}>
      <BufferNumeral
        fit={{
          slotId: `locations.${index}.${part}`,
          fieldPath: ["locations", index],
          container: {
            left: x - MARK_REACH,
            top: y - MARK_REACH,
            width: 2 * MARK_REACH,
            height: 2 * MARK_REACH,
            radius: MARK_REACH,
            stroke: 0,
          },
        }}
      >
        <text
          x={x}
          y={y + MIDDLE * fontSize}
          {...{ fontSize, fontWeight }}
          textAnchor="middle"
          fill={ink}
        >
          {index + 1}
        </text>
      </BufferNumeral>
    </g>
  );
}
