import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { useCargoLabelSlots } from "../CargoText/useCargoLabelSlots";
import type { WrappedTextSlot } from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "../AidCargoModeHandoff.schema";
import type { CargoLabelRoom } from "../CargoText/cargoLabel.types";

/** Where the names start, and where the room above them ends without any. */
const TOP = 494;
const BOTTOM = 592;
const EMPTY_TOP = 565;
/** From one parcel's name to the next one. */
const COLUMN = 230;
/** The largest number that fits in front of its name. */
const LARGEST_NUMBER = 33;
/** How far letters with accents and digits reach over their baseline. */
const RISE = { accent: 1, digit: 0.72 };
const GAP = 5;

/** The names of the parcels with their numbers, as they are to be painted. */
export type ParcelLegend = {
  /** One for each parcel, or none when the author hides the names. */
  names: WrappedTextSlot[];
  numberSize: number;
  /** Where the words above it have to end. */
  top: number;
};

/** The names below the scene, all at one type size, for `CargoLabels`. */
export function useParcelLegend({
  parcels,
  showParcelLabels,
}: Readonly<Pick<Input, "parcels" | "showParcelLabels">>): ParcelLegend {
  const { secondary } = GraphicThemeHooks.useGraphicTokens().text.graphic;
  const rooms = (showParcelLabels ? parcels : []).map(
    ({ label }, index): CargoLabelRoom => {
      return {
        slotId: `parcels.${index}.label`,
        fieldPath: ["parcels", index, "label"],
        text: label,
        x: 65 + index * COLUMN,
        anchor: "start",
        width: 195,
        maxLines: 4,
        top: TOP,
        bottom: BOTTOM,
        isExact: true,
      };
    },
  );
  const names = useCargoLabelSlots({
    size: { step: "xs", usual: 14 },
    places: [rooms],
  });
  const numberSize = Math.min(secondary.fontSize, LARGEST_NUMBER);
  const [first] = names;
  const reach = first
    ? Math.max(RISE.accent * first.fontSize, RISE.digit * numberSize)
    : 0;
  return {
    names,
    numberSize,
    top: first ? first.y - reach - GAP : EMPTY_TOP,
  };
}
