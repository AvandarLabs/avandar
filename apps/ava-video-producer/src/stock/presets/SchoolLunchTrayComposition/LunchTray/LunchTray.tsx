import { propEq } from "@avandar/utils";
import { PersonGlyph } from "../../../primitives/PersonGlyph/PersonGlyph";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { getTrayX, LUNCH_PLACES } from "../lunchPlaces.constants";
import { TrayCompartment } from "../TrayCompartment/TrayCompartment";
import { LearnerLabel } from "./LearnerLabel";
import { TrayOutline } from "./TrayOutline";
import type { Input } from "../SchoolLunchTrayComposition.schema";
import type { LunchState } from "../useLunchState";
import type { LunchType } from "../useLunchType";
import type { ReactNode } from "react";

type Props = {
  accent: string;
  index: number;
  input: Input;
  state: LunchState;
  type: LunchType;
};

const { size, y } = LUNCH_PLACES.learner;

/** A learner with their own tray, which has a slot for all that was planned. */
export function LunchTray({
  accent,
  index,
  input,
  state: { servings, trayY, ...state },
  type,
}: Readonly<Props>): ReactNode {
  const { color } = GraphicThemeHooks.useGraphicTokens();
  const { learners, plannedComponents } = input;
  const isMissingShown =
    state.isMissingShown && input.emphasizeMissingComponents;
  const learner = learners[index];
  const x = getTrayX({ index, numLearners: learners.length });
  const servedIds = new Set(
    input.trays.find(propEq("learnerId", learner.id))?.componentIds,
  );
  return (
    <g data-lunch-learner={learner.id}>
      <LearnerLabel {...{ index, x }} text={learner.label} type={type.word} />
      <g transform={`translate(${x} 0)`}>
        <g data-learner-figure={learner.id}>
          <PersonGlyph {...{ x: 0, y, size }} color={color.textMuted} />
        </g>
        <g data-tray-for={learner.id} transform={`translate(0 ${trayY})`}>
          <TrayOutline {...{ accent, numSlots: plannedComponents.length }} />
          {plannedComponents.map((component, componentIndex) => {
            return (
              <TrayCompartment
                key={component.id}
                {...{ accent, component, isMissingShown }}
                {...{ index: componentIndex, learnerIndex: index }}
                isServed={servedIds.has(component.id)}
                serving={servings[componentIndex]}
                showNames={input.showComponentNames}
                trayOffset={{ x, y: trayY }}
              />
            );
          })}
        </g>
      </g>
    </g>
  );
}
