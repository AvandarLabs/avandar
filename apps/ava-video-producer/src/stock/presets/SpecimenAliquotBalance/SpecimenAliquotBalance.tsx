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
/** How far an aliquot's transfer has run, 0 to 1, staggered by tube. */
function _getAliquotFill({
  frame,
  index,
  motion,
}: Readonly<{ frame: number; index: number; motion: VideoMotion }>): number {
  return motion.ramp(
    frame,
    36 + index * motion.scaleStagger(12),
    motion.scale(24),
    motion.entrance.easing,
  );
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
  const fill = (index: number) => {
    return _getAliquotFill({ frame, index, motion });
  };
  const transferred = input.aliquots.reduce((total, aliquot, index) => {
    return total + aliquot.volume * fill(index);
  }, 0);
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
              volume={aliquot.volume * fill(index)}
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
