import { FitText } from "../../../primitives/FitText/FitText";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { getCoordinationRequestCardBox } from "../CoordinationPlaceCopyRequestCard/CoordinationPlaceCopyRequestCard";
import type { Input } from "../CommunityCoordinationTable.schema";
import type { ReactNode } from "react";

type Props = { place: Input["places"][number]; index: number };
/** Displays the request copy below its place card. */
export function CoordinationRequestLabel({
  place,
  index,
}: Readonly<Props>): ReactNode {
  const box = getCoordinationRequestCardBox(index);
  const { corner } = GraphicThemeHooks.useGraphicTokens();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  return (
    <>
      <FitText
        text={place.requestLabel}
        fit={{
          slotId: `places.${index}.requestLabel`,
          fieldPath: ["places", index, "requestLabel"],
          container: {
            left: box.x,
            top: box.y,
            width: box.width,
            height: box.height,
            radius: scales.corner(corner.chip),
            stroke: 0.5,
          },
        }}
        x={40}
        y={174 + 108 * index}
        width={280}
        fontSize={12}
        maxLines={3}
        breakLongWords
        normalizeWhitespace
      />
    </>
  );
}
