import type { StockControl } from "../../contracts/StockContract.types";
/** Serializable editor for focusedBinId. */
export const FOCUSED_BIN_ID_CONTROL: StockControl = {
  path: "focusedBinId",
  label: {
    id: "motionAtlas.cluster-epicurve-link.controls.focusedBinId",
    message: "focusedBinId",
  },
  nullable: true,
  kind: "select",
  optionsFrom: {
    path: "timeBins",
    valueKey: "id",
    labelKey: "label",
  },
  help: {
    id: "motionAtlas.cluster-epicurve-link.controls.focusedBinId.help",
    message:
      "Time bin that is outlined in the histogram and whose cases are ringed on the map. Existing time-bin ID or null to omit the outline, the rings and their key.",
  },
};
