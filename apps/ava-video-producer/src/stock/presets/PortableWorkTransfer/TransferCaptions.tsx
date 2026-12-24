import { LabelSlots } from "../../primitives/LabelSlots/LabelSlots";
import type { TextFitHint } from "../../textFit/textFit.types";
import type { Input } from "./PortableWorkTransfer.schema";
import type { ReactNode } from "react";

type Props = { input: Input; frame: number; folioX: number };
function _createTransferCaptionFits(
  folioCaption: "copies" | "portable" | "received" | "pending",
): TextFitHint[] {
  return [
    { slotId: "tools.source", fieldPath: ["tools", "source"] },
    { slotId: "tools.destination", fieldPath: ["tools", "destination"] },
    { slotId: "labels.originals", fieldPath: ["labels", "originals"] },
    {
      slotId: `labels.${folioCaption}`,
      fieldPath: ["labels", folioCaption],
    },
    { slotId: "labels.example", fieldPath: ["labels", "example"] },
    { slotId: "ownerLabel", fieldPath: ["ownerLabel"] },
  ];
}

/**
 * State captions identify their actual source, moving folio and destination.
 */
export function TransferCaptions({
  input,
  frame,
  folioX,
}: Readonly<Props>): ReactNode {
  const folioCaption =
    frame < 93
      ? "copies"
      : frame < 130
        ? "portable"
        : input.transferState === "accepted"
          ? "received"
          : "pending";
  return (
    <LabelSlots
      fits={_createTransferCaptionFits(folioCaption)}
      labels={[
        [input.tools.source, 48, 40, 280, 20, 3],
        [input.tools.destination, 640, 40, 280, 20, 3],
        [input.labels.originals, 48, 124, 270, 16, 4],
        [
          input.labels[folioCaption],
          frame < 93
            ? folioX
            : frame >= 130 && input.transferState === "accepted"
              ? 350
              : 640,
          124,
          264,
          16,
          4,
        ],
        [input.labels.example, 48, 580, 864, 14, 1],
        [input.ownerLabel, 335, 58, 280, 16, 3],
      ]}
    />
  );
}
