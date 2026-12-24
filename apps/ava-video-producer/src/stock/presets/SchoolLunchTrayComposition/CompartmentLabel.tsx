import { TrayFitText } from "./TrayFitText";
import type { TextFitContainer } from "../../textFit/textFit.types";
import type { Input } from "./SchoolLunchTrayComposition.schema";
import type { ReactNode } from "react";

type Props = {
  component: Input["plannedComponents"][number];
  index: number;
  learnerIndex: number;
  canvasOffset: { x: number; y: number };
  localContainer: TextFitContainer;
  showNames: boolean;
};
/** Compartment Label for the authored scene. */
export function CompartmentLabel({
  component,
  index,
  learnerIndex,
  canvasOffset,
  localContainer,
  showNames,
}: Readonly<Props>): ReactNode {
  return showNames ? (
    <TrayFitText
      canvasOffset={canvasOffset}
      slotId={`trays.${learnerIndex}.components.${index}.label`}
      fieldPath={["plannedComponents", index, "label"]}
      localContainer={localContainer}
      text={component.label}
      x={-34}
      y={14}
      width={96}
      fontSizePx={12}
      maxLines={4}
      breakLongWords
      normalizeWhitespace
    />
  ) : (
    <TrayFitText
      canvasOffset={canvasOffset}
      slotId={`trays.${learnerIndex}.components.${index}.index`}
      fieldPath={["plannedComponents", index]}
      localContainer={localContainer}
      text={String(index + 1)}
      x={10}
      y={39}
      width={24}
      fontSizePx={14}
      maxLines={1}
      normalizeWhitespace
    />
  );
}
