import { MeasuredSvgText } from "../../../graphics-common/MeasuredSvgText";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { DIGIT_MIDDLE, type Point } from "../registrationPlaces.constants";
import type { ReactNode } from "react";

type Props = {
  /** The place of its landmark in the input, from 0. */
  index: number;
  /** The middle of what it stands on. */
  point: Point;
  ink: string;
  /** The color it stands on. */
  fill: string;
  /** Which of the landmark's numbers this is, for a failure to name. */
  slot: "number" | "listTarget" | "sourceKey" | "targetKey";
};

/** Half the width and height of the room that every mark has for it. */
const ROOM = 8;
/** The largest number that fits a mark, as a multiple of that. */
const LARGEST = 1.7;

/** The number of a landmark, the same one on every mark that stands for it. */
export function LandmarkNumber({
  index,
  point: { x, y },
  ink,
  fill,
  slot,
}: Readonly<Props>): ReactNode {
  const { data } = GraphicThemeHooks.useGraphicTokens().text.graphic;
  const themeSize = GraphicThemeHooks.useGraphicFontSize("xs");
  const fontSize = Math.min(themeSize, LARGEST * ROOM);
  return (
    <g data-key-fill={fill}>
      <MeasuredSvgText
        role="data"
        fit={{
          slotId: `landmarks.${index}.${slot}`,
          fieldPath: ["landmarks", index],
          container: {
            left: x - ROOM,
            top: y - ROOM,
            width: 2 * ROOM,
            height: 2 * ROOM,
            radius: 0,
            stroke: 0,
          },
        }}
      >
        <text
          x={x}
          y={y + DIGIT_MIDDLE * fontSize}
          fontSize={fontSize}
          fontFamily={data.fontFamily}
          fontWeight={data.fontWeight}
          textAnchor="middle"
          fill={ink}
        >
          {index + 1}
        </text>
      </MeasuredSvgText>
    </g>
  );
}
