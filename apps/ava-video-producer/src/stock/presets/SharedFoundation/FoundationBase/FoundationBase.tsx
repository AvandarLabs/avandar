import { FoundationCopy } from "../FoundationCopy";
import { FoundationSlab } from "../FoundationSlab/FoundationSlab";
import { FoundationSupports } from "../FoundationSupports";
import type { GraphicProps } from "../../../graphics-common/graphicCommon.types";
import type { Input } from "../SharedFoundation.schema";
import type { FoundationPhases } from "../useFoundationPhases";
import type { ReactNode } from "react";

type Props = Pick<GraphicProps, "id" | "accent"> & {
  input: Input;
  phases: FoundationPhases;
};

/**
 * The shared base: its shape first, then its words and the supports that tie
 * each card to it.
 */
export function FoundationBase({
  id,
  accent,
  input,
  phases,
}: Readonly<Props>): ReactNode {
  return (
    <g>
      <FoundationSupports
        {...{ id, accent, input }}
        progress={phases.supports}
      />
      <FoundationSlab {...{ accent, phases }} reveal={input.foundationReveal} />
      {/* The words stay mounted, so the same words fit at every frame. */}
      <g opacity={phases.copy}>
        <FoundationCopy input={input} />
      </g>
    </g>
  );
}
