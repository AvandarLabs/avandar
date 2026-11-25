import { StockTextSlotsContext } from "../../primitives/StockTextSlotsContext";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { BlockCellStrip } from "./BlockCellStrip/BlockCellStrip";
import { BlockIdentity } from "./BlockIdentity";
import { BlocksTopLabels } from "./BlocksTopLabels";
import { getRepeatingBlocksToTableTextSlots } from "./getRepeatingBlocksToTableTextSlots/getRepeatingBlocksToTableTextSlots";
import { TableFieldHeadings } from "./TableFieldHeadings";
import type { GraphicProps } from "../../graphics-common/graphicCommon.types";
import type { Input } from "./RepeatingBlocksToTable.schema";
import type { ReactNode } from "react";
/** Complete validated repeated blocks and shared frame palette. */
export type Props = GraphicProps & { input: Input };
/** Reorients repeated run-in labels into identity-aligned table columns. */
export function RepeatingBlocksToTable({
  input,
  frame,
  accent,
}: Readonly<Props>): ReactNode {
  const theme = GraphicThemeHooks.useGraphicTheme();
  const motion = GraphicThemeHooks.useGraphicMotion();
  return (
    <StockTextSlotsContext.Provider
      value={getRepeatingBlocksToTableTextSlots({ input, theme })}
    >
      <g opacity={motion.reveal(frame, 0)}>
        <BlocksTopLabels copy={input.copy} />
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
        {input.blocks.flatMap((_block, blockIndex) => {
          return input.fields.map((_field, fieldIndex) => {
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
    </StockTextSlotsContext.Provider>
  );
}
