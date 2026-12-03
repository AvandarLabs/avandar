import { withGeospatialTextClearance } from "../../geospatial/geospatialTextSlots";
import { BufferMapClearanceHelpers } from "./BufferMapClearanceHelpers";
import { getBufferHeadingSlots } from "./getBufferHeadingSlots";
import { getBufferSourceSlots } from "./getBufferSourceSlots";
import { getBufferTextRelations } from "./getBufferTextRelations";
import type { TextSlot } from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { StockTextSlotContext } from "../../../contracts/stockTextLayout/StockTextLayoutContract.types";
import type { Input } from "../DistanceBufferEnvelope.schema";

/** Declares fixed buffer text geometry, including hidden result slots. */
export function getBufferTextSlots({
  input,
  theme,
}: StockTextSlotContext<Input>): readonly TextSlot[] {
  const slots = [
    ...getBufferHeadingSlots(input, theme),
    ...input.locations.flatMap((_, index) => {
      return getBufferSourceSlots(input, theme, index);
    }),
  ];
  return withGeospatialTextClearance(
    BufferMapClearanceHelpers.withColumnClearance(input, theme, slots),
    getBufferTextRelations(input),
  );
}
