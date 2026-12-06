import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { AliquotCaption } from "./AliquotCaption";
import { AliquotEquation } from "./AliquotEquation";
import { AliquotLedger } from "./AliquotLedger";
import { AliquotTube } from "./AliquotTube/AliquotTube";
import { ChildTubes } from "./ChildTubes";
import { getAliquotAnimation } from "./getAliquotAnimation";
import type { GraphicProps } from "../../graphics-common/graphicCommon.types";
import type { Input } from "./SpecimenAliquotBalance.schema";
import type { ReactNode } from "react";
/** Authored sample volumes and explicit frame. */
export type Props = GraphicProps & { input: Input };
/**
 * Splits material into child tubes while retaining a single source identity.
 */
export function SpecimenAliquotBalance({
  input,
  frame,
  accent,
}: Readonly<Props>): ReactNode {
  const motion = GraphicThemeHooks.useGraphicMotion();
  const { aliquots, transferred, remainder } = getAliquotAnimation({
    input,
    frame,
    motion,
  });
  return (
    <g opacity={motion.ramp(frame, 12, motion.hero, motion.reveal.easing)}>
      <AliquotCaption input={input} />
      <AliquotTube
        tube={input.parent}
        fieldPath={["parent"]}
        parentId={input.parent.id}
        x={110}
        volume={remainder}
        showIdentity={input.showLineage}
        accent={accent}
      />
      <ChildTubes input={input} accent={accent} volumes={aliquots} />
      <AliquotLedger
        input={input}
        transferred={transferred}
        remainder={remainder}
      />
      {input.showEquation && frame >= 108 ? (
        <AliquotEquation input={input} />
      ) : undefined}
    </g>
  );
}
