import type { StockTextRectangle } from "../../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "./JournalReceipts.schema";

/** The pocket and the opening in its near side that receipts leave through. */
export type PocketGeometry = {
  body: StockTextRectangle;
  /** Open on the pocket's left edge. Its right edge is the lip. */
  mouth: StockTextRectangle;
};

const POCKETS: Record<Input["foldDirection"], PocketGeometry> = {
  horizontal: {
    body: { x: 808, y: 224, width: 144, height: 256 },
    mouth: { x: 808, y: 422, width: 36, height: 36 },
  },
  vertical: {
    body: { x: 690, y: 224, width: 262, height: 256 },
    mouth: { x: 690, y: 304, width: 36, height: 36 },
  },
};

/** The pocket beside a journal that folds this way. */
export function getPocketFromFoldDirection(
  foldDirection: Input["foldDirection"],
): PocketGeometry {
  return POCKETS[foldDirection];
}
