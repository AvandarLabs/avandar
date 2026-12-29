import { FRACTION_CUES } from "./fractionCues.constants";
import { FractionDesk } from "./FractionDesk/FractionDesk";
import { FractionHeader } from "./FractionHeader";
import { useFractionState } from "./useFractionState";
import { useFractionType } from "./useFractionType";
import type { GraphicProps } from "../../graphics-common/graphicCommon.types";
import type { Input } from "./FractionMaterialTranslation.schema";
import type { ReactNode } from "react";

/** Inputs for FractionMaterialTranslation. */
type Props = GraphicProps & { input: Input };

/**
 * The same fraction in up to three materials. Each one is first divided into
 * equal parts, and then the same number of its parts is chosen.
 */
export function FractionMaterialTranslation({
  frame,
  input,
  accent,
}: Readonly<Props>): ReactNode {
  const state = useFractionState(frame);
  const type = useFractionType(input);
  const isShared = input.resolvedArrangement === "shared-table";
  return (
    <g>
      <FractionHeader {...{ input, type }} />
      {input.representations.map((representation, index) => {
        return (
          <FractionDesk
            key={representation.id}
            {...{ frame, accent, index, input, state, type }}
            gathered={isShared ? state.gathered : 0}
            hasMarks={frame >= FRACTION_CUES.mark}
          />
        );
      })}
    </g>
  );
}
