import { JigStation } from "./JigStation/JigStation";
import type { useSharedJigPreparationPresentation } from "./useSharedJigPreparationPresentation";
import type { ReactNode } from "react";

type Props = Pick<
  ReturnType<typeof useSharedJigPreparationPresentation>,
  "scene" | "input" | "accent" | "slots"
> & {
  collaborator: ReturnType<
    typeof useSharedJigPreparationPresentation
  >["input"]["collaborators"][number];
  index: number;
};
/** Render one shared jig station. */
export function SharedJigStation({
  collaborator,
  index,
  slots,
  scene,
  input,
  accent,
}: Readonly<Props>): ReactNode {
  return (
    <JigStation
      key={collaborator.id}
      collaborator={collaborator}
      index={index}
      slots={slots}
      x={scene.centers[index]}
      hasApplication={scene.applications[index]}
      isAligned={
        scene.activeIndex === index &&
        scene.guideX === scene.centers[index] - 50
      }
      input={input}
      accent={accent}
    />
  );
}
