import { PaintedFitText } from "../../primitives/FitText/PaintedFitText/PaintedFitText";
import { useRoomyType } from "../../primitives/RoomyLabel/useRoomyType";
import { measureSlotForPaint } from "../../textFit/measureSlotForPaint/measureSlotForPaint";
import { getWrappedSlotFromHint } from "../../textFit/textFitSlotHelpers";
import { useTextFitCollector } from "../../textFit/useTextFitCollector";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { Input } from "./StatePreservingSourceRefresh.schema";
import type { ReactNode } from "react";

type Props = Pick<Input, "copy"> & {
  /** Whether the refresh is done, so that the second heading holds. */
  isApplied: boolean;
};

const ROOM = { y: 30, bottom: 44, width: 850, maxLines: 1 };

/** Paints the refresh heading after checking both authored states. */
export function RefreshStateHeading({
  copy,
  isApplied,
}: Readonly<Props>): ReactNode {
  const collector = useTextFitCollector();
  const role = GraphicThemeHooks.useGraphicTokens().text.graphic.data;
  const { letterSpacing = 0 } = role;
  const { fontSize, drop } = useRoomyType({
    step: "xs",
    rooms: [copy.before, copy.after].map((text) => {
      // Letters set apart take up width that larger ones would need.
      return { ...ROOM, text, width: ROOM.width / (1 + letterSpacing) };
    }),
  });
  // Both authored states must fit even when only one is visible.
  const [before, after] = (["before", "after"] as const).map((field) => {
    const fieldPath = ["copy", field];
    return measureSlotForPaint({
      collector,
      slot: getWrappedSlotFromHint({
        ...ROOM,
        normalizeWhitespace: true,
        breakLongWords: true,
        item: collector?.item ?? "stock-graphic",
        role,
        tokenPath: "text.graphic.data",
        text: copy[field],
        x: 50,
        y: ROOM.y + drop,
        fontSize,
        anchor: "start",
        hint: { slotId: fieldPath.join("."), fieldPath },
      }),
    });
  });
  return <PaintedFitText fitted={isApplied ? after : before} />;
}
