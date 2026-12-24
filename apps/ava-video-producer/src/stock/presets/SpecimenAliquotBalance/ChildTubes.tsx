import { AliquotTube } from "./AliquotTube/AliquotTube";
import type { AnimatedVolume } from "./getAliquotAnimation";
import type { Input } from "./SpecimenAliquotBalance.schema";
import type { ReactNode } from "react";

type Props = {
  input: Input;
  accent: string;
  volumes: readonly AnimatedVolume[];
};

/** Paints each child tube at its current transfer volume. */
export function ChildTubes({
  input,
  accent,
  volumes,
}: Readonly<Props>): ReactNode {
  return (
    <>
      {input.aliquots.map((aliquot, index) => {
        return (
          <AliquotTube
            key={aliquot.id}
            tube={aliquot}
            fieldPath={["aliquots", index]}
            parentId={input.parent.id}
            x={250 + index * 130}
            volume={volumes[index]}
            showIdentity={input.showLineage}
            accent={accent}
            isChild
          />
        );
      })}
    </>
  );
}
