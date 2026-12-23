import { LabelSlots } from "../../primitives/LabelSlots/LabelSlots";
import { TRANSFER_LAYOUT } from "./PortableWorkTransfer.constants";
import { useTransferTextFit } from "./useTransferTextFit";
import type { TextBox } from "./getFirstFittingTextBox";
import type { TransferScene } from "./getTransferSceneFromFrame";
import type { Input } from "./PortableWorkTransfer.schema";
import type { ReactNode } from "react";

type Props = { input: Input; frame: number; scene: TransferScene };

/** What the caption over the copies says, by where they are. */
type FolioCaption = "copies" | "portable" | "received" | "pending";

type TextBoxes = readonly [TextBox, ...TextBox[]];

const FIXED_COLUMNS: Readonly<
  Record<"source" | "destination" | "owner" | "originals", TextBoxes>
> = {
  source: [
    { x: 48, y: 40, width: 244, fontSize: 20, maxLines: 3 },
    { x: 48, y: 40, width: 244, fontSize: 18, maxLines: 3 },
    { x: 48, y: 40, width: 244, fontSize: 16, maxLines: 3 },
  ],
  destination: [{ x: 492, y: 40, width: 280, fontSize: 20, maxLines: 3 }],
  owner: [
    { x: 300, y: 40, width: 184, fontSize: 16, maxLines: 3 },
    { x: 300, y: 40, width: 184, fontSize: 14, maxLines: 3 },
    { x: 300, y: 40, width: 184, fontSize: 12, maxLines: 3 },
  ],
  originals: [
    { x: 48, y: 114, width: 232, fontSize: 16, maxLines: 4 },
    { x: 48, y: 114, width: 232, fontSize: 14, maxLines: 4 },
    { x: 48, y: 114, width: 232, fontSize: 12, maxLines: 4 },
  ],
};
/** Room left of the folio's caption for the owner who walks beside it. */
const OWNER_ROOM = 22;

function _getFolioCaption({
  input,
  frame,
  scene: { schedule },
}: Readonly<Props>): FolioCaption {
  if (frame < schedule.travel.from) {
    return "copies";
  }
  if (input.transferState === "accepted") {
    return frame < schedule.release.from ? "portable" : "received";
  }
  return frame < schedule.open.from ? "portable" : "pending";
}

/**
 * Names the tools, the owner and the originals where they stand. The caption
 * of the copies stays with them: over the folio on its way, then over the
 * unloaded stack.
 */
export function TransferCaptions(props: Readonly<Props>): ReactNode {
  const { input, scene } = props;
  const { getLabel } = useTransferTextFit();
  const caption = _getFolioCaption(props);
  const captionX =
    caption === "received" ? TRANSFER_LAYOUT.stackX : scene.folioX + OWNER_ROOM;
  return (
    <LabelSlots
      fits={[
        { slotId: "tools.source", fieldPath: ["tools", "source"] },
        { slotId: "tools.destination", fieldPath: ["tools", "destination"] },
        { slotId: "labels.originals", fieldPath: ["labels", "originals"] },
        { slotId: `labels.${caption}`, fieldPath: ["labels", caption] },
        { slotId: "labels.example", fieldPath: ["labels", "example"] },
        { slotId: "ownerLabel", fieldPath: ["ownerLabel"] },
      ]}
      labels={[
        getLabel({ text: input.tools.source, boxes: FIXED_COLUMNS.source }),
        getLabel({
          text: input.tools.destination,
          boxes: FIXED_COLUMNS.destination,
        }),
        getLabel({
          text: input.labels.originals,
          boxes: FIXED_COLUMNS.originals,
        }),
        [input.labels[caption], captionX, 114, 264, 16, 4],
        [input.labels.example, 48, 580, 864, 14, 1],
        getLabel({ text: input.ownerLabel, boxes: FIXED_COLUMNS.owner }),
      ]}
    />
  );
}
