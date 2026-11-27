import { StockTextSlotsContext } from "../../primitives/StockTextSlotsContext";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { AliquotCaption } from "./AliquotCaption";
import { AliquotEquation } from "./AliquotEquation";
import { AliquotLedger } from "./AliquotLedger";
import { AliquotTube } from "./AliquotTube/AliquotTube";
import { getSpecimenAliquotBalanceTextSlots } from "./getSpecimenAliquotBalanceTextSlots/getSpecimenAliquotBalanceTextSlots";
import type { VideoMotion } from "../../../videoTheme/makeVideoMotionFromTokens/makeVideoMotionFromTokens";
import type { GraphicProps } from "../../graphics-common/graphicCommon.types";
import type { Input } from "./SpecimenAliquotBalance.schema";
import type { ReactNode } from "react";

/** Authored sample volumes and explicit frame. */
export type Props = GraphicProps & { input: Input };

function _getAliquotTransfer(
  input: Readonly<Input>,
  frame: number,
  motion: Readonly<VideoMotion>,
): { fills: number[]; transferred: number } {
  const fills = input.aliquots.map((_aliquot, index) => {
    return motion.ramp(
      frame,
      36 + index * motion.scaleStagger(12),
      motion.scale(24),
      motion.entrance.easing,
    );
  });
  const transferred = input.aliquots.reduce((total, aliquot, index) => {
    return total + aliquot.volume * fills[index];
  }, 0);
  return { fills, transferred };
}

/**
 * Splits material into child tubes while retaining a single source identity.
 */
export function SpecimenAliquotBalance({
  input,
  frame,
  accent,
}: Readonly<Props>): ReactNode {
  const theme = GraphicThemeHooks.useGraphicTheme();
  const motion = GraphicThemeHooks.useGraphicMotion();
  const slots = getSpecimenAliquotBalanceTextSlots({ input, theme });
  const { fills, transferred } = _getAliquotTransfer(input, frame, motion);
  return (
    <StockTextSlotsContext.Provider value={slots}>
      <g opacity={motion.ramp(frame, 12, motion.hero, motion.reveal.easing)}>
        <AliquotCaption />
        <AliquotTube
          tube={input.parent}
          parentId={input.parent.id}
          slotPrefix="parent"
          x={110}
          volume={input.parent.volume - transferred}
          showIdentity={input.showLineage}
          accent={accent}
        />
        {input.aliquots.map((aliquot, index) => {
          return (
            <AliquotTube
              key={aliquot.id}
              tube={aliquot}
              parentId={input.parent.id}
              slotPrefix={`aliquots.${index}`}
              x={250 + index * 130}
              volume={aliquot.volume * fills[index]}
              showIdentity={input.showLineage}
              accent={accent}
              isChild
            />
          );
        })}
        <AliquotLedger input={input} transferred={transferred} />
        {input.showEquation && frame >= 108 ? <AliquotEquation /> : undefined}
      </g>
    </StockTextSlotsContext.Provider>
  );
}
