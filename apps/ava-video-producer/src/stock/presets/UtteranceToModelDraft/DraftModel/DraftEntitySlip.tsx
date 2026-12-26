import { DraftSlip } from "../DraftSlip/DraftSlip";
import type { getDraftModelLayout } from "./getDraftModelLayout";
import type { ReactNode } from "react";

type Props = Pick<ReturnType<typeof getDraftModelLayout>, "scene" | "input"> & {
  entity: ReturnType<
    typeof getDraftModelLayout
  >["input"]["draft"]["entities"][number];
  index: number;
};
/** Render one draft entity slip. */
export function DraftEntitySlip({
  entity,
  index,
  scene,
  input,
}: Readonly<Props>): ReactNode {
  return (
    <DraftSlip
      key={entity.id}
      item={entity}
      index={index}
      fieldPath={["draft", "entities", index]}
      {...scene}
      x={input.modelLayout === "horizontal" ? 60 + index * 610 : 60}
      y={input.modelLayout === "horizontal" ? 285 : 275 + index * 120}
      role={input.copy.entity}
    />
  );
}
