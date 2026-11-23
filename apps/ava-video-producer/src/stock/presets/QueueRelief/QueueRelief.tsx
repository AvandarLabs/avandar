import { StockTextSlotsContext } from "../../primitives/StockTextSlotsContext";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { getQueueTextSlots } from "./getQueueTextSlots";
import { QueueItem } from "./QueueItem";
import { QueueStructure } from "./QueueStructure";
import type { GraphicProps } from "../../graphics-common/graphicCommon.types";
import type { Input } from "./QueueRelief.schema";
import type { ReactNode } from "react";
/** Frame, theme and complete validated authored input. */
export type Props = GraphicProps & { input: Input };
/** A conserved backlog clears only after the supplied extra bays open. */
export function QueueRelief({
  frame,
  input,
  accent,
}: Readonly<Props>): ReactNode {
  const theme = GraphicThemeHooks.useGraphicTheme();
  const slots = getQueueTextSlots({
    input,
    theme,
    canvas: { width: 960, height: 600 },
  });
  const motion = GraphicThemeHooks.useGraphicMotion();
  return (
    <StockTextSlotsContext.Provider value={slots}>
      <g opacity={motion.reveal(frame, 0)}>
        <QueueStructure frame={frame} input={input} accent={accent} />
        {input.items.map((item, index) => {
          return (
            <QueueItem
              key={item.id}
              frame={frame}
              input={input}
              item={item}
              index={index}
              accent={accent}
            />
          );
        })}
      </g>
    </StockTextSlotsContext.Provider>
  );
}
