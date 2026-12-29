import { Motion } from "../../../../motion";
import { StockRect } from "../../../primitives/StockRect";
import type { TextFitContainer } from "../../../textFit/textFit.types";
import type { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { Input } from "../QueueRelief.schema";
import type { ReactNode } from "react";

type Props = {
  slot: Input["serviceSlots"][number];
  container: TextFitContainer;
  expansion: number;
  accent: string;
  tokens: ReturnType<typeof GraphicThemeHooks.useGraphicTokens>;
};

/** Renders the service slot in authored paint order. */
export function ServiceSlot(options: Readonly<Props>): ReactNode {
  const { left, top, width, height, radius } = options.container;
  return (
    <StockRect
      data-slot-id={options.slot.id}
      data-open={options.slot.initiallyOpen || options.expansion === 1}
      x={left}
      y={top}
      width={
        options.slot.initiallyOpen
          ? width
          : Motion.mix({
              t: options.expansion,
              from: 48,
              to: width,
            })
      }
      height={height}
      rx={radius}
      fill={options.tokens.color.surface}
      stroke={
        options.slot.initiallyOpen
          ? options.accent
          : options.tokens.color.highlight
      }
      strokeDasharray={
        options.slot.initiallyOpen || options.expansion === 1
          ? undefined
          : options.tokens.dash.placeholder.join(" ")
      }
    />
  );
}
