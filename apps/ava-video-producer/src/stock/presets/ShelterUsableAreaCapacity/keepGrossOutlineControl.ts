import type { StockControl } from "../../contracts/StockContract.types";
/** Serializable editor for keepGrossOutline. */
export const KEEP_GROSS_OUTLINE_CONTROL: StockControl = {
  path: "keepGrossOutline",
  label: {
    id: "motionAtlas.shelter-usable-area-capacity.controls.keepGrossOutline",
    message: "keepGrossOutline",
  },
  kind: "boolean",
  help: {
    id: "motionAtlas.shelter-usable-area-capacity.controls.keepGrossOutline.help",
    message:
      "Keep the line around the whole floor. Boolean; if it is off, the line goes away before the sleeping area is measured, and the areas of all uses stay visible.",
  },
};
