import type { StockControl } from "../../contracts/StockContract.types";
/** Serializable editor for showSightlines. */
export const SHOW_SIGHTLINES_CONTROL: StockControl = {
  path: "showSightlines",
  label: {
    id: "motionAtlas.interpreted-case-dialogue.controls.showSightlines",
    message: "showSightlines",
  },
  kind: "boolean",
  help: {
    id: "motionAtlas.interpreted-case-dialogue.controls.showSightlines.help",
    message:
      "Draw a dashed line between the participant and the worker, who talk to each other. It shows who faces whom, not measured attention.",
  },
};
