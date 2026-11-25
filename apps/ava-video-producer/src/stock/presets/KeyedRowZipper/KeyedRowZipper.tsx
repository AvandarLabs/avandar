import { Motion } from "../../../motion";
import { StockTextSlotsContext } from "../../primitives/StockTextSlotsContext";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { getKeyedRowZipperTextSlots } from "./getKeyedRowZipperTextSlots/getKeyedRowZipperTextSlots";
import { JoinRow } from "./JoinRow";
import { JoinTitleAndLeftRows } from "./JoinTitleAndLeftRows";
import type { GraphicProps } from "../../graphics-common/graphicCommon.types";
import type { Input } from "./KeyedRowZipper.schema";
import type { ReactNode } from "react";

/** Frame, theme and complete validated authored input. */
export type Props = GraphicProps & {
  input: Input;
};

/** Frames the whole join takes to fade in. */
const INTRO_FRAMES = 20;

/** Source rows physically align and close around an exact shared key. */
export function KeyedRowZipper({
  frame,
  accent,
  input,
}: Readonly<Props>): ReactNode {
  const theme = GraphicThemeHooks.useGraphicTheme();
  const motion = GraphicThemeHooks.useGraphicMotion();
  const slots = getKeyedRowZipperTextSlots({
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
        <JoinTitleAndLeftRows frame={frame} accent={accent} input={input} />
        {input.rightRows.map((row, index) => {
          return (
            <JoinRow
              key={row.key}
              frame={frame}
              accent={accent}
              input={input}
              row={row}
              index={index}
              side="right"
            />
          );
        })}
      </g>
    </StockTextSlotsContext.Provider>
  );
}
