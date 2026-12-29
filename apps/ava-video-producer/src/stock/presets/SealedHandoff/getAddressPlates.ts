import type { StockTextRectangle } from "../../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "./SealedHandoff.schema";

/** One line of the address, and the plate it stands on. */
export type AddressPlate = {
  field: keyof Input["address"];
  /** The line's first baseline. */
  y: number;
  /** The plate, in the envelope's own coordinates. */
  box: StockTextRectangle;
};

/** Lets the sender's plate meet the recipient's, with no seam in between. */
const PLATE_HEIGHT = 44;

/** The plates of every address line an input shows, from top to bottom. */
export function getAddressPlates({
  showLabels,
  showExteriorReference,
}: Readonly<Input>): AddressPlate[] {
  const lines = [
    { field: "sender" as const, y: 64, isShown: true },
    { field: "recipient" as const, y: 108, isShown: true },
    { field: "reference" as const, y: 198, isShown: showExteriorReference },
  ];
  return lines
    .filter(({ isShown }) => {
      return showLabels && isShown;
    })
    .map(({ field, y }) => {
      const box = { x: 28, y: y - 16, width: 480, height: PLATE_HEIGHT };
      return { field, y, box };
    });
}
