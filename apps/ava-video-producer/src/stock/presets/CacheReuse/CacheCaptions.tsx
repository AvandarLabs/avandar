import { useContext } from "react";
import { FitText } from "../../primitives/FitText/FitText";
import { StockTextSlotsContext } from "../../primitives/StockTextSlotsContext";
import { getCheckedCacheWrappedSlot } from "./CacheReuseTextGeometry";
import type { Input } from "./CacheReuse.schema";
import type { ReactNode } from "react";

type Props = { frame: number; input: Input; accent: string };
/** Phase captions name the exact miss, storage, and local-hit route. */
export function CacheCaptions({
  frame,
  input,
  accent,
}: Readonly<Props>): ReactNode {
  const slots = useContext(StockTextSlotsContext);
  const phase = frame < 68 ? "miss" : frame < 102 ? "store" : "hit";
  const caption = input.pathLabels[phase];
  const requestSlot = getCheckedCacheWrappedSlot(slots, "request.label");
  const pathSlot = input.showPathLabels
    ? getCheckedCacheWrappedSlot(slots, `pathLabels.${phase}`)
    : undefined;
  return (
    <g>
      <FitText
        text={input.request.label}
        x={40}
        y={64}
        width={880}
        fontSize={24}
        maxLines={2}
        normalizeWhitespace
        breakLongWords
        slotContext={requestSlot}
      />
      {input.showPathLabels ? (
        <FitText
          text={caption}
          x={40}
          y={390}
          width={310}
          fontSize={16}
          maxLines={3}
          normalizeWhitespace
          breakLongWords
          color={accent}
          slotContext={pathSlot}
        />
      ) : undefined}
    </g>
  );
}
