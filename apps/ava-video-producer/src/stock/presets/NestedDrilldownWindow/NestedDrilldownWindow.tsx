import { Motion } from "../../../motion";
import { StockTextSlotsContext } from "../../primitives/StockTextSlotsContext";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { DrillBreadcrumb } from "./DrillBreadcrumb";
import { DrillCompartments } from "./DrillCompartments/DrillCompartments";
import { DrillRecord } from "./DrillRecord";
import { DrillTitle } from "./DrillTitle";
import { getNestedDrilldownTextSlots } from "./getNestedDrilldownTextSlots/getNestedDrilldownTextSlots";
import type { GraphicProps } from "../../graphics-common/graphicCommon.types";
import type { Input } from "./NestedDrilldownWindow.schema";
import type { ReactNode } from "react";

/** Frame, theme and complete validated authored input. */
export type Props = GraphicProps & {
  input: Input;
};

/** Frames the whole study takes to fade in. */
const INTRO_FRAMES = 20;

/** Record identities move through exactly the authored dimension prefix. */
export function NestedDrilldownWindow({
  frame,
  input,
  accent,
}: Readonly<Props>): ReactNode {
  const theme = GraphicThemeHooks.useGraphicTheme();
  const motion = GraphicThemeHooks.useGraphicMotion();
  const slots = getNestedDrilldownTextSlots({
    input,
    theme,
    canvas: { width: 960, height: 600 },
  });
  return (
    <StockTextSlotsContext.Provider value={slots}>
      <g
        opacity={Motion.ramp({
          frame,
          at: 12,
          dur: motion.scale(INTRO_FRAMES),
          easing: motion.reveal.easing,
        })}
      >
        <DrillTitle text={input.labels.title} />
        <DrillBreadcrumb input={input} />
        <DrillCompartments frame={frame} input={input} accent={accent} />
        {input.records.map((record, index) => {
          return (
            <DrillRecord
              key={record.id}
              frame={frame}
              input={input}
              record={record}
              index={index}
              accent={accent}
            />
          );
        })}
      </g>
    </StockTextSlotsContext.Provider>
  );
}
