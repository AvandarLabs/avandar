import type { StockControl } from "../../contracts/StockContract.types";
/** Serializable editor for showDimensions. */
export const SHOW_DIMENSIONS_CONTROL: StockControl = {
  path: "showDimensions",
  label: {
    id: "motionAtlas.parcel-setback-inset.controls.showDimensions",
    message: "showDimensions",
  },
  kind: "boolean",
  help: {
    id: "motionAtlas.parcel-setback-inset.controls.showDimensions.help",
    message:
      "Show the sizes of plots, of what is left and of the building, and the lines that measure the distance. Boolean; outlines, hatch, names, the distance and the words for an empty plot stay visible.",
  },
};
