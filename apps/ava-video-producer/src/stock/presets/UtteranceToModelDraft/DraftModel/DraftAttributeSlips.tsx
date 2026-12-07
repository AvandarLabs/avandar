import { DraftSlip } from "../DraftSlip/DraftSlip";
import type { getDraftModelLayout } from "./getDraftModelLayout";
import type { ReactNode } from "react";

type Props = Pick<ReturnType<typeof getDraftModelLayout>, "input" | "scene">;
/** Render the draft attribute slips. */
export function DraftAttributeSlips({
  input,
  scene,
}: Readonly<Props>): ReactNode {
  return (
    <>
      {input.draft.attributes.map((attribute, attributeIndex) => {
        return (
          <DraftSlip
            key={attribute.id}
            item={attribute}
            index={3}
            fieldPath={["draft", "attributes", attributeIndex]}
            {...scene}
            x={
              input.modelLayout === "horizontal"
                ? attribute.entityId === input.draft.entities[0].id
                  ? 60
                  : 670
                : 690
            }
            y={404}
            role={input.copy.attribute}
          />
        );
      })}
    </>
  );
}
