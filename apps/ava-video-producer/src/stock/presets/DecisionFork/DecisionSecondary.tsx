import { Text } from "../../graphics-common/Text";
import { DECISION_GEOMETRY } from "./decisionGeometry";
import { useDecisionTextSlot } from "./useDecisionTextSlot";
import type { ReactNode } from "react";
/** Paints DecisionHeading and DecisionFork's single-line secondary copy. */
export function DecisionSecondary({
  field,
  text,
}: Readonly<{
  field: "scenarioLabel" | "selectionLabel";
  text: string;
}>): ReactNode {
  const slot = useDecisionTextSlot(field);
  if (slot && slot.policy !== "single-line") {
    throw new Error(`Expected single-line DecisionFork slot ${field}`);
  }
  const point =
    field === "scenarioLabel"
      ? DECISION_GEOMETRY.scenario
      : DECISION_GEOMETRY.selection;
  return (
    <Text role="secondary" {...point} anchor="middle" slotContext={slot}>
      {text}
    </Text>
  );
}
