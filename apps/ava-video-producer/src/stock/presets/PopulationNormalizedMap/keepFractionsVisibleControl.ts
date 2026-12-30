import type { StockControl } from "../../contracts/StockContract.types";
/** Serializable editor for keepFractionsVisible. */
export const KEEP_FRACTIONS_VISIBLE_CONTROL: StockControl = {
  path: "keepFractionsVisible",
  label: {
    id: "motionAtlas.population-normalized-map.controls.keepFractionsVisible",
    message: "keepFractionsVisible",
  },
  kind: "boolean",
  help: {
    id: "motionAtlas.population-normalized-map.controls.keepFractionsVisible.help",
    message:
      "Keep each count over its people for the rest of the clip. When off, the counts and their lines leave at frame 118 and the people stay beside each zone.",
  },
};
