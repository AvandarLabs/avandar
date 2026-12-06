import { LabelSlots } from "../../primitives/LabelSlots/LabelSlots";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { audienceMessages } from "./PublicationSnapshotSlice.controls";
import { SnapshotColumnHeading } from "./SnapshotColumnHeading/SnapshotColumnHeading";
import { usePublishedSnapshotBox } from "./usePublishedSnapshotBox";
import type {
  TextFitContainer,
  TextFitHint,
} from "../../textFit/textFit.types";
import type { Input } from "./PublicationSnapshotSlice.schema";
import type { ReactNode } from "react";

type Props = { input: Input; frame: number };
const METADATA_FITS = [
  {
    slotId: "publication.revision",
    fieldPath: ["publication", "revision"],
  },
  {
    slotId: "publication.audience",
    fieldPath: ["publication", "audience"],
  },
];

/** Frozen snapshot metadata stays separate from the mutable source table. */
export function SnapshotHeadings({ input, frame }: Readonly<Props>): ReactNode {
  const container = usePublishedSnapshotBox();
  const motion = GraphicThemeHooks.useGraphicMotion();
  return (
    <g>
      {input.table.columns.map((column, index) => {
        return (
          <SnapshotColumnHeading
            key={column.id}
            input={input}
            frame={frame}
            index={index}
          />
        );
      })}
      <g
        data-revision={input.publication.revision}
        data-audience={input.publication.audience}
        opacity={motion.ramp(frame, 56, motion.scale(39))}
      >
        <g opacity={motion.ramp(frame, 95, motion.press.duration)}>
          {/* The fixed publication label uses the settled snapshot frame. */}
          <LabelSlots
            fits={_createPublicationLabelFits(container)}
            labels={[[input.publication.label, 508, 153, 400, 14, 2]]}
          />
        </g>
        <LabelSlots
          fits={METADATA_FITS}
          labels={[
            [input.publication.revision, 508, 558, 400, 14, 2],
            [
              audienceMessages[input.publication.audience].message,
              508,
              596,
              400,
              12,
              1,
            ],
          ]}
        />
      </g>
    </g>
  );
}

function _createPublicationLabelFits(
  container: TextFitContainer,
): TextFitHint[] {
  return [
    {
      slotId: "publication.label",
      fieldPath: ["publication", "label"],
      container,
    },
  ];
}
