import type { StockMessageDescriptor } from "../../../contracts/StockContract.types";

/**
 * The fixed words that tell the two stored amounts of the equation apart.
 * Both amounts carry the one caption an author writes in `copy.stored`.
 * Published in the contract and painted by `StoredQualifiers`.
 */
export const DISPLAY_COPY = {
  initial: {
    id: "motionAtlas.battery-dispatch-balance.display.initial",
    message: "Initial",
  },
  final: {
    id: "motionAtlas.battery-dispatch-balance.display.final",
    message: "Final",
  },
} satisfies Record<string, StockMessageDescriptor>;
