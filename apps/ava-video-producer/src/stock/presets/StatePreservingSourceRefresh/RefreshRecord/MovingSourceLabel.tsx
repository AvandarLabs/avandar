import { Motion } from "../../../../motion";
import { LabelSlots } from "../../../primitives/LabelSlots/LabelSlots";
import type { TextFitContainer } from "../../../textFit/textFit.types";
import type { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { Input } from "../StatePreservingSourceRefresh.schema";
import type { ReactNode } from "react";

type Props = {
  source: Input["sourceRows"][number];
  index: number;
  sourceIndex: number;
  container: TextFitContainer;
  y: number;
  frame: number;
  refresh: number;
  motion: ReturnType<typeof GraphicThemeHooks.useGraphicMotion>;
};

/** Paints the new source text as it rises inside the same record. */
export function MovingSourceLabel(options: Readonly<Props>): ReactNode {
  return (
    <g opacity={options.motion.reveal(options.frame, 51)}>
      <LabelSlots
        fits={[
          {
            slotId: `records.${options.index}.sourceLabel`,
            fieldPath: ["sourceRows", options.sourceIndex, "label"],
            container: options.container,
          },
        ]}
        labels={[
          [
            options.source.label,
            220,
            Motion.mix({
              t: options.refresh,
              from: options.y + 61,
              to: options.y + 22,
            }),
            350,
            12,
            1,
          ],
        ]}
      />
    </g>
  );
}
