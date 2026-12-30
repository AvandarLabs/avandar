import { Motion } from "../../../motion";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { EvolutionCaptions } from "./EvolutionCaptions";
import { EVOLUTION_TABLE } from "./EvolutionTableGeometry.constants";
import { EvolvingColumns } from "./EvolvingColumns";
import { LaterEvolutionRow } from "./LaterEvolutionRow";
import type { GraphicProps } from "../../graphics-common/graphicCommon.types";
import type { Input } from "./SchemaColumnEvolution.schema";
import type { ReactNode } from "react";

/** Frame-driven complete authored schema extension. */
export type Props = GraphicProps & {
  input: Input;
};

/** The frame the added header starts to open from the seam. */
const HEADER_OPEN_CUE = 12;
/** Frames the added header takes to open, before the theme's tempo. */
const HEADER_OPEN_FRAMES = 36;

/** A new field leaves earlier collection gaps explicit. */
export function SchemaColumnEvolution({
  frame,
  input,
  accent,
}: Readonly<Props>): ReactNode {
  const motion = GraphicThemeHooks.useGraphicMotion();
  const openFrames = motion.scale(HEADER_OPEN_FRAMES);
  const headerOpenAt = HEADER_OPEN_CUE + openFrames;
  const expansion = motion.ramp(
    frame,
    HEADER_OPEN_CUE,
    openFrames,
    motion.travel.easing,
  );
  const x = Motion.mix({
    t: expansion,
    from: EVOLUTION_TABLE.initialX,
    to: EVOLUTION_TABLE.settledX,
  });
  return (
    <g>
      <EvolutionCaptions {...{ input, frame }} />
      <EvolvingColumns
        frame={frame}
        input={input}
        accent={accent}
        motion={motion}
        expansion={expansion}
        addedLabelOpacity={motion.reveal(frame, headerOpenAt)}
        x={x}
      />
      <LaterEvolutionRow {...{ input, frame, x, accent, expansion }} />
    </g>
  );
}
