import { FIT_TEXT_SIZES } from "../../../primitives/FitText/wrapTextToLines";
import { getRoomyTypeFromRooms } from "../../../primitives/RoomyLabel/getRoomyTypeFromRooms";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { FitTextSize } from "../../../primitives/FitText/wrapTextToLines";
import type { Input } from "../StormwaterStorageSpill.schema";
import type { WaterBalance } from "../WaterBalance/getWaterBalance";

/** One size for all names and one for all amounts. */
export type StormwaterType = { name: FitTextSize; amount: FitTextSize };

/** The least room that a name gets in the rail and beside the scene. */
const NAME_ROOM = { width: 196, maxLines: 3, y: 0, bottom: 38 };
/** The least room that an amount gets with its unit. */
const AMOUNT_ROOM = { width: 196, maxLines: 2, y: 0, bottom: 29 };

/**
 * The sizes of all names and amounts, so that alike things look alike. A
 * theme's larger steps are followed as far as whole words fit every room.
 */
export function useStormwaterType({
  input: { boundary, decision, copy, detentionCapacityM3 },
  balance: { amounts },
}: Readonly<{ input: Input; balance: WaterBalance }>): StormwaterType {
  const role = GraphicThemeHooks.useGraphicTokens().text.graphic.data;
  const nameSize = GraphicThemeHooks.useGraphicFontSize("3xs");
  const amountSize = GraphicThemeHooks.useGraphicFontSize("md");
  const { unit, disclaimer: _disclaimer, ...names } = copy;
  const texts = [names, boundary, decision].flatMap((group) => {
    return Object.values(group);
  });
  const usualSize = FIT_TEXT_SIZES[0];
  return {
    name: getRoomyTypeFromRooms({
      role,
      usualSize,
      themeSize: nameSize,
      rooms: texts.map((text) => {
        return { ...NAME_ROOM, text };
      }),
    }).fontSize,
    amount: getRoomyTypeFromRooms({
      role,
      usualSize,
      themeSize: amountSize,
      rooms: [detentionCapacityM3, ...Object.values(amounts)].map((amount) => {
        return { ...AMOUNT_ROOM, text: `${amount} ${unit}` };
      }),
    }).fontSize,
  };
}
