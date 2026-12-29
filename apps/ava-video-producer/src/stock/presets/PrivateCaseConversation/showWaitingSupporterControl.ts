import type { StockControl } from "../../contracts/StockContract.types";
/** Serializable showWaitingSupporter editor. */
export const SHOW_WAITING_SUPPORTER_CONTROL: StockControl = {
  help: {
    id: "motionAtlas.private-case-conversation.controls.showWaitingSupporter.help",
    message:
      "Keep the supporter visible in the waiting room. Boolean; with false they still walk out in full view, then fade with the waiting room while the doorway closes. Never implies the person has been dismissed permanently.",
  },
  path: "showWaitingSupporter",
  kind: "boolean",
  label: {
    id: "motionAtlas.private-case-conversation.controls.showWaitingSupporter",
    message: "showWaitingSupporter",
  },
};
