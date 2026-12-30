import { useCountedItemTypes } from "./useCountedItemTypes";
import { VolumeScale } from "./VolumeScale";
import { VolumeShelf } from "./VolumeShelf";
import { VolumeWords } from "./VolumeWords";
import type { GraphicProps } from "../../graphics-common/graphicCommon.types";
import type { Input } from "./EqualCountUnequalVolume.schema";
import type { ReactNode } from "react";

/** Two equal-cardinality collections and one byte measurement scale. */
export type Props = GraphicProps & { input: Input };

/**
 * Two collections with as many items each. On one scale the items turn out to
 * be of different sizes, and end to end so do the collections.
 */
export function EqualCountUnequalVolume({
  input,
  frame,
  accent,
}: Readonly<Props>): ReactNode {
  const types = useCountedItemTypes(input);
  return (
    <g>
      <VolumeWords input={input} />
      <VolumeScale measure={input.measure} accent={accent} />
      {input.groups.map(({ id }, groupIndex) => {
        return (
          <VolumeShelf
            key={id}
            {...{ input, frame, accent, groupIndex, types }}
          />
        );
      })}
    </g>
  );
}
