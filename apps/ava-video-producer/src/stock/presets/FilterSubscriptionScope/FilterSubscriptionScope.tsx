import { StockTextSlotsContext } from "../../primitives/StockTextSlotsContext";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { FilterSubscriptionHeaders } from "./FilterSubscriptionHeaders";
import { getFilterSubscriptionTextSlots } from "./getFilterSubscriptionTextSlots/getFilterSubscriptionTextSlots";
import { SubscriptionSocket } from "./SubscriptionSocket/SubscriptionSocket";
import { SubscriptionView } from "./SubscriptionView/SubscriptionView";
import type { GraphicProps } from "../../graphics-common/graphicCommon.types";
import type { Input } from "./FilterSubscriptionScope.schema";
import type { ReactNode } from "react";

type Props = GraphicProps & { input: Input };

/** A shared category socket reaches only explicitly subscribed views. */
export function FilterSubscriptionScope({
  frame,
  input,
  accent,
}: Readonly<Props>): ReactNode {
  const theme = GraphicThemeHooks.useGraphicTheme();
  const motion = GraphicThemeHooks.useGraphicMotion();
  const slots = getFilterSubscriptionTextSlots({
    input,
    theme,
    canvas: { width: 960, height: 600 },
  });
  return (
    <StockTextSlotsContext.Provider value={slots}>
      <g opacity={motion.reveal(frame, 0)}>
        <FilterSubscriptionHeaders input={input} />
        <SubscriptionSocket frame={frame} input={input} accent={accent} />
        {input.views.map((view, index) => {
          return (
            <SubscriptionView
              key={view.id}
              view={view}
              index={index}
              input={input}
              frame={frame}
              accent={accent}
            />
          );
        })}
      </g>
    </StockTextSlotsContext.Provider>
  );
}
