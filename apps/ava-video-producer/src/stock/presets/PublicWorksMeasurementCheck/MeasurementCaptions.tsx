import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { MeasurementCheckedLabel } from "./MeasurementCheckedLabel";
import { getMeasurementDifferenceFromInput } from "./PublicWorksMeasurementCheckTextGeometry";
import type { Input } from "./PublicWorksMeasurementCheck.schema";
import type { ReactNode } from "react";

type Props = { input: Input; frame: number };

function _getBaseEntries(
  input: Readonly<Input>,
): ReadonlyArray<readonly [string, string]> {
  return [
    ["labels.example", input.labels.example],
    ["labels.specification", input.labels.specification],
    ["specification.label", input.specification.label],
    ["specification.length", String(input.specification.length)],
    ["specification.unit", input.specification.unit],
    ["labels.observation", input.labels.observation],
    ["observation.label", input.observation.label],
    ["observation.length", String(input.observation.length)],
    ["observation.sourceLabel", input.observation.sourceLabel],
    ["observers.0.label", input.observers[0].label],
    ["observers.1.label", input.observers[1].label],
  ];
}

/**
 * Supplied labels retain one unit and the signed observed-minus-promised value.
 */
export function MeasurementCaptions({
  input,
  frame,
}: Readonly<Props>): ReactNode {
  const motion = GraphicThemeHooks.useGraphicMotion();
  const difference = getMeasurementDifferenceFromInput(input);
  const baseEntries = _getBaseEntries(input);
  return (
    <g>
      <g>
        {baseEntries.map(([slotId, text]) => {
          return (
            <MeasurementCheckedLabel key={slotId} slotId={slotId} text={text} />
          );
        })}
      </g>
      {input.showDifference ? (
        <g opacity={motion.reveal(frame, 108)}>
          <g>
            <MeasurementCheckedLabel
              slotId="labels.difference"
              text={input.labels.difference}
            />
            <MeasurementCheckedLabel
              slotId="difference.value"
              text={`${difference > 0 ? "+" : ""}${difference} ${input.specification.unit}`}
            />
          </g>
        </g>
      ) : undefined}
    </g>
  );
}
