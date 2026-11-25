import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { SnapshotCheckedText } from "./SnapshotCheckedText";
import { SnapshotColumnHeading } from "./SnapshotColumnHeading/SnapshotColumnHeading";
import type { Input } from "./PublicationSnapshotSlice.schema";
import type { ReactNode } from "react";

type Props = { input: Input; frame: number };
/** Frozen snapshot metadata stays separate from the mutable source table. */
export function SnapshotHeadings({ input, frame }: Readonly<Props>): ReactNode {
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
          <g>
            <SnapshotCheckedText slotId="publication.label" />
          </g>
        </g>
        <g>
          <SnapshotCheckedText slotId="publication.revision" />
          <SnapshotCheckedText slotId="publication.audience" />
        </g>
      </g>
    </g>
  );
}
