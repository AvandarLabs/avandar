import { FitText } from "../../primitives/FitText/FitText";
import type { Input } from "./CacheReuse.schema";
import type { ReactNode } from "react";

type Props = { frame: number; input: Input; accent: string };
/** Phase captions name the exact miss, storage, and local-hit route. */
export function CacheCaptions({
  frame,
  input,
  accent,
}: Readonly<Props>): ReactNode {
  const pathPhase = frame < 68 ? "miss" : frame < 102 ? "store" : "hit";
  const caption = input.pathLabels[pathPhase];
  return (
    <g>
      <FitText
        fit={{ slotId: "request.label", fieldPath: ["request", "label"] }}
        text={input.request.label}
        x={40}
        y={64}
        width={880}
        fontSize={24}
        maxLines={2}
        normalizeWhitespace
        breakLongWords
      />
      {input.showPathLabels ? (
        <FitText
          fit={{
            slotId: `pathLabels.${pathPhase}`,
            fieldPath: ["pathLabels", pathPhase],
          }}
          text={caption}
          x={40}
          y={390}
          width={310}
          fontSize={16}
          maxLines={3}
          normalizeWhitespace
          breakLongWords
          color={accent}
        />
      ) : undefined}
    </g>
  );
}
