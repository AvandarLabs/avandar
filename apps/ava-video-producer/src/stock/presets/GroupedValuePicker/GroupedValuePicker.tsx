import { getCueProgress } from "../../primitives/CueFadeIn/getCueProgress/getCueProgress";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { getPickedValueFromInput } from "./getPickedValueFromInput";
import { GroupedValuePickerLabels } from "./GroupedValuePickerLabels/GroupedValuePickerLabels";
import { PickerCalculation } from "./PickerCalculation/PickerCalculation";
import { PickerDerivedResult } from "./PickerDerivedResult/PickerDerivedResult";
import { PickerModeResult } from "./PickerDerivedResult/PickerModeResult";
import { PickerObservation } from "./PickerObservation";
import { usePickerRecordType } from "./usePickerRecordType";
import type { GraphicProps } from "../../graphics-common/graphicCommon.types";
import type { Input } from "./GroupedValuePicker.schema";
import type { ReactNode } from "react";

type PickerResultCopy = {
  value: number | null;
  attachment: number;
  result: string;
  unit: string;
};

/** Frame-driven authored study props. */
export type Props = GraphicProps & {
  input: Input;
};

/** Result of the authored GroupedValuePicker calculation. */
export type GroupedValuePickerGetPickerResultCopyValue = PickerResultCopy;

/** When a calculated result slides into place, and by when it is there. */
const ATTACH = { cue: 106, frames: 33, last: 147 };

/** Samples the authored picker result copy. */
function _getPickerResultCopy({
  frame,
  input,
  motion,
}: Readonly<{
  frame: number;
  input: Input;
  motion: ReturnType<typeof GraphicThemeHooks.useGraphicMotion>;
}>): PickerResultCopy {
  const value = getPickedValueFromInput(input),
    attachment = getCueProgress({
      frame,
      cue: ATTACH.cue,
      frames: motion.scale(ATTACH.frames),
      last: ATTACH.last,
      easing: motion.travel.easing,
    });
  const rounded =
    value === null
      ? null
      : input.rule === "mean"
        ? Number(value.toFixed(2))
        : value;
  const result =
    value === null
      ? input.labels.missing
      : rounded !== value
        ? `≈ ${rounded}`
        : String(value);
  const unit =
    input.rule === "count" ? input.labels.countUnit : input.labels.unit;
  return { value, attachment, result, unit };
}

/**
 * A selected aggregation rule produces one nullable field from retained rows.
 */
export function GroupedValuePicker({
  frame,
  input,
  accent,
}: Readonly<Props>): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  const motion = GraphicThemeHooks.useGraphicMotion();
  const type = usePickerRecordType(input);
  const { value, attachment, result, unit } = _getPickerResultCopy({
    frame,
    input,
    motion,
  });
  return (
    <g>
      <GroupedValuePickerLabels input={input} frame={frame} />
      {input.observations.map((observation, index) => {
        return (
          <PickerObservation
            key={observation.id}
            {...{ input, index, frame, accent, type }}
          />
        );
      })}
      {input.rule === "most-frequent" ? (
        <PickerModeResult {...{ input, frame, accent, value, result, unit }} />
      ) : (
        <PickerDerivedResult
          {...{ input, accent, tokens, scales, value, attachment }}
          result={result}
          unit={unit}
        />
      )}
      {input.showCalculation ? (
        <PickerCalculation {...{ input, frame, accent }} />
      ) : null}
    </g>
  );
}
