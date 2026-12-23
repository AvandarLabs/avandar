import { getFirstFittingTextBox } from "./getFirstFittingTextBox";
import { TRANSFER_LAYOUT } from "./PortableWorkTransfer.constants";
import { TransferText } from "./TransferText";
import { useTransferTextRole } from "./useTransferTextRole";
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

/** Where a caption's text comes from, and the columns it may stand in. */
type Caption = { field: string[]; text: string; boxes: TextBoxes };

/** Every caption of one frame. The copies' own follows them. */
function _getCaptions(props: Readonly<Props>): Caption[] {
  const { input, scene } = props;
  const { tools, labels, ownerLabel } = input;
  const { source, destination, originals, owner } = FIXED_COLUMNS;
  const caption = _getFolioCaption(props);
  const x =
    caption === "received" ? TRANSFER_LAYOUT.stackX : scene.folioX + OWNER_ROOM;
  return [
    { field: ["tools", "source"], text: tools.source, boxes: source },
    {
      field: ["tools", "destination"],
      text: tools.destination,
      boxes: destination,
    },
    {
      field: ["labels", "originals"],
      text: labels.originals,
      boxes: originals,
    },
    {
      field: ["labels", caption],
      text: labels[caption],
      boxes: [{ x, y: 114, width: 264, fontSize: 16, maxLines: 4 }],
    },
    {
      field: ["labels", "example"],
      text: labels.example,
      boxes: [{ x: 48, y: 580, width: 864, fontSize: 14, maxLines: 1 }],
    },
    { field: ["ownerLabel"], text: ownerLabel, boxes: owner },
  ];
}

/**
 * Names the tools, the owner and the originals where they stand. The caption
 * of the copies stays with them: over the folio on its way, then over the
 * unloaded stack.
 */
export function TransferCaptions(props: Readonly<Props>): ReactNode {
  const role = useTransferTextRole();
  return (
    <g>
      {_getCaptions(props).map(({ field, text, boxes }, index) => {
        return (
          // The captions are a fixed list, and only their wording changes.
          // react-doctor-disable-next-line no-array-index-as-key
          <TransferText
            key={index}
            text={text}
            box={getFirstFittingTextBox({ text, role, boxes })}
            fit={{ slotId: field.join("."), fieldPath: field }}
          />
        );
      })}
    </g>
  );
}
