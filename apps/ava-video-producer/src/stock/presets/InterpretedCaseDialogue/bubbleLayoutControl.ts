import type { StockControl } from "../../contracts/StockContract.types";
/** Serializable editor for bubbleLayout. */
export const BUBBLE_LAYOUT_CONTROL: StockControl = {
  path: "bubbleLayout",
  label: {
    id: "motionAtlas.interpreted-case-dialogue.controls.bubbleLayout",
    message: "bubbleLayout",
  },
  kind: "select",
  options: [
    {
      value: "paired",
      label: {
        id: "motionAtlas.interpreted-case-dialogue.controls.bubbleLayout.0",
        message: "paired",
      },
    },
    {
      value: "stacked",
      label: {
        id: "motionAtlas.interpreted-case-dialogue.controls.bubbleLayout.1",
        message: "stacked",
      },
    },
  ],
  help: {
    id: "motionAtlas.interpreted-case-dialogue.controls.bubbleLayout.help",
    message:
      "Paired puts every original on the left and its interpretation beside it. Stacked gives each turn a column with the original on top. Every card keeps the name of whoever said it first, never the interpreter's.",
  },
};
