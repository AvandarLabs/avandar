import { propEq } from "@avandar/utils";
import { Motion } from "../../../../motion";
import { FitText } from "../../../primitives/FitText/FitText";
import { PersonGlyph } from "../../../primitives/PersonGlyph/PersonGlyph";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { TrayCompartment } from "../TrayCompartment/TrayCompartment";
import { LearnerLabel } from "./LearnerLabel";
import type { Input } from "../SchoolLunchTrayComposition.schema";
import type { ReactNode } from "react";

type Props = {
  input: Input;
  index: number;
  frame: number;
  accent: string;
};
/**
 * Learner identity stays attached to the same authored tray through serving.
 */
export function LunchTray({
  input,
  index,
  frame,
  accent,
}: Readonly<Props>): ReactNode {
  const motion = GraphicThemeHooks.useGraphicMotion();
  const learner = input.learners[index];
  const tray = input.trays.find(propEq("learnerId", learner.id))!;
  const x = 480 + (index - (input.learners.length - 1) / 2) * 150;
  const y = Motion.mix({
    t: motion.ramp(frame, 88, motion.scale(20), motion.travel.easing),
    from: 244,
    to: 220,
  });
  return (
    <g data-lunch-learner={learner.id} transform={`translate(${x} 0)`}>
      <LearnerLabel text={learner.label} offsetX={x} learnerIndex={index} />
      <PersonGlyph x={0} y={190} size={32} color={accent} />
      <g data-tray-for={learner.id} transform={`translate(0 ${y})`}>
        {input.plannedComponents.map((component, componentIndex) => {
          // A tray and its plan have at most four components.
          // Constructing a Set per tray was slower in the bounded
          // lookup benchmark.
          // react-doctor-disable-next-line js-set-map-lookups
          const isServed = tray.componentIds.includes(component.id);
          return (
            <TrayCompartment
              key={component.id}
              component={component}
              index={componentIndex}
              learnerIndex={index}
              trayOffset={{ x, y }}
              frame={frame}
              isServed={isServed}
              showNames={input.showComponentNames}
              emphasize={input.emphasizeMissingComponents}
              accent={accent}
            />
          );
        })}
      </g>
    </g>
  );
}
