import type { StockControl } from "../../contracts/StockContract.types";
/** Serializable partition editor. */
export const PARTITION_CONTROL: StockControl = {
  help: {
    id: "motionAtlas.private-case-conversation.controls.partition.help",
    message:
      "Choose what closes the doorway once the supporter sits in the waiting room. One of door, which swings shut, or screen, which folds down.",
  },
  path: "partition",
  kind: "select",
  options: [
    {
      value: "door",
      label: {
        id: "motionAtlas.private-case-conversation.controls.partition.0",
        message: "door",
      },
    },
    {
      value: "screen",
      label: {
        id: "motionAtlas.private-case-conversation.controls.partition.1",
        message: "screen",
      },
    },
  ],
  label: {
    id: "motionAtlas.private-case-conversation.controls.partition",
    message: "partition",
  },
};
