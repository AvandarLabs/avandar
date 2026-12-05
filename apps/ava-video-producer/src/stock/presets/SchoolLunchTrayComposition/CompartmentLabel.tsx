import { TrayFitText as FitText } from "./TrayFitText";
import type { TextFitContainer } from "../../textFit/textFit.types";
import type { Input } from "./SchoolLunchTrayComposition.schema";
import type { ReactNode } from "react";

type Props = {
  component: Input["plannedComponents"][number];
  index: number;
  learnerIndex: number;
  offset: { x: number; y: number };
  container: TextFitContainer;
  showNames: boolean;
};
/** Compartment Label for the authored scene. */
export function CompartmentLabel({
  component,
  index,
  learnerIndex,
  offset,
  container,
  showNames,
}: Readonly<Props>): ReactNode {
  return showNames ? (
    <FitText
      offset={offset}
      fit={{
        slotId: `trays.${learnerIndex}.components.${index}.label`,
        fieldPath: ["plannedComponents", index, "label"],
        container,
      }}
      text={component.label}
      x={-34}
      y={14}
      width={96}
      fontSize={12}
      maxLines={4}
      breakLongWords
      normalizeWhitespace
    />
  ) : (
    <FitText
      offset={offset}
      fit={{
        slotId: `trays.${learnerIndex}.components.${index}.index`,
        fieldPath: ["plannedComponents", index],
        container,
      }}
      text={String(index + 1)}
      x={10}
      y={39}
      width={24}
      fontSize={14}
      maxLines={1}
      normalizeWhitespace
    />
  );
}
