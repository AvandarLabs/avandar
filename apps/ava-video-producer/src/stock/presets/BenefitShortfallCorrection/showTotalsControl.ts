import type { StockControl } from "../../contracts/StockContract.types";
/** Serializable showTotals editor. */
export const SHOW_TOTALS_CONTROL: StockControl = {
  help: {
    id: "motionAtlas.benefit-shortfall-correction.controls.showTotals.help",
    message:
      "Show the amounts in the key. Boolean; each amount counts the units that have landed so far; no independent count input.",
  },
  path: "showTotals",
  kind: "boolean",
  label: {
    id: "motionAtlas.benefit-shortfall-correction.controls.showTotals",
    message: "showTotals",
  },
};
