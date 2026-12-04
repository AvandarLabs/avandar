import { Text } from "../../graphics-common/Text";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { DECISION_GEOMETRY } from "./decisionGeometry";
import { getDecisionSecondaryFit } from "./decisionTextFitHelpers";
import type { ReactNode } from "react";

type Props = {
  field: "scenarioLabel" | "selectionLabel";
  text: string;
};

/** Paints DecisionHeading and DecisionFork's single-line secondary copy. */
export function DecisionSecondary({ field, text }: Readonly<Props>): ReactNode {
  const theme = GraphicThemeHooks.useGraphicTheme();
  const point =
    field === "scenarioLabel"
      ? DECISION_GEOMETRY.scenario
      : DECISION_GEOMETRY.selection;
  return (
    <Text
      role="secondary"
      {...point}
      anchor="middle"
      fit={getDecisionSecondaryFit({ theme, field })}
    >
      {text}
    </Text>
  );
}
