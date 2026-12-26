import { PlacedLabel } from "../../primitives/RoomyLabel/PlacedLabel";
import { getRoomyLabelLayout } from "../../primitives/RoomyLabel/roomyLabelHelpers";
import { useFittingType } from "../../primitives/RoomyLabel/useFittingType";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { getByteLabelFromBytes } from "./getByteLabelFromBytes";
import { getTotalBytes } from "./getPiecesFromItems";
import { BARS, getByteLength, RIGHT_EDGE, SCALE } from "./volumePlaceHelpers";
import type { Input } from "./EqualCountUnequalVolume.schema";
import type { ReactNode } from "react";

type Props = {
  input: Input;
  groupIndex: number;
  /** The top of the bar. */
  y: number;
};

/** From the end of a bar to its number. */
const GAP = 9;
/** The size at which a number has to have room beside its bar. */
const SMALLEST = 12;

/**
 * The room for the exact total at the end of its bar. Where the bar leaves no
 * room beside it, the number ends right over the end of the bar instead.
 */
function useNumberRoom({
  text,
  end,
  y,
}: Readonly<{ text: string; end: number; y: number }>) {
  const { data: role } = GraphicThemeHooks.useGraphicTokens().text.graphic;
  const width = RIGHT_EDGE - end - GAP;
  const beside = { text, width, maxLines: 1 };
  const isBeside =
    getRoomyLabelLayout({ ...beside, role, fontSize: SMALLEST }) !== undefined;
  return isBeside
    ? {
        ...({ ...beside, anchor: "start", x: end + GAP } as const),
        y: y + 12,
        bottom: y + BARS.height + 3,
        middle: y + BARS.height / 2,
      }
    : {
        ...({ ...beside, anchor: "end", x: end, width: 200 } as const),
        y: y - 6,
        bottom: y - 3,
      };
}

/** What all items of a shelf come to. */
export function TotalNumber({
  input: { groups, measure },
  groupIndex,
  y,
}: Readonly<Props>): ReactNode {
  const bytes = getTotalBytes(groups[groupIndex].items);
  const { displayUnit, scaleMaximumBytes: maximum } = measure;
  const text = getByteLabelFromBytes({ bytes, displayUnit });
  const end = SCALE.x + getByteLength({ bytes, maximum });
  const room = useNumberRoom({ text, end, y });
  const type = useFittingType({ step: "md", rooms: [room] });
  return (
    <PlacedLabel
      {...{ ...room, type }}
      fit={{
        slotId: `groups.${groupIndex}.total`,
        fieldPath: ["groups", groupIndex, "items"],
      }}
    />
  );
}
