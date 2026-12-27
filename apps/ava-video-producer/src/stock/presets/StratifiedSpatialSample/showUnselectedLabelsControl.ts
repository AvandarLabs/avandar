import type { StockControl } from "../../contracts/StockContract.types";
/** Serializable editor for showUnselectedLabels. */
export const SHOW_UNSELECTED_LABELS_CONTROL: StockControl = {
  path: "showUnselectedLabels",
  label: {
    id: "motionAtlas.stratified-spatial-sample.controls.showUnselectedLabels",
    message: "showUnselectedLabels",
  },
  kind: "boolean",
  help: {
    id: "motionAtlas.stratified-spatial-sample.controls.showUnselectedLabels.help",
    message:
      "Show the names of all sites from the start. Off, only selected sites get their names, when they are ringed; every site keeps its marker and number.",
  },
};
