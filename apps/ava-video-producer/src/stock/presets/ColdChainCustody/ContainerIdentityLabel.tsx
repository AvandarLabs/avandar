import { PaintedFitText } from "../../primitives/FitText/PaintedFitText/PaintedFitText";
import { measureSlotForPaint } from "../../textFit/measureSlotForPaint/measureSlotForPaint";
import { getWrappedSlotFromHint } from "../../textFit/textFitSlotHelpers";
import { useTextFitCollector } from "../../textFit/useTextFitCollector";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { getPaintedWidthFromLayout } from "./getPaintedWidthFromLayout";
import { getSlotWithRoomyTracking } from "./getSlotWithRoomyTracking";
import type { RowPlace } from "./getCustodyLayoutFromInput";
import type { ReactNode } from "react";

type Props = { index: number; text: string; place: RowPlace };

/**
 * Where the ID is measured, with more than enough room for any on one line.
 * How much of it there is beside the container is settled when it is painted.
 */
const MEASURED_AT = { x: 300, width: 370 };

/**
 * The container's ID, always on one line beside it, clear of the rail and of
 * the facts under that. In an ID that is wider than its place, letters first
 * move as close as they stand without letter spacing, and then get smaller.
 */
export function ContainerIdentityLabel({
  index,
  text,
  place,
}: Readonly<Props>): ReactNode {
  const collector = useTextFitCollector();
  const role = GraphicThemeHooks.useGraphicTokens().text.graphic.data;
  const { x, baseline, width } = place.id;
  const slot = getSlotWithRoomyTracking({
    slot: getWrappedSlotFromHint({
      item: "cold-chain-custody",
      tokenPath: "text.graphic.data",
      role,
      text,
      ...MEASURED_AT,
      y: place.y + baseline,
      fontSize: 12,
      maxLines: 1,
      normalizeWhitespace: true,
      breakLongWords: true,
      hint: {
        slotId: `crates.${index}.id`,
        fieldPath: ["crates", index, "id"],
      },
    }),
    room: { width, bottom: place.railY },
  });
  const fitted = measureSlotForPaint({ collector, slot });
  const scale = fitted
    ? Math.min(1, width / getPaintedWidthFromLayout(fitted))
    : 1;
  return (
    <g transform={`translate(${x} ${baseline}) scale(${scale})`}>
      <PaintedFitText fitted={fitted} position={{ x: 0, y: 0 }} />
    </g>
  );
}
