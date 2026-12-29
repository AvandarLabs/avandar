import { MeasuredSvgText } from "../../../graphics-common/MeasuredSvgText";
import { useCardInk } from "../../../primitives/RoomyLabel/useCardInk";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { KEY } from "../triagePlaces.constants";
import type { MeasuredSvgTextFit } from "../../../graphics-common/MeasuredSvgText";
import type { Point } from "../mapPlaces/mapPlaces.types";
import type { ReactNode } from "react";

type Props = {
  /** The place of its row in the input. */
  index: number;
  at: Point;
  /** Which of a row's keys this is, for a failure to name. */
  slot: "key" | "token" | "seat";
  /** A key that stays at its row says its number to a screen reader. */
  isNamed?: boolean;
  /** The theme's curve, if a key that follows it may end up anywhere. */
  travel?: Pick<
    MeasuredSvgTextFit,
    "unsupportedGeometry" | "unsupportedGeometryField"
  >;
  numberData?: { [name: `data-${string}`]: string };
};

/** The largest number that has room in the ring, as a share of its radius. */
const LARGEST = 1.4;

/** The round room inside the ring. */
function _getRingBox({ x, y }: Point) {
  return {
    left: x - KEY.radius,
    top: y - KEY.radius,
    width: 2 * KEY.radius,
    height: 2 * KEY.radius,
    radius: KEY.radius,
  };
}

/** The number inside the ring of a key. */
export function KeyNumber({
  index,
  at: { x, y },
  slot,
  isNamed = false,
  travel,
  numberData,
}: Readonly<Props>): ReactNode {
  const { stroke, text } = GraphicThemeHooks.useGraphicTokens();
  const shapes = GraphicThemeHooks.useGraphicShapeScales();
  const ink = useCardInk("copy");
  const { data } = text.graphic;
  const name = isNamed ? String(index + 1) : undefined;
  return (
    <MeasuredSvgText
      role="data"
      fit={{
        ...travel,
        slotId: `rows.${index}.${slot}`,
        fieldPath: ["rows", index, "id"],
        container: {
          ..._getRingBox({ x, y }),
          // A number that the theme's own ring would cover is refused.
          stroke: shapes.stroke(stroke.hairline) / 2,
        },
      }}
      nativePresentation={{ "aria-label": name }}
    >
      <text
        {...numberData}
        aria-label={name}
        {...{ x, y: y + KEY.baseline }}
        fontFamily={data.fontFamily}
        fontWeight={data.fontWeight}
        fontSize={Math.min(data.fontSize, LARGEST * KEY.radius)}
        fill={ink ?? data.color}
        textAnchor="middle"
      >
        {index + 1}
      </text>
    </MeasuredSvgText>
  );
}
