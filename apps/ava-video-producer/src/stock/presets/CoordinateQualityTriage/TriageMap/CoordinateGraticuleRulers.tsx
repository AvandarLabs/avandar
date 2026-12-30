import { MeasuredSvgText } from "../../../graphics-common/MeasuredSvgText";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { MAP } from "../triagePlaces.constants";
import type { ReactNode } from "react";

const RIGHT = MAP.x + MAP.width;
const BOTTOM = MAP.y + MAP.height;
/** The numbers of the latitudes end here, clear of a point on the edge. */
const LATITUDES_END = MAP.x - 6;
/** The baseline of the longitudes, between a point and a key on its way. */
const LONGITUDES_Y = BOTTOM + 15;
/** The largest numbers that leave both free. */
const LARGEST = 0.84 * (LONGITUDES_Y - BOTTOM);

/** From the corners of the map to the longitudes, past a point there. */
const ASIDE = 5;

const TICKS = [
  {
    id: "west",
    text: "−180",
    x: MAP.x + ASIDE,
    y: LONGITUDES_Y,
    anchor: "start",
  },
  { id: "east", text: "180", x: RIGHT - ASIDE, y: LONGITUDES_Y, anchor: "end" },
  { id: "north", text: "90", x: LATITUDES_END, y: MAP.y + 4, anchor: "end" },
  { id: "south", text: "−90", x: LATITUDES_END, y: BOTTOM, anchor: "end" },
] as const;

/** The limits of the two coordinates at the edges of the map. */
export function CoordinateGraticuleRulers(): ReactNode {
  const { data } = GraphicThemeHooks.useGraphicTokens().text.graphic;
  return (
    <>
      {TICKS.map(({ id, text, x, y, anchor }) => {
        return (
          <MeasuredSvgText
            key={id}
            role="data"
            fit={{ slotId: `ticks.${id}`, fieldPath: ["rows"] }}
          >
            <text
              {...{ x, y }}
              fontFamily={data.fontFamily}
              fontWeight={data.fontWeight}
              fontSize={Math.min(data.fontSize, LARGEST)}
              fill={data.color}
              textAnchor={anchor}
            >
              {text}
            </text>
          </MeasuredSvgText>
        );
      })}
    </>
  );
}
