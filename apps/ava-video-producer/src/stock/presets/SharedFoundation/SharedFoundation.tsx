import { FitText } from "../../primitives/FitText/FitText";
import { FoundationApproach } from "./FoundationApproach/FoundationApproach";
import { FoundationBase } from "./FoundationBase/FoundationBase";
import { useFoundationPhases } from "./useFoundationPhases";
import type { GraphicProps } from "../../graphics-common/graphicCommon.types";
import type { Input } from "./SharedFoundation.schema";
import type { ReactNode } from "react";

/** Two authored approaches and their single shared principle. */
export type Props = GraphicProps & { input: Input };

/** Two distinct approaches lift, and one base closes under both of them. */
export function SharedFoundation({
  input,
  frame,
  accent,
  id,
}: Readonly<Props>): ReactNode {
  const phases = useFoundationPhases(frame);
  return (
    <g>
      <g opacity={phases.opening}>
        <FitText
          text={input.openingConnector}
          fit={{ slotId: "openingConnector", fieldPath: ["openingConnector"] }}
          x={480}
          y={66}
          width={840}
          fontSize={20}
          maxLines={1}
          anchor="middle"
          breakLongWords
          normalizeWhitespace
        />
      </g>
      {input.approaches.map((approach, index) => {
        return (
          <FoundationApproach
            key={approach.id}
            {...{ approach, index, accent, phases }}
            showTrait={input.showDistinctTraits}
          />
        );
      })}
      <FoundationBase {...{ input, accent, id, phases }} />
    </g>
  );
}
