import { AliquotTube } from "./AliquotTube/AliquotTube";
import type { Input } from "./SpecimenAliquotBalance.schema";
import type { ReactNode } from "react";

type Props = { input: Input; accent: string; fill: (index: number) => number };

/** Paints each child tube at its current transfer volume. */
export function ChildTubes({
  input,
  accent,
  fill,
}: Readonly<Props>): ReactNode {
  return (
    <>
      {input.aliquots.map((aliquot, index) => {
        return (
          <AliquotTube
            key={aliquot.id}
            tube={aliquot}
            fieldPath={["aliquots", index]}
            volumeRange={[0, aliquot.volume]}
            parentId={input.parent.id}
            x={250 + index * 130}
            volume={aliquot.volume * fill(index)}
            showIdentity={input.showLineage}
            accent={accent}
            isChild
          />
        );
      })}
    </>
  );
}
