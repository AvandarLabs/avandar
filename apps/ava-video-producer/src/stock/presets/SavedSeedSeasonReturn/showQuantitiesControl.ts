import type { StockControl } from "../../contracts/StockContract.types";
/** Serializable editor for showQuantities. */
export const SHOW_QUANTITIES_CONTROL: StockControl = {
  path: "showQuantities",
  label: {
    id: "motionAtlas.saved-seed-season-return.controls.showQuantities",
    message: "showQuantities",
  },
  kind: "boolean",
  help: {
    id: "motionAtlas.saved-seed-season-return.controls.showQuantities.help",
    message:
      "Shows supplied and derived material quantities with their common unit, in every place, on the way, and over the bar at the end. When false, no number or unit is shown and the authored choice, destination labels, and evidence label remain visible and material proportions stay unchanged. Any quantity written in the authored choice stays, so leave it out there too. boolean; the visual quantity model remains identical in either setting",
  },
};
