import { Motion } from "../../../motion";
import { PersonGlyph } from "../../primitives/PersonGlyph/PersonGlyph";
import { StockTextSlotsContext } from "../../primitives/StockTextSlotsContext";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { getMissedVisitReconnectTextSlots } from "./getMissedVisitReconnectTextSlots/getMissedVisitReconnectTextSlots";
import { ReconnectCase } from "./ReconnectCase";
import { ReconnectLedger } from "./ReconnectLedger";
import { ReconnectSetting } from "./ReconnectSetting";
import type { VideoMotion } from "../../../videoTheme/makeVideoMotionFromTokens/makeVideoMotionFromTokens";
import type { GraphicProps } from "../../graphics-common/graphicCommon.types";
import type { Input } from "./MissedVisitReconnect.schema";
import type { ReactNode } from "react";

type Props = GraphicProps & {
  input: Input;
};

function _getWorkerY({
  input,
  frame,
  motion,
}: Readonly<{
  input: Input;
  frame: number;
  motion: VideoMotion;
}>): number {
  return input.cases.reduce((position, _, index) => {
    return Motion.mix({
      t: motion.ramp(
        frame,
        39 + index * motion.scaleStagger(9),
        motion.scale(7),
        motion.travel.easing,
      ),
      from: position,
      to: 160 + index * 48,
    });
  }, 160);
}

/** A worker contacts the fixed group; only attended people enter the clinic. */
export function MissedVisitReconnect({
  frame,
  accent,
  input,
}: Readonly<Props>): ReactNode {
  const theme = GraphicThemeHooks.useGraphicTheme();
  const motion = GraphicThemeHooks.useGraphicMotion();
  const slots = getMissedVisitReconnectTextSlots({ input, theme });
  const workerPosition = _getWorkerY({ input, frame, motion });
  return (
    <StockTextSlotsContext.Provider value={slots}>
      <g>
        <ReconnectSetting input={input} />
        {input.cases.map((item, index) => {
          return (
            <ReconnectCase
              key={item.id}
              item={item}
              index={index}
              frame={frame}
              accent={accent}
            />
          );
        })}
        <g
          data-worker="outreach"
          opacity={motion.ramp(frame, 39, motion.whip, motion.reveal.easing)}
        >
          <PersonGlyph
            x={350}
            y={workerPosition}
            size={32}
            role="worker"
            color={accent}
          />
        </g>
        <ReconnectLedger input={input} frame={frame} />
      </g>
    </StockTextSlotsContext.Provider>
  );
}
