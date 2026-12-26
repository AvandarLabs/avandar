import { LabelSlots } from "../../primitives/LabelSlots/LabelSlots";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { BlockCellStrip } from "./BlockCellStrip/BlockCellStrip";
import { BlockIdentity } from "./BlockIdentity";
import { TableFieldHeadings } from "./TableFieldHeadings";
import type { GraphicProps } from "../../graphics-common/graphicCommon.types";
import type { Input } from "./RepeatingBlocksToTable.schema";
import type { ReactNode } from "react";

const COPY_FITS = [
  { slotId: "copy.context", fieldPath: ["copy", "context"] },
  { slotId: "copy.source", fieldPath: ["copy", "source"] },
];

/** Complete validated repeated blocks and shared frame palette. */
export type Props = GraphicProps & { input: Input };
/** Reorients repeated run-in labels into identity-aligned table columns. */
export function RepeatingBlocksToTable(props: Readonly<Props>): ReactNode {
  const { input, frame, accent } = props;
  const motion = GraphicThemeHooks.useGraphicMotion();
  return (
    <g opacity={motion.reveal(frame, 0)}>
      <LabelSlots
        fits={COPY_FITS}
        labels={[
          [input.copy.context, 52, 40, 856, 18, 2],
          [input.copy.source, 52, 96, 856, 14, 2],
        ]}
      />
      <TableFieldHeadings input={input} frame={frame} />
      {input.blocks.map((block, index) => {
        return (
          <BlockIdentity
            key={block.id}
            input={input}
            frame={frame}
            accent={accent}
            index={index}
          />
        );
      })}
      {input.blocks.flatMap((block, blockIndex) => {
        return input.fields.map((field, fieldIndex) => {
          return (
            <BlockCellStrip
              key={`${blockIndex}:${fieldIndex}`}
              input={input}
              frame={frame}
              accent={accent}
              blockIndex={blockIndex}
              fieldIndex={fieldIndex}
            />
          );
        });
      })}
    </g>
  );
}
