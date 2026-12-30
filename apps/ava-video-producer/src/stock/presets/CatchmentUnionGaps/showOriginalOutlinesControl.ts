import type { StockControl } from "../../contracts/StockContract.types";
/** Serializable editor for showOriginalOutlines. */
export const SHOW_ORIGINAL_OUTLINES_CONTROL: StockControl = {
  path: "showOriginalOutlines",
  label: {
    id: "motionAtlas.catchment-union-gaps.controls.showOriginalOutlines",
    message: "showOriginalOutlines",
  },
  kind: "boolean",
  help: {
    id: "motionAtlas.catchment-union-gaps.controls.showOriginalOutlines.help",
    message:
      "Keep a thin, quiet line for each area inside the common one. Off, those lines leave when the common area appears; its outer edge stays.",
  },
};
